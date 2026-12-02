const router = require('express').Router();
const { body } = require('express-validator');
const payment = require('../controllers/payment.controller');
const validate = require('../middlewares/validate.middleware');
const { protect, authorize } = require('../middlewares/auth.middleware');
const { requireCompleteProfile, requireCompleteProfileIfStartup } = require('../middlewares/startup.middleware');
const { paymentLimiter } = require('../middlewares/rateLimit.middleware');

// Razorpay calls this without a login; it is checked by signature instead
router.post('/webhook', payment.webhook);

router.use(protect);

router.get('/pricing', payment.getPricing);

router.post(
  '/coupons/validate',
  authorize('startup', 'mentor'),
  body('code').isString().trim().notEmpty(),
  body('purpose').isIn(['tool_report', 'video', 'series', 'event', 'session']),
  body('amount').optional().isFloat({ min: 1 }),
  validate,
  payment.validateCoupon,
);

// Tool reports are bought by startups and mentors; checking a payment works for both
router.post('/tool-orders', authorize('startup', 'mentor'), paymentLimiter, requireCompleteProfileIfStartup, body('toolType').isString(), validate, payment.createToolOrder);
router.post(
  '/verify',
  authorize('startup', 'mentor'),
  body('razorpay_order_id').isString().notEmpty(),
  body('razorpay_payment_id').isString().notEmpty(),
  body('razorpay_signature').isString().notEmpty(),
  validate,
  payment.verify,
);

// Everything else is sold to startups only
router.use(authorize('startup'));

router.get('/mine', payment.listMine);
router.post('/video-orders', paymentLimiter, requireCompleteProfile, body('videoId').isMongoId(), validate, payment.createVideoOrder);
router.post('/series-orders', paymentLimiter, requireCompleteProfile, body('seriesId').isMongoId(), validate, payment.createSeriesOrder);
router.post('/event-orders', paymentLimiter, requireCompleteProfile, body('eventId').isMongoId(), validate, payment.createEventOrder);
router.post('/session-orders', paymentLimiter, requireCompleteProfile, body('sessionId').isMongoId(), validate, payment.createSessionOrder);
module.exports = router;
