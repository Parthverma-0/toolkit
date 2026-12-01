const { body, param, query } = require('express-validator');
const { Video, User, AdminAction } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { notify } = require('../services/notification.service');
const { sendEmail } = require('../services/messaging.service');
const config = require('../config');

// Admin review of mentor videos: nothing reaches founders until an admin approves it.

const validators = {
  list: [query('status').optional().isIn(['pending', 'published', 'rejected', 'draft', 'archived']), query('q').optional().isString().trim().isLength({ max: 100 })],
  review: [
    param('id').isMongoId(),
    body('decision').isIn(['approve', 'reject']).withMessage('decision must be approve or reject'),
    body('reason').optional({ values: 'falsy' }).isString().trim().isLength({ max: 500 }),
  ],
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /api/admin/videos?status=pending&q=
const listVideos = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query, { defaultLimit: 20, maxLimit: 100 });
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  else filter.status = { $in: ['pending', 'published', 'rejected'] };
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    const mentors = await User.find({ role: 'mentor', $or: [{ name: rx }, { email: rx }] }).distinct('_id');
    filter.$or = [{ title: rx }, { mentor: { $in: mentors } }];
  }
  const [items, total, pending] = await Promise.all([
    Video.find(filter).sort({ status: 1, updatedAt: -1 }).skip(pg.skip).limit(pg.limit).populate('mentor', 'name email').lean(),
    Video.countDocuments(filter),
    Video.countDocuments({ status: 'pending' }),
  ]);
  res.json({ success: true, data: items, pending, pagination: paginationMeta(pg, total) });
});

// PATCH /api/admin/videos/:id/review  { decision: approve | reject, reason? }
// Approving only works on a video waiting for review; rejecting also takes a published video down.
// Repeating a decision changes nothing and notifies nobody.
const reviewVideo = asyncHandler(async (req, res) => {
  const approve = req.body.decision === 'approve';
  const reason = req.body.reason?.trim();
  if (!approve && !reason) throw ApiError.badRequest('Give the mentor a reason for rejecting the video').withCode('VALIDATION_ERROR');

  const now = new Date();
  const video = await Video.findOneAndUpdate(
    { _id: req.params.id, status: approve ? 'pending' : { $in: ['pending', 'published'] } },
    approve
      ? { status: 'published', publishedAt: now, review: { approved: true, reviewedBy: req.user._id, reviewedAt: now } }
      : { status: 'rejected', review: { approved: false, reviewedBy: req.user._id, reviewedAt: now, rejectionReason: reason } },
    { new: true },
  );
  if (!video) {
    const current = await Video.findById(req.params.id);
    if (!current) throw ApiError.notFound('Video not found');
    return res.json({ success: true, data: current, unchanged: true });
  }

  const mentor = await User.findById(video.mentor).select('name email');
  if (mentor) {
    const title = approve ? `Your video is approved: ${video.title}` : `Your video was not approved: ${video.title}`;
    const text = approve ? 'It is now live and founders can buy it.' : `Reason: ${reason}\nYou can edit the video and submit it again.`;
    await notify(mentor._id, { type: 'video', title, body: text, link: '/mentor/videos' });
    sendEmail({ to: mentor.email, subject: title, text: `Hi ${mentor.name},\n\n${text}\n\n${config.clientUrl}/login` })
      .catch((err) => console.error(`[admin] video review email to ${mentor.email} failed: ${err.message}`));
  }
  AdminAction.create({
    admin: req.user._id, action: approve ? 'approve_video' : 'reject_video', target: video.mentor, targetName: video.title, targetEmail: mentor?.email, targetRole: 'mentor', reason,
  }).catch(() => {});
  res.json({ success: true, data: video });
});

module.exports = { listVideos, reviewVideo, validators };
