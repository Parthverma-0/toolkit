const router = require('express').Router();
const admin = require('../controllers/admin.controller');
const v = require('../validators/admin.validator');
const validate = require('../middlewares/validate.middleware');
const { protect, authorize } = require('../middlewares/auth.middleware');

router.use(protect, authorize('admin'));

router.get('/stats', admin.getStats);

router.get('/incubators', v.listIncubators, validate, admin.listIncubators);
router.route('/incubators/:id')
  .get(v.id, validate, admin.getIncubator)
  .patch(v.updateIncubator, validate, admin.updateIncubator);

router.get('/mentors', v.listMentors, validate, admin.listMentors);
router.patch('/mentors/:id/verify', v.verifyMentor, validate, admin.verifyMentor);

router.get('/users', v.listUsers, validate, admin.listUsers);
router.patch('/users/:id/status', v.setUserStatus, validate, admin.setUserStatus);
router.delete('/users/:id', v.deleteUser, validate, admin.deleteUser);
router.get('/actions', v.listActions, validate, admin.listActions);

const adminVideo = require('../controllers/adminVideo.controller');
router.get('/videos', adminVideo.validators.list, validate, adminVideo.listVideos);
router.patch('/videos/:id/review', adminVideo.validators.review, validate, adminVideo.reviewVideo);

router.get('/startups', v.listStartups, validate, admin.listStartups);

router.route('/grants')
  .get(v.listGrants, validate, admin.listGrants)
  .post(v.createGrant, validate, admin.createGrant);
router.route('/grants/:id')
  .patch(v.updateGrant, validate, admin.updateGrant)
  .delete(v.id, validate, admin.deleteGrant);

const adminEvent = require('../controllers/adminEvent.controller');
const adminCoupon = require('../controllers/adminCoupon.controller');

router.get('/events', adminEvent.validators.list, validate, adminEvent.listEvents);
router.post('/events', adminEvent.validators.create, validate, adminEvent.createEvent);
router.patch('/events/:id', adminEvent.validators.update, validate, adminEvent.updateEvent);
router.patch('/events/:id/review', adminEvent.validators.review, validate, adminEvent.reviewEvent);
router.patch('/events/:id/status', adminEvent.validators.status, validate, adminEvent.changeStatus);
router.delete('/events/:id', adminEvent.validators.id, validate, adminEvent.deleteEvent);

router.route('/coupons')
  .get(adminCoupon.listCoupons)
  .post(adminCoupon.validators.create, validate, adminCoupon.createCoupon);
router.route('/coupons/:id')
  .patch(adminCoupon.validators.update, validate, adminCoupon.updateCoupon)
  .delete(adminCoupon.validators.id, validate, adminCoupon.deleteCoupon);

router.use('/investor-network', require('./adminInvestor.routes'));
router.use('/payments', require('./adminPayments.routes'));
router.use('/activity', require('./adminActivity.routes'));

router.patch('/investors/:id', v.setInvestorActive, validate, admin.setInvestorActive);

module.exports = router;
