const { User, Founder } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyGoogleIdToken } = require('../services/google.service');
const { signInWithGoogle, needsOnboarding } = require('../services/auth.service');
const { isEnabled: reviewLoginEnabled, signInReviewer } = require('../services/reviewLogin.service');
const otpService = require('../services/otp.service');
const totp = require('../services/totp.service');
const {
  REFRESH_COOKIE, verifyRefreshToken, setAuthCookies, clearAuthCookies, signMfaChallenge, verifyMfaChallenge,
} = require('../services/token.service');

const toPublicUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  avatar: user.avatar,
  phone: user.phone,
  isEmailVerified: user.isEmailVerified,
  isPhoneVerified: user.isPhoneVerified,
  incubator: user.incubator,
  incubatorRole: user.incubatorRole,
  startup: user.startup,
  status: user.status,
});

// POST /api/auth/google  { credential, intent?: 'login' | 'signup', role?, acquisition? }
// New email without role -> 200 { requiresRole: true } so the frontend shows the role picker,
// then calls again with the same credential + role.
const googleAuth = asyncHandler(async (req, res) => {
  const {
    credential, role, acquisition, intent,
  } = req.body;
  const profile = await verifyGoogleIdToken(credential);
  const result = await signInWithGoogle(profile, { role, acquisition, intent });

  if (result.requiresRole) {
    return res.json({ success: true, requiresRole: true, profile: result.profile });
  }

  // Admins get a session only after the authenticator step (see mfaSetup / mfaVerify)
  if (result.user.role === 'admin') {
    const full = await User.findById(result.user._id).select('mfa.enabled');
    return res.json({
      success: true,
      mfaRequired: true,
      mfaSetup: !full?.mfa?.enabled,
      challenge: signMfaChallenge(result.user),
    });
  }

  setAuthCookies(res, result.user);
  res.status(result.isNewUser ? 201 : 200).json({
    success: true,
    isNewUser: result.isNewUser,
    needsOnboarding: await needsOnboarding(result.user),
    user: toPublicUser(result.user),
  });
});

// POST /api/auth/review-login { email, password } - temporary single-account sign-in (see reviewLogin.service)
const reviewLogin = asyncHandler(async (req, res) => {
  const user = await signInReviewer(req.body.email, req.body.password);
  setAuthCookies(res, user);
  res.json({
    success: true, isNewUser: false, needsOnboarding: await needsOnboarding(user), user: toPublicUser(user),
  });
});

// GET /api/auth/options - lets the login page know whether to show the review form
const options = (req, res) => res.json({ success: true, reviewLogin: reviewLoginEnabled() });

// ---- admin two-step verification (authenticator app) ----------------------------------------

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

const loadAdminFromChallenge = async (challenge) => {
  let payload;
  try {
    payload = verifyMfaChallenge(challenge);
  } catch {
    throw ApiError.unauthorized('Your sign-in expired. Sign in with Google again.').withCode('MFA_CHALLENGE_EXPIRED');
  }
  const user = await User.findById(payload.sub).select('+mfa.secret +mfa.pendingSecret +mfa.recoveryCodes +mfa.lastStep +mfa.failedAttempts +mfa.lockedUntil');
  if (!user || user.role !== 'admin' || user.status !== 'active') throw ApiError.unauthorized('Account not available');
  return user;
};

const assertNotLocked = (user) => {
  if (user.mfa.lockedUntil && user.mfa.lockedUntil > new Date()) {
    throw new ApiError(429, 'Too many wrong codes. Try again in a few minutes.').withCode('MFA_LOCKED');
  }
};

const registerFailure = async (user) => {
  const attempts = (user.mfa.failedAttempts || 0) + 1;
  user.mfa.failedAttempts = attempts >= MAX_ATTEMPTS ? 0 : attempts;
  if (attempts >= MAX_ATTEMPTS) user.mfa.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60000);
  await user.save();
  throw ApiError.unauthorized('That code is not correct').withCode('MFA_INVALID_CODE');
};

// POST /api/auth/mfa/setup  { challenge }  -> a fresh secret to add to the authenticator app
const mfaSetup = asyncHandler(async (req, res) => {
  const user = await loadAdminFromChallenge(req.body.challenge);
  if (user.mfa.enabled) throw ApiError.conflict('Two-step verification is already set up').withCode('MFA_ALREADY_ENABLED');
  const secret = totp.generateSecret();
  user.mfa.pendingSecret = totp.encrypt(secret);
  await user.save();
  const issuer = 'FounderSpace Admin';
  res.json({ success: true, data: { secret, otpauthUri: totp.otpauthUri({ secret, account: user.email, issuer }) } });
});

// POST /api/auth/mfa/verify  { challenge, code } or { challenge, recoveryCode }
// First time (setup): confirms the app works, turns two-step on and returns recovery codes once.
const mfaVerify = asyncHandler(async (req, res) => {
  const { challenge, code, recoveryCode } = req.body;
  const user = await loadAdminFromChallenge(challenge);
  assertNotLocked(user);

  let recoveryCodes;
  if (!user.mfa.enabled) {
    if (!user.mfa.pendingSecret) throw ApiError.badRequest('Start the setup first').withCode('MFA_SETUP_REQUIRED');
    const step = totp.verifyCode(totp.decrypt(user.mfa.pendingSecret), code);
    if (step === null) return registerFailure(user);
    recoveryCodes = totp.generateRecoveryCodes();
    user.mfa.enabled = true;
    user.mfa.enabledAt = new Date();
    user.mfa.secret = user.mfa.pendingSecret;
    user.mfa.pendingSecret = undefined;
    user.mfa.recoveryCodes = recoveryCodes.map(totp.hashCode);
    user.mfa.lastStep = step;
  } else if (recoveryCode) {
    const hash = totp.hashCode(recoveryCode);
    if (!user.mfa.recoveryCodes.includes(hash)) return registerFailure(user);
    user.mfa.recoveryCodes = user.mfa.recoveryCodes.filter((h) => h !== hash); // each code works once
  } else {
    const step = totp.verifyCode(totp.decrypt(user.mfa.secret), code, { afterStep: user.mfa.lastStep });
    if (step === null) return registerFailure(user);
    user.mfa.lastStep = step; // the same code cannot be used twice
  }
  user.mfa.failedAttempts = 0;
  user.mfa.lockedUntil = undefined;
  user.lastLoginAt = new Date();
  await user.save();

  setAuthCookies(res, user, { mfa: true });
  res.json({
    success: true,
    needsOnboarding: false,
    user: toPublicUser(user),
    ...(recoveryCodes && { recoveryCodes }),
    recoveryCodesLeft: user.mfa.recoveryCodes.length,
  });
});

// POST /api/auth/refresh  (uses refresh cookie, rotates both tokens)
const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) throw ApiError.unauthorized('No refresh token');

  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    clearAuthCookies(res);
    throw ApiError.unauthorized('Session expired, please sign in again');
  }

  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user || user.status !== 'active' || user.tokenVersion !== payload.tv) {
    clearAuthCookies(res);
    throw ApiError.unauthorized('Session revoked, please sign in again');
  }

  setAuthCookies(res, user, { mfa: Boolean(payload.mfa) });
  res.json({ success: true, user: toPublicUser(user) });
});

// POST /api/auth/logout  (this device)
const logout = (req, res) => {
  clearAuthCookies(res);
  res.json({ success: true, message: 'Logged out' });
};

// POST /api/auth/logout-all  (revokes refresh tokens on every device)
const logoutAll = asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
  clearAuthCookies(res);
  res.json({ success: true, message: 'Logged out from all devices' });
});

// GET /api/auth/me
const me = asyncHandler(async (req, res) => {
  res.json({ success: true, needsOnboarding: await needsOnboarding(req.user), user: toPublicUser(req.user) });
});

// POST /api/auth/otp/send  { channel, target }
const sendOtp = asyncHandler(async (req, res) => {
  const { channel, target } = req.body;
  const result = await otpService.sendOtp({ userId: req.user._id, channel, target });
  res.json({ success: true, message: `OTP sent to ${target}`, ...result });
});

// POST /api/auth/otp/verify  { channel, target, code }
// Verifying a phone also saves it on the account. Verifying another email
// (e.g. startup email) just records proof for the profile step.
const verifyOtp = asyncHandler(async (req, res) => {
  const { channel, target, code } = req.body;
  await otpService.verifyOtp({ userId: req.user._id, channel, target, code });

  if (channel === 'phone') {
    req.user.phone = target;
    req.user.isPhoneVerified = true;
    await req.user.save();
    // Keep the primary founder profile in sync with the account's verified phone
    if (req.user.role === 'startup') {
      await Founder.updateOne({ user: req.user._id, isPrimary: true }, { phone: target, isPhoneVerified: true });
    }
  }

  res.json({ success: true, message: `${channel === 'phone' ? 'Phone' : 'Email'} verified`, user: toPublicUser(req.user) });
});

module.exports = {
  googleAuth, reviewLogin, options, mfaSetup, mfaVerify, refresh, logout, logoutAll, me, sendOtp, verifyOtp,
};
