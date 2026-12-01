const { SupportTicket, SupportVideo, User } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { embedUrl } = require('../utils/videoEmbed');
const { sendEmail } = require('../services/messaging.service');
const { notify } = require('../services/notification.service');
const config = require('../config');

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

  // Copy to the team inbox: SUPPORT_EMAIL, or every active admin when it is not set. Never fails the request.
  const inbox = process.env.SUPPORT_EMAIL || (await User.find({ role: 'admin', status: 'active' }).distinct('email').catch(() => [])).join(',');
  if (!inbox) console.warn('[support] no SUPPORT_EMAIL and no admin account: new tickets are only visible in the admin panel');
  if (inbox) {
    sendEmail({
      to: inbox,
      subject: `[Support] ${subject || message.slice(0, 60)}`,
      text: `${name} <${email}>${req.user ? ` (${req.user.role})` : ''}\n\n${message}`,
      html: `<p><strong>${escapeHtml(name)}</strong> &lt;${escapeHtml(email)}&gt;${req.user ? ` (${escapeHtml(req.user.role)})` : ''}</p><p>${escapeHtml(message).replace(/\n/g, '<br>')}</p>`,
    }).catch((err) => console.error(`[support] email failed: ${err.message}`));
  }
  res.status(201).json({ id: ticket._id, message: 'Thanks, we have your message and will reply by email.' });
});

// GET /support/tickets/mine
const myTickets = asyncHandler(async (req, res) => {
  // Users only learn whether we replied, never whether the team has opened or is working on it
  const rows = await SupportTicket.find({ user: req.user._id }).sort('-createdAt').limit(20)
    .select('subject message category createdAt replies.body replies.at').lean();
  const items = rows.map(({ replies = [], ...t }) => ({ ...t, replied: replies.length > 0, replies: replies.map((r) => ({ body: r.body, at: r.at })) }));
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
  const reply = req.body.reply?.trim();
  if (reply) {
    let emailed = true;
    try {
      await sendEmail({
        to: ticket.email,
        subject: `Re: ${ticket.subject || 'your Startup Toolkit support message'}`,
        text: `Hi ${ticket.name},\n\n${reply}\n\n--\nStartup Toolkit support\n${config.clientUrl}\n\nYour message:\n${ticket.message}`,
      });
    } catch (err) {
      emailed = false;
      console.error(`[support] reply email to ${ticket.email} failed: ${err.message}`);
    }
    ticket.replies.push({ body: reply, by: req.user._id, emailed });
    if (ticket.status === 'open') ticket.status = 'in_progress';
    if (ticket.user) {
      await notify(ticket.user, { type: 'support', title: 'We replied to your support message', body: reply.slice(0, 480), link: '/support' });
    }
    ticket.markModified('replies');
    await ticket.save();
    if (!emailed) {
      return res.status(502).json({ success: false, message: 'The reply was saved but the email could not be sent. Check the mail settings (SMTP).', data: ticket });
    }
    return res.json(ticket);
  }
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
