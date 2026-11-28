const jwt = require('jsonwebtoken');
const config = require('../config');

const ACCESS_COOKIE = 'accessToken';
const REFRESH_COOKIE = 'refreshToken';
const REFRESH_PATH = '/api/auth';

// mfa = true once the admin has passed the authenticator step; admin routes refuse tokens without it
const signAccessToken = (user, mfa) =>
  jwt.sign({ sub: user.id, role: user.role, ...(mfa && { mfa: true }) }, config.jwt.accessSecret, { expiresIn: config.jwt.accessExpiresIn });

// tv = tokenVersion; bumping it on the user invalidates all refresh tokens
const signRefreshToken = (user, mfa) =>
  jwt.sign({ sub: user.id, tv: user.tokenVersion, ...(mfa && { mfa: true }) }, config.jwt.refreshSecret, { expiresIn: config.jwt.refreshExpiresIn });

// Short-lived proof that the Google step passed, exchanged for a session after the authenticator code
const signMfaChallenge = (user) =>
  jwt.sign({ sub: user.id, purpose: 'admin-mfa' }, config.jwt.accessSecret, { expiresIn: '10m' });

const verifyMfaChallenge = (token) => {
  const payload = jwt.verify(token, config.jwt.accessSecret);
  if (payload.purpose !== 'admin-mfa') throw new Error('wrong token');
  return payload;
};

const verifyAccessToken = (token) => jwt.verify(token, config.jwt.accessSecret);

const verifyRefreshToken = (token) => jwt.verify(token, config.jwt.refreshSecret);

const baseCookie = () => ({
  httpOnly: true,
  secure: config.cookie.secure,
  sameSite: config.cookie.sameSite,
});

const toMs = (expiresIn) => {
  const match = /^(\d+)([smhd])$/.exec(expiresIn);
  if (!match) return undefined;
  const unit = { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[match[2]];
  return Number(match[1]) * unit;
};

const setAuthCookies = (res, user, { mfa = false } = {}) => {
  res.cookie(ACCESS_COOKIE, signAccessToken(user, mfa), { ...baseCookie(), maxAge: toMs(config.jwt.accessExpiresIn) });
  res.cookie(REFRESH_COOKIE, signRefreshToken(user, mfa), {
    ...baseCookie(),
    path: REFRESH_PATH,
    maxAge: toMs(config.jwt.refreshExpiresIn),
  });
};

const clearAuthCookies = (res) => {
  res.clearCookie(ACCESS_COOKIE, baseCookie());
  res.clearCookie(REFRESH_COOKIE, { ...baseCookie(), path: REFRESH_PATH });
};

module.exports = {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  verifyAccessToken,
  verifyRefreshToken,
  signMfaChallenge,
  verifyMfaChallenge,
  setAuthCookies,
  clearAuthCookies,
};
