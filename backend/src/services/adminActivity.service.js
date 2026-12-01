// Admin view of what every user did on the platform. Nothing new is stored: the activity is read from the
// collections that already hold it (tool runs, payments, sessions, connections, grants, events, videos), so it
// covers history from before this page existed.
const mongoose = require('mongoose');
const {
  User, Startup, ToolSubmission, Payment, Purchase, MentoringSession, NetworkConnection, InvestorConnection,
  GrantApplication, EventRegistration, Event, Video, InvestorShortlist, MentorProfile, SupportTicket, AdminAction, Notification, Founder, InvestorProfile,
} = require('../models');
const { TOOL_TYPES } = require('../utils/constants');

const oid = (id) => new mongoose.Types.ObjectId(String(id));
const round2 = (n) => Math.round((n || 0) * 100) / 100;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const toMap = (rows, key = '_id') => Object.fromEntries(rows.map((r) => [String(r[key]), r]));

// ---- overview ------------------------------------------------------------------------------

async function overview() {
  const since7 = new Date(Date.now() - 7 * 86400000);
  const since30 = new Date(Date.now() - 30 * 86400000);
  const [roles, active7, active30, toolRows, payRows] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]),
    User.countDocuments({ lastLoginAt: { $gte: since7 } }),
    User.countDocuments({ lastLoginAt: { $gte: since30 } }),
    ToolSubmission.aggregate([
      { $group: { _id: { t: '$toolType', s: '$status' }, n: { $sum: 1 }, startups: { $addToSet: '$startup' } } },
    ]),
    Payment.aggregate([
      { $match: { status: 'paid' } },
      { $group: { _id: '$purpose', amount: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
  ]);

  const tools = TOOL_TYPES.map((type) => {
    const rows = toolRows.filter((r) => r._id.t === type);
    const count = (s) => rows.filter((r) => r._id.s === s).reduce((t, r) => t + r.n, 0);
    const startups = new Set(rows.flatMap((r) => r.startups.map(String)));
    return { type, completed: count('completed'), failed: count('failed'), startups: startups.size };
  });

  const payments = Object.fromEntries(payRows.map((p) => [p._id, { amount: round2(p.amount), count: p.count }]));
  return {
    users: Object.fromEntries(roles.map((r) => [r._id, r.n])),
    active: { last7Days: active7, last30Days: active30 },
    tools,
    payments,
    revenue: round2(payRows.reduce((t, p) => t + p.amount, 0)),
  };
}

// ---- users list ----------------------------------------------------------------------------

// Counts shown next to each user, by role. One aggregate per collection for the whole page of users.
async function countsFor(users) {
  const ids = users.map((u) => u._id);
  const byRole = (role) => users.filter((u) => u.role === role).map((u) => u._id);
  const startups = await Startup.find({ owner: { $in: byRole('startup') } }).select('owner name sector stage').lean();
  const startupIds = startups.map((s) => s._id);
  const group = (Model, match, field) => Model.aggregate([{ $match: match }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }]);

  const [tools, paid, sessionsS, sessionsM, conns, videos, sales, shortlist, connInv, events] = await Promise.all([
    group(ToolSubmission, { startup: { $in: startupIds }, status: 'completed' }, 'startup'),
    Payment.aggregate([{ $match: { user: { $in: ids }, status: 'paid' } }, { $group: { _id: '$user', amount: { $sum: '$amount' }, n: { $sum: 1 } } }]),
    group(MentoringSession, { startup: { $in: startupIds } }, 'startup'),
    group(MentoringSession, { mentor: { $in: byRole('mentor') } }, 'mentor'),
    group(NetworkConnection, { startup: { $in: startupIds } }, 'startup'),
    group(Video, { mentor: { $in: byRole('mentor') } }, 'mentor'),
    Purchase.aggregate([{ $match: { mentor: { $in: byRole('mentor') } } }, { $group: { _id: '$mentor', n: { $sum: 1 }, earned: { $sum: '$mentorEarning' } } }]),
    group(InvestorShortlist, { investor: { $in: byRole('investor') } }, 'investor'),
    group(NetworkConnection, { investor: { $in: byRole('investor') } }, 'investor'),
    group(EventRegistration, { user: { $in: ids } }, 'user'),
  ]);

  const m = {
    tools: toMap(tools), paid: toMap(paid), sessionsS: toMap(sessionsS), sessionsM: toMap(sessionsM), conns: toMap(conns),
    videos: toMap(videos), sales: toMap(sales), shortlist: toMap(shortlist), connInv: toMap(connInv), events: toMap(events),
  };
  const startupOf = toMap(startups, 'owner');
  const n = (map, id) => map[String(id)]?.n || 0;

  return Object.fromEntries(users.map((u) => {
    const st = startupOf[String(u._id)];
    const base = { payments: round2(m.paid[String(u._id)]?.amount), paymentCount: n(m.paid, u._id), events: n(m.events, u._id) };
    let stats = base;
    if (u.role === 'startup') {
      stats = { ...base, startup: st ? { id: st._id, name: st.name, sector: st.sector, stage: st.stage } : null, reports: n(m.tools, st?._id), sessions: n(m.sessionsS, st?._id), investorConnections: n(m.conns, st?._id) };
    } else if (u.role === 'mentor') {
      stats = { ...base, videos: n(m.videos, u._id), sessions: n(m.sessionsM, u._id), sales: n(m.sales, u._id), earned: round2(m.sales[String(u._id)]?.earned) };
    } else if (u.role === 'investor') {
      stats = { ...base, shortlisted: n(m.shortlist, u._id), connections: n(m.connInv, u._id) };
    }
    return [String(u._id), stats];
  }));
}

async function listUsers({ role, q, sort = 'recent', skip = 0, limit = 20 }) {
  const filter = {};
  if (role) filter.role = role;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    const startupOwners = await Startup.find({ name: rx }).distinct('owner');
    filter.$or = [{ name: rx }, { email: rx }, { _id: { $in: startupOwners } }];
  }
  const order = sort === 'joined' ? { createdAt: -1 } : { lastLoginAt: -1, createdAt: -1 };
  const [users, total] = await Promise.all([
    User.find(filter).sort(order).skip(skip).limit(limit).select('name email role status lastLoginAt createdAt').lean(),
    User.countDocuments(filter),
  ]);
  const stats = await countsFor(users);
  return { total, items: users.map((u) => ({ ...u, stats: stats[String(u._id)] })) };
}

// ---- one user: totals + timeline -----------------------------------------------------------

async function userDetail(userId) {
  const user = await User.findById(userId).select('name email role status lastLoginAt createdAt updatedAt suspension phone isEmailVerified isPhoneVerified incubator incubatorRole acquisition').lean();
  if (!user) return null;
  const startup = user.role === 'startup' ? await Startup.findOne({ owner: user._id }).select('name sector stage incubator').lean() : null;
  const sid = startup?._id;
  const uid = user._id;
  const tl = [];
  const add = (rows, map) => rows.forEach((r) => tl.push(map(r)));

  const [tools, payments, sessions, network, directory, grants, regs, purchases, videos, sales, support, actions, notifCount, shortlist, mentorProfile] = await Promise.all([
    sid ? ToolSubmission.find({ startup: sid }).sort('-createdAt').limit(100).select('toolType status createdAt error').lean() : [],
    Payment.find({ user: uid }).sort('-createdAt').limit(100).select('purpose amount status description createdAt paidAt').lean(),
    MentoringSession.find(user.role === 'mentor' ? { mentor: uid } : { startup: sid || null }).sort('-createdAt').limit(100)
      .populate('mentor', 'name').populate('startup', 'name').select('status createdAt mentor startup topic price paymentStatus').lean(),
    NetworkConnection.find(user.role === 'investor' ? { investor: uid } : { startup: sid || null }).sort('-updatedAt').limit(100)
      .populate('investor', 'name').populate('startup', 'name').select('status updatedAt investor startup').lean(),
    sid ? InvestorConnection.find({ startup: sid }).sort('-createdAt').limit(50).populate('investor', 'name').select('status createdAt investor').lean() : [],
    sid ? GrantApplication.find({ startup: sid }).sort('-createdAt').limit(50).populate('grant', 'title').select('status createdAt grant').lean() : [],
    EventRegistration.find({ user: uid }).sort('-createdAt').limit(50).populate('event', 'title price').select('status createdAt event').lean(),
    Purchase.find({ buyer: uid }).sort('-createdAt').limit(50).select('kind title amount createdAt').lean(),
    user.role === 'mentor' ? Video.find({ mentor: uid }).sort('-createdAt').limit(50).select('title status price views createdAt').lean() : [],
    user.role === 'mentor' ? Purchase.find({ mentor: uid }).sort('-createdAt').limit(50).populate('buyer', 'name').populate('startup', 'name').select('kind title amount mentorEarning createdAt buyer startup').lean() : [],
    SupportTicket.find({ user: uid }).sort('-createdAt').limit(30).select('subject message status createdAt').lean(),
    AdminAction.find({ target: uid }).sort('-createdAt').limit(30).populate('admin', 'name').select('action reason createdAt admin').lean(),
    Notification.countDocuments({ user: uid }),
    user.role === 'investor' ? InvestorShortlist.find({ investor: uid }).sort('-createdAt').limit(50).populate('startup', 'name').select('createdAt startup').lean() : [],
    user.role === 'mentor' ? MentorProfile.findOne({ user: uid }).select('isVerified').lean() : null,
  ]);

  add(tools, (t) => ({ at: t.createdAt, kind: 'tool', text: `${t.status === 'failed' ? 'Report failed' : 'Report'}: ${t.toolType.replace(/_/g, ' ')}${t.status === 'failed' && t.error ? ` (${t.error.slice(0, 80)})` : ''}` }));
  add(payments, (p) => ({ at: p.paidAt || p.createdAt, kind: 'payment', text: `${p.status === 'paid' ? 'Paid' : `Payment ${p.status}`} Rs ${p.amount} for ${p.description || p.purpose}` }));
  add(sessions, (s) => ({ at: s.createdAt, kind: 'session', text: `Mentoring session "${s.topic || ''}" (${s.status}${s.price ? `, Rs ${s.price} ${s.paymentStatus || ''}` : ''}) between ${s.mentor?.name || 'a mentor'} and ${s.startup?.name || 'a startup'}` }));
  add(network, (c) => ({ at: c.updatedAt, kind: 'investor', text: `Investor connection (${c.status}): ${c.investor?.name || 'an investor'} and ${c.startup?.name || 'a startup'}` }));
  add(directory, (c) => ({ at: c.createdAt, kind: 'investor', text: `Directory investor request (${c.status.replace(/_/g, ' ')}) to ${c.investor?.name || 'an investor'}` }));
  add(grants, (g) => ({ at: g.createdAt, kind: 'grant', text: `Grant application (${g.status.replace(/_/g, ' ')}): ${g.grant?.title || 'a grant'}` }));
  add(regs, (r) => ({ at: r.createdAt, kind: 'event', text: `Event ${r.status}: ${r.event?.title || 'an event'}${r.event?.price ? ` (Rs ${r.event.price})` : ''}` }));
  add(purchases, (p) => ({ at: p.createdAt, kind: 'purchase', text: `Bought ${p.kind}: ${p.title || ''} for Rs ${p.amount}` }));
  add(videos, (v) => ({ at: v.createdAt, kind: 'video', text: `Video "${v.title}" (${v.status}${v.price ? `, Rs ${v.price}` : ', free'}, ${v.views || 0} views)` }));
  add(sales, (p) => ({ at: p.createdAt, kind: 'sale', text: `Sold ${p.kind} "${p.title || ''}" to ${p.startup?.name || p.buyer?.name || 'a startup'} for Rs ${p.amount} (earned Rs ${p.mentorEarning})` }));
  add(shortlist, (s) => ({ at: s.createdAt, kind: 'shortlist', text: `Shortlisted ${s.startup?.name || 'a startup'}` }));
  add(support, (t) => ({ at: t.createdAt, kind: 'support', text: `Support message (${t.status.replace(/_/g, ' ')}): ${t.subject || t.message.slice(0, 80)}` }));
  add(actions, (a) => ({ at: a.createdAt, kind: 'admin', text: `Admin ${a.admin?.name || ''}: ${a.action.replace(/_/g, ' ')}${a.reason ? ` (${a.reason})` : ''}` }));
  if (user.lastLoginAt) tl.push({ at: user.lastLoginAt, kind: 'login', text: 'Last sign-in' });
  tl.push({ at: user.createdAt, kind: 'signup', text: `Signed up as ${user.role}` });

  // Everything the user entered about themselves, by role (the admin sees it all)
  const strip = (doc) => {
    if (!doc) return null;
    const { __v, ...rest } = doc;
    return rest;
  };
  const [fullStartup, founders, fullMentor, fullInvestor] = await Promise.all([
    user.role === 'startup' ? Startup.findOne({ owner: uid }).lean() : null,
    user.role === 'startup' && sid ? Founder.find({ startup: sid }).lean() : [],
    user.role === 'mentor' ? MentorProfile.findOne({ user: uid }).lean() : null,
    user.role === 'investor' ? InvestorProfile.findOne({ user: uid }).lean() : null,
  ]);
  const profile = {
    startup: strip(fullStartup),
    founders: founders.map(strip),
    mentor: strip(fullMentor),
    investor: strip(fullInvestor),
  };

  const paid = payments.filter((p) => p.status === 'paid');
  const toolsByType = tools.filter((t) => t.status === 'completed').reduce((acc, t) => ({ ...acc, [t.toolType]: (acc[t.toolType] || 0) + 1 }), {});
  return {
    user: { ...user, verified: mentorProfile?.isVerified },
    startup,
    totals: { paid: round2(paid.reduce((t, p) => t + p.amount, 0)), payments: paid.length, reports: Object.values(toolsByType).reduce((t, n) => t + n, 0), toolsByType },
    notifications: notifCount,
    profile,
    timeline: tl.sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 300),
  };
}

// ---- one tool: which startups used it ------------------------------------------------------

async function toolUsage(type, { skip = 0, limit = 50 }) {
  const rows = await ToolSubmission.aggregate([
    { $match: { toolType: type } },
    { $group: {
      _id: '$startup',
      completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
      failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
      lastUsed: { $max: '$createdAt' },
    } },
    { $sort: { lastUsed: -1 } },
  ]);
  const page = rows.slice(skip, skip + limit);
  const startups = await Startup.find({ _id: { $in: page.map((r) => r._id) } }).select('name sector stage owner').populate('owner', 'name email').lean();
  const spent = await Payment.aggregate([
    { $match: { purpose: 'tool_report', 'meta.toolType': type, status: 'paid', user: { $in: startups.map((s) => s.owner?._id).filter(Boolean) } } },
    { $group: { _id: '$user', amount: { $sum: '$amount' } } },
  ]);
  const spentBy = toMap(spent);
  const byId = toMap(startups);
  return {
    total: rows.length,
    items: page.map((r) => {
      const s = byId[String(r._id)];
      return {
        startupId: r._id, name: s?.name, sector: s?.sector, stage: s?.stage, userId: s?.owner?._id, email: s?.owner?.email,
        completed: r.completed, failed: r.failed, lastUsed: r.lastUsed, paid: round2(spentBy[String(s?.owner?._id)]?.amount),
      };
    }),
  };
}

// ---- payments: who paid what ---------------------------------------------------------------

async function listPayments({ purpose, status, q, skip = 0, limit = 30 }) {
  const filter = {};
  if (purpose) filter.purpose = purpose;
  if (status) filter.status = status;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    const startupOwners = await Startup.find({ name: rx }).distinct('owner');
    const users = await User.find({ $or: [{ name: rx }, { email: rx }, { _id: { $in: startupOwners } }] }).distinct('_id');
    filter.user = { $in: users };
  }
  const [rows, total, sum] = await Promise.all([
    Payment.find(filter).sort('-createdAt').skip(skip).limit(limit).populate('user', 'name email role').select('purpose amount status description createdAt paidAt user').lean(),
    Payment.countDocuments(filter),
    Payment.aggregate([{ $match: { ...filter, status: 'paid' } }, { $group: { _id: null, amount: { $sum: '$amount' }, n: { $sum: 1 } } }]),
  ]);
  const owners = rows.map((r) => r.user?._id).filter(Boolean);
  const startups = toMap(await Startup.find({ owner: { $in: owners } }).select('owner name').lean(), 'owner');
  return {
    total,
    paidTotal: round2(sum[0]?.amount),
    paidCount: sum[0]?.n || 0,
    items: rows.map((r) => ({ ...r, startupName: startups[String(r.user?._id)]?.name })),
  };
}

module.exports = {
  overview, listUsers, userDetail, toolUsage, listPayments, oid, statsFor: countsFor,
};
