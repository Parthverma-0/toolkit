// Orders, confirmation and fulfilment for everything sold on FounderSpace:
// AI tool reports (Rs 199 each, Rs 599 for financial projections and pitch deck review) and mentor videos / series (platform keeps 20%).
const {
  Payment, Purchase, Video, VideoSeries, Startup, Event, EventRegistration, User, MentoringSession,
} = require('../models');
const events = require('./event.service');
const mongoose = require('mongoose');
const config = require('../config');
const razorpay = require('./razorpay.service');
const pricing = require('../config/pricing');
const couponService = require('./coupon.service');
const ApiError = require('../utils/ApiError');

const round2 = (n) => Math.round(n * 100) / 100;

// Platform fee on whole rupees; the mentor gets the remainder so the two always add up
const splitAmount = (amount, percent = pricing.PLATFORM_FEE_PERCENT) => {
  const platformFee = round2((amount * percent) / 100);
  return { feePercent: percent, platformFee, mentorEarning: round2(amount - platformFee) };
};

// Split a payment between mentor and platform. The mentor earns their share of the LIST price even when a coupon
// lowered what the buyer paid, so the platform fee absorbs the discount (and can be small or negative).
const splitPayment = (payment, percent = pricing.PLATFORM_FEE_PERCENT) => {
  const base = splitAmount(payment.originalAmount || payment.amount, percent);
  return { feePercent: percent, mentorEarning: base.mentorEarning, platformFee: round2(payment.amount - base.mentorEarning) };
};

async function startPayment({
  user, purpose, amount: listPrice, description, meta, couponCode,
}) {
  if (!razorpay.isConfigured()) throw razorpay.notConfigured();
  // A coupon lowers what the buyer pays; the list price is kept so mentors are still paid on it
  let amount = listPrice;
  let couponInfo = {};
  if (couponCode) {
    const q = await couponService.quote({
      user, code: couponCode, purpose, amount: listPrice,
    });
    amount = q.final;
    couponInfo = {
      originalAmount: listPrice, discount: q.discount, coupon: q.coupon._id, couponCode: q.coupon.code,
    };
  }
  const order = await razorpay.createOrder({
    amountRupees: amount,
    receipt: `tk_${Date.now()}_${String(user._id).slice(-6)}`,
    notes: { purpose, user: String(user._id), ...Object.fromEntries(Object.entries(meta || {}).map(([k, v]) => [k, String(v)])) },
  });
  const payment = await Payment.create({
    user: user._id, purpose, amount, description, meta, razorpayOrderId: order.id, ...couponInfo,
  });
  return {
    keyId: config.razorpay.keyId,
    orderId: order.id,
    amount: order.amount, // paise, as Razorpay Checkout expects
    currency: order.currency,
    description,
    paymentRecord: payment._id,
  };
}

// ---- tool reports ---------------------------------------------------------------------------

// A startup that paid for a report it could not generate (AI error) keeps that payment as
// credit; it is offered again instead of charging twice.
const findUnusedToolPayment = (user, toolType) => Payment.findOne({
  user: user._id, purpose: 'tool_report', 'meta.toolType': toolType, status: 'paid', consumedAt: null,
}).sort({ paidAt: 1 });

async function startToolPayment({ user, tool, couponCode }) {
  const credit = await findUnusedToolPayment(user, tool.type);
  if (credit) return { credit: credit._id, amount: credit.amount };
  return startPayment({
    user, purpose: 'tool_report', amount: pricing.toolPrice(tool.type), description: `${tool.name} report`, meta: { toolType: tool.type }, couponCode,
  });
}

// Reserve a paid, unspent payment for one report. Atomic: two requests cannot spend it twice.
async function claimToolPayment({ user, toolType, paymentId }) {
  const payment = mongoose.isValidObjectId(paymentId) && await Payment.findOneAndUpdate(
    {
      _id: paymentId, user: user._id, purpose: 'tool_report', 'meta.toolType': toolType, status: 'paid', consumedAt: null,
    },
    { consumedAt: new Date() },
    { new: true },
  );
  if (!payment) {
    throw new ApiError(402, `Payment of Rs ${pricing.toolPrice(toolType)} is required to generate a report.`).withCode('PAYMENT_REQUIRED');
  }
  return payment;
}

const releaseToolPayment = (payment) => Payment.updateOne({ _id: payment._id }, { $set: { consumedAt: null } });

// ---- videos and series ----------------------------------------------------------------------

// Can this user watch the video: free, bought directly, or bought inside a series?
async function hasVideoAccess(userId, video) {
  if (!video.price) return true;
  if (await Purchase.exists({ buyer: userId, video: video._id })) return true;
  const series = await VideoSeries.find({ videos: video._id }).select('_id').lean();
  if (!series.length) return false;
  return Boolean(await Purchase.exists({ buyer: userId, series: { $in: series.map((s) => s._id) } }));
}

// For lists: ids (as strings) of the given videos this user may watch
async function accessibleVideoIds(userId, videos) {
  const ids = videos.map((v) => v._id);
  const [direct, seriesBought] = await Promise.all([
    Purchase.find({ buyer: userId, kind: 'video', video: { $in: ids } }).select('video').lean(),
    Purchase.find({ buyer: userId, kind: 'series' }).select('series').lean(),
  ]);
  const owned = new Set(direct.map((p) => String(p.video)));
  if (seriesBought.length) {
    const series = await VideoSeries.find({ _id: { $in: seriesBought.map((p) => p.series) }, videos: { $in: ids } }).select('videos').lean();
    series.forEach((s) => s.videos.forEach((id) => owned.add(String(id))));
  }
  return owned;
}

async function startVideoPayment({ user, videoId, couponCode }) {
  const video = await Video.findOne({ _id: videoId, status: 'published' });
  if (!video) throw ApiError.notFound('Video not found');
  if (!video.price) throw ApiError.badRequest('This video is free');
  if (await hasVideoAccess(user._id, video)) throw ApiError.conflict('You already have access to this video');
  return startPayment({
    user, purpose: 'video', amount: video.price, description: video.title, meta: { video: video._id }, couponCode,
  });
}

async function startSeriesPayment({ user, seriesId, couponCode }) {
  const series = await VideoSeries.findOne({ _id: seriesId, status: 'published' });
  if (!series) throw ApiError.notFound('Series not found');
  if (await Purchase.exists({ buyer: user._id, series: series._id })) throw ApiError.conflict('You already own this series');
  return startPayment({
    user, purpose: 'series', amount: series.price, description: `${series.title} (series)`, meta: { series: series._id }, couponCode,
  });
}

// ---- paid events ---------------------------------------------------------------------------

async function startEventPayment({ user, eventId, couponCode }) {
  const event = await Event.findOne({ _id: eventId, status: 'published', ...(await events.visibilityFilter(user)) });
  if (!event) throw ApiError.notFound('Event not found');
  if (!event.price) throw ApiError.badRequest('This event is free. Register directly.');
  if (event.endsAt < new Date()) throw ApiError.badRequest('This event has already ended');
  if (await EventRegistration.exists({ event: event._id, user: user._id, status: { $in: ['registered', 'attended'] } })) {
    throw ApiError.conflict('You are already registered');
  }
  if (event.capacity && (await events.registeredCount(event._id)) >= event.capacity) throw ApiError.conflict('This event is full');
  return startPayment({
    user, purpose: 'event', amount: event.price, description: `${event.title} (ticket)`, meta: { event: event._id }, couponCode,
  });
}

// ---- mentoring sessions --------------------------------------------------------------------

async function startSessionPayment({ user, sessionId, couponCode }) {
  const session = await MentoringSession.findById(sessionId);
  if (!session || !user.startup?.equals(session.startup)) throw ApiError.notFound('Session not found');
  if (session.status !== 'confirmed' || session.paymentStatus !== 'pending') {
    throw ApiError.badRequest('This session is not waiting for payment');
  }
  if (session.scheduledAt < new Date()) throw ApiError.badRequest('This session time has already passed');
  return startPayment({
    user, purpose: 'session', amount: session.price, description: `${session.topic} (mentoring session)`, meta: { session: session._id }, couponCode,
  });
}

// Paid session -> Purchase (mentor earns 80%) + session marked paid. Idempotent.
async function fulfilSession(payment) {
  const already = await Purchase.findOne({ payment: payment._id });
  if (already) return already;
  const session = await MentoringSession.findById(payment.meta.session);
  if (!session) {
    console.error('[payment] paid session no longer exists, refund needed', payment._id);
    return null;
  }
  if (session.status !== 'confirmed') {
    // Cancelled while the payment was in flight: flag it so the admin refunds it
    session.paymentStatus = 'refund_due';
    session.payment = payment._id;
    await session.save();
    return null;
  }
  let purchase;
  try {
    purchase = await Purchase.create({
      buyer: payment.user,
      startup: session.startup,
      kind: 'session',
      session: session._id,
      mentor: session.mentor,
      title: session.topic,
      amount: payment.amount,
      payment: payment._id,
      ...splitPayment(payment),
    });
  } catch (err) {
    if (err.code !== 11000) throw err;
    return Purchase.findOne({ payment: payment._id });
  }
  session.paymentStatus = 'paid';
  session.payment = payment._id;
  await session.save();
  const mentoring = require('./mentoring.service'); // lazy: mentoring.service does not depend on payments
  const [mentor, contact] = await Promise.all([mentoring.mentorContact(session), mentoring.startupContact(session)]);
  await mentoring.tell(mentor.id, mentor.email, {
    title: `Session paid: ${session.topic}`,
    lines: [`${contact.name} paid ${mentoring.money(payment.amount)} for the session on ${mentoring.when(session.scheduledAt)}.`],
    link: mentoring.SESSIONS_LINK.mentor,
  });
  await mentoring.tell(contact.id, contact.email, {
    title: `Payment received: ${session.topic}`,
    lines: ['Your session is confirmed. Open the Mentoring page for the meeting details.'],
    link: mentoring.SESSIONS_LINK.startup,
  });
  return purchase;
}

// ---- confirmation ---------------------------------------------------------------------------

// Paid ticket -> registration + Purchase (organiser earns 90%, platform keeps 10%). Idempotent like fulfil().
async function fulfilEvent(payment) {
  const already = await Purchase.findOne({ payment: payment._id });
  if (already) return already;
  const event = await Event.findById(payment.meta.event);
  const user = await User.findById(payment.user);
  const organizer = event && await User.findById(event.organizer).select('role');
  if (!event || !user) {
    console.error('[payment] paid event or buyer no longer exists, refund needed', payment._id);
    return null;
  }
  try {
    await events.register(event, user, { paid: true });
  } catch (err) {
    if (err.message !== 'You are already registered') {
      console.error('[payment] paid ticket could not be registered, refund needed', payment._id, err.message);
      return null;
    }
  }
  const startup = await Startup.findOne({ owner: payment.user }).select('_id').lean();
  try {
    return await Purchase.create({
      buyer: payment.user,
      startup: startup?._id,
      kind: 'event',
      event: event._id,
      mentor: event.organizer,
      title: event.title,
      amount: payment.amount,
      payment: payment._id,
      ...splitPayment(payment, organizer?.role === 'admin' ? 100 : pricing.EVENT_FEE_PERCENT),
    });
  } catch (err) {
    if (err.code === 11000) return Purchase.findOne({ payment: payment._id });
    throw err;
  }
}

// Paid -> create the Purchase. Idempotent: the unique index on Purchase.payment absorbs repeats
// (the checkout callback and the webhook both land here, in either order).
async function fulfil(payment) {
  if (payment.purpose === 'tool_report') return null;
  if (payment.purpose === 'event') return fulfilEvent(payment);
  if (payment.purpose === 'session') return fulfilSession(payment);
  const isSeries = payment.purpose === 'series';
  const item = isSeries ? await VideoSeries.findById(payment.meta.series) : await Video.findById(payment.meta.video);
  if (!item) {
    console.error('[payment] paid item no longer exists', payment._id);
    return null;
  }
  const startup = await Startup.findOne({ owner: payment.user }).select('_id').lean();
  try {
    return await Purchase.create({
      buyer: payment.user,
      startup: startup?._id,
      kind: payment.purpose,
      ...(isSeries ? { series: item._id } : { video: item._id }),
      mentor: item.mentor,
      title: item.title,
      amount: payment.amount,
      payment: payment._id,
      ...splitPayment(payment),
    });
  } catch (err) {
    if (err.code === 11000) return Purchase.findOne({ payment: payment._id });
    throw err;
  }
}

// created -> paid exactly once, then fulfil. 'failed' counts too: Checkout lets the buyer retry the same order.
async function markPaid(orderId, paymentId) {
  const payment = await Payment.findOneAndUpdate(
    { razorpayOrderId: orderId, status: { $in: ['created', 'failed'] } },
    { status: 'paid', razorpayPaymentId: paymentId, paidAt: new Date() },
    { new: true },
  ) || await Payment.findOne({ razorpayOrderId: orderId });
  if (!payment) throw ApiError.notFound('Payment not found');
  if (payment.status === 'paid') await fulfil(payment);
  return payment;
}

// Called by the browser after Razorpay Checkout succeeds
async function confirmCheckout(user, { orderId, paymentId, signature }) {
  const payment = await Payment.findOne({ razorpayOrderId: orderId, user: user._id });
  if (!payment) throw ApiError.notFound('Payment not found');
  if (!razorpay.verifyCheckoutSignature({ orderId, paymentId, signature })) {
    throw ApiError.badRequest('Payment could not be verified').withCode('PAYMENT_VERIFICATION_FAILED');
  }
  return markPaid(orderId, paymentId);
}

// Razorpay -> us, in case the browser closed before confirmCheckout ran
async function handleWebhook(event) {
  const entity = event?.payload?.payment?.entity;
  if (!entity?.order_id) return;
  if (['payment.captured', 'order.paid'].includes(event.event)) {
    await markPaid(entity.order_id, entity.id).catch((err) => {
      if (err.statusCode !== 404) throw err; // an order that is not ours
    });
  } else if (event.event === 'payment.failed') {
    await Payment.updateOne({ razorpayOrderId: entity.order_id, status: 'created' }, { status: 'failed' });
  }
}

module.exports = {
  splitAmount, startToolPayment, claimToolPayment, releaseToolPayment,
  startVideoPayment, startSeriesPayment, startEventPayment, startSessionPayment, hasVideoAccess, accessibleVideoIds,
  confirmCheckout, handleWebhook,
};
