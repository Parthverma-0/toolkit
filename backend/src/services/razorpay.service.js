// Razorpay REST client (orders + signature checks). No SDK: Node fetch + crypto.
// Docs: https://razorpay.com/docs/api/orders/
const crypto = require('crypto');
const config = require('../config');
const ApiError = require('../utils/ApiError');

const API = 'https://api.razorpay.com/v1';

const isConfigured = () => Boolean(config.razorpay.keyId && config.razorpay.keySecret);

const notConfigured = () => new ApiError(503, 'Payments are not set up yet. Please try again later.').withCode('PAYMENTS_NOT_CONFIGURED');

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');

// amountRupees -> an INR order (Razorpay wants paise)
async function createOrder({ amountRupees, receipt, notes }) {
  if (!isConfigured()) throw notConfigured();
  let res;
  try {
    res = await fetch(`${API}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${config.razorpay.keyId}:${config.razorpay.keySecret}`).toString('base64')}`,
      },
      body: JSON.stringify({ amount: Math.round(amountRupees * 100), currency: 'INR', receipt: String(receipt).slice(0, 40), notes }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err) {
    console.error('[razorpay] order request failed', err.message);
    throw new ApiError(502, 'Could not reach the payment provider. Please try again.').withCode('PAYMENT_PROVIDER_ERROR');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('[razorpay] order failed', res.status, data?.error?.description);
    throw new ApiError(502, 'Could not start the payment. Please try again.').withCode('PAYMENT_PROVIDER_ERROR');
  }
  return data; // { id, amount, currency, ... }
}

// Checkout success callback: signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret)
const verifyCheckoutSignature = ({ orderId, paymentId, signature }) => Boolean(
  isConfigured() && orderId && paymentId && signature
  && safeEqual(hmac(config.razorpay.keySecret, `${orderId}|${paymentId}`), signature),
);

// Webhook: signature = HMAC_SHA256(raw request body, webhook secret)
const verifyWebhookSignature = (rawBody, signature) => Boolean(
  config.razorpay.webhookSecret && rawBody && signature
  && safeEqual(hmac(config.razorpay.webhookSecret, rawBody), signature),
);

module.exports = { isConfigured, notConfigured, createOrder, verifyCheckoutSignature, verifyWebhookSignature };
