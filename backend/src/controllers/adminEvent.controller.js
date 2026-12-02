const { body, param, query } = require('express-validator');
const { Event, EventRegistration, User } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { pick } = require('../utils/object');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { notify } = require('../services/notification.service');
const { sendEmail } = require('../services/messaging.service');
const pricing = require('../config/pricing');
const config = require('../config');

// Admin: create and manage events, and approve the ones mentors want to publish.

const EVENT_TYPES = ['workshop', 'webinar', 'demo_day', 'hackathon', 'networking', 'bootcamp', 'pitch_event', 'other'];
const FIELDS = ['title', 'description', 'type', 'mode', 'venue', 'meetingLink', 'startsAt', 'endsAt', 'capacity', 'price', 'bannerUrl'];
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const fields = (isCreate) => {
  const req = (chain) => (isCreate ? chain : chain.optional());
  return [
    req(body('title')).isString().trim().notEmpty().withMessage('title is required').isLength({ max: 200 }),
    req(body('type')).isIn(EVENT_TYPES).withMessage(`type must be one of: ${EVENT_TYPES.join(', ')}`),
    req(body('startsAt')).isISO8601().withMessage('startsAt must be a date-time').toDate(),
    req(body('endsAt')).isISO8601().withMessage('endsAt must be a date-time').toDate(),
    body('description').optional().isString().trim().isLength({ max: 10000 }),
    body('mode').optional().isIn(['online', 'offline', 'hybrid']),
    body('venue').optional().isString().trim().isLength({ max: 300 }),
    body('meetingLink').optional({ values: 'falsy' }).isURL().withMessage('meetingLink must be a valid URL'),
    body('bannerUrl').optional({ values: 'falsy' }).isURL().withMessage('bannerUrl must be a valid URL'),
    body('capacity').optional({ values: 'null' }).isInt({ min: 1, max: 100000 }).toInt(),
    body('price').optional({ values: 'falsy' }).isInt({ min: pricing.EVENT_MIN_PRICE, max: pricing.EVENT_MAX_PRICE })
      .withMessage(`price must be between Rs ${pricing.EVENT_MIN_PRICE} and Rs ${pricing.EVENT_MAX_PRICE}, or empty for a free event`).toInt(),
  ];
};

const id = param('id').isMongoId();
const validators = {
  list: [query('approval').optional().isIn(['pending', 'approved', 'rejected']), query('status').optional().isIn(['draft', 'published', 'completed', 'cancelled']), query('q').optional().isString().trim().isLength({ max: 100 })],
  create: [...fields(true), body('publish').optional().isBoolean().toBoolean()],
  update: [id, ...fields(false)],
  review: [id, body('decision').isIn(['approve', 'reject']), body('reason').optional({ values: 'falsy' }).isString().trim().isLength({ max: 500 })],
  status: [id, body('status').isIn(['published', 'completed', 'cancelled'])],
  id: [id],
};

const withCounts = async (events) => {
  const rows = await EventRegistration.aggregate([
    { $match: { event: { $in: events.map((e) => e._id) }, status: { $in: ['registered', 'attended'] } } },
    { $group: { _id: '$event', n: { $sum: 1 } } },
  ]);
  const n = Object.fromEntries(rows.map((r) => [String(r._id), r.n]));
  return events.map((e) => ({ ...e, registered: n[String(e._id)] || 0 }));
};

// GET /api/admin/events?approval=&status=&q=
const listEvents = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query, { defaultLimit: 20, maxLimit: 100 });
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.approval) filter['approval.status'] = req.query.approval === 'approved' ? { $nin: ['pending', 'rejected'] } : req.query.approval;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ title: rx }, { organizer: { $in: await User.find({ $or: [{ name: rx }, { email: rx }] }).distinct('_id') } }];
  }
  const [items, total, pending] = await Promise.all([
    Event.find(filter).sort({ 'approval.status': -1, startsAt: -1 }).skip(pg.skip).limit(pg.limit).populate('organizer', 'name email role').lean(),
    Event.countDocuments(filter),
    Event.countDocuments({ 'approval.status': 'pending' }),
  ]);
  res.json({ success: true, data: await withCounts(items), pending, pagination: paginationMeta(pg, total) });
});

// POST /api/admin/events  (published straight away unless publish=false; free or paid, the platform keeps the whole ticket)
const createEvent = asyncHandler(async (req, res) => {
  const data = pick(req.body, FIELDS);
  if (data.endsAt <= data.startsAt) throw ApiError.badRequest('endsAt must be after startsAt');
  const event = await Event.create({
    ...data,
    organizer: req.user._id,
    visibility: 'public',
    status: req.body.publish === false ? 'draft' : 'published',
    approval: { status: 'approved', reviewedBy: req.user._id, reviewedAt: new Date() },
  });
  res.status(201).json({ success: true, data: event });
});

const findEvent = async (eventId) => {
  const event = await Event.findById(eventId);
  if (!event) throw ApiError.notFound('Event not found');
  return event;
};

// PATCH /api/admin/events/:id
const updateEvent = asyncHandler(async (req, res) => {
  const event = await findEvent(req.params.id);
  if (['completed', 'cancelled'].includes(event.status)) throw ApiError.badRequest(`A ${event.status} event can't be edited`);
  const data = pick(req.body, FIELDS);
  const registered = await EventRegistration.countDocuments({ event: event._id, status: { $in: ['registered', 'attended'] } });
  if ('price' in data && Number(data.price || 0) !== (event.price || 0) && registered > 0) throw ApiError.badRequest('The price cannot change once people have registered');
  if (data.capacity && data.capacity < registered) throw ApiError.badRequest('Capacity cannot be lower than the number of people already registered');
  event.set(data);
  if (event.endsAt <= event.startsAt) throw ApiError.badRequest('endsAt must be after startsAt');
  await event.save();
  res.json({ success: true, data: event });
});

// PATCH /api/admin/events/:id/review  { decision: approve | reject, reason? }
const reviewEvent = asyncHandler(async (req, res) => {
  const approve = req.body.decision === 'approve';
  const reason = req.body.reason;
  if (!approve && !reason) throw ApiError.badRequest('Give a reason so the organiser knows what to change');
  const now = new Date();
  // Only an event waiting for review can be decided, so two admins clicking at once make one decision and one message
  const event = await Event.findOneAndUpdate(
    { _id: req.params.id, 'approval.status': 'pending' },
    { approval: { status: approve ? 'approved' : 'rejected', reviewedBy: req.user._id, reviewedAt: now, reason: approve ? undefined : reason } },
    { new: true },
  );
  if (!event) return res.json({ success: true, data: await findEvent(req.params.id), unchanged: true });

  const organizer = await User.findById(event.organizer).select('name email');
  if (organizer) {
    const title = approve ? `Your event is approved: ${event.title}` : `Your event was not approved: ${event.title}`;
    const text = approve ? 'It is now live and startups can register.' : `Reason: ${reason}\nYou can edit the event and publish it again.`;
    await notify(organizer._id, { type: 'event', title, body: text, link: '/mentor/events' });
    sendEmail({ to: organizer.email, subject: title, text: `Hi ${organizer.name},\n\n${text}\n\n${config.clientUrl}/login` })
      .catch((err) => console.error(`[admin] event review email to ${organizer.email} failed: ${err.message}`));
  }
  res.json({ success: true, data: event });
});

// PATCH /api/admin/events/:id/status  { status }
const TRANSITIONS = { draft: ['published', 'cancelled'], published: ['completed', 'cancelled'], completed: [], cancelled: [] };
const changeStatus = asyncHandler(async (req, res) => {
  const event = await findEvent(req.params.id);
  const { status } = req.body;
  if (!TRANSITIONS[event.status].includes(status)) throw ApiError.badRequest(`Cannot move a ${event.status} event to ${status}`);
  if (status === 'completed' && event.startsAt > new Date()) throw ApiError.badRequest("An event can't be completed before it starts");
  event.status = status;
  await event.save();
  res.json({ success: true, data: event });
});

// DELETE /api/admin/events/:id  (only when nobody has registered; otherwise cancel it)
const deleteEvent = asyncHandler(async (req, res) => {
  const event = await findEvent(req.params.id);
  if (await EventRegistration.exists({ event: event._id })) throw ApiError.badRequest('People have registered for this event. Cancel it instead of deleting it.');
  await event.deleteOne();
  res.json({ success: true, message: 'Event deleted' });
});

module.exports = { validators, listEvents, createEvent, updateEvent, reviewEvent, changeStatus, deleteEvent };
