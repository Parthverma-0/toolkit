// Orders, confirmation and fulfilment for everything sold on ToolKit:
// AI tool reports (Rs 200 each) and mentor videos / series (platform keeps 20%).
const {
  Payment, Purchase, Video, VideoSeries, Startup,
} = require('../models');
const mongoose = require('mongoose');
const config = require('../config');
const razorpay = require('./razorpay.service');
const pricing = require('../config/pricing');
const ApiError = require('../utils/ApiError');

const round2 = (n) => Math.round(n * 100) / 100;

// Platform fee on whole rupees; the mentor gets the remainder so the two always add up
const splitAmount = (amount) => {
  const platformFee = round2((amount * pricing.PLATFORM_FEE_PERCENT) / 100);
  return { feePercent: pricing.PLATFORM_FEE_PERCENT, platformFee, mentorEarning: round2(amount - platformFee) };
};

async function startPayment({ user, purpose, amount, description, meta }) {
  if (!razorpay.isConfigured()) throw razorpay.notConfigured();
  const order = await razorpay.createOrder({
    amountRupees: amount,
    receipt: `tk_${Date.now()}_${String(user._id).slice(-6)}`,
    notes: { purpose, user: String(user._id), ...Object.fromEntries(Object.entries(meta || {}).map(([k, v]) => [k, String(v)])) },
  });
  const payment = await Payment.create({
    user: user._id, purpose, amount, description, meta, razorpayOrderId: order.id,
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

async function startToolPayment({ user, tool }) {
  const credit = await findUnusedToolPayment(user, tool.type);
  if (credit) return { credit: credit._id, amount: credit.amount };
  return startPayment({
    user, purpose: 'tool_report', amount: pricing.TOOL_REPORT_PRICE, description: `${tool.name} report`, meta: { toolType: tool.type },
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
    throw new ApiError(402, `Payment of Rs ${pricing.TOOL_REPORT_PRICE} is required to generate a report.`).withCode('PAYMENT_REQUIRED');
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

async function startVideoPayment({ user, videoId }) {
  const video = await Video.findOne({ _id: videoId, status: 'published' });
  if (!video) throw ApiError.notFound('Video not found');
  if (!video.price) throw ApiError.badRequest('This video is free');
  if (await hasVideoAccess(user._id, video)) throw ApiError.conflict('You already have access to this video');
  return startPayment({
    user, purpose: 'video', amount: video.price, description: video.title, meta: { video: video._id },
  });
}

async function startSeriesPayment({ user, seriesId }) {
  const series = await VideoSeries.findOne({ _id: seriesId, status: 'published' });
  if (!series) throw ApiError.notFound('Series not found');
  if (await Purchase.exists({ buyer: user._id, series: series._id })) throw ApiError.conflict('You already own this series');
  return startPayment({
    user, purpose: 'series', amount: series.price, description: `${series.title} (series)`, meta: { series: series._id },
  });
}

// ---- confirmation ---------------------------------------------------------------------------

// Paid -> create the Purchase. Idempotent: the unique index on Purchase.payment absorbs repeats
// (the checkout callback and the webhook both land here, in either order).
async function fulfil(payment) {
  if (payment.purpose === 'tool_report') return null;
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
      ...splitAmount(payment.amount),
    });
  } catch (err) {
    if (err.code === 11000) return Purchase.findOne({ payment: payment._id });
    throw err;
  }
}

// created -> paid exactly once, then fulfil
async function markPaid(orderId, paymentId) {
  const payment = await Payment.findOneAndUpdate(
    { razorpayOrderId: orderId, status: 'created' },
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
  startVideoPayment, startSeriesPayment, hasVideoAccess, accessibleVideoIds,
  confirmCheckout, handleWebhook,
};
