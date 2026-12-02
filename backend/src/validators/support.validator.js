const { body, param, query } = require('express-validator');
const { TICKET_CATEGORIES, TICKET_STATUSES, VIDEO_AUDIENCES } = require('../models/Support');
const { embedUrl } = require('../utils/videoEmbed');

const createTicket = [
  body('name').isString().trim().notEmpty().withMessage('name is required').isLength({ max: 120 }),
  body('email').isEmail().withMessage('a valid email is required').normalizeEmail({ gmail_remove_dots: false }),
  body('message').isString().trim().isLength({ min: 5, max: 4000 }).withMessage('message must be 5-4000 characters'),
  body('subject').isString().trim().notEmpty().withMessage('subject is required').isLength({ max: 200 }),
  body('category').isIn(TICKET_CATEGORIES).withMessage('choose a topic'),
  body('source').optional().isIn(['support_page', 'chat']),
  body('page').optional({ values: 'falsy' }).isString().isLength({ max: 300 }),
];

const listTickets = [
  query('status').optional().isIn(TICKET_STATUSES),
  query('q').optional().isString().trim().isLength({ max: 100 }),
];

const updateTicket = [
  param('id').isMongoId(),
  body('status').optional().isIn(TICKET_STATUSES),
  body('adminNote').optional().isString().trim().isLength({ max: 2000 }),
  body('reply').optional({ values: 'falsy' }).isString().trim().isLength({ min: 2, max: 4000 }),
];

const videoFields = (required) => [
  body('title')[required ? 'exists' : 'optional']().isString().trim().notEmpty().isLength({ max: 200 }),
  body('url')[required ? 'exists' : 'optional']().isURL({ protocols: ['https'], require_protocol: true })
    .custom((v) => !!embedUrl(v)).withMessage('url must be a YouTube or Vimeo link'),
  body('description').optional().isString().trim().isLength({ max: 1000 }),
  body('audience').optional().isIn(VIDEO_AUDIENCES),
  body('order').optional().isInt({ min: 0, max: 9999 }).toInt(),
  body('published').optional().isBoolean().toBoolean(),
];

const createVideo = videoFields(true);
const updateVideo = [param('id').isMongoId(), ...videoFields(false)];
const id = [param('id').isMongoId()];

module.exports = { createTicket, listTickets, updateTicket, createVideo, updateVideo, id };
