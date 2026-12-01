const router = require('express').Router();
const { body } = require('express-validator');
const payment = require('../controllers/payment.controller');
const validate = require('../middlewares/validate.middleware');
const { protect, authorize } = require('../middlewares/auth.middleware');
const { requireCompleteProfile } = require('../middlewares/startup.middleware');
const { paymentLimiter } = require('../middlewares/rateLimit.middleware');

// Razorpay calls this without a login; it is checked by signature instead
router.post('/webhook', payment.webhook);

router.use(protect);

router.get('/pricing', payment.getPricing);

// Only startups buy things
router.use(authorize('startup'));

router.get('/mine', payment.listMine);
router.post('/tool-orders', paymentLimiter, requireCompleteProfile, body('toolType').isString(), validate, payment.createToolOrder);
router.post('/video-orders', paymentLimiter, requireCompleteProfile, body('videoId').isMongoId(), validate, payment.createVideoOrder);
router.post('/series-orders', paymentLimiter, requireCompleteProfile, body('seriesId').isMongoId(), validate, payment.createSeriesOrder);
router.post('/event-orders', paymentLimiter, requireCompleteProfile, body('eventId').isMongoId(), validate, payment.createEventOrder);
router.post('/session-orders', paymentLimiter, requireCompleteProfile, body('sessionId').isMongoId(), validate, payment.createSessionOrder);
router.post(
  '/verify',
  body('razorpay_order_id').isString().notEmpty(),
  body('razorpay_payment_id').isString().notEmpty(),
  body('razorpay_signature').isString().notEmpty(),
  validate,
  payment.verify,
);

module.exports = router;
