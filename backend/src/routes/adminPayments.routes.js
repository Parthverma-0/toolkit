// Mounted at /api/admin/payments (admin login is applied by the parent admin router)
const router = require('express').Router();
const { body, param, query } = require('express-validator');
const earnings = require('../controllers/earnings.controller');
const validate = require('../middlewares/validate.middleware');

router.get('/overview', earnings.adminOverview);

router.post('/sessions/:id/refunded', param('id').isMongoId(), validate, earnings.markSessionRefunded);

router.route('/payouts')
  .get(query('mentor').optional().isMongoId(), validate, earnings.listPayouts)
  .post(
    body('mentor').isMongoId(),
    body('amount').isFloat({ min: 1 }).toFloat(),
    body('reference').optional({ values: 'falsy' }).isString().trim().isLength({ max: 100 }),
    body('note').optional({ values: 'falsy' }).isString().trim().isLength({ max: 500 }),
    validate,
    earnings.createPayout,
  );

module.exports = router;
