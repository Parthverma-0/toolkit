const crypto = require('crypto');
const {
  Scheme, PortfolioRecord, Agreement, ProgressReport, Review, IncubatorMentor, Partner, Space, SeatAllocation, Booking, Asset, Task,
  CommLog, RepoDocument, StartupFunding, ReportTemplate, Event, MentorProfile, User,
} = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { pick } = require('../utils/object');
const { fyOf } = require('../utils/financialYear');
const C = require('../utils/crm');
const { makeCrud } = require('../services/crud.factory');
const { toPublicUrl, removeFile } = require('../services/storage.service');
const portfolio = require('../services/portfolio.service');
const health = require('../services/health.service');
const alerts = require('../services/crmAlerts.service');

const ok = (res, data, extra = {}) => res.json({ success: true, data, ...extra });
const isHead = (req) => req.user.incubatorRole === 'head';
const isManager = (req) => ['head', 'manager'].includes(req.user.incubatorRole);
const nextCode = async (Model, incubator, prefix) => `${prefix}-${String((await Model.countDocuments({ incubator: incubator._id })) + 1).padStart(3, '0')}`;
const scopeById = (req, Model, id) => Model.findOne({ _id: id, incubator: req.incubator._id });

/* ------------------------------- Schemes ------------------------------- */
const SCHEME_FIELDS = [
  'name', 'abbreviation', 'fundingAuthority', 'ministry', 'implementingAgency', 'category', 'guidelines', 'guidelinesUrl', 'sectorFocus',
  'durationMonths', 'applicationOpens', 'applicationCloses', 'maxGrantAmount', 'sanctionedAmount', 'matchingContribution', 'startupsToSupport',
  'reportingFrequency', 'coordinator', 'objectives', 'startDate', 'endDate', 'approvedBudget', 'tranches', 'expenditures', 'milestones',
  'activities', 'deliverables', 'reportingDeadlines', 'utilisationCertificates', 'outcomes', 'beneficiaries', 'application',
];
const archived = (s) => C.SCHEME_ARCHIVE.includes(s.status);

const withFy = (rows = []) => rows.map((r) => ({ ...(r.toObject?.() ?? r), financialYear: r.financialYear || (r.date ? fyOf(r.date) : undefined) }));

const schemeCrud = makeCrud(Scheme, {
  fields: SCHEME_FIELDS,
  filters: ['status', 'category', 'coordinator'],
  search: ['name', 'abbreviation', 'fundingAuthority', 'ministry'],
  populate: [{ path: 'coordinator', select: 'name' }, { path: 'application.owner', select: 'name' }, { path: 'beneficiaries.startup', select: 'name registrationNo status' }],
  sort: { updatedAt: -1 },
  scope: (req) => {
    // ?view=active | pipeline | archive
    const view = { active: C.SCHEME_RUNNING, pipeline: C.SCHEME_PIPELINE, archive: C.SCHEME_ARCHIVE }[req.query.view];
    return view ? { status: { $in: view } } : {};
  },
  canEdit: (req, doc) => {
    if (archived(doc) && !isHead(req)) throw ApiError.conflict('This scheme is closed and read-only. Ask the incubator head to make changes.');
  },
  canDelete: (req, doc) => {
    if (!['identified', 'under_consideration', 'withdrawn'].includes(doc.status) || doc.tranches.length || doc.expenditures.length || doc.beneficiaries.length) {
      throw ApiError.conflict('A scheme with history is never deleted. Close or withdraw it instead.');
    }
  },
  beforeSave: async (req, doc, data, creating) => {
    if (creating) {
      const status = C.SCHEME_STATUSES.includes(req.body.status) ? req.body.status : 'identified';
      doc.status = status;
      doc.statusHistory.push({ status, by: req.user._id, note: 'Scheme added' });
    }
    if (data.tranches) doc.tranches = withFy(doc.tranches);
    if (data.expenditures) doc.expenditures = withFy(doc.expenditures);
    if (data.beneficiaries) {
      const ids = data.beneficiaries.map((b) => b.startup).filter(Boolean);
      const found = await PortfolioRecord.countDocuments({ _id: { $in: ids }, incubator: req.incubator._id });
      if (found !== new Set(ids.map(String)).size) throw ApiError.badRequest('A beneficiary startup was not found in your incubator');
    }
  },
});

// POST /schemes/:id/status { status, note }  - the full history is kept
const schemeStatus = asyncHandler(async (req, res) => {
  const scheme = await schemeCrud.find(req);
  const { status, note } = req.body;
  if (!C.SCHEME_STATUSES.includes(status)) throw ApiError.badRequest(`status must be one of: ${C.SCHEME_STATUSES.join(', ')}`);
  if (archived(scheme) && !isHead(req)) throw ApiError.conflict('This scheme is closed. Only the incubator head can reopen it.');
  if (scheme.status !== status) {
    scheme.statusHistory.push({ status, by: req.user._id, note: String(note || '').trim() || undefined });
    scheme.status = status;
    scheme.closedAt = C.SCHEME_ARCHIVE.includes(status) ? new Date() : undefined;
    if (status === 'application_submitted' && !scheme.application.applicationDate) scheme.set('application.applicationDate', new Date());
    await scheme.save();
  }
  ok(res, await Scheme.findById(scheme._id).populate('coordinator', 'name').populate('beneficiaries.startup', 'name registrationNo status'));
});

// GET /schemes/:id/workspace  - scheme + its documents + startup funding + finance totals
const schemeWorkspace = asyncHandler(async (req, res) => {
  const scheme = await Scheme.findOne({ _id: req.params.id, incubator: req.incubator._id })
    .populate('coordinator', 'name').populate('application.owner', 'name').populate('beneficiaries.startup', 'name registrationNo status')
    .populate('statusHistory.by', 'name');
  if (!scheme) throw ApiError.notFound('Scheme not found');
  const [documents, fundings, reviews] = await Promise.all([
    RepoDocument.find({ incubator: req.incubator._id, scheme: scheme._id }).select('-downloads').sort('-createdAt'),
    StartupFunding.find({ incubator: req.incubator._id, scheme: scheme._id }).populate('startup', 'name'),
    Review.countDocuments({ incubator: req.incubator._id, scheme: scheme._id }),
  ]);
  const disbursed = C.sum(fundings, (f) => C.sum(f.tranches, (t) => t.amount));
  ok(res, {
    scheme, documents, fundings, reviewCount: reviews, archived: archived(scheme),
    finance: {
      sanctioned: scheme.sanctionedAmount, budget: scheme.approvedBudget, received: scheme.fundsReceived, utilised: scheme.fundsUtilised,
      remaining: scheme.fundsRemaining, disbursedToStartups: disbursed,
    },
  });
});

// POST /schemes/:id/tranches | /expenditures { amount, date, ... }  (quick add from the finance pages)
const addScheme = (key, allowed) => asyncHandler(async (req, res) => {
  const scheme = await schemeCrud.find(req);
  if (archived(scheme) && !isHead(req)) throw ApiError.conflict('This scheme is closed and read-only.');
  const entry = pick(req.body, allowed);
  if (!(Number(entry.amount) > 0)) throw ApiError.badRequest('Enter an amount');
  if (!entry.date) throw ApiError.badRequest('Enter the date');
  entry.financialYear = fyOf(entry.date);
  scheme[key].push(entry);
  await scheme.save();
  res.status(201).json({ success: true, data: scheme });
});

/* ----------------------------- Agreements ----------------------------- */
const monthsBetween = (a, b) => Math.max(0, Math.round((new Date(b) - new Date(a)) / (30.44 * C.DAY)));
const agreementCrud = makeCrud(Agreement, {
  fields: ['startup', 'type', 'scheme', 'startDate', 'endDate', 'signedDate', 'incubatorSignatory', 'startupSignatory', 'value', 'documentUrl', 'amendments', 'renewalStatus', 'terminated', 'terminatedOn', 'terminationReason'],
  refs: { startup: 'PortfolioRecord', scheme: 'Scheme' },
  filters: ['startup', 'type', 'scheme', 'renewalStatus'],
  populate: [{ path: 'startup', select: 'name registrationNo status' }, { path: 'scheme', select: 'name' }],
  sort: { endDate: 1 },
  dateField: 'endDate',
  scope: (req) => {
    const now = new Date();
    switch (req.query.condition) {
      case 'terminated': return { terminated: true };
      case 'unsigned': return { terminated: { $ne: true }, signedDate: null };
      case 'expired': return { terminated: { $ne: true }, signedDate: { $ne: null }, endDate: { $lt: now } };
      case 'valid': return { terminated: { $ne: true }, signedDate: { $ne: null }, $or: [{ endDate: null }, { endDate: { $gte: now } }] };
      default: return {};
    }
  },
  beforeSave: async (req, doc, data, creating) => {
    if (creating) doc.agreementNo = await nextCode(Agreement, req.incubator, 'AGR');
    if (doc.startDate && doc.endDate) {
      if (new Date(doc.endDate) < new Date(doc.startDate)) throw ApiError.badRequest('The end date is before the start date');
      doc.durationMonths = monthsBetween(doc.startDate, doc.endDate);
    }
    if (doc.terminated && !doc.terminatedOn) doc.terminatedOn = new Date();
  },
  // The agreement moves the startup through onboarding and, when terminated, ends its association
  afterSave: async (req, doc) => {
    const record = await PortfolioRecord.findOne({ _id: doc.startup, incubator: req.incubator._id });
    if (!record) return;
    if (!record.onboarding.steps.get('agreementGenerated')) record.onboarding.steps.set('agreementGenerated', new Date());
    if (doc.signedDate && !record.onboarding.steps.get('agreementSigned')) record.onboarding.steps.set('agreementSigned', doc.signedDate);
    if (doc.signedDate && record.status === 'agreement_pending') portfolio.applyStatus(record, 'incubated', { by: req.user._id, reason: 'Agreement signed' });
    if (!doc.signedDate && ['selected'].includes(record.status)) portfolio.applyStatus(record, 'agreement_pending', { by: req.user._id, reason: 'Agreement prepared' });
    if (doc.terminated && C.ACTIVE_STARTUP.includes(record.status)) portfolio.applyStatus(record, 'agreement_terminated', { by: req.user._id, reason: doc.terminationReason || 'Agreement terminated' });
    await portfolio.ensureRegistration(req.incubator, record);
    await record.save();
  },
});
const agreementReconciliation = asyncHandler(async (req, res) => ok(res, await alerts.reconciliation(req.incubator)));

/* ---------------------------- Progress reports ---------------------------- */
const METRIC_GROUPS = ['business', 'financial', 'employment', 'product', 'market'];
const periodKeyOf = ({ periodType, year, month, quarter }) => (periodType === 'quarterly' ? `${year}-Q${quarter}` : `${year}-${String(month).padStart(2, '0')}`);
const progressInput = (body) => {
  const periodType = C.PROGRESS_PERIODS.includes(body.periodType) ? body.periodType : 'monthly';
  const year = Number(body.year);
  const month = Number(body.month);
  const quarter = Number(body.quarter);
  if (!(year >= 2000 && year <= 2100)) throw ApiError.badRequest('Choose the year');
  if (periodType === 'monthly' && !(month >= 1 && month <= 12)) throw ApiError.badRequest('Choose the month');
  if (periodType === 'quarterly' && !(quarter >= 1 && quarter <= 4)) throw ApiError.badRequest('Choose the quarter');
  const base = periodType === 'monthly' ? { periodType, year, month } : { periodType, year, quarter };
  return { ...base, periodKey: periodKeyOf(base), ...pick(body, METRIC_GROUPS) };
};

const progressCrud = makeCrud(ProgressReport, {
  fields: [...METRIC_GROUPS],
  refs: {},
  filters: ['startup', 'status', 'periodKey', 'periodType'],
  populate: [{ path: 'startup', select: 'name registrationNo status' }],
  sort: { year: -1, month: -1, quarter: -1 },
});

// POST /progress  (the incubator enters a report on behalf of a startup; it is approved straight away)
const createProgressForStartup = asyncHandler(async (req, res) => {
  const record = await scopeById(req, PortfolioRecord, req.body.startup);
  if (!record) throw ApiError.badRequest('Choose a startup from your portfolio');
  const input = progressInput(req.body);
  const doc = (await ProgressReport.findOne({ incubator: req.incubator._id, startup: record._id, periodKey: input.periodKey }))
    || new ProgressReport({ incubator: req.incubator._id, startup: record._id });
  doc.set(input);
  doc.status = 'approved';
  doc.submittedAt ||= new Date();
  doc.reviewedBy = req.user._id;
  doc.reviewedAt = new Date();
  await doc.save();
  res.status(201).json({ success: true, data: doc });
});

// POST /progress/:id/review { action: 'approve' | 'request_correction', note }
const reviewProgress = asyncHandler(async (req, res) => {
  const doc = await progressCrud.find(req);
  const { action, note } = req.body;
  if (!['approve', 'request_correction'].includes(action)) throw ApiError.badRequest('action must be approve or request_correction');
  if (doc.status === 'draft') throw ApiError.conflict('The startup has not submitted this report yet');
  if (action === 'request_correction' && !String(note || '').trim()) throw ApiError.badRequest('Tell the startup what to correct');
  doc.status = action === 'approve' ? 'approved' : 'correction_requested';
  doc.correctionNote = action === 'approve' ? undefined : String(note).trim();
  doc.reviewedBy = req.user._id;
  doc.reviewedAt = new Date();
  await doc.save();
  ok(res, doc);
});

const addObservation = asyncHandler(async (req, res) => {
  const doc = await progressCrud.find(req);
  if (!String(req.body.text || '').trim()) throw ApiError.badRequest('Write the observation');
  doc.internalObservations.push({ text: String(req.body.text).trim(), by: req.user._id });
  await doc.save();
  ok(res, doc);
});

// GET /progress/overview  - one row per startup under incubation: latest report, health, risks
const progressOverview = asyncHandler(async (req, res) => {
  const records = await PortfolioRecord.find({ incubator: req.incubator._id, status: { $in: ['selected', 'agreement_pending', 'incubated', 'accelerated', 'dormant'] } }).select('name registrationNo status logo milestones createdAt onboardedOn');
  const insights = await health.loadInsights(req.incubator, records);
  const now = new Date();
  const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rows = records.map((r) => {
    const ins = insights.get(String(r._id));
    const mine = ins.reports.filter((x) => x.status !== 'draft').sort((a, b) => health.periodOrder(b) - health.periodOrder(a));
    const current = ins.reports.find((x) => x.periodKey === key);
    return {
      _id: r._id, name: r.name, registrationNo: r.registrationNo, status: r.status, logo: r.logo,
      lastReport: mine[0] ? { _id: mine[0]._id, periodKey: mine[0].periodKey, status: mine[0].status } : null,
      currentPeriod: key, currentStatus: current?.status || 'not_submitted',
      pendingReview: ins.reports.filter((x) => x.status === 'submitted').length,
      health: ins.health, risks: ins.risks,
    };
  });
  ok(res, rows, { weights: health.weightsOf(req.incubator) });
});

// GET /progress/history/:startupId  - every period, for the growth charts
const progressHistory = asyncHandler(async (req, res) => {
  const record = await scopeById(req, PortfolioRecord, req.params.startupId);
  if (!record) throw ApiError.notFound('Startup not found');
  const list = await ProgressReport.find({ incubator: req.incubator._id, startup: record._id }).populate('internalObservations.by', 'name');
  ok(res, list.sort((a, b) => health.periodOrder(a) - health.periodOrder(b)));
});

/* ------------------------------ Reviews ------------------------------ */
const reviewCrud = makeCrud(Review, {
  fields: ['startup', 'scheme', 'type', 'date', 'venue', 'meetingLink', 'panel', 'manager', 'agenda', 'status', 'startupAttended', 'assessment', 'scores', 'mom'],
  refs: { startup: 'PortfolioRecord', scheme: 'Scheme' },
  filters: ['startup', 'status', 'type', 'scheme', 'manager'],
  populate: [{ path: 'startup', select: 'name registrationNo status' }, { path: 'scheme', select: 'name' }, { path: 'manager', select: 'name' }],
  sort: { date: -1 },
  dateField: 'date',
  beforeSave: async (req, doc, data, creating) => {
    if (creating) doc.reviewNo = await nextCode(Review, req.incubator, 'REV');
    doc.markModified('scores');
  },
  afterSave: async (req, doc) => {
    await PortfolioRecord.updateOne({ _id: doc.startup, incubator: req.incubator._id }, { lastActivityAt: new Date() });
  },
});

/* ------------------------------ Mentors ------------------------------ */
const mentorCrud = makeCrud(IncubatorMentor, {
  fields: ['mentor', 'name', 'photo', 'designation', 'organisation', 'experience', 'education', 'industryExperience', 'linkedin', 'email', 'phone',
    'location', 'bio', 'expertise', 'industries', 'categories', 'mentoringExperience', 'engagementType', 'availability', 'status'],
  filters: ['status', 'engagementType'],
  search: ['name', 'organisation', 'designation', 'email'],
  populate: [{ path: 'assignments.startup', select: 'name registrationNo' }],
  sort: { name: 1 },
  scope: (req) => (req.query.category ? { categories: req.query.category } : {}),
  beforeSave: async (req, doc, data, creating) => {
    if (creating) doc.mentorId = await nextCode(IncubatorMentor, req.incubator, 'MEN');
  },
});

const sessionMath = (m) => m.assignments.flatMap((a) => a.sessions.map((s) => ({ m, a, s })));

const mentorStats = asyncHandler(async (req, res) => {
  const mentors = await IncubatorMentor.find({ incubator: req.incubator._id }).populate('assignments.startup', 'name');
  const all = mentors.flatMap(sessionMath);
  const done = all.filter(({ s }) => s.status === 'completed');
  const rated = done.filter(({ s }) => s.rating);
  const domain = new Map();
  mentors.forEach((m) => m.categories.forEach((c) => domain.set(c, (domain.get(c) || 0) + 1)));
  ok(res, {
    activeMentors: mentors.filter((m) => m.status === 'active').length,
    totalMentors: mentors.length,
    sessions: done.length,
    startupsMentored: new Set(mentors.flatMap((m) => m.assignments.map((a) => String(a.startup?._id || a.startup)))).size,
    hours: Math.round((C.sum(done, ({ s }) => s.durationMinutes) / 60) * 10) / 10,
    mostActive: mentors.map((m) => ({ id: m._id, name: m.name, value: done.filter(({ m: x }) => x._id.equals(m._id)).length })).filter((x) => x.value).sort((a, b) => b.value - a.value).slice(0, 8),
    byDomain: [...domain.entries()].map(([id, value]) => ({ id, value })).sort((a, b) => b.value - a.value),
    availability: mentors.filter((m) => m.status === 'active').map((m) => ({ id: m._id, name: m.name, availability: m.availability })),
    satisfaction: rated.length ? Math.round((C.sum(rated, ({ s }) => s.rating) / rated.length) * 10) / 10 : null,
    ratings: rated.length,
  });
});

// GET /mentors/sessions?status=&startup=&mentor=
const mentorSessions = asyncHandler(async (req, res) => {
  const filter = { incubator: req.incubator._id, ...(req.query.mentor && { _id: req.query.mentor }) };
  const mentors = await IncubatorMentor.find(filter).populate('assignments.startup', 'name registrationNo');
  let rows = mentors.flatMap(({ assignments, _id, name }) => assignments.flatMap((a) => a.sessions.map((s) => ({
    ...s.toObject(), mentorId: _id, mentor: name, assignmentId: a._id, startupId: a.startup?._id, startup: a.startup?.name, objectives: a.objectives,
  }))));
  if (req.query.status) rows = rows.filter((r) => r.status === req.query.status);
  if (req.query.startup) rows = rows.filter((r) => String(r.startupId) === req.query.startup);
  ok(res, rows.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)));
});

const findAssignment = async (req) => {
  const mentor = await mentorCrud.find(req);
  const assignment = req.params.aid ? mentor.assignments.id(req.params.aid) : null;
  if (req.params.aid && !assignment) throw ApiError.notFound('Assignment not found');
  return { mentor, assignment };
};
const sessionFields = ['date', 'durationMinutes', 'mode', 'status', 'recommendations', 'actionPoints', 'followUpStatus', 'mentorFeedback', 'startupFeedback', 'rating'];

const addAssignment = asyncHandler(async (req, res) => {
  const { mentor } = await findAssignment(req);
  const startup = await scopeById(req, PortfolioRecord, req.body.startup);
  if (!startup) throw ApiError.badRequest('Choose a startup from your portfolio');
  mentor.assignments.push({ startup: startup._id, objectives: req.body.objectives, assignedOn: req.body.assignedOn || new Date() });
  await mentor.save();
  res.status(201).json({ success: true, data: await mentorCrud.find(req) });
});
const updateAssignment = asyncHandler(async (req, res) => {
  const { mentor, assignment } = await findAssignment(req);
  assignment.set(pick(req.body, ['objectives', 'status', 'assignedOn']));
  await mentor.save();
  ok(res, mentor);
});
const removeAssignment = asyncHandler(async (req, res) => {
  const { mentor, assignment } = await findAssignment(req);
  if (assignment.sessions.length) throw ApiError.conflict('This assignment has sessions on record. Mark it ended instead of removing it.');
  assignment.deleteOne();
  await mentor.save();
  ok(res, mentor);
});
const addSession = asyncHandler(async (req, res) => {
  const { mentor, assignment } = await findAssignment(req);
  assignment.sessions.push(pick(req.body, sessionFields));
  await mentor.save();
  res.status(201).json({ success: true, data: mentor });
});
const updateSession = asyncHandler(async (req, res) => {
  const { mentor, assignment } = await findAssignment(req);
  const session = assignment.sessions.id(req.params.sid);
  if (!session) throw ApiError.notFound('Session not found');
  session.set(pick(req.body, sessionFields));
  await mentor.save();
  ok(res, mentor);
});
const removeSession = asyncHandler(async (req, res) => {
  const { mentor, assignment } = await findAssignment(req);
  assignment.sessions.id(req.params.sid)?.deleteOne();
  await mentor.save();
  ok(res, mentor);
});

// Mentors who signed up on the platform can be added to the network in one click
const platformMentors = asyncHandler(async (req, res) => {
  const taken = new Set((await IncubatorMentor.find({ incubator: req.incubator._id, mentor: { $ne: null } }).select('mentor')).map((m) => String(m.mentor)));
  const profiles = await MentorProfile.find({ isVerified: { $ne: false } }).populate('user', 'name email').limit(200);
  ok(res, profiles.filter((p) => p.user && !taken.has(String(p.user._id))).map((p) => ({
    userId: p.user._id, name: p.user.name, email: p.user.email, designation: p.designation, organisation: p.organization, bio: p.bio,
    yearsOfExperience: p.yearsOfExperience, linkedin: p.linkedin, photo: p.photo,
  })));
});
const addPlatformMentor = asyncHandler(async (req, res) => {
  const user = await User.findOne({ _id: req.body.userId, role: 'mentor' });
  const profile = user && await MentorProfile.findOne({ user: user._id });
  if (!profile) throw ApiError.notFound('Mentor not found');
  if (await IncubatorMentor.exists({ incubator: req.incubator._id, mentor: user._id })) throw ApiError.conflict('This mentor is already in your network');
  const doc = await IncubatorMentor.create({
    incubator: req.incubator._id, mentor: user._id, mentorId: await nextCode(IncubatorMentor, req.incubator, 'MEN'), name: user.name, email: user.email,
    photo: profile.photo, designation: profile.designation, organisation: profile.organization, bio: profile.bio, linkedin: profile.linkedin,
    experience: profile.yearsOfExperience ? `${profile.yearsOfExperience} years` : undefined,
  });
  res.status(201).json({ success: true, data: doc });
});

/* ------------------------------ Partners ------------------------------ */
const partnerCrud = makeCrud(Partner, {
  fields: ['name', 'category', 'contactPerson', 'designation', 'email', 'phone', 'website', 'location', 'areasOfInterest', 'schemes', 'mouStatus',
    'partnershipStart', 'partnershipExpiry', 'activities', 'startupsReferred', 'supportProvided', 'outcomes', 'interactions'],
  refs: { schemes: 'Scheme' },
  filters: ['category', 'mouStatus'],
  search: ['name', 'contactPerson', 'location'],
  populate: [{ path: 'schemes', select: 'name' }],
  sort: { name: 1 },
  scope: (req) => (C.PARTNER_GROUPS[req.query.group] ? { category: { $in: C.PARTNER_GROUPS[req.query.group] } } : {}),
});

/* ---------------------------- Infrastructure ---------------------------- */
const spaceCrud = makeCrud(Space, {
  fields: ['name', 'kind', 'floor', 'location', 'capacity', 'seats', 'monthlyRental', 'maintenanceCharges', 'electricityCharges', 'bookingRules', 'status'],
  filters: ['kind', 'status'],
  search: ['name', 'location', 'spaceId'],
  sort: { name: 1 },
  scope: (req) => {
    const group = { seats: C.SEAT_KINDS, rooms: C.ROOM_KINDS, labs: C.LAB_KINDS }[req.query.group];
    return group ? { kind: { $in: group } } : {};
  },
  beforeSave: async (req, doc, data, creating) => {
    if (creating) doc.spaceId = await nextCode(Space, req.incubator, 'SP');
  },
  listExtra: async (req) => {
    const rows = await SeatAllocation.aggregate([{ $match: { incubator: req.incubator._id, status: 'active' } }, { $group: { _id: '$space', occupied: { $sum: '$seats' } } }]);
    return Object.fromEntries(rows.map((r) => [String(r._id), r.occupied]));
  },
  canDelete: async (req, doc) => {
    if (await SeatAllocation.exists({ space: doc._id }) || await Booking.exists({ space: doc._id })) throw ApiError.conflict('This space has allocations or bookings on record. Mark it inactive instead.');
  },
});

const allocationCrud = makeCrud(SeatAllocation, {
  fields: ['space', 'startup', 'seats', 'allocatedOn', 'durationMonths', 'monthlyCharges', 'securityDeposit', 'paymentStatus', 'agreement', 'status'],
  refs: { space: 'Space', startup: 'PortfolioRecord', agreement: 'Agreement' },
  filters: ['space', 'startup', 'status', 'paymentStatus'],
  populate: [{ path: 'space', select: 'name kind floor seats' }, { path: 'startup', select: 'name registrationNo' }],
  sort: { allocatedOn: -1 },
  beforeSave: async (req, doc) => {
    if (doc.allocatedOn && doc.durationMonths) {
      const end = new Date(doc.allocatedOn);
      end.setMonth(end.getMonth() + Number(doc.durationMonths));
      doc.endsOn = end;
    }
    if (doc.status === 'active') {
      const space = await Space.findOne({ _id: doc.space, incubator: req.incubator._id });
      if (!space) throw ApiError.badRequest('Choose a space');
      const used = await SeatAllocation.aggregate([
        { $match: { incubator: req.incubator._id, space: space._id, status: 'active', _id: { $ne: doc._id } } }, { $group: { _id: null, n: { $sum: '$seats' } } },
      ]);
      const free = (space.seats || 0) - (used[0]?.n || 0);
      if (doc.seats > free) throw ApiError.conflict(`${space.name} has only ${Math.max(free, 0)} free seat(s)`);
    }
  },
});

const assetCrud = makeCrud(Asset, {
  fields: ['name', 'category', 'manufacturer', 'purchaseDate', 'purchaseValue', 'warrantyUntil', 'location', 'space', 'available', 'assignedTo', 'maintenanceHistory', 'utilisationLog'],
  refs: { space: 'Space' },
  filters: ['category', 'available', 'space'],
  search: ['name', 'assetId', 'manufacturer', 'location'],
  populate: [{ path: 'space', select: 'name' }],
  sort: { name: 1 },
  beforeSave: async (req, doc, data, creating) => {
    if (creating) doc.assetId = await nextCode(Asset, req.incubator, 'AST');
  },
});

/* Bookings: conflict prevention and recurring series */
const overlaps = (incubator, space, start, end, ignoreGroup) => Booking.find({
  incubator, space, status: { $in: ['pending', 'approved'] }, start: { $lt: end }, end: { $gt: start }, ...(ignoreGroup && { groupId: { $ne: ignoreGroup } }),
});

const listBookings = asyncHandler(async (req, res) => {
  const filter = { incubator: req.incubator._id };
  ['space', 'status', 'startup'].forEach((k) => { if (req.query[k]) filter[k] = req.query[k]; });
  if (req.query.from || req.query.to) filter.start = { ...(req.query.from && { $gte: new Date(req.query.from) }), ...(req.query.to && { $lte: new Date(req.query.to) }) };
  const rows = await Booking.find(filter).populate('space', 'name kind').populate('startup', 'name').populate('bookedBy', 'name').sort('start').limit(500);
  ok(res, rows);
});

const createBooking = asyncHandler(async (req, res) => {
  const { space: spaceId, title, attendees } = req.body;
  const space = await scopeById(req, Space, spaceId);
  if (!space || ![...C.ROOM_KINDS, ...C.LAB_KINDS].includes(space.kind)) throw ApiError.badRequest('Choose a room or lab');
  if (space.status !== 'active') throw ApiError.conflict(`${space.name} is not available for booking`);
  const start = new Date(req.body.start);
  const end = new Date(req.body.end);
  if (!title || Number.isNaN(+start) || Number.isNaN(+end) || end <= start) throw ApiError.badRequest('Enter a title and a valid start and end time');
  if (req.body.startup && !(await scopeById(req, PortfolioRecord, req.body.startup))) throw ApiError.badRequest('Startup not found in your incubator');

  const repeat = req.body.repeat === 'daily' || req.body.repeat === 'weekly' ? req.body.repeat : 'none';
  const until = repeat === 'none' ? null : new Date(req.body.until);
  if (repeat !== 'none' && (Number.isNaN(+until) || until < start)) throw ApiError.badRequest('Choose when the recurring booking ends');
  const slots = [];
  for (let s = new Date(start), e = new Date(end); slots.length < 60 && (repeat === 'none' ? slots.length === 0 : s <= new Date(until.getTime() + C.DAY)); ) {
    slots.push({ start: new Date(s), end: new Date(e) });
    if (repeat === 'none') break;
    const step = repeat === 'daily' ? 1 : 7;
    s.setDate(s.getDate() + step);
    e.setDate(e.getDate() + step);
  }

  const clashes = [];
  for (const slot of slots) {
    // eslint-disable-next-line no-await-in-loop
    const hit = await overlaps(req.incubator._id, space._id, slot.start, slot.end);
    if (hit.length) clashes.push(`${slot.start.toISOString().slice(0, 16).replace('T', ' ')} (${hit[0].title})`);
  }
  if (clashes.length) throw ApiError.conflict(`${space.name} is already booked: ${clashes.slice(0, 5).join(', ')}${clashes.length > 5 ? ` and ${clashes.length - 5} more` : ''}`);

  const groupId = slots.length > 1 ? crypto.randomBytes(6).toString('hex') : undefined;
  const status = isManager(req) ? 'approved' : 'pending'; // managers book directly, others request approval
  const created = await Booking.insertMany(slots.map((slot) => ({
    incubator: req.incubator._id, space: space._id, startup: req.body.startup || undefined, bookedBy: req.user._id, title: String(title).trim(), attendees, ...slot, status, groupId,
    ...(status === 'approved' && { decisionBy: req.user._id }),
  })));
  res.status(201).json({ success: true, data: created, message: status === 'approved' ? 'Booked' : 'Booking request sent for approval' });
});

// POST /bookings/:id/decision { decision: approved|rejected|cancelled, note, series }
const decideBooking = asyncHandler(async (req, res) => {
  const booking = await scopeById(req, Booking, req.params.id);
  if (!booking) throw ApiError.notFound('Booking not found');
  const { decision, note, series } = req.body;
  if (!['approved', 'rejected', 'cancelled'].includes(decision)) throw ApiError.badRequest('decision must be approved, rejected or cancelled');
  if (decision !== 'cancelled' && !isManager(req)) throw ApiError.forbidden('Only a manager can approve or reject bookings');
  if (decision === 'approved') {
    const hit = (await overlaps(req.incubator._id, booking.space, booking.start, booking.end)).filter((b) => !b._id.equals(booking._id) && b.status === 'approved');
    if (hit.length) throw ApiError.conflict(`Clashes with "${hit[0].title}"`);
  }
  const filter = series && booking.groupId ? { incubator: req.incubator._id, groupId: booking.groupId } : { _id: booking._id };
  await Booking.updateMany(filter, { status: decision, decisionBy: req.user._id, decisionNote: note });
  ok(res, await Booking.findById(booking._id).populate('space', 'name'));
});

// GET /infrastructure/utilisation?days=30
const utilisation = asyncHandler(async (req, res) => {
  const id = req.incubator._id;
  const days = Math.min(Math.max(Number(req.query.days) || 30, 7), 365);
  const since = new Date(Date.now() - days * C.DAY);
  const [spaces, allocations, bookings, assets] = await Promise.all([
    Space.find({ incubator: id, status: { $ne: 'inactive' } }),
    SeatAllocation.find({ incubator: id, status: 'active' }),
    Booking.find({ incubator: id, status: 'approved', start: { $gte: since, $lte: new Date() } }),
    Asset.find({ incubator: id }),
  ]);
  const seatSpaces = spaces.filter((s) => C.SEAT_KINDS.includes(s.kind));
  const totalSeats = C.sum(seatSpaces, (s) => s.seats);
  const occupied = C.sum(allocations, (a) => a.seats);
  const hoursBooked = (kinds) => {
    const ids = new Set(spaces.filter((s) => kinds.includes(s.kind)).map((s) => String(s._id)));
    return { ids, hours: C.sum(bookings.filter((b) => ids.has(String(b.space))), (b) => (b.end - b.start) / 36e5) };
  };
  const workHours = days * 10 * (5 / 7); // 10 hour days, 5 days a week
  const util = (kinds) => {
    const { ids, hours } = hoursBooked(kinds);
    return { count: ids.size, hoursBooked: Math.round(hours), percent: ids.size ? Math.min(100, Math.round((hours / (workHours * ids.size)) * 100)) : 0 };
  };
  const logHours = C.sum(assets.flatMap((a) => a.utilisationLog.filter((l) => l.date >= since)), (l) => l.hours);
  ok(res, {
    seats: { total: totalSeats, occupied, vacant: Math.max(0, totalSeats - occupied), percent: totalSeats ? Math.round((occupied / totalSeats) * 100) : 0 },
    meetingRooms: util(C.ROOM_KINDS),
    labs: util(C.LAB_KINDS),
    equipment: { total: assets.length, available: assets.filter((a) => a.available).length, hoursLogged: Math.round(logHours) },
    revenue: {
      monthlyFromSeats: C.sum(allocations, (a) => a.monthlyCharges),
      depositsHeld: C.sum(allocations, (a) => a.securityDeposit),
      overdue: C.sum(allocations.filter((a) => a.paymentStatus === 'overdue'), (a) => a.monthlyCharges),
    },
    days,
  });
});

/* ----------------------- Tasks, communication, finance ----------------------- */
const taskCrud = makeCrud(Task, {
  fields: ['kind', 'title', 'description', 'assignee', 'dueDate', 'priority', 'status', 'startup', 'scheme'],
  refs: { startup: 'PortfolioRecord', scheme: 'Scheme' },
  filters: ['kind', 'status', 'priority', 'assignee', 'startup'],
  search: ['title', 'description'],
  populate: [{ path: 'assignee', select: 'name' }, { path: 'startup', select: 'name' }, { path: 'scheme', select: 'name' }, { path: 'createdBy', select: 'name' }],
  sort: { dueDate: 1, createdAt: -1 },
  scope: (req) => (req.query.mine === 'true' ? { assignee: req.user._id } : {}),
  defaults: (req) => ({ createdBy: req.user._id }),
  beforeSave: async (req, doc, data, creating) => {
    if (doc.assignee && !req.incubator.members.some((m) => m.equals(doc.assignee))) throw ApiError.badRequest('Assignee is not on your team');
    if (creating) {
      doc.createdBy = req.user._id;
      if (doc.kind === 'approval') doc.status = 'pending';
    }
  },
});
const decideApproval = asyncHandler(async (req, res) => {
  const task = await taskCrud.find(req);
  if (task.kind !== 'approval') throw ApiError.badRequest('This is not an approval request');
  const { decision, note } = req.body;
  if (!['approved', 'rejected'].includes(decision)) throw ApiError.badRequest('decision must be approved or rejected');
  if (!isManager(req) && !(task.assignee && task.assignee.equals(req.user._id))) throw ApiError.forbidden('Only the approver or a manager can decide this');
  task.status = decision;
  task.decisionNote = note;
  task.decidedBy = req.user._id;
  task.decidedAt = new Date();
  await task.save();
  ok(res, task);
});

const commCrud = makeCrud(CommLog, {
  fields: ['startup', 'date', 'type', 'subject', 'sender', 'recipient', 'summary', 'followUpRequired', 'nextFollowUp', 'followUpDone'],
  refs: { startup: 'PortfolioRecord' },
  filters: ['startup', 'type', 'followUpDone'],
  search: ['subject', 'summary', 'sender', 'recipient'],
  populate: [{ path: 'startup', select: 'name registrationNo' }, { path: 'loggedBy', select: 'name' }],
  sort: { date: -1 },
  dateField: 'date',
  defaults: (req) => ({ loggedBy: req.user._id, sender: req.user.name }),
  afterSave: async (req, doc) => { await PortfolioRecord.updateOne({ _id: doc.startup }, { lastActivityAt: doc.date }); },
});

const fundingCrud = makeCrud(StartupFunding, {
  fields: ['startup', 'fundingType', 'source', 'scheme', 'sanctionedAmount', 'approvedAmount', 'tranches', 'utilisationCertificateUrl', 'ucStatus', 'status', 'notes'],
  refs: { startup: 'PortfolioRecord', scheme: 'Scheme' },
  filters: ['startup', 'scheme', 'fundingType', 'status', 'ucStatus'],
  search: ['source', 'notes'],
  populate: [{ path: 'startup', select: 'name registrationNo' }, { path: 'scheme', select: 'name' }],
  sort: { createdAt: -1 },
  scope: (req) => (req.query.kind === 'external' ? { fundingType: { $nin: ['government_grant'] } } : req.query.kind === 'grants' ? { fundingType: 'government_grant' } : {}),
  beforeSave: (req, doc) => {
    const approved = doc.approvedAmount ?? doc.sanctionedAmount;
    const paid = C.sum(doc.tranches, (t) => t.amount);
    if (approved != null && paid > approved) throw ApiError.badRequest('Disbursed tranches add up to more than the approved amount');
    if (['cancelled', 'closed'].includes(doc.status)) return;
    if (paid > 0) doc.status = approved != null && paid >= approved ? 'disbursed' : 'partially_disbursed';
    else if (doc.status === 'partially_disbursed' || doc.status === 'disbursed') doc.status = 'sanctioned';
  },
});

/* ------------------------------- Documents ------------------------------- */
const docCrud = makeCrud(RepoDocument, {
  fields: ['group', 'docType', 'title', 'description', 'tags', 'startup', 'scheme', 'mentor', 'event', 'approvalStatus', 'expiryDate', 'mandatory', 'restricted'],
  refs: { startup: 'PortfolioRecord', scheme: 'Scheme', mentor: 'IncubatorMentor', event: 'Event' },
  filters: ['group', 'docType', 'startup', 'scheme', 'approvalStatus', 'mandatory'],
  search: ['title', 'description', 'tags'],
  populate: [{ path: 'startup', select: 'name registrationNo' }, { path: 'scheme', select: 'name' }, { path: 'uploadedBy', select: 'name' }, { path: 'versions.uploadedBy', select: 'name' }],
  sort: { createdAt: -1 },
  scope: (req) => {
    const f = {};
    if (!isManager(req)) f.restricted = { $ne: true }; // restricted files are for the head and managers
    if (req.query.expiring === 'true') f.expiryDate = { $lte: new Date(Date.now() + 60 * C.DAY) };
    return f;
  },
});

const uploadedVersions = (req) => (req.files?.files || []).map((f) => ({ name: f.originalname, url: toPublicUrl(f), mimetype: f.mimetype, size: f.size, uploadedBy: req.user._id, note: req.body.note }));
const tagsOf = (v) => (Array.isArray(v) ? v : String(v || '').split(',')).map((t) => String(t).trim()).filter(Boolean).slice(0, 15);

// POST /documents (multipart: files + metadata)
const uploadDocument = asyncHandler(async (req, res) => {
  const versions = uploadedVersions(req);
  if (!versions.length) throw ApiError.badRequest('Choose at least one file');
  const b = req.body;
  if (!C.DOC_GROUPS.includes(b.group)) throw ApiError.badRequest('Choose the document category');
  if (!String(b.title || '').trim()) throw ApiError.badRequest('Enter a title');
  await docCrud.assertRefs(req, b);
  // Several files = several documents sharing the metadata, unless it is meant as one multi-file entry
  const doc = await RepoDocument.create({
    incubator: req.incubator._id, group: b.group, docType: b.docType || undefined, title: String(b.title).trim(), description: b.description || undefined,
    tags: tagsOf(b.tags), startup: b.startup || undefined, scheme: b.scheme || undefined, mentor: b.mentor || undefined, event: b.event || undefined,
    approvalStatus: C.DOC_GROUPS.includes(b.group) && b.requiresApproval === 'true' ? 'pending' : 'not_required',
    expiryDate: b.expiryDate || undefined, mandatory: b.mandatory === 'true', restricted: b.restricted === 'true', versions, uploadedBy: req.user._id,
  });
  res.status(201).json({ success: true, data: doc });
});

const findDoc = async (req) => {
  const doc = await RepoDocument.findOne({ _id: req.params.id, incubator: req.incubator._id });
  if (!doc) throw ApiError.notFound('Document not found');
  if (doc.restricted && !isManager(req)) throw ApiError.forbidden('This document is restricted');
  return doc;
};
const addVersion = asyncHandler(async (req, res) => {
  const doc = await findDoc(req);
  const versions = uploadedVersions(req);
  if (!versions.length) throw ApiError.badRequest('Choose a file');
  doc.versions.push(...versions);
  if (doc.approvalStatus === 'approved') doc.approvalStatus = 'pending'; // a new version needs approving again
  await doc.save();
  ok(res, doc);
});
const decideDocument = asyncHandler(async (req, res) => {
  const doc = await findDoc(req);
  if (!isManager(req)) throw ApiError.forbidden('Only a manager can approve documents');
  if (!['approved', 'rejected', 'pending'].includes(req.body.decision)) throw ApiError.badRequest('decision must be approved, rejected or pending');
  doc.approvalStatus = req.body.decision;
  doc.approvedBy = req.user._id;
  await doc.save();
  ok(res, doc);
});
// POST /documents/:id/download { version }  - writes the download history, returns the file address
const logDownload = asyncHandler(async (req, res) => {
  const doc = await findDoc(req);
  const version = doc.versions[Number(req.body.version ?? doc.versions.length - 1)];
  if (!version) throw ApiError.notFound('File not found');
  doc.downloads.push({ user: req.user._id });
  await doc.save();
  ok(res, { url: version.url, name: version.name });
});
const documentHistory = asyncHandler(async (req, res) => {
  const doc = await RepoDocument.findOne({ _id: req.params.id, incubator: req.incubator._id }).populate('downloads.user', 'name').select('downloads title restricted');
  if (!doc) throw ApiError.notFound('Document not found');
  if (doc.restricted && !isManager(req)) throw ApiError.forbidden('This document is restricted');
  ok(res, doc.downloads.slice().reverse().slice(0, 200));
});
const deleteDocument = asyncHandler(async (req, res) => {
  const doc = await findDoc(req);
  if (!isManager(req) && !(doc.uploadedBy && doc.uploadedBy.equals(req.user._id))) throw ApiError.forbidden('Only the uploader or a manager can delete this document');
  await doc.deleteOne();
  await Promise.all(doc.versions.map((v) => removeFile(v.url)));
  ok(res, null, { message: 'Document deleted' });
});

// GET /documents/compliance  - the compliance tracker
const complianceTracker = asyncHandler(async (req, res) => {
  const id = req.incubator._id;
  const now = new Date();
  const [records, docs, agreements, schemes, fundings] = await Promise.all([
    PortfolioRecord.find({ incubator: id, status: { $in: C.ACTIVE_STARTUP } }).select('name registrationNo checklist'),
    RepoDocument.find({ incubator: id, $or: [{ expiryDate: { $ne: null } }, { approvalStatus: 'pending' }, { mandatory: true }] }).select('title group docType expiryDate approvalStatus startup mandatory'),
    Agreement.find({ incubator: id, terminated: { $ne: true }, signedDate: null }).populate('startup', 'name'),
    Scheme.find({ incubator: id, status: { $in: C.SCHEME_RUNNING.concat('active') } }).select('name reportingDeadlines utilisationCertificates'),
    StartupFunding.find({ incubator: id, ucStatus: 'pending' }).populate('startup', 'name').populate('scheme', 'name'),
  ]);
  const incomplete = records.map((r) => {
    const missing = r.checklist.filter((c) => c.required && !['received', 'verified', 'not_applicable'].includes(c.status));
    return { _id: r._id, name: r.name, registrationNo: r.registrationNo, missing: missing.map((m) => m.item), done: r.checklist.length - missing.length, total: r.checklist.length };
  }).filter((r) => r.missing.length);
  ok(res, {
    missingMandatory: incomplete,
    expired: docs.filter((d) => d.expiryDate && d.expiryDate < now).map((d) => ({ _id: d._id, title: d.title, group: d.group, expiryDate: d.expiryDate })),
    expiringSoon: docs.filter((d) => d.expiryDate && d.expiryDate >= now && d.expiryDate <= new Date(now.getTime() + 60 * C.DAY)).map((d) => ({ _id: d._id, title: d.title, group: d.group, expiryDate: d.expiryDate })),
    pendingApproval: docs.filter((d) => d.approvalStatus === 'pending').map((d) => ({ _id: d._id, title: d.title, group: d.group })),
    pendingAgreements: agreements.map((a) => ({ _id: a._id, startup: a.startup?.name, agreementNo: a.agreementNo, since: a.createdAt })),
    reportingDeadlines: schemes.flatMap((s) => s.reportingDeadlines.filter((d) => d.status === 'pending' && d.dueDate && d.dueDate <= new Date(now.getTime() + 60 * C.DAY))
      .map((d) => ({ scheme: s.name, schemeId: s._id, title: d.title, dueDate: d.dueDate }))).sort((a, b) => a.dueDate - b.dueDate),
    pendingUtilisation: [
      ...schemes.flatMap((s) => s.utilisationCertificates.filter((u) => u.status === 'pending').map((u) => ({ scheme: s.name, schemeId: s._id, title: u.title || u.financialYear }))),
      ...fundings.map((f) => ({ scheme: f.scheme?.name || 'Direct', title: `${f.startup?.name}: ${f.source || f.fundingType}` })),
    ],
  });
});

/* ---------------------------- Events (CRM view) ---------------------------- */
const eventCrud = makeCrud(Event, {
  fields: ['title', 'description', 'type', 'cohort', 'mode', 'venue', 'meetingLink', 'startsAt', 'endsAt', 'capacity', 'visibility', 'status', 'coordinator', 'scheme',
    'startups', 'speakers', 'mentors', 'budget', 'expenditure', 'photos', 'attendanceSheetUrl', 'feedbackFormUrl', 'reportUrl', 'outcomes', 'participants'],
  refs: { scheme: 'Scheme', startups: 'PortfolioRecord', cohort: 'Cohort' },
  filters: ['status', 'mode'],
  search: ['title', 'description', 'venue'],
  populate: [{ path: 'scheme', select: 'name' }, { path: 'startups', select: 'name' }],
  sort: { startsAt: -1 },
  dateField: 'startsAt',
  scope: (req) => {
    const types = req.query.categories ? String(req.query.categories).split(',') : null;
    return types ? { type: { $in: types } } : {};
  },
  defaults: (req) => ({ organizer: req.user._id }),
  beforeSave: (req, doc, data, creating) => {
    if (creating) { doc.organizer = req.user._id; doc.incubator = req.incubator._id; }
    if (doc.endsAt && doc.startsAt && doc.endsAt <= doc.startsAt) throw ApiError.badRequest('The event must end after it starts');
  },
});

// GET /events/outcomes?from=&to=
const eventOutcomes = asyncHandler(async (req, res) => {
  const filter = { incubator: req.incubator._id, status: { $ne: 'cancelled' } };
  if (req.query.from || req.query.to) filter.startsAt = { ...(req.query.from && { $gte: new Date(req.query.from) }), ...(req.query.to && { $lte: new Date(req.query.to) }) };
  const events = await Event.find(filter).populate('scheme', 'name').sort('-startsAt');
  const attended = (e) => e.participants.filter((p) => p.attendance === 'attended');
  const count = (e, cat) => e.participants.filter((p) => p.category === cat).length;
  ok(res, {
    totals: {
      events: events.length,
      participants: C.sum(events, (e) => e.participants.length),
      attended: C.sum(events, (e) => attended(e).length),
      startupParticipation: C.sum(events, (e) => count(e, 'startup')),
      mentorParticipation: C.sum(events, (e) => count(e, 'mentor')),
      speakerParticipation: C.sum(events, (e) => e.speakers.length + count(e, 'speaker')),
      budget: C.sum(events, (e) => e.budget),
      expenditure: C.sum(events, (e) => e.expenditure),
    },
    events: events.map((e) => ({
      _id: e._id, title: e.title, type: e.type, startsAt: e.startsAt, scheme: e.scheme?.name, participants: e.participants.length, attended: attended(e).length,
      budget: e.budget, expenditure: e.expenditure, outcomes: e.outcomes, photos: e.photos, reportUrl: e.reportUrl,
    })),
  });
});

const templateCrud = makeCrud(ReportTemplate, {
  fields: ['name', 'agency', 'baseReport', 'columns', 'title', 'headerNote', 'footerNote'],
  filters: ['baseReport', 'agency'],
  sort: { name: 1 },
  defaults: (req) => ({ createdBy: req.user._id }),
});

module.exports = {
  schemeCrud, schemeStatus, schemeWorkspace, addTranche: addScheme('tranches', ['amount', 'date', 'reference', 'note']),
  addExpenditure: addScheme('expenditures', ['category', 'amount', 'date', 'description', 'reference']),
  agreementCrud, agreementReconciliation,
  progressCrud, createProgressForStartup, reviewProgress, addObservation, progressOverview, progressHistory,
  reviewCrud,
  mentorCrud, mentorStats, mentorSessions, addAssignment, updateAssignment, removeAssignment, addSession, updateSession, removeSession, platformMentors, addPlatformMentor,
  partnerCrud, spaceCrud, allocationCrud, assetCrud, listBookings, createBooking, decideBooking, utilisation,
  taskCrud, decideApproval, commCrud, fundingCrud,
  docCrud, uploadDocument, addVersion, decideDocument, logDownload, documentHistory, deleteDocument, complianceTracker,
  eventCrud, eventOutcomes, templateCrud, METRIC_GROUPS, progressInput,
};
