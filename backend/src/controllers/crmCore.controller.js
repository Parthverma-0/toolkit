const {
  PortfolioRecord, Scheme, User, Space, IncubatorMentor, Agreement, StartupFunding, ProgressReport, Review, SeatAllocation, RepoDocument, Task,
  CommLog, Event, Enrollment, Incubator, Booking,
} = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { pick } = require('../utils/object');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { toPublicUrl } = require('../services/storage.service');
const C = require('../utils/crm');
const portfolio = require('../services/portfolio.service');
const health = require('../services/health.service');
const dash = require('../services/crmDashboard.service');
const alerts = require('../services/crmAlerts.service');
const { permissionsFor } = require('../middlewares/crmAccess.middleware');
const { assertRefs } = require('../services/crud.factory');

const ok = (res, data, extra = {}) => res.json({ success: true, data, ...extra });
const rx = (q) => new RegExp(C.escapeRegex(String(q).slice(0, 80)), 'i');

/* ---------------------------- Lookups & settings ---------------------------- */
// GET /crm/lookups: everything the pickers on every CRM page need, loaded once
const lookups = asyncHandler(async (req, res) => {
  const id = req.incubator._id;
  const [startups, schemes, members, spaces, mentors] = await Promise.all([
    PortfolioRecord.find({ incubator: id }).select('name registrationNo status classification.sector').sort('name'),
    Scheme.find({ incubator: id }).select('name abbreviation status').sort('name'),
    User.find({ _id: { $in: req.incubator.members } }).select('name incubatorRole'),
    Space.find({ incubator: id }).select('name kind seats status').sort('name'),
    IncubatorMentor.find({ incubator: id }).select('name status').sort('name'),
  ]);
  ok(res, {
    startups, schemes, members, spaces, mentors,
    customFields: req.incubator.settings?.customFields || [],
    role: req.user.incubatorRole || 'member',
    permissions: permissionsFor(req.incubator, req.user.incubatorRole || 'member'),
    incubator: { name: req.incubator.name, registrationPrefix: req.incubator.settings?.registrationPrefix || portfolio.initials(req.incubator.name) },
  });
});

const settingsPayload = async (incubator) => {
  const members = await User.find({ _id: { $in: incubator.members } }).select('name email incubatorRole status');
  const effective = Object.fromEntries(C.MEMBER_ROLES.map((role) => [role, permissionsFor(incubator, role)]));
  return {
    healthWeights: health.weightsOf(incubator),
    customFields: incubator.settings?.customFields || [],
    checklist: incubator.settings?.checklist?.length ? incubator.settings.checklist : C.DEFAULT_CHECKLIST,
    registrationPrefix: incubator.settings?.registrationPrefix || portfolio.initials(incubator.name),
    emailAlerts: incubator.settings?.emailAlerts !== false,
    permissions: effective,
    roles: C.MEMBER_ROLES,
    modules: C.MODULES.map((m) => ({ id: m, label: C.MODULE_LABELS[m] })),
    members,
  };
};

const getSettings = asyncHandler(async (req, res) => ok(res, await settingsPayload(req.incubator)));

// PATCH /crm/settings (head only for permissions; everyone with settings access for the rest)
const updateSettings = asyncHandler(async (req, res) => {
  const inc = await Incubator.findById(req.incubator._id);
  const b = req.body;
  if (b.healthWeights) {
    const weights = pick(b.healthWeights, Object.keys(C.DEFAULT_HEALTH_WEIGHTS));
    const values = Object.values(weights).map(Number);
    if (values.some((v) => !(v >= 0)) || Math.round(values.reduce((t, v) => t + v, 0)) !== 100) throw ApiError.badRequest('Health score weights must add up to 100');
    inc.set('settings.healthWeights', Object.fromEntries(Object.entries(weights).map(([k, v]) => [k, Number(v)])));
  }
  if (b.customFields) {
    const seen = new Set();
    const fields = b.customFields.map((f) => {
      const key = String(f.key || f.label).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      if (!key || seen.has(key)) throw ApiError.badRequest('Custom field names must be unique');
      seen.add(key);
      return { key, label: String(f.label).trim(), type: f.type || 'text', options: f.options || [] };
    });
    inc.set('settings.customFields', fields);
  }
  if (b.checklist) inc.set('settings.checklist', b.checklist.filter((c) => String(c.item || '').trim()).map((c) => ({ item: String(c.item).trim(), required: Boolean(c.required) })));
  if (b.registrationPrefix !== undefined) {
    const prefix = String(b.registrationPrefix).trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    inc.set('settings.registrationPrefix', prefix || undefined);
  }
  if (b.emailAlerts !== undefined) inc.set('settings.emailAlerts', Boolean(b.emailAlerts));
  if (b.permissions) {
    if (req.user.incubatorRole !== 'head') throw ApiError.forbidden('Only the incubator head can change roles and permissions');
    const next = {};
    C.MEMBER_ROLES.filter((r) => r !== 'head').forEach((role) => {
      next[role] = {};
      C.MODULES.forEach((m) => {
        const level = b.permissions?.[role]?.[m];
        if (['none', 'read', 'write'].includes(level)) next[role][m] = level;
      });
    });
    inc.set('settings.permissions', next);
    inc.markModified('settings.permissions');
  }
  await inc.save();
  ok(res, await settingsPayload(inc));
});

// PATCH /crm/settings/members/:memberId { role }  (head only)
const setMemberRole = asyncHandler(async (req, res) => {
  if (req.user.incubatorRole !== 'head') throw ApiError.forbidden('Only the incubator head can change roles');
  const { role } = req.body;
  if (!C.MEMBER_ROLES.includes(role) || role === 'head') throw ApiError.badRequest(`role must be one of: ${C.MEMBER_ROLES.filter((r) => r !== 'head').join(', ')}`);
  const user = await User.findOne({ _id: req.params.memberId, incubator: req.incubator._id });
  if (!user || !req.incubator.members.some((m) => m.equals(user._id))) throw ApiError.notFound('Member not found');
  if (user.incubatorRole === 'head') throw ApiError.badRequest("The head's role cannot be changed");
  user.incubatorRole = role;
  await user.save();
  ok(res, { _id: user._id, name: user.name, incubatorRole: user.incubatorRole });
});

/* -------------------------------- Dashboard -------------------------------- */
const filtersOf = (q) => Object.fromEntries(['fy', 'year', 'scheme', 'sector', 'stage', 'status', 'from', 'to', 'manager'].filter((k) => q[k]).map((k) => [k, String(q[k])]));

const dashboard = asyncHandler(async (req, res) => {
  const [data, managers] = await Promise.all([dash.buildDashboard(req.incubator, filtersOf(req.query)), dash.managerOptions(req.incubator)]);
  ok(res, { ...data, managers });
});

const kpiDrilldown = asyncHandler(async (req, res) => {
  const data = await dash.kpiRecords(req.incubator, req.params.key, filtersOf(req.query));
  if (!data) throw ApiError.notFound('Unknown KPI');
  ok(res, data);
});

const alertFeed = asyncHandler(async (req, res) => {
  const list = await alerts.buildAlerts(req.incubator);
  ok(res, list, { counts: { critical: list.filter((a) => a.severity === 'critical').length, warning: list.filter((a) => a.severity === 'warning').length, total: list.length } });
});

/* -------------------------------- Calendar -------------------------------- */
// GET /crm/calendar?from=&to=  every dated thing in one feed
const calendar = asyncHandler(async (req, res) => {
  const id = req.incubator._id;
  const now = new Date();
  const from = req.query.from ? new Date(req.query.from) : new Date(now.getFullYear(), now.getMonth(), 1);
  const to = req.query.to ? new Date(req.query.to) : new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
  const between = { $gte: from, $lte: to };
  const [events, reviews, bookings, mentors, schemes, agreements, records, tasks, follow] = await Promise.all([
    Event.find({ incubator: id, startsAt: between, status: { $ne: 'cancelled' } }).select('title startsAt endsAt type'),
    Review.find({ incubator: id, date: between, status: { $ne: 'cancelled' } }).populate('startup', 'name'),
    Booking.find({ incubator: id, start: between, status: { $in: ['approved', 'pending'] } }).populate('space', 'name'),
    IncubatorMentor.find({ incubator: id, 'assignments.sessions.date': between }).populate('assignments.startup', 'name'),
    Scheme.find({ incubator: id }).select('name reportingDeadlines applicationCloses application.nextFollowUp application.expectedDecision'),
    Agreement.find({ incubator: id, endDate: between, terminated: { $ne: true } }).populate('startup', 'name'),
    PortfolioRecord.find({ incubator: id, 'milestones.dueDate': between }).select('name milestones'),
    Task.find({ incubator: id, dueDate: between, status: { $nin: ['done', 'cancelled', 'approved', 'rejected'] } }),
    CommLog.find({ incubator: id, nextFollowUp: between, followUpDone: false }).populate('startup', 'name'),
  ]);
  const items = [];
  const add = (type, title, date, link, end) => items.push({ type, title, date, end, link });
  events.forEach((e) => add('event', e.title, e.startsAt, 'events', e.endsAt));
  reviews.forEach((r) => add('review', `Review: ${r.startup?.name}`, r.date, 'reviews'));
  bookings.forEach((b) => add('booking', `${b.space?.name}: ${b.title}${b.status === 'pending' ? ' (pending)' : ''}`, b.start, 'rooms', b.end));
  mentors.forEach((m) => m.assignments.forEach((a) => a.sessions.filter((s) => s.date && s.date >= from && s.date <= to)
    .forEach((s) => add('mentor_session', `${m.name} with ${a.startup?.name || 'startup'}`, s.date, 'mentoring-sessions'))));
  schemes.forEach((s) => {
    s.reportingDeadlines.filter((d) => d.dueDate >= from && d.dueDate <= to).forEach((d) => add('deadline', `${s.name}: ${d.title || 'Reporting deadline'}`, d.dueDate, `schemes/${s._id}`));
    if (s.applicationCloses >= from && s.applicationCloses <= to) add('deadline', `${s.name}: applications close`, s.applicationCloses, 'scheme-applications');
    if (s.application?.nextFollowUp >= from && s.application?.nextFollowUp <= to) add('follow_up', `${s.name}: follow up`, s.application.nextFollowUp, 'scheme-applications');
    if (s.application?.expectedDecision >= from && s.application?.expectedDecision <= to) add('deadline', `${s.name}: expected decision`, s.application.expectedDecision, 'scheme-applications');
  });
  agreements.forEach((a) => add('agreement', `${a.startup?.name}: agreement ends`, a.endDate, 'agreements'));
  records.forEach((r) => r.milestones.filter((m) => m.dueDate >= from && m.dueDate <= to && m.status !== 'completed').forEach((m) => add('milestone', `${r.name}: ${m.title}`, m.dueDate, `startups/${r._id}`)));
  tasks.forEach((t) => add('task', t.title, t.dueDate, t.kind === 'approval' ? 'approvals' : 'tasks'));
  follow.forEach((c) => add('follow_up', `Follow up: ${c.startup?.name} - ${c.subject}`, c.nextFollowUp, `startups/${c.startup?._id}`));
  ok(res, items.sort((a, b) => new Date(a.date) - new Date(b.date)), { from, to });
});

/* -------------------------------- Portfolio -------------------------------- */
const RECORD_FIELDS = [
  'name', 'brandName', 'website', 'email', 'phone', 'address', 'operatingLocation', 'foundedOn', 'founders', 'company', 'classification',
  'leadSource', 'manager', 'checklist', 'milestones', 'exit', 'custom', 'cohort', 'program', 'onboardedOn',
];

const agreementCondition = (list, now) => {
  if (!list.length) return 'none';
  const conds = list.map((a) => alerts.conditionOf(a, now));
  return ['valid', 'expired', 'unsigned', 'terminated'].find((c) => conds.includes(c));
};

// GET /crm/portfolio?q=&status=&sector=&stage=&state=&scheme=&entityType=&agreement=&fundingMin=&revenueMin=&page=
const listPortfolio = asyncHandler(async (req, res) => {
  const id = req.incubator._id;
  const q = req.query;
  if (q.sync !== 'off') await portfolio.syncFromPlatform(req.incubator, req.user._id);

  const filter = { incubator: id };
  if (q.status) filter.status = { $in: String(q.status).split(',') };
  if (q.group === 'alumni') filter.status = { $in: ['graduated', 'alumni'] };
  if (q.sector) filter['classification.sector'] = q.sector;
  if (q.stage) filter['classification.stage'] = q.stage;
  if (q.state) filter['address.state'] = rx(q.state);
  if (q.city) filter['address.city'] = rx(q.city);
  if (q.entityType) filter['company.entityType'] = q.entityType;
  if (q.q) {
    const r = rx(q.q);
    filter.$or = [{ name: r }, { brandName: r }, { registrationNo: r }, { 'founders.name': r }, { 'address.city': r }];
  }
  if (q.scheme) {
    const scheme = await Scheme.findOne({ _id: q.scheme, incubator: id }).select('beneficiaries.startup');
    filter._id = { $in: (scheme?.beneficiaries || []).map((b) => b.startup) };
  }

  const records = await PortfolioRecord.find(filter).sort({ createdAt: -1 }).limit(1500);
  const ids = records.map((r) => r._id);
  const now = new Date();
  const [insights, fundings, reports, agreements] = await Promise.all([
    health.loadInsights(req.incubator, records, now),
    StartupFunding.find({ incubator: id, startup: { $in: ids } }).select('startup tranches'),
    ProgressReport.find({ incubator: id, startup: { $in: ids }, status: 'approved' }).select('startup periodType business year month quarter'),
    Agreement.find({ incubator: id, startup: { $in: ids } }).select('startup signedDate endDate terminated'),
  ]);
  const sumBy = (list, f) => list.reduce((m, x) => m.set(String(x.startup), (m.get(String(x.startup)) || 0) + f(x)), new Map());
  const funding = sumBy(fundings, (f) => C.sum(f.tranches, (t) => t.amount));
  const revenue = sumBy(reports, dash.revenueOfReport);
  const agByStartup = agreements.reduce((m, a) => { const k = String(a.startup); (m.get(k) || m.set(k, []).get(k)).push(a); return m; }, new Map());

  let rows = records.map((r) => {
    const k = String(r._id);
    const ins = insights.get(k);
    return {
      ...r.toJSON(),
      health: ins.health.score,
      riskCount: ins.risks.length,
      fundingReceived: funding.get(k) || 0,
      revenueGenerated: Math.round(revenue.get(k) || 0),
      agreementStatus: agreementCondition(agByStartup.get(k) || [], now),
    };
  });
  if (q.agreement) rows = rows.filter((r) => r.agreementStatus === q.agreement);
  if (q.fundingMin) rows = rows.filter((r) => r.fundingReceived >= Number(q.fundingMin));
  if (q.revenueMin) rows = rows.filter((r) => r.revenueGenerated >= Number(q.revenueMin));

  const pagination = getPagination(q, { defaultLimit: 25, maxLimit: 200 });
  const counts = rows.reduce((m, r) => ({ ...m, [r.status]: (m[r.status] || 0) + 1 }), {});
  ok(res, rows.slice(pagination.skip, pagination.skip + pagination.limit), { pagination: paginationMeta(pagination, rows.length), counts });
});

const findRecord = async (req) => {
  const record = await PortfolioRecord.findOne({ _id: req.params.id, incubator: req.incubator._id });
  if (!record) throw ApiError.notFound('Startup not found');
  return record;
};

// GET /crm/portfolio/:id  - the whole startup file for the profile tabs
const getPortfolioRecord = asyncHandler(async (req, res) => {
  const record = await findRecord(req);
  const id = req.incubator._id;
  const now = new Date();
  const sid = record._id;
  const [agreements, schemes, fundings, reports, reviews, mentors, events, seats, documents, tasks, comms, insights, enrollments] = await Promise.all([
    Agreement.find({ incubator: id, startup: sid }).populate('scheme', 'name').sort('-createdAt'),
    Scheme.find({ incubator: id, 'beneficiaries.startup': sid }).select('name abbreviation status beneficiaries'),
    StartupFunding.find({ incubator: id, startup: sid }).populate('scheme', 'name').sort('-createdAt'),
    ProgressReport.find({ incubator: id, startup: sid }).sort({ year: -1, month: -1, quarter: -1 }),
    Review.find({ incubator: id, startup: sid }).populate('scheme', 'name').sort('-date'),
    IncubatorMentor.find({ incubator: id, 'assignments.startup': sid }).select('name designation assignments'),
    Event.find({ incubator: id, $or: [{ startups: sid }, { 'participants.startup': sid }] }).select('title type startsAt status participants'),
    SeatAllocation.find({ incubator: id, startup: sid }).populate('space', 'name kind floor'),
    RepoDocument.find({ incubator: id, startup: sid }).select('-downloads').sort('-createdAt'),
    Task.find({ incubator: id, startup: sid }).populate('assignee', 'name').sort('dueDate'),
    CommLog.find({ incubator: id, startup: sid }).sort('-date'),
    health.loadInsights(req.incubator, [record], now),
    record.account ? Enrollment.find({ incubator: id, startup: record.account }).populate('cohort', 'name').select('cohort status agreement milestones exit onboardedAt') : [],
  ]);
  const ins = insights.get(String(sid));
  ok(res, {
    record,
    agreements,
    schemes: schemes.map((s) => ({ _id: s._id, name: s.name, abbreviation: s.abbreviation, status: s.status, ...pick(s.beneficiaries.find((b) => String(b.startup) === String(sid)) || {}, ['since', 'grantAmount', 'notes']) })),
    fundings,
    reports,
    reviews,
    mentoring: mentors.map((m) => ({
      mentor: { _id: m._id, name: m.name, designation: m.designation },
      assignments: m.assignments.filter((a) => String(a.startup) === String(sid)),
    })),
    events: events.map((e) => ({
      _id: e._id, title: e.title, type: e.type, startsAt: e.startsAt, status: e.status,
      attendance: e.participants.find((p) => String(p.startup) === String(sid))?.attendance,
    })),
    seats,
    documents,
    tasks,
    comms,
    enrollments,
    health: ins.health,
    risks: ins.risks,
    onboardingSteps: C.ONBOARDING_STEPS.map((s) => ({ ...s, doneAt: record.onboarding.steps.get(s.key) || null })),
  });
});

// POST /crm/portfolio  (manual lead or historical startup)
const createPortfolioRecord = asyncHandler(async (req, res) => {
  const data = pick(req.body, RECORD_FIELDS);
  if (!String(data.name || '').trim()) throw ApiError.badRequest('Startup name is required');
  await assertRefs(req.incubator._id, data, { cohort: 'Cohort', program: 'Program' });
  const status = req.body.status || 'lead';
  const record = new PortfolioRecord({ ...data, incubator: req.incubator._id, checklist: data.checklist || portfolio.checklistFor(req.incubator) });
  portfolio.applyStatus(record, status, { by: req.user._id, reason: req.body.reason || 'Added manually' });
  await portfolio.ensureRegistration(req.incubator, record);
  await record.save();
  res.status(201).json({ success: true, data: record });
});

// PATCH /crm/portfolio/:id
const updatePortfolioRecord = asyncHandler(async (req, res) => {
  const record = await findRecord(req);
  const data = pick(req.body, RECORD_FIELDS);
  await assertRefs(req.incubator._id, data, { cohort: 'Cohort', program: 'Program' });
  if (data.custom) {
    const allowed = new Set((req.incubator.settings?.customFields || []).map((f) => f.key));
    data.custom = Object.fromEntries(Object.entries(data.custom).filter(([k]) => allowed.has(k)));
  }
  Object.entries(data).forEach(([k, v]) => record.set(k, v === '' ? undefined : v));
  if (req.body.onboardingSteps) {
    Object.entries(req.body.onboardingSteps).forEach(([key, done]) => {
      if (!C.ONBOARDING_STEPS.some((s) => s.key === key)) return;
      if (done) { if (!record.onboarding.steps.get(key)) record.onboarding.steps.set(key, new Date()); } else record.onboarding.steps.delete(key);
    });
  }
  record.checklist.forEach((c) => { if (['received', 'verified'].includes(c.status) && !c.receivedAt) c.receivedAt = new Date(); });
  record.milestones.forEach((m) => { if (m.status === 'completed' && !m.completedAt) m.completedAt = new Date(); });
  await record.save();
  ok(res, record);
});

const setLogo = asyncHandler(async (req, res) => {
  const record = await findRecord(req);
  const logo = req.files?.logo?.[0];
  if (!logo) throw ApiError.badRequest('Choose an image');
  record.logo = toPublicUrl(logo);
  await record.save();
  ok(res, { logo: record.logo });
});

// POST /crm/portfolio/:id/status { status, reason }
const changeStatus = asyncHandler(async (req, res) => {
  const record = await findRecord(req);
  const { status, reason } = req.body;
  if (!String(reason || '').trim()) throw ApiError.badRequest('Give a reason for the status change');
  portfolio.applyStatus(record, status, { by: req.user._id, reason: String(reason).trim() });
  await portfolio.ensureRegistration(req.incubator, record);
  if (status === 'alumni' || status === 'graduated') record.exit.alumniNetwork = true;
  if (status === 'incubated') {
    ['applicationReceived', 'screening', 'evaluation', 'committeeApproval', 'selected'].forEach((k) => { if (!record.onboarding.steps.get(k)) record.onboarding.steps.set(k, new Date()); });
  }
  await record.save();
  ok(res, record);
});

const deletePortfolioRecord = asyncHandler(async (req, res) => {
  if (req.user.incubatorRole !== 'head') throw ApiError.forbidden('Only the incubator head can delete a startup file');
  const record = await findRecord(req);
  const id = req.incubator._id;
  const [a, f, r, v] = await Promise.all([
    Agreement.exists({ incubator: id, startup: record._id }), StartupFunding.exists({ incubator: id, startup: record._id }),
    ProgressReport.exists({ incubator: id, startup: record._id }), Review.exists({ incubator: id, startup: record._id }),
  ]);
  if (a || f || r || v || record.account) throw ApiError.conflict('This startup has history (agreements, funding, reports or reviews). Change its status instead of deleting it.');
  await record.deleteOne();
  ok(res, null, { message: 'Startup deleted' });
});

const importPortfolio = asyncHandler(async (req, res) => {
  const { rows } = req.body;
  if (!Array.isArray(rows) || !rows.length) throw ApiError.badRequest('No rows to import');
  if (rows.length > 1000) throw ApiError.badRequest('Import up to 1000 rows at a time');
  ok(res, await portfolio.importRows(req.incubator, rows, req.user._id));
});

const importTemplate = (req, res) => ok(res, portfolio.IMPORT_TEMPLATE);

// GET /crm/onboarding  - every startup that is not yet fully onboarded, with its progress
const onboardingBoard = asyncHandler(async (req, res) => {
  const records = await PortfolioRecord.find({
    incubator: req.incubator._id, status: { $in: ['applied', 'screening', 'shortlisted', 'selected', 'agreement_pending', 'incubated'] },
  }).sort('-updatedAt').limit(300);
  const agreements = await Agreement.find({ incubator: req.incubator._id, startup: { $in: records.map((r) => r._id) } }).select('startup signedDate endDate terminated');
  const ag = agreements.reduce((m, a) => { (m.get(String(a.startup)) || m.set(String(a.startup), []).get(String(a.startup))).push(a); return m; }, new Map());
  const rows = records.map((r) => {
    const done = C.ONBOARDING_STEPS.filter((s) => r.onboarding.steps.get(s.key)).length;
    const required = r.checklist.filter((c) => c.required);
    return {
      _id: r._id, name: r.name, registrationNo: r.registrationNo, status: r.status, logo: r.logo,
      stepsDone: done, stepsTotal: C.ONBOARDING_STEPS.length,
      nextStep: C.ONBOARDING_STEPS.find((s) => !r.onboarding.steps.get(s.key))?.label || null,
      documentsReceived: r.checklist.filter((c) => ['received', 'verified', 'not_applicable'].includes(c.status)).length,
      documentsTotal: r.checklist.length,
      requiredMissing: required.filter((c) => !['received', 'verified', 'not_applicable'].includes(c.status)).length,
      agreement: agreementCondition(ag.get(String(r._id)) || [], new Date()),
    };
  }).filter((r) => r.stepsDone < r.stepsTotal || r.requiredMissing);
  ok(res, rows);
});

module.exports = {
  lookups, getSettings, updateSettings, setMemberRole, dashboard, kpiDrilldown, alertFeed, calendar, listPortfolio, getPortfolioRecord,
  createPortfolioRecord, updatePortfolioRecord, setLogo, changeStatus, deletePortfolioRecord, importPortfolio, importTemplate, onboardingBoard,
};
