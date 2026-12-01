const { MentoringSession, MentorProfile, User, Startup } = require('../models');
const ApiError = require('../utils/ApiError');
const config = require('../config');
const { sendEmail } = require('./messaging.service');
const inApp = require('./notification.service');

// Statuses that hold the mentor's calendar slot
const ACTIVE_STATUSES = ['requested', 'proposed', 'confirmed'];
const MINUTE = 60 * 1000;

// Day ("mon") and minutes-since-midnight of a Date in the app timezone
const localParts = (date) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: config.timezone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).map((p) => [p.type, p.value]));
  return { day: parts.weekday.toLowerCase().slice(0, 3), minutes: Number(parts.hour) * 60 + Number(parts.minute) };
};

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

// Session must sit fully inside one of the mentor's weekly slots. No slots = not bookable.
const fitsAvailability = (availability, start, durationMinutes) => {
  if (!availability?.length) return false;
  const { day, minutes } = localParts(start);
  return availability.some((slot) => slot.day === day
    && minutes >= toMinutes(slot.from)
    && minutes + durationMinutes <= toMinutes(slot.to));
};

const overlaps = (aStart, aMinutes, bStart, bMinutes) => aStart < new Date(bStart.getTime() + bMinutes * MINUTE)
  && bStart < new Date(aStart.getTime() + aMinutes * MINUTE);

const assertMentorFree = async (mentorId, start, durationMinutes, excludeId) => {
  // Sessions are at most a few hours, so a ±1 day window catches every possible overlap
  const nearby = await MentoringSession.find({
    mentor: mentorId,
    status: { $in: ACTIVE_STATUSES },
    _id: { $ne: excludeId },
    scheduledAt: { $gte: new Date(start.getTime() - 24 * 60 * MINUTE), $lte: new Date(start.getTime() + 24 * 60 * MINUTE) },
  }).select('scheduledAt durationMinutes');

  if (nearby.some((s) => overlaps(start, durationMinutes, s.scheduledAt, s.durationMinutes))) {
    throw ApiError.conflict('The mentor already has a session at that time. Pick another slot.');
  }
};

const assertBookable = async (mentorId, start, durationMinutes, excludeId) => {
  const profile = await MentorProfile.findOne({ user: mentorId }).select('availability');
  if (!profile?.availability?.length) throw ApiError.badRequest('This mentor has not set any available times yet');
  if (!fitsAvailability(profile.availability, start, durationMinutes)) {
    throw ApiError.badRequest(`That time is outside the mentor's availability (times are in ${config.timezone})`);
  }
  await assertMentorFree(mentorId, start, durationMinutes, excludeId);
};

// ---------- Notifications: in-app (reliable) + email (best effort, failures are logged) ----------

const when = (date) => new Intl.DateTimeFormat('en-IN', {
  timeZone: config.timezone, dateStyle: 'medium', timeStyle: 'short',
}).format(date);

const money = (n) => `Rs ${Number(n).toLocaleString('en-IN')}`;

const emailUser = async (to, subject, lines) => {
  if (!to) return;
  try {
    await sendEmail({ to, subject, text: [...lines, '', `Open Startup Toolkit: ${config.clientUrl}/login`].join('\n') });
  } catch (err) {
    console.error(`[mentoring] email to ${to} failed: ${err.message}`);
  }
};

// Tell one user about a session change in-app and by email
const tell = async (userId, email, { title, lines, link }) => {
  await Promise.all([
    inApp.notify(userId, {
      type: 'mentoring', title, body: lines.filter(Boolean).join(' ').slice(0, 480), link,
    }),
    emailUser(email, title, lines.filter(Boolean)),
  ]);
};

const SESSIONS_LINK = { mentor: '/mentor/sessions', startup: '/startup/mentoring' };

const startupContact = async (session) => {
  const [startup, requester] = await Promise.all([
    Startup.findById(session.startup).select('name'),
    User.findById(session.requestedBy).select('email name'),
  ]);
  return { id: requester?._id, name: startup?.name || 'The startup', email: requester?.email };
};

const mentorContact = async (session) => {
  const mentor = await User.findById(session.mentor).select('email name');
  return { id: mentor?._id, name: mentor?.name || 'The mentor', email: mentor?.email };
};

// ---------- Booking ----------

const requestSession = async ({ user, startup, body }) => {
  const mentor = await User.findOne({ _id: body.mentor, role: 'mentor', status: 'active' });
  if (!mentor) throw ApiError.notFound('Mentor not found');
  const profile = await MentorProfile.findOne({ user: mentor._id }).select('isVerified offerings');
  if (!profile?.isVerified) throw ApiError.notFound('Mentor not found');
  const offering = profile.offerings.find((o) => o.active && String(o._id) === String(body.offering));
  if (!offering) throw ApiError.badRequest('That session type is not offered by this mentor');

  const start = new Date(body.scheduledAt);
  // One open request per mentor: wait for their answer before asking again
  if (await MentoringSession.exists({ startup: startup._id, mentor: mentor._id, status: { $in: ['requested', 'proposed'] } })) {
    throw ApiError.conflict('You already have a pending request with this mentor. Wait for their reply before sending another.');
  }
  await assertBookable(mentor._id, start, offering.durationMinutes);

  let session;
  try {
    session = await MentoringSession.create({
    mentor: mentor._id,
    startup: startup._id,
    requestedBy: user._id,
    topic: offering.topic,
    agenda: body.agenda,
    scheduledAt: start,
    durationMinutes: offering.durationMinutes,
    offering: offering._id,
    price: offering.price,
    mode: body.mode,
    location: body.location,
    });
  } catch (err) {
    if (err.code === 11000) throw ApiError.conflict('You already have a pending request with this mentor. Wait for their reply before sending another.');
    throw err;
  }
  // In-app notification and email to the mentor. Never fails the request; failures are logged.
  await tell(mentor._id, mentor.email, {
    title: `New mentoring request: ${session.topic}`,
    lines: [
      `${startup.name} requested "${session.topic}" (${session.durationMinutes} min, ${session.price ? money(session.price) : 'free'}) on ${when(start)}, ${session.mode === 'online' ? 'online' : 'in person'}.`,
      `Agenda: ${session.agenda}`,
      'Confirm, suggest another time or decline from the Sessions page.',
    ],
    link: SESSIONS_LINK.mentor,
  });
  return session;
};

// ---------- State changes ----------

const isMentorOf = (session, user) => session.mentor.equals(user._id);
const isStartupOf = (session, user) => user.role === 'startup' && user.startup?.equals(session.startup);

const assertStatus = (session, allowed, action) => {
  if (!allowed.includes(session.status)) throw ApiError.badRequest(`A ${session.status} session can't be ${action}`);
};

// Paid sessions wait for the startup's payment; free ones are simply confirmed
const markConfirmed = (session) => {
  session.status = 'confirmed';
  if (session.price > 0 && session.paymentStatus !== 'paid') session.paymentStatus = 'pending';
};

const confirmedLines = (session) => [
  `Your mentoring session "${session.topic}" is confirmed for ${when(session.scheduledAt)}.`,
  session.price > 0 ? `Pay ${money(session.price)} from the Mentoring page to unlock the meeting details.` : '',
  session.price > 0 ? '' : (session.meetingLink ? `Meeting link: ${session.meetingLink}` : session.location ? `Location: ${session.location}` : ''),
];

const confirm = async (session, user, { meetingLink, location }) => {
  if (!isMentorOf(session, user)) throw ApiError.forbidden('Only the mentor can confirm');
  assertStatus(session, ['requested'], 'confirmed');
  if (session.scheduledAt < new Date()) throw ApiError.badRequest('This session time has already passed');
  if (session.mode === 'online' && !(meetingLink || session.meetingLink)) throw ApiError.badRequest('Add a meetingLink for an online session');
  await assertMentorFree(session.mentor, session.scheduledAt, session.durationMinutes, session._id);

  session.set({ ...(meetingLink && { meetingLink }), ...(location && { location }) });
  markConfirmed(session);
  await session.save();
  const contact = await startupContact(session);
  await tell(contact.id, contact.email, {
    title: `Session confirmed: ${session.topic}`, lines: confirmedLines(session), link: SESSIONS_LINK.startup,
  });
  return session;
};

// Mentor suggests another time for a request; the startup must accept it
const propose = async (session, user, { scheduledAt, note, meetingLink, location }) => {
  if (!isMentorOf(session, user)) throw ApiError.forbidden('Only the mentor can suggest a new time');
  assertStatus(session, ['requested'], 'rescheduled');
  const start = new Date(scheduledAt);
  if (start < new Date(Date.now() + 60 * MINUTE)) throw ApiError.badRequest('Suggest a time at least 1 hour from now');
  if (session.mode === 'online' && !(meetingLink || session.meetingLink)) throw ApiError.badRequest('Add a meetingLink for an online session');
  await assertBookable(session.mentor, start, session.durationMinutes, session._id);

  session.proposal = { note, previousScheduledAt: session.scheduledAt, at: new Date() };
  session.set({ status: 'proposed', scheduledAt: start, ...(meetingLink && { meetingLink }), ...(location && { location }) });
  await session.save();
  const contact = await startupContact(session);
  await tell(contact.id, contact.email, {
    title: `New time suggested: ${session.topic}`,
    lines: [`The mentor suggested ${when(start)} instead of your requested time.`, note ? `Note: ${note}` : '', 'Accept or decline it from the Mentoring page.'],
    link: SESSIONS_LINK.startup,
  });
  return session;
};

// Startup accepts the mentor's suggested time -> confirmed
const accept = async (session, user) => {
  if (!isStartupOf(session, user)) throw ApiError.forbidden('Only the startup can accept this');
  assertStatus(session, ['proposed'], 'accepted');
  if (session.scheduledAt < new Date()) throw ApiError.badRequest('This suggested time has already passed');
  await assertMentorFree(session.mentor, session.scheduledAt, session.durationMinutes, session._id);
  markConfirmed(session);
  await session.save();
  const [mentor, contact] = await Promise.all([mentorContact(session), startupContact(session)]);
  await tell(mentor.id, mentor.email, {
    title: `Time accepted: ${session.topic}`,
    lines: [`${contact.name} accepted ${when(session.scheduledAt)}.`, session.price > 0 ? 'The session is confirmed once they pay.' : 'The session is confirmed.'],
    link: SESSIONS_LINK.mentor,
  });
  return session;
};

const reject = async (session, user, reason) => {
  if (!isMentorOf(session, user)) throw ApiError.forbidden('Only the mentor can reject');
  assertStatus(session, ['requested'], 'rejected');
  session.set({ status: 'rejected', cancellation: { by: user._id, reason, at: new Date() } });
  await session.save();
  const contact = await startupContact(session);
  await tell(contact.id, contact.email, {
    title: `Session request declined: ${session.topic}`,
    lines: [`The mentor could not take your request for ${when(session.scheduledAt)}.`, reason ? `Reason: ${reason}` : ''],
    link: SESSIONS_LINK.startup,
  });
  return session;
};

const cancel = async (session, user, reason) => {
  if (!isMentorOf(session, user) && !isStartupOf(session, user)) throw ApiError.forbidden();
  assertStatus(session, ACTIVE_STATUSES, 'cancelled');
  const wasPaid = session.paymentStatus === 'paid';
  session.set({ status: 'cancelled', cancellation: { by: user._id, reason, at: new Date() } });
  if (wasPaid) session.paymentStatus = 'refund_due'; // the admin refunds it from the payments page
  else if (session.paymentStatus === 'pending') session.paymentStatus = 'none';
  await session.save();
  const byMentor = isMentorOf(session, user);
  const [contact, mentor] = await Promise.all([startupContact(session), mentorContact(session)]);
  const other = byMentor ? contact : mentor;
  await tell(other.id, other.email, {
    title: `Session cancelled: ${session.topic}`,
    lines: [
      `${byMentor ? 'The mentor' : contact.name} cancelled the session planned for ${when(session.scheduledAt)}.`,
      reason ? `Reason: ${reason}` : '',
      wasPaid && byMentor ? 'Your payment will be refunded.' : '',
    ],
    link: SESSIONS_LINK[byMentor ? 'startup' : 'mentor'],
  });
  if (wasPaid && !byMentor) {
    await tell(contact.id, contact.email, {
      title: `Refund on its way: ${session.topic}`, lines: ['You cancelled a paid session. We will refund your payment.'], link: SESSIONS_LINK.startup,
    });
  }
  return session;
};

const complete = async (session, user, mentorNotes) => {
  if (!isMentorOf(session, user)) throw ApiError.forbidden('Only the mentor can mark a session completed');
  assertStatus(session, ['confirmed'], 'completed');
  if (session.price > 0 && session.paymentStatus !== 'paid') throw ApiError.badRequest('The startup has not paid for this session yet');
  if (session.scheduledAt > new Date()) throw ApiError.badRequest("A session can't be completed before it starts");
  session.set({ status: 'completed', ...(mentorNotes !== undefined && { mentorNotes }) });
  await session.save();
  const contact = await startupContact(session);
  await tell(contact.id, contact.email, {
    title: `Session completed: ${session.topic}`, lines: ['Please rate how useful it was.'], link: SESSIONS_LINK.startup,
  });
  return session;
};

const giveFeedback = async (session, user, { rating, comment }) => {
  if (!isStartupOf(session, user)) throw ApiError.forbidden('Only the startup can leave feedback');
  assertStatus(session, ['completed'], 'rated');
  if (session.feedback?.rating) throw ApiError.conflict('Feedback was already submitted');
  session.feedback = { rating, comment };
  await session.save();
  const mentor = await mentorContact(session);
  await tell(mentor.id, mentor.email, {
    title: `New rating: ${session.topic}`, lines: [`You were rated ${rating}/5.`, comment || ''], link: SESSIONS_LINK.mentor,
  });
  return session;
};

// What a startup may see: no meeting details until a paid session is paid for
const forViewer = (session, user) => {
  const obj = session.toObject ? session.toObject() : { ...session };
  if (user.role === 'startup' && obj.price > 0 && obj.paymentStatus !== 'paid') {
    delete obj.meetingLink;
    delete obj.location;
  }
  return obj;
};

module.exports = {
  requestSession, confirm, propose, accept, reject, cancel, complete, giveFeedback, forViewer,
  isMentorOf, isStartupOf, fitsAvailability, tell, startupContact, mentorContact, money, when, SESSIONS_LINK,
};
