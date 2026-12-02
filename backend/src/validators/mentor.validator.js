const { body, query, param } = require('express-validator');
const { SECTORS, VIDEO_CATEGORIES } = require('../utils/constants');
const { toArray, toJson } = require('../utils/multipart');
const { normalizePhone } = require('../utils/phone');

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const upsertProfile = [
  body('phone').optional({ values: 'falsy' }).custom((v) => Boolean(normalizePhone(v))).withMessage('Enter a valid mobile number')
    .customSanitizer(normalizePhone),
  body('designation').optional().isString().trim().isLength({ max: 100 }),
  body('organization').optional().isString().trim().isLength({ max: 150 }),
  body('bio').optional().isString().trim().isLength({ max: 2000 }),
  body('yearsOfExperience').optional().isInt({ min: 0, max: 70 }).toInt(),
  body('expertise').optional().customSanitizer(toArray)
    .custom((arr) => arr.every((v) => VIDEO_CATEGORIES.includes(v)))
    .withMessage(`expertise values must be from: ${VIDEO_CATEGORIES.join(', ')}`),
  body('sectors').optional().customSanitizer(toArray)
    .custom((arr) => arr.every((v) => SECTORS.includes(v)))
    .withMessage(`sectors values must be from: ${SECTORS.join(', ')}`),
  body('website').optional({ values: 'falsy' }).isURL().withMessage('must be a valid URL'),
  body('linkedin').optional({ values: 'falsy' }).isURL().withMessage('must be a valid URL')
    .custom((v) => /^https?:\/\/([\w-]+\.)*linkedin\.com\/\S+/i.test(v)).withMessage('must be a LinkedIn profile link, e.g. https://linkedin.com/in/your-name'),
  body('offerings').optional().customSanitizer(toJson)
    .isArray({ max: 15 }).withMessage('offerings must be a list of at most 15')
    .custom((list) => list.every((o) => typeof o.topic === 'string' && o.topic.trim().length >= 3 && o.topic.length <= 120
      && Number.isInteger(o.durationMinutes) && o.durationMinutes >= 15 && o.durationMinutes <= 180
      && Number.isFinite(o.price) && o.price >= 0 && o.price <= 50000 && (o.price === 0 || o.price >= 50)))
    .withMessage('each session type needs a topic, a duration of 15-180 minutes and a price of 0 (free) or Rs 50-50000'),
  body('availability').optional().customSanitizer(toJson)
    .isArray().withMessage('availability must be an array')
    .custom((slots) => slots.every((s) => DAYS.includes(s.day) && TIME.test(s.from) && TIME.test(s.to) && s.from < s.to))
    .withMessage('each slot needs day (mon..sun), from and to as HH:mm with from < to'),
];

const listMentors = [
  query('expertise').optional().isIn(VIDEO_CATEGORIES),
  query('sector').optional().isIn(SECTORS),
  query('q').optional().isString().trim().isLength({ max: 100 }),
];

const mentorId = [param('id').isMongoId().withMessage('Invalid mentor id')];

module.exports = { upsertProfile, listMentors, mentorId };
