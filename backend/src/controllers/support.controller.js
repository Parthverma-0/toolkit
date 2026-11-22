const { SupportTicket, SupportVideo } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { embedUrl } = require('../utils/videoEmbed');
const { sendEmail } = require('../services/messaging.service');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// POST /support/tickets (login optional: someone locked out can still write to us)
const createTicket = asyncHandler(async (req, res) => {
  const {
    name, email, message, subject, category, source, page,
  } = req.body;
  const ticket = await SupportTicket.create({
    user: req.user?._id,
    role: req.user?.role,
    name,
    email,
    message,
    subject,
    category,
    source,
    page,
  });

  // Optional copy to the team inbox (set SUPPORT_EMAIL). Never fails the request.
  if (process.env.SUPPORT_EMAIL) {
    sendEmail({
      to: process.env.SUPPORT_EMAIL,
      subject: `[Support] ${subject || message.slice(0, 60)}`,
      text: `${name} <${email}>${req.user ? ` (${req.user.role})` : ''}\n\n${message}`,
      html: `<p><strong>${escapeHtml(name)}</strong> &lt;${escapeHtml(email)}&gt;${req.user ? ` (${escapeHtml(req.user.role)})` : ''}</p><p>${escapeHtml(message).replace(/\n/g, '<br>')}</p>`,
    }).catch((err) => console.error(`[support] email failed: ${err.message}`));
  }
  res.status(201).json({ id: ticket._id, message: 'Thanks, we have your message and will reply by email.' });
});

// GET /support/tickets/mine
const myTickets = asyncHandler(async (req, res) => {
  const items = await SupportTicket.find({ user: req.user._id }).sort('-createdAt').limit(20)
    .select('subject message category status createdAt resolvedAt');
  res.json({ items });
});

// GET /support/videos?audience=startup  (public)
const listVideos = asyncHandler(async (req, res) => {
  const filter = { published: true };
  if (req.query.audience && req.query.audience !== 'all') filter.audience = { $in: ['all', req.query.audience] };
  const items = await SupportVideo.find(filter).sort('order createdAt').lean();
  res.json({ items: items.map((v) => ({ ...v, embedUrl: embedUrl(v.url) })).filter((v) => v.embedUrl) });
});

// ---- admin ----
const listTickets = asyncHandler(async (req, res) => {
  const pg = getPagination(req.query, { defaultLimit: 20, maxLimit: 100 });
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { subject: rx }, { message: rx }];
  }
  const [items, total, open] = await Promise.all([
    SupportTicket.find(filter).sort('-createdAt').skip(pg.skip).limit(pg.limit).lean(),
    SupportTicket.countDocuments(filter),
    SupportTicket.countDocuments({ status: 'open' }),
  ]);
  res.json({ items, open, ...paginationMeta(pg, total) });
});

const updateTicket = asyncHandler(async (req, res) => {
  const ticket = await SupportTicket.findById(req.params.id);
  if (!ticket) throw ApiError.notFound('Ticket not found');
  if (req.body.status) {
    ticket.status = req.body.status;
    ticket.resolvedAt = req.body.status === 'resolved' ? new Date() : undefined;
  }
  if (req.body.adminNote !== undefined) ticket.adminNote = req.body.adminNote;
  await ticket.save();
  res.json(ticket);
});

const listAllVideos = asyncHandler(async (req, res) => {
  const items = await SupportVideo.find().sort('order createdAt').lean();
  res.json({ items: items.map((v) => ({ ...v, embedUrl: embedUrl(v.url) })) });
});

const createVideo = asyncHandler(async (req, res) => {
  const {
    title, url, description, audience, order, published,
  } = req.body;
  const video = await SupportVideo.create({
    title, url, description, audience, order, published,
  });
  res.status(201).json(video);
});

const updateVideo = asyncHandler(async (req, res) => {
  const video = await SupportVideo.findById(req.params.id);
  if (!video) throw ApiError.notFound('Video not found');
  ['title', 'url', 'description', 'audience', 'order', 'published'].forEach((k) => {
    if (req.body[k] !== undefined) video[k] = req.body[k];
  });
  await video.save();
  res.json(video);
});

const deleteVideo = asyncHandler(async (req, res) => {
  const video = await SupportVideo.findByIdAndDelete(req.params.id);
  if (!video) throw ApiError.notFound('Video not found');
  res.json({ message: 'Video removed' });
});

module.exports = {
  createTicket, myTickets, listVideos, listTickets, updateTicket, listAllVideos, createVideo, updateVideo, deleteVideo,
};
