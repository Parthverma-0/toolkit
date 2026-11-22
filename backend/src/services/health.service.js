// Startup health score (0-100) and risk flags.
// The score only exists when there is evidence: at least one APPROVED progress report. It is an internal
// monitoring aid, never an automatic investment or funding decision.
const {
  ProgressReport, Review, Agreement, CommLog, StartupFunding,
} = require('../models');
const {
  DEFAULT_HEALTH_WEIGHTS, ACTIVE_STARTUP, DAY, daysBetween,
} = require('../utils/crm');

const clamp = (n) => Math.max(0, Math.min(100, n));
const n = (v) => Number(v) || 0;
const stageRank = { idea: 15, prototype: 40, mvp: 60, launched: 80, scaled: 100 };

const weightsOf = (incubator) => {
  const saved = incubator.settings?.healthWeights;
  const stored = saved ? Object.fromEntries(saved instanceof Map ? saved : Object.entries(saved)) : {};
  return { ...DEFAULT_HEALTH_WEIGHTS, ...stored };
};

const periodOrder = (r) => (r.periodType === 'quarterly' ? r.year * 12 + r.quarter * 3 : r.year * 12 + r.month);

// Revenue of a report as a monthly figure (quarterly reports hold quarter totals)
const monthlyRevenue = (r) => {
  const rev = r.business?.monthlyRevenue ?? (r.business?.annualRevenue != null ? r.business.annualRevenue / 12 : undefined);
  return rev == null ? undefined : Number(rev);
};

// 0-100 per parameter, from the latest approved report and the history before it
const components = (reports, record, now = new Date()) => {
  const latest = reports[reports.length - 1];
  const prev = reports.length > 1 ? reports[reports.length - 2] : null;
  const b = latest.business || {};
  const f = latest.financial || {};
  const e = latest.employment || {};
  const p = latest.product || {};
  const m = latest.market || {};

  // Traction: revenue exists, grows, recurring revenue and customers
  const rev = monthlyRevenue(latest);
  const prevRev = prev ? monthlyRevenue(prev) : undefined;
  let traction = 0;
  if (rev > 0) traction += 45;
  if (rev > 0 && prevRev > 0) traction += clamp(((rev - prevRev) / prevRev) * 100 + 20) * 0.25;
  else if (rev > 0) traction += 10;
  if (n(b.mrr) > 0 || n(b.arr) > 0) traction += 15;
  traction += Math.min(25, n(b.customers) * 2.5);
  traction = clamp(traction);

  // Product: stage, TRL, IP
  let product = stageRank[p.stage] ?? (p.trl ? p.trl * 11 : 0);
  if (p.trl && stageRank[p.stage]) product = (product + p.trl * 11) / 2;
  product = clamp(product + Math.min(15, n(p.patentsFiled) * 5 + n(p.patentsGranted) * 5 + n(p.trademarks) * 2));

  // Funding and financial stability: runway first, then money raised / profitable
  let funding;
  const runway = f.runwayMonths;
  if (runway != null) funding = runway >= 12 ? 100 : runway >= 6 ? 70 : runway >= 3 ? 40 : 15;
  else funding = n(f.externalFunding) + n(f.grants) + n(f.equity) > 0 ? 55 : 20;
  if (f.profitLoss > 0) funding = Math.max(funding, 85);

  // Team: size and recent growth
  const team = n(e.fullTime) + n(e.partTime) * 0.5 + n(e.interns) * 0.25;
  const prevTeam = prev ? n(prev.employment?.fullTime) + n(prev.employment?.partTime) * 0.5 + n(prev.employment?.interns) * 0.25 : team;
  const teamScore = clamp(team * 10 + (team > prevTeam ? 15 : 0));

  // Market validation: reach and institutional proof
  const market = clamp(n(m.states) * 6 + n(m.countries) * 15 + n(m.institutionalCustomers) * 8 + n(m.b2bClients) * 5
    + n(m.distributionPartners) * 6 + n(m.strategicPartnerships) * 8 + Math.min(20, n(m.b2cCustomers) / 50));

  // Milestones: completed share, overdue ones count against it
  const ms = record.milestones || [];
  let milestones;
  if (!ms.length) milestones = undefined;
  else {
    const done = ms.filter((x) => x.status === 'completed').length;
    const overdue = ms.filter((x) => x.status !== 'completed' && x.dueDate && new Date(x.dueDate) < now).length;
    milestones = clamp((done / ms.length) * 100 - overdue * 10);
  }

  return {
    traction: Math.round(traction), product: Math.round(product), funding: Math.round(funding), team: Math.round(teamScore), market: Math.round(market),
    milestones: milestones === undefined ? undefined : Math.round(milestones),
  };
};

// Parameters without data (e.g. no milestones set) are left out and the remaining weights are rescaled
const computeHealth = (reports, record, weights = DEFAULT_HEALTH_WEIGHTS, now = new Date()) => {
  const approved = reports.filter((r) => r.status === 'approved').sort((a, b) => periodOrder(a) - periodOrder(b));
  if (!approved.length) return { score: null, evidence: 0, components: null, reason: 'No approved progress report yet' };
  const parts = components(approved, record, now);
  const used = Object.entries(parts).filter(([, v]) => v !== undefined);
  const totalWeight = used.reduce((t, [k]) => t + (weights[k] || 0), 0);
  if (!totalWeight) return { score: null, evidence: approved.length, components: parts, reason: 'All weights are zero' };
  const score = Math.round(used.reduce((t, [k, v]) => t + v * (weights[k] || 0), 0) / totalWeight);
  return {
    score,
    evidence: approved.length,
    asOf: approved[approved.length - 1].periodKey,
    components: parts,
    weights,
  };
};

const RISK_LABELS = {
  no_report: 'No progress report submitted recently',
  revenue_decline: 'Revenue has declined significantly',
  milestones_overdue: 'Key milestones are overdue',
  absent_reviews: 'Founders are not attending review meetings',
  agreement_expired: 'Agreement has expired',
  communication_stopped: 'Communication has stopped',
  funding_delay: 'Funding utilisation is delayed',
  dormant: 'The business has become dormant',
};

// ctx: { record, reports, reviews, agreements, comms, fundings, now }
const computeRisks = ({
  record, reports, reviews, agreements, comms, fundings, now = new Date(),
}) => {
  const risks = [];
  const add = (key, detail) => risks.push({ key, label: RISK_LABELS[key], detail });
  const active = ACTIVE_STARTUP.includes(record.status);

  if (record.status === 'dormant') add('dormant');
  if (!active) return risks;

  const submitted = reports.filter((r) => r.status !== 'draft');
  const lastSubmitted = submitted.reduce((t, r) => Math.max(t, new Date(r.submittedAt || r.updatedAt).getTime()), 0);
  const reference = record.onboardedOn ? new Date(record.onboardedOn) : new Date(record.createdAt);
  if (daysBetween(now, lastSubmitted || reference) > 100) {
    add('no_report', lastSubmitted ? `Last report ${daysBetween(now, lastSubmitted)} days ago` : 'Nothing submitted since onboarding');
  }

  const approved = reports.filter((r) => r.status === 'approved').sort((a, b) => periodOrder(a) - periodOrder(b));
  if (approved.length >= 2) {
    const [a, b] = approved.slice(-2).map(monthlyRevenue);
    if (a > 0 && b !== undefined && b < a * 0.8) add('revenue_decline', `Down ${Math.round((1 - b / a) * 100)}% on the previous report`);
  }

  const overdue = (record.milestones || []).filter((x) => x.status !== 'completed' && x.dueDate && new Date(x.dueDate) < now);
  if (overdue.length) add('milestones_overdue', `${overdue.length} overdue`);

  const recent = reviews.filter((r) => r.status === 'completed').sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 2);
  if (recent.length === 2 && recent.every((r) => r.startupAttended === false)) add('absent_reviews', 'Missed the last two reviews');

  const valid = agreements.filter((a) => !a.terminated);
  if (valid.length && valid.every((a) => a.endDate && new Date(a.endDate) < now)) add('agreement_expired');

  const lastContact = Math.max(
    ...comms.map((c) => new Date(c.date).getTime()),
    ...reviews.filter((r) => r.status === 'completed').map((r) => new Date(r.date).getTime()),
    0,
  );
  if (daysBetween(now, lastContact || reference) > 60) add('communication_stopped', lastContact ? `Last contact ${daysBetween(now, lastContact)} days ago` : 'No contact logged');

  const late = fundings.filter((fd) => {
    const disbursed = (fd.tranches || []).filter((t) => t.date && new Date(t.date) < new Date(now - 90 * DAY));
    const utilised = (fd.tranches || []).reduce((t, x) => t + n(x.utilised), 0);
    return disbursed.length && (utilised === 0 || (fd.ucStatus === 'pending'));
  });
  if (late.length) add('funding_delay', `${late.length} funding record(s) with no utilisation reported`);

  return risks;
};

// Loads everything for many records with one query per collection
const loadInsights = async (incubator, records, now = new Date()) => {
  const ids = records.map((r) => r._id);
  const [reports, reviews, agreements, comms, fundings] = await Promise.all([
    ProgressReport.find({ incubator: incubator._id, startup: { $in: ids } }),
    Review.find({ incubator: incubator._id, startup: { $in: ids } }).select('startup date status startupAttended totalScore type'),
    Agreement.find({ incubator: incubator._id, startup: { $in: ids } }).select('startup endDate terminated'),
    CommLog.find({ incubator: incubator._id, startup: { $in: ids } }).select('startup date'),
    StartupFunding.find({ incubator: incubator._id, startup: { $in: ids } }).select('startup tranches ucStatus'),
  ]);
  const group = (list) => list.reduce((m, x) => { const k = String(x.startup); (m.get(k) || m.set(k, []).get(k)).push(x); return m; }, new Map());
  const [gR, gV, gA, gC, gF] = [reports, reviews, agreements, comms, fundings].map(group);
  const weights = weightsOf(incubator);
  const out = new Map();
  records.forEach((record) => {
    const k = String(record._id);
    const ctx = {
      record, reports: gR.get(k) || [], reviews: gV.get(k) || [], agreements: gA.get(k) || [], comms: gC.get(k) || [], fundings: gF.get(k) || [], now,
    };
    out.set(k, { health: computeHealth(ctx.reports, record, weights, now), risks: computeRisks(ctx), reports: ctx.reports, reviews: ctx.reviews });
  });
  return out;
};

module.exports = {
  computeHealth, computeRisks, loadInsights, weightsOf, RISK_LABELS, monthlyRevenue, periodOrder,
};
