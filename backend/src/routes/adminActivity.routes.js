// Admin: what users did on the platform (mounted at /api/admin/activity, admin only)
const router = require('express').Router();
const { param, query } = require('express-validator');
const validate = require('../middlewares/validate.middleware');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { TOOL_TYPES } = require('../utils/constants');
const activity = require('../services/adminActivity.service');

const page = (req) => getPagination(req.query, { defaultLimit: 20, maxLimit: 100 });

router.get('/overview', asyncHandler(async (req, res) => {
  res.json({ success: true, data: await activity.overview() });
}));

router.get(
  '/users',
  query('role').optional().isIn(['startup', 'mentor', 'investor', 'incubator', 'admin']),
  query('q').optional().isString().trim().isLength({ max: 100 }),
  query('sort').optional().isIn(['recent', 'joined']),
  validate,
  asyncHandler(async (req, res) => {
    const pg = page(req);
    const { total, items } = await activity.listUsers({ role: req.query.role, q: req.query.q, sort: req.query.sort, skip: pg.skip, limit: pg.limit });
    res.json({ success: true, data: items, pagination: paginationMeta(pg, total) });
  }),
);

router.get('/users/:id', param('id').isMongoId(), validate, asyncHandler(async (req, res) => {
  const data = await activity.userDetail(req.params.id);
  if (!data) throw ApiError.notFound('User not found');
  res.json({ success: true, data });
}));

router.get('/tools/:type', param('type').isIn(TOOL_TYPES), validate, asyncHandler(async (req, res) => {
  const pg = page(req);
  const { total, items } = await activity.toolUsage(req.params.type, { skip: pg.skip, limit: pg.limit });
  res.json({ success: true, data: items, pagination: paginationMeta(pg, total) });
}));

router.get(
  '/payments',
  query('purpose').optional().isIn(['tool_report', 'video', 'series', 'event']),
  query('status').optional().isIn(['created', 'paid', 'failed', 'refunded']),
  query('q').optional().isString().trim().isLength({ max: 100 }),
  validate,
  asyncHandler(async (req, res) => {
    const pg = page(req);
    const { total, items, paidTotal, paidCount } = await activity.listPayments({
      purpose: req.query.purpose, status: req.query.status, q: req.query.q, skip: pg.skip, limit: pg.limit,
    });
    res.json({ success: true, data: items, summary: { paidTotal, paidCount }, pagination: paginationMeta(pg, total) });
  }),
);

module.exports = router;
