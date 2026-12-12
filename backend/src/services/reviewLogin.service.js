const crypto = require('crypto');
const { User } = require('../models');
const ApiError = require('../utils/ApiError');

// Temporary email + password sign-in for ONE account, used only so a payment-gateway reviewer can log in.
// Off unless both REVIEW_LOGIN_EMAIL and REVIEW_LOGIN_PASSWORD are set. The password lives only in the
// environment (nothing stored in the database); unset the variables to remove the option.
const config = () => {
  const email = (process.env.REVIEW_LOGIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.REVIEW_LOGIN_PASSWORD || '';
  return email && password ? { email, password } : null;
};

const isEnabled = () => Boolean(config());

const sameSecret = (a, b) => {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
};

const signInReviewer = async (email, password) => {
  const cfg = config();
  if (!cfg) throw ApiError.notFound('Not found');
  const emailOk = sameSecret(String(email || '').trim().toLowerCase(), cfg.email);
  const passOk = sameSecret(password || '', cfg.password);
  if (!emailOk || !passOk) throw ApiError.unauthorized('Incorrect email or password');

  let user = await User.findOne({ email: cfg.email }).select('+tokenVersion');
  if (!user) {
    user = await User.create({
      name: 'Review Account', email: cfg.email, role: 'startup', isEmailVerified: true, lastLoginAt: new Date(),
    });
    user.tokenVersion = 0;
  }
  // Never a back door into privileged or restricted accounts
  if (user.role !== 'startup') throw ApiError.forbidden('This sign-in is not available for this account');
  if (user.status === 'suspended') throw ApiError.forbidden('Your account has been suspended').withCode('ACCOUNT_SUSPENDED');
  if (user.status !== 'active') user.status = 'active';
  user.lastLoginAt = new Date();
  await user.save();
  return user;
};

module.exports = { isEnabled, signInReviewer };
