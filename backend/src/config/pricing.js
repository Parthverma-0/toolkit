// Prices and platform share, in whole rupees. One place so the API, the validators and the
// frontend (via GET /api/payments/pricing) all agree.
module.exports = {
  TOOL_REPORT_PRICE: Number(process.env.TOOL_REPORT_PRICE) || 200,
  VIDEO_MIN_PRICE: 499,
  VIDEO_MAX_PRICE: 5000,
  SERIES_MAX_PRICE: 5000,
  SERIES_MAX_VIDEOS: 10,
  SERIES_MIN_VIDEOS: 2,
  PLATFORM_FEE_PERCENT: Number(process.env.PLATFORM_FEE_PERCENT) || 20,
};
