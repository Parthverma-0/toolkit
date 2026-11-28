const { body, param, query } = require('express-validator');

const STATUSES = ['draft', 'published', 'archived'];

const common = [
  body('description').optional().isString().trim().isLength({ max: 5000 }),
  body('thumbnailUrl').optional({ values: 'falsy' }).isURL({ require_protocol: true }),
  body('status').optional().isIn(STATUSES),
];

const createSeries = [
  body('title').isString().trim().notEmpty().withMessage('title is required').isLength({ max: 200 }),
  body('videos').isArray({ min: 2, max: 10 }).withMessage('Choose 2 to 10 videos'),
  body('price').exists().withMessage('price is required').bail().isInt({ min: 1, max: 5000 }).toInt(),
  ...common,
];

const updateSeries = [
  param('id').isMongoId(),
  body('title').optional().isString().trim().notEmpty().isLength({ max: 200 }),
  body('videos').optional().isArray({ min: 2, max: 10 }).withMessage('Choose 2 to 10 videos'),
  body('price').optional().isInt({ min: 1, max: 5000 }).toInt(),
  ...common,
];

const seriesId = [param('id').isMongoId().withMessage('Invalid series id')];
const listSeries = [query('mentor').optional().isMongoId()];

module.exports = { createSeries, updateSeries, seriesId, listSeries };
