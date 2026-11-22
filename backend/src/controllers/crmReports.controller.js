const { Scheme, StartupFunding, ReportTemplate } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { fyOf } = require('../utils/financialYear');
const C = require('../utils/crm');
const reports = require('../services/crmReports.service');
const exporter = require('../services/tabularExport.service');
const dash = require('../services/crmDashboard.service');

const ok = (res, data, extra = {}) => res.json({ success: true, data, ...extra });
const FILTER_KEYS = ['fy', 'year', 'from', 'to', 'scheme', 'sector', 'stage', 'status', 'manager', 'startup'];
const filtersOf = (q) => Object.fromEntries(FILTER_KEYS.filter((k) => q[k]).map((k) => [k, String(q[k])]));

const catalog = asyncHandler(async (req, res) => ok(res, reports.catalog()));

// GET /reports/:id?format=json|csv|xlsx|pdf&template=<id>&fy=&scheme=...
const runReport = asyncHandler(async (req, res) => {
  let report = await reports.run(req.incubator, req.params.id, filtersOf(req.query));
  if (req.query.template) {
    const template = await ReportTemplate.findOne({ _id: req.query.template, incubator: req.incubator._id });
    if (!template) throw ApiError.notFound('Template not found');
    report = reports.applyTemplate(report, template);
  }
  if (req.query.columns) {
    const keys = String(req.query.columns).split(',');
    report = { ...report, columns: keys.map((k) => report.columns.find((c) => c.key === k)).filter(Boolean) };
  }
  const format = req.query.format || 'json';
  if (format === 'json') return ok(res, report);
  if (format === 'csv') {
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${exporter.fileName(report, 'csv')}"` });
    return res.send(exporter.toCsv(report));
  }
  if (format === 'xlsx') {
    res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${exporter.fileName(report, 'xlsx')}"` });
    return res.send(Buffer.from(await exporter.toXlsx(report)));
  }
  if (format === 'pdf') {
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${exporter.fileName(report, 'pdf')}"` });
    return res.send(await exporter.toPdf(report));
  }
  throw ApiError.badRequest('format must be json, csv, xlsx or pdf');
});

// GET /finance/summary  - the five finance pages in one payload
const financeSummary = asyncHandler(async (req, res) => {
  const filters = filtersOf(req.query);
  const ctx = await dash.loadContext(req.incubator, { ...filters, startup: undefined });
  const { schemes, fundings, range } = ctx;

  const receipts = schemes.flatMap((s) => s.tranches.filter((t) => dash.inRange(range, t.date)).map((t) => ({
    _id: t._id, schemeId: s._id, scheme: s.name, amount: t.amount, date: t.date, reference: t.reference, financialYear: t.financialYear || (t.date ? fyOf(t.date) : ''), note: t.note,
  }))).sort((a, b) => new Date(b.date) - new Date(a.date));

  const schemeUtilisation = schemes.filter((s) => !C.SCHEME_PIPELINE.includes(s.status) || s.tranches.length).map((s) => ({
    _id: s._id, name: s.name, status: s.status, sanctioned: s.sanctionedAmount, budget: s.approvedBudget, received: s.fundsReceived, utilised: s.fundsUtilised, remaining: s.fundsRemaining,
    percent: s.fundsReceived ? Math.round((s.fundsUtilised / s.fundsReceived) * 100) : 0,
    disbursedToStartups: C.sum(fundings.filter((f) => String(f.scheme) === String(s._id)), (f) => C.sum(f.tranches, (t) => t.amount)),
  }));

  const byFy = new Map();
  schemes.forEach((s) => s.expenditures.filter((e) => dash.inRange(range, e.date)).forEach((e) => {
    const fy = e.financialYear || (e.date ? fyOf(e.date) : 'Unknown');
    const row = byFy.get(fy) || { fy, total: 0, byCategory: {} };
    row.total += e.amount || 0;
    row.byCategory[e.category || 'other'] = (row.byCategory[e.category || 'other'] || 0) + (e.amount || 0);
    byFy.set(fy, row);
  }));

  const budgetVsActual = schemes.filter((s) => s.approvedBudget > 0).map((s) => ({ name: s.name, budget: s.approvedBudget, actual: s.fundsUtilised, variance: s.approvedBudget - s.fundsUtilised }));

  const byType = new Map();
  fundings.forEach((f) => {
    const row = byType.get(f.fundingType) || { id: f.fundingType, value: 0 };
    row.value += C.sum(f.tranches, (t) => t.amount);
    byType.set(f.fundingType, row);
  });

  const asJson = (f) => f.toJSON();
  const rows = fundings.map(asJson);
  ok(res, {
    totals: {
      sanctioned: C.sum(schemes, (s) => s.sanctionedAmount), received: C.sum(schemes, (s) => s.fundsReceived), utilised: C.sum(schemes, (s) => s.fundsUtilised),
      disbursed: C.sum(rows.filter((f) => ['government_grant', 'seed_funding'].includes(f.fundingType)), (f) => f.disbursedAmount),
      pendingDisbursement: C.sum(rows, (f) => f.outstandingAmount),
    },
    receipts,
    schemeUtilisation,
    pendingDisbursements: rows.filter((f) => f.outstandingAmount > 0 && !['cancelled', 'closed'].includes(f.status)),
    unutilisedGrants: rows.filter((f) => f.disbursedAmount - f.utilisedAmount > 0 && f.fundingType === 'government_grant').map((f) => ({
      _id: f._id, startup: f.startup?.name, scheme: f.scheme?.name, disbursed: f.disbursedAmount, utilised: f.utilisedAmount, unutilised: f.disbursedAmount - f.utilisedAmount,
    })),
    expenditureByYear: [...byFy.values()].sort((a, b) => a.fy.localeCompare(b.fy)),
    budgetVsActual,
    sourceDistribution: [...byType.values()].sort((a, b) => b.value - a.value),
  });
});

module.exports = { catalog, runReport, financeSummary, Scheme, StartupFunding };
