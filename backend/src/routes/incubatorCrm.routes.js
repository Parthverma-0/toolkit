// Incubator CRM. Mounted at /api/incubators/me/crm (after authorize('incubator') + requireIncubator).
// Every section is gated by the signed-in member's role (see middlewares/crmAccess.middleware.js).
const router = require('express').Router();
const core = require('../controllers/crmCore.controller');
const m = require('../controllers/crmModules.controller');
const reportsCtrl = require('../controllers/crmReports.controller');
const { mountCrud } = require('../services/crud.factory');
const { requireModule } = require('../middlewares/crmAccess.middleware');
const { startupLogoUpload, repositoryUpload } = require('../middlewares/upload.middleware');

const g = (module) => [requireModule(module)];

router.get('/lookups', core.lookups);

// Dashboard, alerts, calendar
router.get('/dashboard', g('dashboard'), core.dashboard);
router.get('/dashboard/kpi/:key', g('dashboard'), core.kpiDrilldown);
router.get('/alerts', core.alertFeed);
router.get('/calendar', core.calendar);

// Administration
router.route('/settings').get(g('settings'), core.getSettings).patch(g('settings'), core.updateSettings);
router.patch('/settings/members/:memberId', g('settings'), core.setMemberRole);

// Startup portfolio and onboarding
const startups = g('startups');
router.get('/portfolio/import-template', startups, core.importTemplate);
router.post('/portfolio/import', startups, core.importPortfolio);
router.get('/onboarding', startups, core.onboardingBoard);
router.route('/portfolio').get(startups, core.listPortfolio).post(startups, core.createPortfolioRecord);
router.route('/portfolio/:id').get(startups, core.getPortfolioRecord).patch(startups, core.updatePortfolioRecord).delete(startups, core.deletePortfolioRecord);
router.post('/portfolio/:id/status', startups, core.changeStatus);
router.post('/portfolio/:id/logo', startups, startupLogoUpload, core.setLogo);

// Government schemes and programmes
router.route('/schemes').get(g('schemes'), m.schemeCrud.list).post(g('schemes'), m.schemeCrud.create);
router.get('/schemes/:id/workspace', g('schemes'), m.schemeWorkspace);
router.route('/schemes/:id').get(g('schemes'), m.schemeCrud.get).patch(g('schemes'), m.schemeCrud.update).delete(g('schemes'), m.schemeCrud.remove);
router.post('/schemes/:id/status', g('schemes'), m.schemeStatus);
router.post('/schemes/:id/tranches', g('finance'), m.addTranche);
router.post('/schemes/:id/expenditures', g('finance'), m.addExpenditure);

// Agreements
router.get('/agreements/reconciliation', g('agreements'), m.agreementReconciliation);
mountCrud(router, '/agreements', m.agreementCrud, g('agreements'));

// Progress tracking
router.get('/progress/overview', g('progress'), m.progressOverview);
router.get('/progress/history/:startupId', g('progress'), m.progressHistory);
router.route('/progress').get(g('progress'), m.progressCrud.list).post(g('progress'), m.createProgressForStartup);
router.route('/progress/:id').get(g('progress'), m.progressCrud.get).patch(g('progress'), m.progressCrud.update);
router.post('/progress/:id/review', g('progress'), m.reviewProgress);
router.post('/progress/:id/observations', g('progress'), m.addObservation);

// Reviews
mountCrud(router, '/reviews', m.reviewCrud, g('reviews'));

// Mentors
router.get('/mentors/stats', g('network'), m.mentorStats);
router.get('/mentors/sessions', g('network'), m.mentorSessions);
router.get('/mentors/platform', g('network'), m.platformMentors);
router.post('/mentors/platform', g('network'), m.addPlatformMentor);
mountCrud(router, '/mentors', m.mentorCrud, g('network'));
router.post('/mentors/:id/assignments', g('network'), m.addAssignment);
router.route('/mentors/:id/assignments/:aid').patch(g('network'), m.updateAssignment).delete(g('network'), m.removeAssignment);
router.post('/mentors/:id/assignments/:aid/sessions', g('network'), m.addSession);
router.route('/mentors/:id/assignments/:aid/sessions/:sid').patch(g('network'), m.updateSession).delete(g('network'), m.removeSession);

// Partners and investors
mountCrud(router, '/partners', m.partnerCrud, g('network'));

// Infrastructure
router.get('/infrastructure/utilisation', g('infrastructure'), m.utilisation);
mountCrud(router, '/spaces', m.spaceCrud, g('infrastructure'));
mountCrud(router, '/allocations', m.allocationCrud, g('infrastructure'));
mountCrud(router, '/assets', m.assetCrud, g('infrastructure'));
router.route('/bookings').get(g('infrastructure'), m.listBookings).post(g('infrastructure'), m.createBooking);
router.post('/bookings/:id/decision', g('infrastructure'), m.decideBooking);

// Events and activities
router.get('/events/outcomes', g('activities'), m.eventOutcomes);
mountCrud(router, '/events', m.eventCrud, g('activities'));

// Finance
router.get('/finance/summary', g('finance'), reportsCtrl.financeSummary);
mountCrud(router, '/startup-funding', m.fundingCrud, g('finance'));

// Documents and compliance
router.get('/documents/compliance', g('documents'), m.complianceTracker);
router.route('/documents').get(g('documents'), m.docCrud.list).post(g('documents'), repositoryUpload, m.uploadDocument);
router.route('/documents/:id').get(g('documents'), m.docCrud.get).patch(g('documents'), m.docCrud.update).delete(g('documents'), m.deleteDocument);
router.post('/documents/:id/versions', g('documents'), repositoryUpload, m.addVersion);
router.post('/documents/:id/decision', g('documents'), m.decideDocument);
router.post('/documents/:id/download', g('documents'), m.logDownload);
router.get('/documents/:id/history', g('documents'), m.documentHistory);

// Tasks, approvals, communication
const ops = g('operations');
router.post('/tasks/:id/decision', ops, m.decideApproval);
mountCrud(router, '/tasks', m.taskCrud, ops);
mountCrud(router, '/communications', m.commCrud, ops);

// Reports
router.get('/reports', g('reports'), reportsCtrl.catalog);
mountCrud(router, '/report-templates', m.templateCrud, g('reports'));
router.get('/reports/:id', g('reports'), reportsCtrl.runReport);

module.exports = router;
