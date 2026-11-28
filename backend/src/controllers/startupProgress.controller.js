// A startup's own side of progress tracking: fill in the monthly / quarterly report, submit it, see corrections.
const { PortfolioRecord, ProgressReport, Incubator } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const portfolio = require('../services/portfolio.service');
const { progressInput } = require('./crmModules.controller');
const { buildActivityReport } = require('../services/activityReport.service');

const ok = (res, data, extra = {}) => res.json({ success: true, data, ...extra });

// The incubator's record of this startup (created from the cohort data when it does not exist yet)
const myRecord = async (req) => {
  const startup = req.startup;
  if (!startup?.incubator) throw ApiError.notFound('You are not part of an incubator yet, so there is nothing to report');
  const incubator = await Incubator.findById(startup.incubator);
  if (!incubator) throw ApiError.notFound('Incubator not found');
  let record = await PortfolioRecord.findOne({ incubator: incubator._id, account: startup._id });
  if (!record) {
    await portfolio.syncFromPlatform(incubator, null);
    record = await PortfolioRecord.findOne({ incubator: incubator._id, account: startup._id });
  }
  if (!record) throw ApiError.notFound('Your incubator has not set up your startup file yet');
  return { incubator, record };
};

// GET /startups/me/progress
const listMine = asyncHandler(async (req, res) => {
  const { incubator, record } = await myRecord(req);
  const list = await ProgressReport.find({ incubator: incubator._id, startup: record._id }).select('-internalObservations').sort({ year: -1, month: -1, quarter: -1 });
  ok(res, list, { incubator: { name: incubator.name } });
});

// PUT /startups/me/progress  { periodType, year, month|quarter, business, financial, ... , submit }
const save = asyncHandler(async (req, res) => {
  const { incubator, record } = await myRecord(req);
  const input = progressInput(req.body);
  const doc = (await ProgressReport.findOne({ incubator: incubator._id, startup: record._id, periodKey: input.periodKey }))
    || new ProgressReport({ incubator: incubator._id, startup: record._id });
  if (['submitted', 'approved'].includes(doc.status)) throw ApiError.conflict(`This report is already ${doc.status}. Ask your incubator if something needs to change.`);
  doc.set(input);
  if (req.body.submit) {
    doc.status = 'submitted';
    doc.submittedAt = new Date();
    doc.submittedBy = req.user._id;
    doc.correctionNote = undefined;
  } else if (doc.status !== 'correction_requested') doc.status = 'draft';
  await doc.save();
  await PortfolioRecord.updateOne({ _id: record._id }, { lastActivityAt: new Date() });
  res.status(req.body.submit ? 201 : 200).json({ success: true, data: doc });
});

// GET /startups/me/activity-report - what the startup did on the platform (no incubator needed)
const activityReport = asyncHandler(async (req, res) => {
  ok(res, await buildActivityReport(req.startup, req.user));
});

module.exports = { listMine, save, activityReport };
