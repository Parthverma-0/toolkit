const {
  User, Incubator, MentorProfile, Startup, Grant, GrantApplication, Investor, Enrollment, Cohort, AdminAction,
} = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { pick, applyUpdates } = require('../utils/object');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { SEATS_PER_UNIT } = require('../utils/constants');
const { notify } = require('../services/notification.service');
const { sendEmail } = require('../services/messaging.service');
const { profileApproved } = require('../services/emailTemplates');
const config = require('../config');
const removal = require('../services/userRemoval.service');

const logAction = (req, action, user, reason) => AdminAction.create({
  admin: req.user._id, action, target: user._id, targetName: user.name, targetEmail: user.email, targetRole: user.role, reason,
}).catch((err) => console.error(`[admin] audit log failed: ${err.message}`));

// Platform admin: incubator verification + seat units, mentor verification, user suspension,
// external (government / corporate) grants and investor moderation.

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const textMatch = (qs, fields) => (qs ? { $or: fields.map((f) => ({ [f]: new RegExp(escapeRegex(qs), 'i') })) } : {});

const paged = async (req, model, filter, build) => {
  const pagination = getPagination(req.query, { defaultLimit: 25, maxLimit: 100 });
  const [items, total] = await Promise.all([
    build(model.find(filter)).skip(pagination.skip).limit(pagination.limit),
    model.countDocuments(filter),
  ]);
  return { success: true, data: items, pagination: paginationMeta(pagination, total) };
};

// GET /api/admin/stats
const getStats = asyncHandler(async (req, res) => {
  const [users, incubators, mentorsUnverified, startups, openGrants, activeEnrollments, cohorts] = await Promise.all([
    User.aggregate([{ $group: { _id: { role: '$role', status: '$status' }, count: { $sum: 1 } } }]),
    Incubator.aggregate([{ $group: { _id: '$status', count: { $sum: 1 }, verified: { $sum: { $cond: ['$isVerified', 1, 0] } } } }]),
    MentorProfile.countDocuments({ isVerified: false }),
    Startup.countDocuments(),
    Grant.countDocuments({ status: 'open' }),
    Enrollment.countDocuments({ status: 'active' }),
    Cohort.countDocuments(),
  ]);
  const usersByRole = {};
  users.forEach(({ _id, count }) => {
    usersByRole[_id.role] ||= { total: 0 };
    usersByRole[_id.role].total += count;
    usersByRole[_id.role][_id.status] = count;
  });
  const incubatorsByStatus = Object.fromEntries(incubators.map((i) => [i._id, i.count]));
  res.json({
    success: true,
    data: {
      users: usersByRole,
      incubators: { ...incubatorsByStatus, verified: incubators.reduce((s, i) => s + i.verified, 0) },
      pendingReview: { incubators: incubatorsByStatus.pending || 0, mentors: mentorsUnverified },
      startups,
      openGrants,
      activeEnrollments,
      cohorts,
    },
  });
});

// ---------- Incubators ----------

// GET /api/admin/incubators?status=&verified=&q=
const listIncubators = asyncHandler(async (req, res) => {
  const filter = { ...pick(req.query, ['status']), ...textMatch(req.query.q, ['name', 'email', 'address.city']) };
  if (req.query.verified !== undefined) filter.isVerified = req.query.verified;
  res.json(await paged(req, Incubator, filter, (qy) => qy
    .select('name logo type email phone address.city address.state isVerified status units members createdAt')
    .populate('head', 'name email')
    .sort({ status: 1, createdAt: -1 })));
});

// GET /api/admin/incubators/:id
const getIncubator = asyncHandler(async (req, res) => {
  const incubator = await Incubator.findById(req.params.id).populate('members', 'name email incubatorRole status lastLoginAt');
  if (!incubator) throw ApiError.notFound('Incubator not found');
  const [cohorts, activeStartups] = await Promise.all([
    Cohort.countDocuments({ incubator: incubator._id }),
    Enrollment.countDocuments({ incubator: incubator._id, status: 'active' }),
  ]);
  res.json({ success: true, data: { ...incubator.toObject(), stats: { cohorts, activeStartups } } });
});

// PATCH /api/admin/incubators/:id  { isVerified?, status?, units? }
// Verifying a pending incubator also activates it.
const updateIncubator = asyncHandler(async (req, res) => {
  const incubator = await Incubator.findById(req.params.id);
  if (!incubator) throw ApiError.notFound('Incubator not found');
  const { isVerified, status, units } = req.body;

  if (units !== undefined && units * SEATS_PER_UNIT < incubator.members.length) {
    const minUnits = Math.ceil(incubator.members.length / SEATS_PER_UNIT);
    throw ApiError.badRequest(`${incubator.members.length} seats are in use, so units cannot go below ${minUnits}`);
  }
  incubator.set(pick(req.body, ['isVerified', 'status', 'units']));
  if (isVerified === true && !status && incubator.status === 'pending') incubator.status = 'active';
  await incubator.save();
  res.json({ success: true, data: incubator });
});

// ---------- Mentors ----------

// GET /api/admin/mentors?verified=&q=
const listMentors = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.verified !== undefined) filter.isVerified = req.query.verified;
  if (req.query.q) {
    const users = await User.find({ role: 'mentor', ...textMatch(req.query.q, ['name', 'email']) }).distinct('_id');
    filter.user = { $in: users };
  }
  res.json(await paged(req, MentorProfile, filter, (qy) => qy
    .select('user photo designation organization yearsOfExperience expertise linkedin offerings availability isVerified createdAt')
    .populate('user', 'name email status')
    .sort({ isVerified: 1, createdAt: -1 })));
});

// PATCH /api/admin/mentors/:id/verify  { isVerified }   (:id = MentorProfile id)
const verifyMentor = asyncHandler(async (req, res) => {
  // Only a real change updates the profile and notifies the mentor; repeating it does nothing (no duplicate emails)
  const wanted = Boolean(req.body.isVerified);
  const existing = await MentorProfile.findById(req.params.id);
  if (!existing) throw ApiError.notFound('Mentor profile not found');
  if (existing.isVerified === wanted) return res.json({ success: true, data: existing, unchanged: true });
  const profile = await MentorProfile.findOneAndUpdate(
    { _id: req.params.id, isVerified: !wanted }, // atomic: two quick clicks can only flip it once
    { isVerified: wanted },
    { new: true },
  );
  if (!profile) return res.json({ success: true, data: await MentorProfile.findById(req.params.id), unchanged: true });
  const user = await User.findById(profile.user).select('email name role');
  if (user) {
    await logAction(req, req.body.isVerified ? 'verify_mentor' : 'unverify_mentor', user);
    const approved = Boolean(req.body.isVerified);
    const title = approved ? 'Your mentor profile is approved' : 'Your mentor profile is no longer verified';
    const text = approved
      ? 'Startups can now find you and book your sessions. Make sure your session types and weekly availability are set.'
      : 'Your profile is hidden from startups until it is verified again. Contact support if you think this is a mistake.';
    await notify(user._id, { type: 'verification', title, body: text, link: '/mentor/profile' });
    const mail = approved
      ? profileApproved({ name: user.name, loginUrl: `${config.clientUrl}/login` })
      : { subject: title, text: `Hi ${user.name},\n\n${text}\n\n${config.clientUrl}/login` };
    sendEmail({ to: user.email, ...mail })
      .catch((err) => console.error(`[admin] mentor verification email to ${user.email} failed: ${err.message}`));
  }
  res.json({ success: true, data: profile });
});

// ---------- Users ----------

// GET /api/admin/users?role=&status=&q=
const listUsers = asyncHandler(async (req, res) => {
  const filter = { ...pick(req.query, ['role', 'status']), ...textMatch(req.query.q, ['name', 'email']) };
  res.json(await paged(req, User, filter, (qy) => qy
    .select('name email role status incubator incubatorRole startup lastLoginAt createdAt')
    .sort({ createdAt: -1 })));
});

// PATCH /api/admin/users/:id/status  { status: active | suspended }
// Suspending also revokes every refresh token; protect() rejects the user immediately.
const setUserStatus = asyncHandler(async (req, res) => {
  if (req.params.id === String(req.user._id)) throw ApiError.badRequest("You can't change your own status");
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found');
  if (user.role === 'admin') throw ApiError.forbidden('Admins are managed with scripts/createAdmin.js');
  if (user.status === 'invited') throw ApiError.badRequest('Invited seats are managed by the incubator head');

  const suspending = req.body.status === 'suspended';
  const update = suspending
    ? { status: 'suspended', suspension: { reason: req.body.reason, at: new Date(), by: req.user._id }, $inc: { tokenVersion: 1 } }
    : { status: 'active', $unset: { suspension: '' } };
  const updated = await User.findByIdAndUpdate(user._id, update, { new: true });
  await logAction(req, suspending ? 'suspend' : 'reactivate', user, req.body.reason);
  const text = suspending
    ? `Your FounderSpace account has been suspended.${req.body.reason ? ` Reason: ${req.body.reason}` : ''}\nContact support if you think this is a mistake.`
    : 'Your FounderSpace account is active again. You can sign in.';
  sendEmail({ to: user.email, subject: suspending ? 'Your account has been suspended' : 'Your account is active again', text })
    .catch((err) => console.error(`[admin] status email to ${user.email} failed: ${err.message}`));
  res.json({ success: true, data: updated });
});

// DELETE /api/admin/users/:id  { confirmEmail }  Permanent. Needs the user's email typed back as confirmation.
const deleteUser = asyncHandler(async (req, res) => {
  if (req.params.id === String(req.user._id)) throw ApiError.badRequest("You can't delete your own account");
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found');
  if (String(req.body.confirmEmail || '').trim().toLowerCase() !== user.email) {
    throw ApiError.badRequest("Type the user's email exactly to confirm the deletion").withCode('CONFIRMATION_MISMATCH');
  }
  await removal.deleteUser(user);
  await logAction(req, 'delete', user, req.body.reason);
  res.json({ success: true, message: 'User and their data were deleted' });
});

// GET /api/admin/actions?target=  recent admin actions on accounts
const listActions = asyncHandler(async (req, res) => {
  const filter = req.query.target ? { target: req.query.target } : {};
  const rows = await AdminAction.find(filter).sort({ createdAt: -1 }).limit(100).populate('admin', 'name').lean();
  res.json({ success: true, data: rows });
});

// ---------- Startups ----------

// GET /api/admin/startups?q=
const listStartups = asyncHandler(async (req, res) => {
  const filter = textMatch(req.query.q, ['name', 'cin', 'dippNumber']);
  res.json(await paged(req, Startup, filter, (qy) => qy
    .select('name logo sector stage cin dippNumber owner createdAt')
    .populate('owner', 'name email status')
    .sort({ createdAt: -1 })));
});

// ---------- External grants ----------
const GRANT_FIELDS = ['title', 'provider', 'providerType', 'description', 'amount', 'eligibility', 'sectors', 'stages',
  'applicationUrl', 'opensAt', 'deadline', 'status'];

const findExternalGrant = async (id) => {
  const grant = await Grant.findOne({ _id: id, providerType: { $ne: 'incubator' } });
  if (!grant) throw ApiError.notFound('Grant not found (incubator grants are managed by their incubator)');
  return grant;
};

// GET /api/admin/grants?status=&providerType=
const listGrants = asyncHandler(async (req, res) => {
  const filter = pick(req.query, ['status', 'providerType']);
  res.json(await paged(req, Grant, filter, (qy) => qy.populate('incubator', 'name').sort({ createdAt: -1 })));
});

// POST /api/admin/grants
const createGrant = asyncHandler(async (req, res) => {
  const grant = await Grant.create({ ...pick(req.body, GRANT_FIELDS), createdBy: req.user._id });
  res.status(201).json({ success: true, data: grant });
});

// PATCH /api/admin/grants/:id
const updateGrant = asyncHandler(async (req, res) => {
  const grant = await findExternalGrant(req.params.id);
  applyUpdates(grant, pick(req.body, GRANT_FIELDS), ['amount']);
  if (grant.amount?.min > grant.amount?.max) throw ApiError.badRequest('amount.min cannot be greater than amount.max');
  if (grant.opensAt && grant.deadline && grant.deadline <= grant.opensAt) throw ApiError.badRequest('deadline must be after opensAt');
  await grant.save();
  res.json({ success: true, data: grant });
});

// DELETE /api/admin/grants/:id  (blocked once startups have applied; close it instead)
const deleteGrant = asyncHandler(async (req, res) => {
  const grant = await findExternalGrant(req.params.id);
  if (await GrantApplication.exists({ grant: grant._id })) {
    throw ApiError.conflict('Startups have applied to this grant. Set status to closed instead of deleting.');
  }
  await grant.deleteOne();
  res.json({ success: true, message: 'Grant deleted' });
});

// ---------- Investors ----------

// PATCH /api/admin/investors/:id  { isActive }  (hide / restore a directory entry)
const setInvestorActive = asyncHandler(async (req, res) => {
  const investor = await Investor.findByIdAndUpdate(req.params.id, { isActive: req.body.isActive }, { new: true });
  if (!investor) throw ApiError.notFound('Investor not found');
  res.json({ success: true, data: investor });
});

module.exports = {
  deleteUser, listActions,
  getStats,
  listIncubators,
  getIncubator,
  updateIncubator,
  listMentors,
  verifyMentor,
  listUsers,
  setUserStatus,
  listStartups,
  listGrants,
  createGrant,
  updateGrant,
  deleteGrant,
  setInvestorActive,
};
