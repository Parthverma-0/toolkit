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

async function buildActivityReport(startup, user) {
  const sid = startup._id;
  const [sessions, tools, toolTypes, network, directory, grants, events, purchases, metricCount, recentSessions, recentTools, recentConnections, recentGrants] = await Promise.all([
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
    activity,
  };
}

module.exports = { buildActivityReport };
