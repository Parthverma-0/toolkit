// A startup's own progress report built from what it did on the platform (works with or without an incubator):
// mentoring sessions, AI reports, investor connections, grants, events, videos and metrics logged.
const {
  MentoringSession, ToolSubmission, NetworkConnection, InvestorConnection, GrantApplication,
  EventRegistration, Purchase, StartupMetric,
} = require('../models');

const countBy = (rows) => rows.reduce((acc, r) => ({ ...acc, [r._id]: r.n }), {});
const group = (Model, match, field = 'status') => Model.aggregate([{ $match: match }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }]).then(countBy);
const sum = (obj, keys) => keys.reduce((t, k) => t + (obj[k] || 0), 0);
const total = (obj) => Object.values(obj).reduce((t, n) => t + n, 0);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// The last six calendar months (oldest first), each with a count per kind of activity, for the charts
async function monthlyActivity(startup) {
  const now = new Date();
  const buckets = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: MONTHS[d.getMonth()], sessions: 0, reports: 0, investors: 0, grants: 0, events: 0 };
  });
  const since = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const sid = startup._id;
  const perMonth = (Model, match) => Model.aggregate([
    { $match: { startup: sid, createdAt: { $gte: since }, ...match } },
    { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, n: { $sum: 1 } } },
  ]);
  const sources = [
    ['sessions', perMonth(MentoringSession, {})],
    ['reports', perMonth(ToolSubmission, { status: 'completed' })],
    ['investors', Promise.all([perMonth(NetworkConnection, {}), perMonth(InvestorConnection, {})]).then(([a, b]) => [...a, ...b])],
    ['grants', perMonth(GrantApplication, { status: { $ne: 'draft' } })],
    ['events', perMonth(EventRegistration, { status: { $ne: 'cancelled' } })],
  ];
  const results = await Promise.all(sources.map(([, q]) => q));
  results.forEach((rows, i) => rows.forEach((r) => {
    const b = buckets.find((x) => x.key === r._id);
    if (b) b[sources[i][0]] += r.n;
  }));
  return buckets.map((b) => ({ ...b, total: b.sessions + b.reports + b.investors + b.grants + b.events }));
}

// Revenue, expenses and customers the startup logged, for the last 12 months it has data for (oldest first)
async function metricSeries(startup) {
  const rows = await StartupMetric.find({ startup: startup._id }).sort({ 'period.year': -1, 'period.month': -1 }).limit(12)
    .select('period revenue expenses customers').lean();
  return rows.reverse().map((m) => ({
    label: `${MONTHS[m.period.month - 1]} ${String(m.period.year).slice(2)}`,
    revenue: m.revenue || 0, expenses: m.expenses || 0, customers: m.customers || 0,
  }));
}

async function buildActivityReport(startup, user) {
  const sid = startup._id;
  const [monthly, metricTrend, sessions, tools, toolTypes, network, directory, grants, events, purchases, metricCount, recentSessions, recentTools, recentConnections, recentGrants] = await Promise.all([
    monthlyActivity(startup),
    metricSeries(startup),
    group(MentoringSession, { startup: sid }),
    group(ToolSubmission, { startup: sid }),
    ToolSubmission.aggregate([{ $match: { startup: sid, status: 'completed' } }, { $group: { _id: '$toolType', n: { $sum: 1 } } }]).then(countBy),
    group(NetworkConnection, { startup: sid }),
    group(InvestorConnection, { startup: sid }),
    group(GrantApplication, { startup: sid }),
    group(EventRegistration, { startup: sid }),
    Purchase.countDocuments({ buyer: user._id }),
    StartupMetric.countDocuments({ startup: sid }),
    MentoringSession.find({ startup: sid }).sort('-createdAt').limit(5).populate('mentor', 'name').select('status createdAt mentor').lean(),
    ToolSubmission.find({ startup: sid, status: 'completed' }).sort('-createdAt').limit(5).select('toolType createdAt').lean(),
    NetworkConnection.find({ startup: sid }).sort('-updatedAt').limit(5).populate('investor', 'name').select('status updatedAt investor').lean(),
    GrantApplication.find({ startup: sid }).sort('-createdAt').limit(5).populate('grant', 'title').select('status createdAt grant').lean(),
  ]);

  const activity = [
    ...recentSessions.map((s) => ({ at: s.createdAt, kind: 'session', text: `Mentoring session with ${s.mentor?.name || 'a mentor'} (${s.status})` })),
    ...recentTools.map((t) => ({ at: t.createdAt, kind: 'report', text: `Generated a ${t.toolType.replace(/_/g, ' ')} report` })),
    ...recentConnections.map((c) => ({ at: c.updatedAt, kind: 'investor', text: `Investor connection with ${c.investor?.name || 'an investor'} (${c.status})` })),
    ...recentGrants.map((g) => ({ at: g.createdAt, kind: 'grant', text: `Grant application: ${g.grant?.title || 'a grant'} (${g.status.replace(/_/g, ' ')})` })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 12);

  return {
    startup: { name: startup.name, sector: startup.sector, stage: startup.stage, incubated: Boolean(startup.incubator) },
    generatedAt: new Date(),
    sessions: { total: total(sessions), completed: sessions.completed || 0, upcoming: sum(sessions, ['requested', 'proposed', 'confirmed']) },
    reports: { total: tools.completed || 0, byTool: toolTypes },
    investors: {
      connected: (network.accepted || 0) + (directory.in_discussion || 0) + (directory.meeting_scheduled || 0) + (directory.invested || 0),
      pending: (network.pending || 0) + (directory.requested || 0) + (directory.in_review || 0),
      total: total(network) + total(directory),
    },
    grants: { applied: total(grants) - (grants.draft || 0), approved: sum(grants, ['approved', 'disbursed']), inReview: sum(grants, ['submitted', 'under_review']) },
    events: { registered: total(events) - (events.cancelled || 0), attended: events.attended || 0 },
    learning: { videosPurchased: purchases },
    metricsLogged: metricCount,
    charts: { monthly, metrics: metricTrend },
    activity,
  };
}

module.exports = { buildActivityReport };
