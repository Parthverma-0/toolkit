// Incubator-scoped CRUD handlers for the CRM collections.
//   makeCrud(Model, { fields, refs, filters, search, populate, sort, dateField, beforeSave, canEdit, canDelete })
// - fields:  keys a client may write (everything else is ignored)
// - refs:    { bodyKey: ModelName } relations that must belong to the same incubator
// - filters: query keys matched exactly (comma separated = any of)
// - search:  fields searched by ?q=
const mongoose = require('mongoose');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { pick } = require('../utils/object');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { escapeRegex } = require('../utils/crm');

const toIds = (value) => (Array.isArray(value) ? value : [value]).filter(Boolean).map((v) => (v._id ? v._id : v));

// Every referenced document has to belong to this incubator
const assertRefs = async (incubatorId, body, refs = {}) => {
  const checks = Object.entries(refs).map(async ([key, modelName]) => {
    if (body[key] === undefined || body[key] === null || body[key] === '') return;
    const ids = toIds(body[key]);
    const bad = ids.find((id) => !mongoose.isValidObjectId(id));
    if (bad) throw ApiError.badRequest(`${key} is not valid`);
    const found = await mongoose.model(modelName).countDocuments({ _id: { $in: ids }, incubator: incubatorId });
    if (found !== new Set(ids.map(String)).size) throw ApiError.badRequest(`${key} was not found in your incubator`);
  });
  await Promise.all(checks);
};

// Empty strings from forms mean "not set"
const clean = (data) => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v === '' ? undefined : v]));

const makeCrud = (Model, options = {}) => {
  const {
    fields, refs = {}, filters = [], search = [], populate = [], sort = { createdAt: -1 }, dateField,
    beforeSave, afterSave, canEdit, canDelete, listExtra, defaults,
  } = options;

  const baseFilter = (req) => ({ incubator: req.incubator._id });
  const find = async (req) => {
    const doc = await Model.findOne({ _id: req.params.id, ...baseFilter(req) });
    if (!doc) throw ApiError.notFound(`${Model.modelName} not found`);
    return doc;
  };
  const populated = (q) => populate.reduce((query, p) => query.populate(p), q);

  const list = asyncHandler(async (req, res) => {
    const pagination = getPagination(req.query, { defaultLimit: 50, maxLimit: 500 });
    const filter = baseFilter(req);
    filters.forEach((key) => {
      const v = req.query[key];
      if (v === undefined || v === '') return;
      filter[key] = String(v).includes(',') ? { $in: String(v).split(',') } : v;
    });
    if (dateField && (req.query.from || req.query.to)) {
      filter[dateField] = { ...(req.query.from && { $gte: new Date(req.query.from) }), ...(req.query.to && { $lte: new Date(req.query.to) }) };
    }
    if (req.query.q && search.length) {
      const rx = new RegExp(escapeRegex(String(req.query.q).slice(0, 80)), 'i');
      filter.$or = search.map((f) => ({ [f]: rx }));
    }
    if (options.scope) Object.assign(filter, await options.scope(req));
    const [items, total, extra] = await Promise.all([
      populated(Model.find(filter).sort(sort).skip(pagination.skip).limit(pagination.limit)),
      Model.countDocuments(filter),
      listExtra ? listExtra(req, filter) : undefined,
    ]);
    res.json({
      success: true, data: items, pagination: paginationMeta(pagination, total), ...(extra && { extra }),
    });
  });

  const get = asyncHandler(async (req, res) => {
    const doc = await populated(Model.findOne({ _id: req.params.id, ...baseFilter(req) }));
    if (!doc) throw ApiError.notFound(`${Model.modelName} not found`);
    res.json({ success: true, data: doc });
  });

  const create = asyncHandler(async (req, res) => {
    const data = clean({ ...defaults?.(req), ...pick(req.body, fields) });
    await assertRefs(req.incubator._id, data, refs);
    const doc = new Model({ ...data, incubator: req.incubator._id });
    if (beforeSave) await beforeSave(req, doc, data, true);
    await doc.save();
    if (afterSave) await afterSave(req, doc, true);
    res.status(201).json({ success: true, data: await populated(Model.findById(doc._id)) });
  });

  const update = asyncHandler(async (req, res) => {
    const doc = await find(req);
    if (canEdit) await canEdit(req, doc);
    const data = pick(req.body, fields);
    await assertRefs(req.incubator._id, data, refs);
    // '' clears a field, matching how forms send empty inputs
    Object.entries(data).forEach(([k, v]) => {
      if (v && typeof v === 'object' && !Array.isArray(v) && doc.schema.nested?.[k]) {
        // nested object (e.g. scores, application): change only the sent keys
        Object.entries(v).forEach(([sk, sv]) => doc.set(`${k}.${sk}`, sv === '' ? undefined : sv));
      } else doc.set(k, v === '' ? undefined : v);
    });
    if (beforeSave) await beforeSave(req, doc, data, false);
    await doc.save();
    if (afterSave) await afterSave(req, doc, false);
    res.json({ success: true, data: await populated(Model.findById(doc._id)) });
  });

  const remove = asyncHandler(async (req, res) => {
    const doc = await find(req);
    if (canDelete) await canDelete(req, doc);
    await doc.deleteOne();
    res.json({ success: true, message: `${Model.modelName} deleted` });
  });

  return {
    list, get, create, update, remove, find, assertRefs: (req, body) => assertRefs(req.incubator._id, body, refs),
  };
};

// router.route(path).get(...).post(...) + /:id helpers
const mountCrud = (router, path, crud, guard = []) => {
  router.route(path).get(...guard, crud.list).post(...guard, crud.create);
  router.route(`${path}/:id`).get(...guard, crud.get).patch(...guard, crud.update).delete(...guard, crud.remove);
};

module.exports = { makeCrud, mountCrud, assertRefs };
