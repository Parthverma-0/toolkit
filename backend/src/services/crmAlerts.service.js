// Agreement conditions, the reconciliation view, and the computed alert feed (in-app + email digest).
const {
  Agreement, PortfolioRecord, Review, IncubatorMentor, Scheme, Task, RepoDocument, ProgressReport, Event, EventRegistration, CommLog,
} = require('../models');
const {
  ACTIVE_STARTUP, UNDER_INCUBATION, CEASED_STARTUP, SCHEME_RUNNING, DAY, daysBetween,
} = require('../utils/crm');

const link = (path) => `/incubator/${path}`;

/* ------------------------------ Agreements ------------------------------ */
// signed / valid / expired / terminated are different conditions, never interchangeable
const conditionOf = (a, now = new Date()) => {
  if (a.terminated) return 'terminated';
  if (!a.signedDate) return 'unsigned';
  if (a.endDate && new Date(a.endDate) < now) return 'expired';
  return 'valid';
};

const expiryTier = (days) => (days <= 30 ? 30 : days <= 60 ? 60 : days <= 90 ? 90 : null);

const reconciliation = async (incubator, now = new Date()) => {
  const [agreements, records] = await Promise.all([
    Agreement.find({ incubator: incubator._id }).populate('startup', 'name status registrationNo'),
    PortfolioRecord.find({ incubator: incubator._id }).select('name status registrationNo'),
  ]);
  const item = (a) => ({
    _id: a._id, agreementNo: a.agreementNo, startupId: a.startup?._id, startup: a.startup?.name, startupStatus: a.startup?.status,
    type: a.type, startDate: a.startDate, endDate: a.endDate, signedDate: a.signedDate, condition: conditionOf(a, now),
  });
  const withCondition = agreements.map((a) => ({ a, condition: conditionOf(a, now) }));
  const startupItem = (r) => ({ startupId: r._id, startup: r.name, startupStatus: r.status, registrationNo: r.registrationNo });
  const buckets = [
    { key: 'signed', label: 'Agreement signed', hint: 'Has a signing date, whatever happened afterwards', items: withCondition.filter(({ a }) => a.signedDate).map(({ a }) => item(a)) },
    { key: 'valid', label: 'Agreement currently valid', hint: 'Signed, not expired, not terminated', items: withCondition.filter((x) => x.condition === 'valid').map(({ a }) => item(a)) },
    { key: 'expired', label: 'Agreement expired', hint: 'Signed, end date has passed', items: withCondition.filter((x) => x.condition === 'expired').map(({ a }) => item(a)) },
    { key: 'terminated', label: 'Agreement terminated', hint: 'Formally terminated before or after expiry', items: withCondition.filter((x) => x.condition === 'terminated').map(({ a }) => item(a)) },
    { key: 'unsigned', label: 'Agreement unsigned', hint: 'Prepared but no signing date recorded', items: withCondition.filter((x) => x.condition === 'unsigned').map(({ a }) => item(a)) },
    { key: 'discontinued', label: 'Startup discontinued', hint: 'Business discontinued or agreement terminated', items: records.filter((r) => CEASED_STARTUP.includes(r.status)).map(startupItem) },
    { key: 'operational', label: 'Operational, no longer incubated', hint: 'Graduated or alumni: running but outside incubation', items: records.filter((r) => ['graduated', 'alumni'].includes(r.status)).map(startupItem) },
  ];
  const validStartups = new Set(withCondition.filter((x) => x.condition === 'valid').map(({ a }) => String(a.startup?._id)));
  return {
    totals: {
      historicalAgreements: agreements.length,
      currentStartups: records.filter((r) => UNDER_INCUBATION.includes(r.status) || validStartups.has(String(r._id))).length,
      ceasedStartups: records.filter((r) => CEASED_STARTUP.includes(r.status) || ['graduated', 'alumni', 'dormant'].includes(r.status)).length,
    },
    buckets: buckets.map((b) => ({ ...b, count: b.items.length, items: b.items.slice(0, 300) })),
  };
};

/* -------------------------------- Alerts -------------------------------- */
const currentPeriodKey = (now) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

// Everything that needs attention, newest/most urgent first. Computed on read, so it is always current.
const buildAlerts = async (incubator, now = new Date()) => {
  const id = incubator._id;
  const soon = (days) => new Date(now.getTime() + days * DAY);
  const [agreements, records, reviews, mentors, schemes, tasks, docs, reports, comms, events, registrations] = await Promise.all([
    Agreement.find({ incubator: id, terminated: { $ne: true } }).populate('startup', 'name status'),
    PortfolioRecord.find({ incubator: id }).select('name status milestones checklist createdAt statusHistory'),
    Review.find({ incubator: id, status: 'scheduled', date: { $gte: now, $lte: soon(7) } }).populate('startup', 'name'),
    IncubatorMentor.find({ incubator: id }).select('name assignments'),
    Scheme.find({ incubator: id, status: { $in: SCHEME_RUNNING.concat('active') } }).select('name reportingDeadlines utilisationCertificates status'),
    Task.find({ incubator: id, status: { $in: ['todo', 'in_progress', 'pending'] }, dueDate: { $lte: soon(3) } }).populate('assignee', 'name'),
    RepoDocument.find({ incubator: id, expiryDate: { $lte: soon(60) } }),
    ProgressReport.find({ incubator: id, periodKey: currentPeriodKey(now) }).select('startup status'),
    CommLog.find({ incubator: id, followUpRequired: true, followUpDone: false, nextFollowUp: { $lte: soon(3) } }).populate('startup', 'name'),
    Event.find({ incubator: id, startsAt: { $gte: now, $lte: soon(7) }, status: 'published' }).select('title startsAt'),
    EventRegistration.find({ createdAt: { $gte: new Date(now - 7 * DAY) } }).populate('event', 'title incubator'),
  ]);

  const alerts = [];
  const push = (a) => alerts.push({ severity: 'info', ...a });

  agreements.forEach((a) => {
    const name = a.startup?.name || 'A startup';
    if (!a.signedDate) {
      const waiting = daysBetween(now, a.createdAt);
      if (waiting >= 7) push({ id: `ag-uns-${a._id}`, type: 'agreement', severity: 'warning', title: `${name}: agreement not signed`, detail: `Waiting for ${waiting} days`, date: a.createdAt, link: link('agreements') });
      return;
    }
    if (!a.endDate) return;
    const days = daysBetween(a.endDate, now);
    if (days < 0) {
      if (a.startup && ACTIVE_STARTUP.includes(a.startup.status)) push({ id: `ag-exp-${a._id}`, type: 'agreement', severity: 'critical', title: `${name}: agreement expired`, detail: `Expired ${-days} days ago`, date: a.endDate, link: link('agreements') });
    } else if (expiryTier(days)) {
      push({ id: `ag-${expiryTier(days)}-${a._id}`, type: 'agreement', severity: days <= 30 ? 'critical' : 'warning', title: `${name}: agreement expires in ${days} days`, detail: `${expiryTier(days)}-day notice`, date: a.endDate, link: link('agreements') });
    }
  });

  // Active startups with no report for the current month
  const reported = new Set(reports.filter((r) => r.status !== 'draft').map((r) => String(r.startup)));
  records.filter((r) => ['incubated', 'accelerated'].includes(r.status) && !reported.has(String(r._id))).forEach((r) => {
    push({ id: `rep-${r._id}`, type: 'report', title: `${r.name}: progress report pending`, detail: `Nothing submitted for ${currentPeriodKey(now)}`, date: now, link: link(`startups/${r._id}`) });
  });

  reviews.forEach((r) => push({ id: `rev-${r._id}`, type: 'review', title: `Review: ${r.startup?.name || 'startup'}`, detail: `${r.type.replace(/_/g, ' ')} review`, date: r.date, link: link('reviews') }));

  mentors.forEach((m) => m.assignments.forEach((a) => a.sessions.forEach((s) => {
    if (s.status === 'scheduled' && s.date && new Date(s.date) >= now && new Date(s.date) <= soon(3)) {
      push({ id: `ms-${s._id}`, type: 'mentor_session', title: `Mentor session with ${m.name}`, detail: 'Reminder', date: s.date, link: link('mentoring-sessions') });
    }
  })));

  schemes.forEach((s) => {
    s.reportingDeadlines.forEach((d) => {
      if (d.status === 'pending' && d.dueDate && new Date(d.dueDate) <= soon(30)) {
        const days = daysBetween(d.dueDate, now);
        push({ id: `sd-${d._id}`, type: 'scheme_deadline', severity: days < 0 ? 'critical' : days <= 7 ? 'warning' : 'info', title: `${s.name}: ${d.title || 'reporting deadline'}`, detail: days < 0 ? `${-days} days overdue` : `Due in ${days} days`, date: d.dueDate, link: link(`schemes/${s._id}`) });
      }
    });
    s.utilisationCertificates.filter((u) => u.status === 'pending').forEach((u) => push({ id: `uc-${u._id}`, type: 'scheme_deadline', severity: 'warning', title: `${s.name}: utilisation certificate pending`, detail: u.financialYear || u.title, date: now, link: link(`schemes/${s._id}`) }));
  });

  tasks.forEach((t) => {
    const days = daysBetween(t.dueDate, now);
    push({ id: `tk-${t._id}`, type: 'task', severity: days < 0 ? 'critical' : 'warning', title: t.kind === 'approval' ? `Approval pending: ${t.title}` : `Task due: ${t.title}`, detail: `${days < 0 ? `${-days} days overdue` : `Due in ${days} days`}${t.assignee ? ` · ${t.assignee.name}` : ''}`, date: t.dueDate, link: link(t.kind === 'approval' ? 'approvals' : 'tasks') });
  });

  docs.forEach((d) => {
    const days = daysBetween(d.expiryDate, now);
    push({ id: `doc-${d._id}`, type: 'document', severity: days < 0 ? 'critical' : 'warning', title: `${d.title}: ${days < 0 ? 'expired' : `expires in ${days} days`}`, detail: d.docType?.replace(/_/g, ' '), date: d.expiryDate, link: link('compliance') });
  });

  // Onboarding that has stalled with required documents still missing
  records.filter((r) => ['selected', 'agreement_pending'].includes(r.status)).forEach((r) => {
    const missing = (r.checklist || []).filter((c) => c.required && !['received', 'verified', 'not_applicable'].includes(c.status)).length;
    if (missing) push({ id: `onb-${r._id}`, type: 'onboarding', title: `${r.name}: onboarding incomplete`, detail: `${missing} required document(s) outstanding`, date: r.statusHistory?.at(-1)?.at || r.createdAt, link: link('onboarding') });
  });

  comms.forEach((c) => push({ id: `fu-${c._id}`, type: 'follow_up', severity: new Date(c.nextFollowUp) < now ? 'warning' : 'info', title: `Follow up: ${c.startup?.name || 'startup'}`, detail: c.subject, date: c.nextFollowUp, link: link(`startups/${c.startup?._id}`) }));

  events.forEach((e) => push({ id: `ev-${e._id}`, type: 'event', title: `Event: ${e.title}`, detail: 'Starts within a week', date: e.startsAt, link: link('events') }));
  const own = registrations.filter((r) => r.event && String(r.event.incubator) === String(id));
  if (own.length) push({ id: 'regs', type: 'event_registration', title: `${own.length} new event registration${own.length === 1 ? '' : 's'}`, detail: 'In the last 7 days', date: own[0].createdAt, link: link('events') });

  const rank = { critical: 0, warning: 1, info: 2 };
  return alerts.sort((a, b) => rank[a.severity] - rank[b.severity] || new Date(a.date) - new Date(b.date));
};

module.exports = { conditionOf, reconciliation, buildAlerts, expiryTier };
