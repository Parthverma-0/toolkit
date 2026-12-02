const { body, param } = require('express-validator');
const { Coupon, Payment } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { pick } = require('../utils/object');
const { normalize } = require('../services/coupon.service');

// Admin: discount coupons for tool reports, videos, series, event tickets and mentoring sessions.

const PURPOSES = Coupon.PURPOSES;
const FIELDS = ['description', 'discountType', 'value', 'maxDiscount', 'appliesTo', 'minAmount', 'maxUses', 'perUserLimit', 'validFrom', 'validUntil', 'active'];

const fields = (isCreate) => {
  const req = (chain) => (isCreate ? chain : chain.optional());
  return [
    req(body('discountType')).isIn(['percent', 'flat']).withMessage('discountType must be percent or flat'),
    req(body('value')).isInt({ min: 1 }).withMessage('value must be a whole number of at least 1').toInt(),
    body('description').optional({ values: 'falsy' }).isString().trim().isLength({ max: 200 }),
    body('maxDiscount').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
    body('appliesTo').optional().isArray().custom((a) => a.every((p) => PURPOSES.includes(p))).withMessage(`appliesTo must be from: ${PURPOSES.join(', ')}`),
    body('minAmount').optional({ values: 'falsy' }).isInt({ min: 0 }).toInt(),
    body('maxUses').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
    body('perUserLimit').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
    body('validFrom').optional({ values: 'falsy' }).isISO8601().toDate(),
    body('validUntil').optional({ values: 'falsy' }).isISO8601().toDate(),
    body('active').optional().isBoolean().toBoolean(),
  ];
};

const validators = {
  create: [body('code').isString().trim().matches(/^[A-Za-z0-9_-]{3,30}$/).withMessage('Code must be 3-30 letters, numbers, - or _'), ...fields(true)],
  update: [param('id').isMongoId(), ...fields(false)],
  id: [param('id').isMongoId()],
};

const check = (c) => {
  if (c.discountType === 'percent' && c.value > 100) throw ApiError.badRequest('A percentage discount cannot be more than 100');
  if (c.validFrom && c.validUntil && c.validUntil <= c.validFrom) throw ApiError.badRequest('The end date must be after the start date');
};

// GET /api/admin/coupons  (with how many times each was used and what it gave away)
const listCoupons = asyncHandler(async (req, res) => {
  const coupons = await Coupon.find().sort({ createdAt: -1 }).lean();
  const usage = await Payment.aggregate([
    { $match: { coupon: { $in: coupons.map((c) => c._id) }, status: 'paid' } },
    { $group: { _id: '$coupon', uses: { $sum: 1 }, discount: { $sum: '$discount' }, revenue: { $sum: '$amount' } } },
  ]);
  const by = Object.fromEntries(usage.map((u) => [String(u._id), u]));
  res.json({ success: true, data: coupons.map((c) => ({ ...c, uses: by[String(c._id)]?.uses || 0, discountGiven: by[String(c._id)]?.discount || 0, revenue: by[String(c._id)]?.revenue || 0 })) });
});

// POST /api/admin/coupons
const createCoupon = asyncHandler(async (req, res) => {
  const data = pick(req.body, FIELDS);
  check(data);
  const code = normalize(req.body.code);
  if (await Coupon.exists({ code })) throw ApiError.conflict('A coupon with this code already exists');
  const coupon = await Coupon.create({ ...data, code, createdBy: req.user._id });
  res.status(201).json({ success: true, data: coupon });
});

// PATCH /api/admin/coupons/:id  (the code itself cannot change)
const updateCoupon = asyncHandler(async (req, res) => {
  const coupon = await Coupon.findById(req.params.id);
  if (!coupon) throw ApiError.notFound('Coupon not found');
  coupon.set(pick(req.body, FIELDS));
  check(coupon);
  await coupon.save();
  res.json({ success: true, data: coupon });
});

// DELETE /api/admin/coupons/:id  (a coupon that was used is switched off instead, so past payments keep their record)
const deleteCoupon = asyncHandler(async (req, res) => {
  const coupon = await Coupon.findById(req.params.id);
  if (!coupon) throw ApiError.notFound('Coupon not found');
  if (await Payment.exists({ coupon: coupon._id })) {
    coupon.active = false;
    await coupon.save();
    return res.json({ success: true, data: coupon, deactivated: true });
  }
  await coupon.deleteOne();
  res.json({ success: true, message: 'Coupon deleted' });
});

module.exports = { validators, listCoupons, createCoupon, updateCoupon, deleteCoupon };
