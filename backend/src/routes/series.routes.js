const router = require('express').Router();
const series = require('../controllers/series.controller');
const v = require('../validators/series.validator');
const validate = require('../middlewares/validate.middleware');
const { protect, authorize } = require('../middlewares/auth.middleware');

router.use(protect);

router.route('/')
  .get(v.listSeries, validate, series.listSeries)
  .post(authorize('mentor'), v.createSeries, validate, series.createSeries);

router.get('/mine', authorize('mentor'), series.listMySeries);

router.route('/:id')
  .get(v.seriesId, validate, series.getSeries)
  .patch(authorize('mentor'), v.updateSeries, validate, series.updateSeries)
  .delete(authorize('mentor'), v.seriesId, validate, series.deleteSeries);

module.exports = router;
