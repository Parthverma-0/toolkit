// Permanent removal of a user and the data they own. Payments, purchases and payouts are kept
// (accounting records); everything else tied to the account is deleted.
const models = require('../models');
const ApiError = require('../utils/ApiError');
const { removeFile } = require('./storage.service');

const {
  User, Startup, MentorProfile, MentoringSession, Event, EventRegistration, Purchase,
} = models;

const DELETABLE_ROLES = ['startup', 'mentor', 'investor'];

// Anything that would strand money or other people's data stops the delete with a clear reason
async function blockers(user) {
  const out = [];
  if (!DELETABLE_ROLES.includes(user.role)) {
    out.push(user.role === 'admin' ? 'Admin accounts are managed with scripts/createAdmin.js' : `${user.role} accounts cannot be deleted from here (they own shared team data). Suspend instead.`);
    return out;
  }
  const sessionFilter = user.role === 'mentor' ? { mentor: user._id } : { startup: user.startup };
  if (user.role !== 'investor') {
    const money = await MentoringSession.countDocuments({
      ...sessionFilter,
      $or: [{ paymentStatus: 'refund_due' }, { paymentStatus: 'paid', status: { $in: ['confirmed', 'proposed', 'requested'] } }],
    });
    if (money) out.push(`${money} paid mentoring session(s) still need to be completed or refunded (Admin > Payments)`);
  }
  if (user.role === 'mentor') {
    const eventIds = await Event.find({ organizer: user._id }).distinct('_id');
    if (eventIds.length && await Purchase.exists({ kind: 'event', event: { $in: eventIds } })) {
      out.push('This mentor organised events with paid tickets. Suspend instead of deleting.');
    }
  }
  return out;
}

async function deleteUser(user) {
  const problems = await blockers(user);
  if (problems.length) throw ApiError.conflict(problems.join('. ')).withCode('DELETE_BLOCKED');

  const uid = user._id;
  const del = (model, filter) => models[model].deleteMany(filter);

  if (user.role === 'startup') {
    const sid = (await Startup.findOne({ owner: uid }).select('_id').lean())?._id || user.startup;
    if (sid) {
      const connIds = await models.NetworkConnection.find({ startup: sid }).distinct('_id');
      await Promise.all([
        del('ToolSubmission', { startup: sid }), del('Achievement', { startup: sid }), del('CohortApplication', { startup: sid }),
        del('Enrollment', { startup: sid }), del('GrantApplication', { startup: sid }), del('InvestorConnection', { startup: sid }),
        del('StartupMetric', { startup: sid }), del('FunnelEvent', { startup: sid }), del('InvestorShortlist', { startup: sid }),
        del('Founder', { startup: sid }), del('MentoringSession', { startup: sid }),
        del('ConnectionMessage', { connection: { $in: connIds } }), del('NetworkConnection', { startup: sid }),
      ]);
      await Startup.deleteOne({ _id: sid });
    }
  }

  if (user.role === 'mentor') {
    const profile = await MentorProfile.findOne({ user: uid }).select('photo').lean();
    const eventIds = await Event.find({ organizer: uid }).distinct('_id');
    await Promise.all([
      del('MentorProfile', { user: uid }), del('Video', { mentor: uid }), del('VideoSeries', { mentor: uid }),
      del('MentoringSession', { mentor: uid }), del('EventRegistration', { event: { $in: eventIds } }), del('Event', { organizer: uid }),
    ]);
    if (profile?.photo) await removeFile(profile.photo).catch(() => {});
  }

  if (user.role === 'investor') {
    const connIds = await models.NetworkConnection.find({ investor: uid }).distinct('_id');
    await Promise.all([
      del('InvestorProfile', { user: uid }), del('InvestorShortlist', { investor: uid }),
      del('ConnectionMessage', { connection: { $in: connIds } }), del('NetworkConnection', { investor: uid }),
    ]);
  }

  await Promise.all([
    del('Notification', { user: uid }), del('Otp', { user: uid }), del('EventRegistration', { user: uid }),
    del('ConnectionMessage', { sender: uid }),
    // Support tickets stay (the team's history) but lose the link to the account
    models.SupportTicket.updateMany({ user: uid }, { $unset: { user: '' } }),
  ]);
  await User.deleteOne({ _id: uid });
}

module.exports = { deleteUser, blockers, DELETABLE_ROLES };
