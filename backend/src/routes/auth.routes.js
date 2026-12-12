const router = require('express').Router();
const { body } = require('express-validator');
const auth = require('../controllers/auth.controller');
const validators = require('../validators/auth.validator');
const validate = require('../middlewares/validate.middleware');
const { protect } = require('../middlewares/auth.middleware');
const { authLimiter, otpSendLimiter } = require('../middlewares/rateLimit.middleware');

router.use(authLimiter);

router.post('/google', validators.googleAuth, validate, auth.googleAuth);
router.get('/options', auth.options);
router.post(
  '/review-login',
  body('email').isString().isLength({ max: 200 }),
  body('password').isString().isLength({ min: 1, max: 200 }),
  validate,
  auth.reviewLogin,
);
router.post('/mfa/setup', body('challenge').isString().notEmpty(), validate, auth.mfaSetup);
router.post(
  '/mfa/verify',
  body('challenge').isString().notEmpty(),
  body('code').optional().isString().isLength({ max: 12 }),
  body('recoveryCode').optional().isString().isLength({ max: 20 }),
  body().custom((b) => Boolean(b.code || b.recoveryCode)).withMessage('Enter your 6-digit code'),
  validate,
  auth.mfaVerify,
);
router.post('/refresh', auth.refresh);
router.post('/logout', auth.logout);
router.post('/logout-all', protect, auth.logoutAll);
router.get('/me', protect, auth.me);

router.post('/otp/send', protect, otpSendLimiter, validators.sendOtp, validate, auth.sendOtp);
router.post('/otp/verify', protect, validators.verifyOtp, validate, auth.verifyOtp);

module.exports = router;
