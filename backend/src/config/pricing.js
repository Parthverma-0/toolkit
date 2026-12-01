// Prices and platform share, in whole rupees. One place so the API, the validators and the
// frontend (via GET /api/payments/pricing) all agree.
module.exports = {
  TOOL_REPORT_PRICE: Number(process.env.TOOL_REPORT_PRICE) || 200,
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
