// Institutional dashboard: KPI cards (each one can list the records behind it), charts, scheme overview, upcoming activities.
const {
  PortfolioRecord, Scheme, StartupFunding, ProgressReport, IncubatorMentor, Event, Agreement, Task, RepoDocument, Review, User,
} = require('../models');
const { fyRange } = require('../utils/financialYear');
const {
  ACTIVE_STARTUP, UNDER_INCUBATION, CEASED_STARTUP, SCHEME_PIPELINE, SCHEME_RUNNING, DAY, daysBetween, sum,
} = require('../utils/crm');
const { loadInsights } = require('./health.service');
const { conditionOf } = require('./crmAlerts.service');

const ONBOARDED = ['selected', 'agreement_pending', 'incubated', 'accelerated', 'graduated', 'alumni', 'dormant', 'discontinued', 'agreement_terminated'];
const COMPLETED = ['completed', 'closed'];
const AWAITING = ['application_submitted', 'under_evaluation', 'clarification_requested'];
const EVALUATION = ['under_evaluation', 'clarification_requested'];
const DISBURSED_TYPES = ['government_grant', 'seed_funding'];

const dateRange = (filters) => {
  let from; let to;
  if (filters.fy && /^\d{4}-\d{2}$/.test(filters.fy)) ({ from, to } = fyRange(filters.fy));
  else if (filters.year && /^\d{4}$/.test(filters.year)) { from = new Date(+filters.year, 0, 1); to = new Date(+filters.year, 11, 31, 23, 59, 59, 999); }
  if (filters.from) from = new Date(filters.from);
  if (filters.to) to = new Date(`${filters.to}T23:59:59.999Z`);
  return { from, to };
};
const inRange = ({ from, to }, d) => !d || ((!from || new Date(d) >= from) && (!to || new Date(d) <= to));

const revenueOfReport = (r) => {
  const b = r.business || {};
  if (r.periodType === 'quarterly') return b.monthlyRevenue != null ? b.monthlyRevenue * 3 : (b.annualRevenue || 0) / 4;
  return b.monthlyRevenue ?? (b.annualRevenue || 0) / 12;
};

const countBy = (list, key) => {
  const m = new Map();
  list.forEach((x) => { const k = key(x) || 'unknown'; m.set(k, (m.get(k) || 0) + 1); });
  return [...m.entries()].map(([id, value]) => ({ id, value })).sort((a, b) => b.value - a.value);
};

const loadContext = async (incubator, filters = {}, now = new Date()) => {
  const range = dateRange(filters);
  const id = incubator._id;

  let schemes = await Scheme.find({ incubator: id });
  if (filters.manager) schemes = schemes.filter((s) => String(s.coordinator) === filters.manager);
  if (filters.scheme) schemes = schemes.filter((s) => String(s._id) === filters.scheme);
  const schemeFilter = filters.scheme || filters.manager;

  const recordFilter = { incubator: id };
  if (filters.status) recordFilter.status = { $in: String(filters.status).split(',') };
  if (filters.sector) recordFilter['classification.sector'] = filters.sector;
  if (filters.stage) recordFilter['classification.stage'] = filters.stage;
  let records = await PortfolioRecord.find(recordFilter);
  if (schemeFilter) {
    const members = new Set(schemes.flatMap((s) => s.beneficiaries.map((b) => String(b.startup))));
    records = records.filter((r) => members.has(String(r._id)));
  }
  if (range.from || range.to) records = records.filter((r) => inRange(range, r.onboardedOn || r.createdAt));
  const ids = records.map((r) => r._id);
  const byId = new Map(records.map((r) => [String(r._id), r]));

  const [fundings, reports, mentors, events, agreements, tasks, documents, reviews] = await Promise.all([
    StartupFunding.find({ incubator: id, startup: { $in: ids }, ...(filters.scheme && { scheme: filters.scheme }) }).populate('startup', 'name'),
    ProgressReport.find({ incubator: id, startup: { $in: ids }, status: 'approved' }),
    IncubatorMentor.find({ incubator: id }).populate('assignments.startup', 'name'),
    Event.find({ incubator: id, ...(filters.scheme && { scheme: filters.scheme }) }),
    Agreement.find({ incubator: id, startup: { $in: ids } }).populate('startup', 'name status'),
    Task.find({ incubator: id, status: { $in: ['todo', 'in_progress', 'pending'] } }).populate('assignee', 'name'),
    RepoDocument.find({ incubator: id, approvalStatus: 'pending' }).select('title group'),
    Review.find({ incubator: id, startup: { $in: ids }, ...(schemeFilter && { scheme: { $in: schemes.map((s) => s._id) } }) }).populate('startup', 'name'),
  ]);
  return {
    incubator, filters, range, now, schemes, records, byId, fundings, reports, mentors, events, agreements, tasks, documents, reviews,
  };
};

const rec = (r) => ({ id: String(r._id), title: r.name, subtitle: `${r.registrationNo || 'No number'} · ${String(r.status).replace(/_/g, ' ')}`, link: `startups/${r._id}` });
const sch = (s, amount) => ({ id: String(s._id), title: s.name, subtitle: String(s.status).replace(/_/g, ' '), link: `schemes/${s._id}`, ...(amount !== undefined && { amount }) });
const sessionsOf = (ctx) => ctx.mentors.flatMap((m) => m.assignments.flatMap((a) => a.sessions
  .filter((s) => s.status === 'completed' && inRange(ctx.range, s.date))
  .map((s) => ({ m, a, s }))));

const money = (v) => ({ money: true, ...v });
const KPIS = [
  { key: 'totalStartups', label: 'Startups onboarded (all time)', rows: (c) => c.records.filter((r) => ONBOARDED.includes(r.status)).map(rec) },
  { key: 'activeStartups', label: 'Currently active startups', rows: (c) => c.records.filter((r) => ACTIVE_STARTUP.includes(r.status)).map(rec) },
  { key: 'underIncubation', label: 'Startups under incubation', rows: (c) => c.records.filter((r) => UNDER_INCUBATION.includes(r.status)).map(rec) },
  { key: 'graduated', label: 'Graduated startups', rows: (c) => c.records.filter((r) => r.status === 'graduated').map(rec) },
  { key: 'discontinued', label: 'Discontinued startups', rows: (c) => c.records.filter((r) => CEASED_STARTUP.includes(r.status)).map(rec) },
  {
    key: 'expiredAgreements',
    label: 'Startups with expired agreements',
    rows: (c) => {
      const byStartup = new Map();
      c.agreements.forEach((a) => { const k = String(a.startup?._id); (byStartup.get(k) || byStartup.set(k, []).get(k)).push(a); });
      return [...byStartup.values()].filter((list) => list.some((a) => conditionOf(a, c.now) === 'expired') && !list.some((a) => conditionOf(a, c.now) === 'valid'))
        .map((list) => ({ id: String(list[0].startup._id), title: list[0].startup.name, subtitle: 'Agreement expired', link: `startups/${list[0].startup._id}` }));
    },
  },
  { key: 'totalSchemes', label: 'Government programmes', rows: (c) => c.schemes.filter((s) => !SCHEME_PIPELINE.includes(s.status) && !['rejected', 'withdrawn'].includes(s.status)).map((s) => sch(s)) },
  { key: 'activeSchemes', label: 'Active programmes', rows: (c) => c.schemes.filter((s) => SCHEME_RUNNING.includes(s.status)).map((s) => sch(s)) },
  { key: 'completedSchemes', label: 'Completed programmes', rows: (c) => c.schemes.filter((s) => COMPLETED.includes(s.status)).map((s) => sch(s)) },
  { key: 'pendingApplications', label: 'Pending government applications', rows: (c) => c.schemes.filter((s) => AWAITING.includes(s.status)).map((s) => sch(s)) },
  {
    key: 'sanctioned', label: 'Funds sanctioned', ...money({}),
    rows: (c) => c.schemes.filter((s) => s.sanctionedAmount > 0 && !SCHEME_PIPELINE.includes(s.status)).map((s) => sch(s, s.sanctionedAmount)),
  },
  {
    key: 'received', label: 'Funds received', ...money({}),
    rows: (c) => c.schemes.flatMap((s) => s.tranches.filter((t) => inRange(c.range, t.date)).map((t) => ({
      id: String(t._id), title: s.name, subtitle: `Tranche ${t.date ? new Date(t.date).toISOString().slice(0, 10) : ''}`, link: `schemes/${s._id}`, amount: t.amount,
    }))),
  },
  {
    key: 'disbursed', label: 'Funds disbursed to startups', ...money({}),
    rows: (c) => c.fundings.filter((f) => DISBURSED_TYPES.includes(f.fundingType)).flatMap((f) => f.tranches.filter((t) => inRange(c.range, t.date)).map((t) => ({
      id: String(t._id), title: f.startup?.name || 'Startup', subtitle: f.source || String(f.fundingType).replace(/_/g, ' '), link: `startups/${f.startup?._id}`, amount: t.amount,
    }))),
  },
  {
    key: 'revenue', label: 'Startup revenue generated', ...money({}),
    rows: (c) => c.reports.filter((r) => inRange(c.range, new Date(r.year, (r.month || r.quarter * 3 || 1) - 1, 1)))
      .map((r) => ({ id: String(r._id), title: c.byId.get(String(r.startup))?.name || 'Startup', subtitle: r.periodKey, link: `startups/${r.startup}`, amount: Math.round(revenueOfReport(r)) })),
  },
  {
    key: 'employment', label: 'Employment generated',
    sum: true,
    rows: (c) => {
      const latest = new Map();
      c.reports.forEach((r) => {
        const k = String(r.startup);
        const order = r.year * 12 + (r.month || r.quarter * 3);
        if (!latest.has(k) || order > latest.get(k).order) latest.set(k, { r, order });
      });
      return [...latest.values()].map(({ r }) => ({
        id: String(r._id), title: c.byId.get(String(r.startup))?.name || 'Startup', subtitle: `As of ${r.periodKey}`, link: `startups/${r.startup}`,
        amount: r.employment?.jobsGenerated ?? ((r.employment?.fullTime || 0) + (r.employment?.partTime || 0)),
      }));
    },
  },
  { key: 'mentors', label: 'Mentors onboarded', rows: (c) => c.mentors.map((m) => ({ id: String(m._id), title: m.name, subtitle: m.designation || 'Mentor', link: 'mentors' })) },
  { key: 'events', label: 'Events conducted', rows: (c) => c.events.filter((e) => (e.status === 'completed' || new Date(e.endsAt) < c.now) && e.status !== 'cancelled' && inRange(c.range, e.startsAt)).map((e) => ({ id: String(e._id), title: e.title, subtitle: new Date(e.startsAt).toISOString().slice(0, 10), link: 'events' })) },
  {
    key: 'sessions', label: 'Mentoring sessions conducted',
    rows: (c) => sessionsOf(c).map(({ m, a, s }) => ({ id: String(s._id), title: `${m.name} with ${a.startup?.name || 'startup'}`, subtitle: s.date ? new Date(s.date).toISOString().slice(0, 10) : '', link: 'mentoring-sessions' })),
  },
];

const kpiValue = (def, rows) => (def.money || def.sum ? sum(rows, (r) => r.amount) : rows.length);

const upcoming = (ctx) => {
  const { now } = ctx;
  const soon = (days) => new Date(now.getTime() + days * DAY);
  const items = [];
  const add = (type, title, detail, date, link) => items.push({ type, title, detail, date, link });
  ctx.reviews.filter((r) => r.status === 'scheduled' && new Date(r.date) >= now).forEach((r) => add('review', `Review: ${r.startup?.name}`, r.type.replace(/_/g, ' '), r.date, 'reviews'));
  ctx.mentors.forEach((m) => m.assignments.forEach((a) => a.sessions.filter((s) => s.status === 'scheduled' && s.date && new Date(s.date) >= now)
    .forEach((s) => add('mentor_meeting', `${m.name} with ${a.startup?.name || 'startup'}`, 'Mentor meeting', s.date, 'mentoring-sessions'))));
  ctx.events.filter((e) => e.status !== 'cancelled' && new Date(e.startsAt) >= now).forEach((e) => add('event', e.title, String(e.type).replace(/_/g, ' '), e.startsAt, 'events'));
  ctx.schemes.forEach((s) => s.reportingDeadlines.filter((d) => d.status === 'pending' && d.dueDate).forEach((d) => add('reporting_deadline', `${s.name}: ${d.title || 'Report'}`, 'Government reporting deadline', d.dueDate, `schemes/${s._id}`)));
  ctx.agreements.filter((a) => !a.terminated && a.signedDate && a.endDate && new Date(a.endDate) >= now && new Date(a.endDate) <= soon(90))
    .forEach((a) => add('agreement_renewal', `${a.startup?.name}: agreement ends`, 'Agreement renewal', a.endDate, 'agreements'));
  ctx.records.forEach((r) => r.milestones.filter((m) => m.status !== 'completed' && m.dueDate && new Date(m.dueDate) <= soon(30))
    .forEach((m) => add('milestone', `${r.name}: ${m.title}`, new Date(m.dueDate) < now ? 'Milestone overdue' : 'Startup milestone', m.dueDate, `startups/${r._id}`)));
  const missingDocs = ctx.records.filter((r) => ACTIVE_STARTUP.includes(r.status)).reduce((t, r) => t + r.checklist.filter((c) => c.required && c.status === 'pending').length, 0);
  if (missingDocs || ctx.documents.length) add('pending_documentation', `${missingDocs} required startup document(s) and ${ctx.documents.length} document(s) awaiting approval`, 'Pending documentation', now, 'compliance');
  ctx.tasks.forEach((t) => add('task', t.title, t.assignee ? `Assigned to ${t.assignee.name}` : 'Unassigned', t.dueDate || now, t.kind === 'approval' ? 'approvals' : 'tasks'));
  return items.sort((a, b) => new Date(a.date) - new Date(b.date)).slice(0, 60);
};

const buildDashboard = async (incubator, filters, now = new Date()) => {
  const ctx = await loadContext(incubator, filters, now);
  const kpis = KPIS.map((def) => {
    const rows = def.rows(ctx);
    return { key: def.key, label: def.label, value: kpiValue(def, rows), format: def.money ? 'inr' : 'count' };
  });

  const insights = await loadInsights(incubator, ctx.records, now);
  const scored = ctx.records.map((r) => ({ r, health: insights.get(String(r._id))?.health })).filter((x) => x.health?.score != null);
  const onboarded = ctx.records.filter((r) => ONBOARDED.includes(r.status));
  const ceased = onboarded.filter((r) => CEASED_STARTUP.includes(r.status)).length;
  const dormant = onboarded.filter((r) => r.status === 'dormant').length;
  const survival = {
    onboarded: onboarded.length, ceased, dormant,
    survivalRate: onboarded.length ? Math.round(((onboarded.length - ceased) / onboarded.length) * 100) : null,
    discontinuationRate: onboarded.length ? Math.round((ceased / onboarded.length) * 100) : null,
  };

  const programmes = ctx.schemes.filter((s) => !SCHEME_PIPELINE.includes(s.status) && !['rejected', 'withdrawn'].includes(s.status));
  const received = sum(ctx.schemes.flatMap((s) => s.tranches), (t) => t.amount);
  const utilised = sum(ctx.schemes.flatMap((s) => s.expenditures), (e) => e.amount);
  const everSubmitted = ctx.schemes.filter((s) => s.statusHistory.some((h) => h.status === 'application_submitted') || ![...SCHEME_PIPELINE.slice(0, 4), 'withdrawn'].includes(s.status)).length;

  return {
    filters,
    kpis,
    portfolio: {
      status: countBy(ctx.records, (r) => r.status),
      sector: countBy(ctx.records, (r) => r.classification?.sector),
      incorporation: countBy(ctx.records, (r) => r.company?.entityType || 'unregistered'),
      geography: countBy(ctx.records, (r) => r.address?.state),
      stage: countBy(ctx.records, (r) => r.classification?.stage),
      funding: countBy(ctx.records, (r) => r.classification?.fundingStage),
      performance: scored.sort((a, b) => b.health.score - a.health.score).slice(0, 10).map((x) => ({ id: x.r.name, value: x.health.score })),
      survival,
    },
    schemes: {
      active: ctx.schemes.filter((s) => SCHEME_RUNNING.includes(s.status)).length,
      completed: ctx.schemes.filter((s) => COMPLETED.includes(s.status)).length,
      applicationsSubmitted: everSubmitted,
      underEvaluation: ctx.schemes.filter((s) => EVALUATION.includes(s.status)).length,
      awaitingApproval: ctx.schemes.filter((s) => AWAITING.includes(s.status)).length,
      reportingDeadlines: ctx.schemes.flatMap((s) => s.reportingDeadlines.filter((d) => d.status === 'pending' && d.dueDate)
        .map((d) => ({ scheme: s.name, schemeId: s._id, title: d.title, dueDate: d.dueDate, daysLeft: daysBetween(d.dueDate, ctx.now) })))
        .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate)).slice(0, 8),
      utilisation: { received, utilised, percent: received ? Math.round((utilised / received) * 100) : 0 },
      beneficiaries: programmes.map((s) => ({ id: s.name, value: s.beneficiaries.length })).filter((x) => x.value),
    },
    upcoming: upcoming(ctx),
    at: ctx.now,
  };
};

const kpiRecords = async (incubator, key, filters, now = new Date()) => {
  const def = KPIS.find((k) => k.key === key);
  if (!def) return null;
  const ctx = await loadContext(incubator, filters, now);
  const rows = def.rows(ctx);
  return { key, label: def.label, format: def.money ? 'inr' : 'count', total: kpiValue(def, rows), rows: rows.slice(0, 500) };
};

const managerOptions = async (incubator) => User.find({ _id: { $in: incubator.members } }).select('name');

module.exports = { buildDashboard, kpiRecords, loadContext, managerOptions, revenueOfReport, countBy, upcoming, dateRange, inRange };
