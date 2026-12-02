// Checks a coupon code against a price and works out the discount. Used for the live preview
// (POST /payments/coupons/validate) and again, authoritatively, when an order is created.
const { Coupon, Payment } = require('../models');
const ApiError = require('../utils/ApiError');

const invalid = (message) => ApiError.badRequest(message).withCode('COUPON_INVALID');

const normalize = (code) => String(code || '').trim().toUpperCase();

// Returns { coupon, discount, final } or throws COUPON_INVALID with a message the buyer can read.
// The buyer always pays at least Rs 1 (Razorpay cannot take a zero order).
async function quote({ user, code, purpose, amount }) {
  const clean = normalize(code);
  if (!clean) throw invalid('Enter a coupon code');
  const coupon = await Coupon.findOne({ code: clean });
  if (!coupon || !coupon.active) throw invalid('This coupon code is not valid');

  const now = new Date();
  if (coupon.validFrom && coupon.validFrom > now) throw invalid('This coupon is not active yet');
  if (coupon.validUntil && coupon.validUntil < now) throw invalid('This coupon has expired');
  if (coupon.appliesTo?.length && !coupon.appliesTo.includes(purpose)) throw invalid('This coupon does not apply to this purchase');
  const priced = Number.isFinite(amount);
  if (priced && amount < (coupon.minAmount || 0)) throw invalid(`This coupon needs a purchase of at least Rs ${coupon.minAmount}`);

  const [used, usedByUser] = await Promise.all([
    coupon.maxUses ? Payment.countDocuments({ coupon: coupon._id, status: 'paid' }) : 0,
    Payment.countDocuments({ coupon: coupon._id, user: user._id, status: 'paid' }),
  ]);
  if (coupon.maxUses && used >= coupon.maxUses) throw invalid('This coupon has been fully used');
  if (usedByUser >= (coupon.perUserLimit || 1)) throw invalid('You have already used this coupon');

  if (!priced) return { coupon, discount: null, final: null }; // only checking that the code can be used
  let discount = coupon.discountType === 'percent' ? Math.floor((amount * Math.min(coupon.value, 100)) / 100) : coupon.value;
  if (coupon.discountType === 'percent' && coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
  discount = Math.min(discount, amount - 1);
  if (discount <= 0) throw invalid('This coupon gives no discount on this purchase');
  return { coupon, discount, final: amount - discount };
}

module.exports = { quote, normalize };
