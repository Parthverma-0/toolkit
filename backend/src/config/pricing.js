// Prices and platform share, in whole rupees. One place so the API, the validators and the
// frontend (via GET /api/payments/pricing) all agree.
const TOOL_PREMIUM_PRICE = Number(process.env.TOOL_PREMIUM_PRICE) || 599;
const TOOL_REPORT_PRICE = Number(process.env.TOOL_REPORT_PRICE) || 199;
const TOOL_PREMIUM_TYPES = ['financial_projections', 'pitch_deck_review'];

// Tool reports are free for now. Set TOOL_PAYWALL=on to charge the prices above again.
const TOOL_PAYWALL = process.env.TOOL_PAYWALL === 'on';

module.exports = {
  TOOL_PAYWALL,
  // Tool reports: Rs 199 each, Rs 599 for the two heavy ones (financial projections, pitch deck review)
  TOOL_REPORT_PRICE,
  TOOL_PREMIUM_PRICE,
  TOOL_PREMIUM_TYPES,
  toolPrice: (type) => {
    if (!TOOL_PAYWALL) return 0;
    return TOOL_PREMIUM_TYPES.includes(type) ? TOOL_PREMIUM_PRICE : TOOL_REPORT_PRICE;
  },
  VIDEO_MIN_PRICE: 499,
  VIDEO_MAX_PRICE: 5000,
  SERIES_MAX_PRICE: 5000,
  SERIES_MAX_VIDEOS: 10,
  SERIES_MIN_VIDEOS: 2,
  // Paid events: the platform keeps 10% of every ticket
  EVENT_FEE_PERCENT: Number(process.env.EVENT_FEE_PERCENT) || 10,
  EVENT_MIN_PRICE: 50,
  EVENT_MAX_PRICE: 50000,
  // Mentoring offerings (a topic sold for a fixed time): price per offering, 0 = free
  OFFERING_MAX_PRICE: 50000,
  OFFERING_MAX_PER_MENTOR: 15,
  PLATFORM_FEE_PERCENT: Number(process.env.PLATFORM_FEE_PERCENT) || 20,
};
