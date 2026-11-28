// A mentor's video sales, balance and payout details
const router = require('express').Router();
const { body } = require('express-validator');
const earnings = require('../controllers/earnings.controller');
const validate = require('../middlewares/validate.middleware');
const { protect, authorize } = require('../middlewares/auth.middleware');

router.use(protect, authorize('mentor'));

router.get('/', earnings.getMyEarnings);
router.put(
  '/payout-details',
  body('accountHolder').optional({ values: 'falsy' }).isString().trim().isLength({ max: 100 }),
  body('upiId').optional({ values: 'falsy' }).isString().trim().matches(/^[\w.\-]{2,}@[a-zA-Z]{2,}$/).withMessage('Enter a valid UPI id, e.g. name@bank'),
  body('bankName').optional({ values: 'falsy' }).isString().trim().isLength({ max: 100 }),
  body('accountNumber').optional({ values: 'falsy' }).isString().trim().matches(/^\d{6,20}$/).withMessage('Enter a valid account number'),
  body('ifsc').optional({ values: 'falsy' }).isString().trim().matches(/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/).withMessage('Enter a valid IFSC code'),
  validate,
  earnings.savePayoutDetails,
);

module.exports = router;
