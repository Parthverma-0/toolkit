const router = require('express').Router();
const support = require('../controllers/support.controller');
const v = require('../validators/support.validator');
const validate = require('../middlewares/validate.middleware');
const { protect, authorize } = require('../middlewares/auth.middleware');
const { supportLimiter } = require('../middlewares/rateLimit.middleware');

// Logged-in users are recognised when they write in; everyone else is still allowed
const optionalAuth = (req, res, next) => {
  const hasToken = req.cookies?.accessToken || req.headers.authorization?.startsWith('Bearer ');
  if (!hasToken) return next();
  return protect(req, res, (err) => next(err && err.statusCode !== 401 ? err : undefined));
};

router.get('/videos', support.listVideos);
router.post('/tickets', supportLimiter, optionalAuth, v.createTicket, validate, support.createTicket);
router.get('/tickets/mine', protect, support.myTickets);

// admin
router.use(protect, authorize('admin'));
router.get('/tickets', v.listTickets, validate, support.listTickets);
router.patch('/tickets/:id', v.updateTicket, validate, support.updateTicket);
router.get('/videos/all', support.listAllVideos);
router.post('/videos', v.createVideo, validate, support.createVideo);
router.route('/videos/:id')
  .patch(v.updateVideo, validate, support.updateVideo)
  .delete(v.id, validate, support.deleteVideo);

module.exports = router;
