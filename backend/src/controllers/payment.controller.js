const { Payment } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const pricing = require('../config/pricing');
const payments = require('../services/payment.service');
const razorpay = require('../services/razorpay.service');
const { findTool } = require('../config/tools');

// GET /api/payments/pricing
const getPricing = (req, res) => res.json({
  success: true,
  data: {
    toolReport: pricing.TOOL_REPORT_PRICE,
    videoMin: pricing.VIDEO_MIN_PRICE,
    videoMax: pricing.VIDEO_MAX_PRICE,
    seriesMax: pricing.SERIES_MAX_PRICE,
    seriesMaxVideos: pricing.SERIES_MAX_VIDEOS,
    seriesMinVideos: pricing.SERIES_MIN_VIDEOS,
    platformFeePercent: pricing.PLATFORM_FEE_PERCENT,
    eventFeePercent: pricing.EVENT_FEE_PERCENT,
    eventMin: pricing.EVENT_MIN_PRICE,
    eventMax: pricing.EVENT_MAX_PRICE,
    sessionFeePercent: pricing.PLATFORM_FEE_PERCENT,
    offeringMax: pricing.OFFERING_MAX_PRICE,
    enabled: razorpay.isConfigured(),
  },
});

// POST /api/payments/tool-orders { toolType }
// Answers either a Razorpay order to open in Checkout, or { credit } when an earlier payment is unspent
const createToolOrder = asyncHandler(async (req, res) => {
  const tool = findTool(req.body.toolType);
  if (!tool) throw ApiError.notFound('Tool not found');
  res.status(201).json({ success: true, data: await payments.startToolPayment({ user: req.user, tool }) });
});

// POST /api/payments/video-orders { videoId }
const createVideoOrder = asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, data: await payments.startVideoPayment({ user: req.user, videoId: req.body.videoId }) });
});

// POST /api/payments/series-orders { seriesId }
const createSeriesOrder = asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, data: await payments.startSeriesPayment({ user: req.user, seriesId: req.body.seriesId }) });
});

// POST /api/payments/event-orders { eventId }
const createEventOrder = asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, data: await payments.startEventPayment({ user: req.user, eventId: req.body.eventId }) });
});

// POST /api/payments/session-orders { sessionId }
const createSessionOrder = asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, data: await payments.startSessionPayment({ user: req.user, sessionId: req.body.sessionId }) });
});

// POST /api/payments/verify { razorpay_order_id, razorpay_payment_id, razorpay_signature }
const verify = asyncHandler(async (req, res) => {
  const payment = await payments.confirmCheckout(req.user, {
    orderId: req.body.razorpay_order_id,
    paymentId: req.body.razorpay_payment_id,
    signature: req.body.razorpay_signature,
  });
  res.json({
    success: true,
    data: { paymentId: payment._id, purpose: payment.purpose, status: payment.status, video: payment.meta?.video, series: payment.meta?.series, event: payment.meta?.event, session: payment.meta?.session },
  });
});

// GET /api/payments/mine  (startup's own receipts)
const listMine = asyncHandler(async (req, res) => {
  const rows = await Payment.find({ user: req.user._id, status: 'paid' }).sort({ paidAt: -1 }).limit(100)
    .select('purpose amount description paidAt razorpayPaymentId consumedAt').lean();
  res.json({ success: true, data: rows });
});

// POST /api/payments/webhook  (Razorpay -> us; no login, authenticated by signature)
const webhook = asyncHandler(async (req, res) => {
  if (!razorpay.verifyWebhookSignature(req.rawBody, req.get('x-razorpay-signature'))) {
    throw ApiError.badRequest('Invalid signature');
  }
  await payments.handleWebhook(req.body);
  res.json({ success: true });
});

module.exports = {
  getPricing, createToolOrder, createVideoOrder, createSeriesOrder, createEventOrder, createSessionOrder, verify, listMine, webhook,
};
