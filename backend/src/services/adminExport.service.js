// CSV exports for the admin: every user with their contact details and activity totals, who used which tool,
// and every payment. Opens directly in Excel / Google Sheets.
const {
  User, Startup, MentorProfile, InvestorProfile, Incubator, Video, Grant, GrantApplication, SupportTicket,
} = require('../models');
const { TOOL_TYPES } = require('../utils/constants');
const activity = require('./adminActivity.service');

const MAX_ROWS = 20000;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// One CSV cell. Quotes values with commas/quotes/newlines and defuses spreadsheet formulas (=, +, -, @).
const cell = (v) => {
  if (v === undefined || v === null) return '';
  let s = v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?\d+(\.\d+)?$/.test(s) && !/^\+\d[\d\s-]*$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// columns: [[header, (row) => value], ...]
const toCsv = (columns, rows) => `﻿${[
  columns.map(([h]) => cell(h)).join(','),
  ...rows.map((r) => columns.map(([, get]) => cell(get(r))).join(',')),
].join('\r\n')}\r\n`;

const date = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
const by = (rows, key) => Object.fromEntries(rows.map((r) => [String(r[key]), r]));

async function usersCsv({ role, q }) {
  const filter = {};
  if (role) filter.role = role;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    const owners = await Startup.find({ name: rx }).distinct('owner');
    filter.$or = [{ name: rx }, { email: rx }, { _id: { $in: owners } }];
  }
  const users = await User.find(filter).sort({ createdAt: -1 }).limit(MAX_ROWS)
    .select('name email phone role status lastLoginAt createdAt incubator').lean();
  const ids = users.map((u) => u._id);

  const [startups, mentors, investors, incubators] = await Promise.all([
    Startup.find({ owner: { $in: ids } }).select('owner name sector stage website socialLinks').lean(),
    MentorProfile.find({ user: { $in: ids } }).select('user designation organization linkedin website isVerified').lean(),
    InvestorProfile.find({ user: { $in: ids } }).select('user contactEmail designation linkedin organisationName organisationWebsite location verification').lean(),
    Incubator.find({ _id: { $in: users.map((u) => u.incubator).filter(Boolean) } }).select('name').lean(),
  ]);
  const st = by(startups, 'owner');
  const mp = by(mentors, 'user');
  const ip = by(investors, 'user');
  const inc = by(incubators, '_id');

  // Activity totals, in chunks so one query never holds the whole user base
  const stats = {};
  for (let i = 0; i < users.length; i += 500) Object.assign(stats, await activity.statsFor(users.slice(i, i + 500)));

  const rows = users.map((u) => ({
    u, s: st[String(u._id)], m: mp[String(u._id)], v: ip[String(u._id)], x: stats[String(u._id)] || {},
  }));
  return toCsv([
    ['Name', (r) => r.u.name],
    ['Email', (r) => r.u.email],
    ['Phone', (r) => r.u.phone],
    ['Role', (r) => r.u.role],
    ['Account status', (r) => r.u.status],
    ['Approval', (r) => (r.m ? (r.m.isVerified ? 'approved' : 'waiting') : r.v ? r.v.verification?.status : '')],
    ['Joined', (r) => date(r.u.createdAt)],
    ['Last sign in', (r) => date(r.u.lastLoginAt)],
    ['Organisation', (r) => r.s?.name || r.m?.organization || r.v?.organisationName || inc[String(r.u.incubator)]?.name],
    ['Designation', (r) => r.m?.designation || r.v?.designation],
    ['Sector', (r) => r.s?.sector],
    ['Stage', (r) => r.s?.stage],
    ['Website', (r) => r.s?.website || r.m?.website || r.v?.organisationWebsite],
    ['LinkedIn', (r) => r.s?.socialLinks?.linkedin || r.m?.linkedin || r.v?.linkedin],
    ['Contact email (profile)', (r) => r.v?.contactEmail],
    ['City', (r) => r.v?.location],
    ['Reports generated', (r) => r.x.reports],
    ['Mentoring sessions', (r) => r.x.sessions],
    ['Investor connections', (r) => r.x.investorConnections ?? r.x.connections],
    ['Shortlisted', (r) => r.x.shortlisted],
    ['Videos', (r) => r.x.videos],
    ['Video sales', (r) => r.x.sales],
    ['Mentor earnings (Rs)', (r) => r.x.earned],
    ['Events', (r) => r.x.events],
    ['Payments made', (r) => r.x.paymentCount],
    ['Total paid (Rs)', (r) => r.x.payments],
  ], rows);
}

async function toolsCsv({ type }) {
  const types = type ? [type] : TOOL_TYPES;
  const rows = [];
  for (const t of types) {
    const { items } = await activity.toolUsage(t, { skip: 0, limit: MAX_ROWS });
    items.forEach((i) => rows.push({ tool: t, ...i }));
  }
  return toCsv([
    ['Tool', (r) => r.tool],
    ['Startup', (r) => r.name],
    ['Owner email', (r) => r.email],
    ['Sector', (r) => r.sector],
    ['Stage', (r) => r.stage],
    ['Reports completed', (r) => r.completed],
    ['Failed runs', (r) => r.failed],
    ['Last used', (r) => date(r.lastUsed)],
    ['Paid (Rs)', (r) => r.paid],
  ], rows);
}

async function paymentsCsv({ purpose, status, q }) {
  const { items } = await activity.listPayments({ purpose, status, q, skip: 0, limit: MAX_ROWS });
  return toCsv([
    ['Date', (r) => date(r.createdAt)],
    ['Paid on', (r) => date(r.paidAt)],
    ['Name', (r) => r.user?.name],
    ['Email', (r) => r.user?.email],
    ['Role', (r) => r.user?.role],
    ['Startup', (r) => r.startupName],
    ['For', (r) => r.purpose],
    ['Description', (r) => r.description],
    ['Amount (Rs)', (r) => r.amount],
    ['Status', (r) => r.status],
  ], items);
}

const list = (a) => (Array.isArray(a) ? a.join('; ') : a);

async function mentorsCsv({ verified, q }) {
  const filter = {};
  if (verified !== undefined && verified !== '') filter.isVerified = String(verified) === 'true';
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.user = { $in: await User.find({ role: 'mentor', $or: [{ name: rx }, { email: rx }] }).distinct('_id') };
  }
  const rows = await MentorProfile.find(filter).sort({ createdAt: -1 }).limit(MAX_ROWS).populate('user', 'name email phone status').lean();
  return toCsv([
    ['Name', (r) => r.user?.name],
    ['Email', (r) => r.user?.email],
    ['Phone', (r) => r.user?.phone],
    ['Account status', (r) => r.user?.status],
    ['Approved', (r) => (r.isVerified ? 'yes' : 'no')],
    ['Designation', (r) => r.designation],
    ['Organisation', (r) => r.organization],
    ['Years of experience', (r) => r.yearsOfExperience],
    ['Expertise', (r) => list(r.expertise)],
    ['Sectors', (r) => list(r.sectors)],
    ['LinkedIn', (r) => r.linkedin],
    ['Website', (r) => r.website],
    ['Bio', (r) => r.bio],
    ['Session types', (r) => (r.offerings || []).map((o) => `${o.topic} (${o.durationMinutes} min, Rs ${o.price})`).join('; ')],
    ['Weekly slots', (r) => (r.availability || []).map((a) => `${a.day} ${a.from}-${a.to}`).join('; ')],
    ['Joined', (r) => date(r.createdAt)],
  ], rows);
}

async function videosCsv({ status, q }) {
  const filter = status ? { status } : { status: { $in: ['pending', 'published', 'rejected'] } };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: rx }, { mentor: { $in: await User.find({ role: 'mentor', $or: [{ name: rx }, { email: rx }] }).distinct('_id') } }];
  }
  const rows = await Video.find(filter).sort({ createdAt: -1 }).limit(MAX_ROWS).populate('mentor', 'name email').lean();
  return toCsv([
    ['Title', (r) => r.title],
    ['Mentor', (r) => r.mentor?.name],
    ['Mentor email', (r) => r.mentor?.email],
    ['Category', (r) => r.category],
    ['Status', (r) => r.status],
    ['Price (Rs)', (r) => r.price],
    ['Views', (r) => r.views],
    ['Duration (sec)', (r) => r.durationSeconds],
    ['Rejection reason', (r) => r.review?.rejectionReason],
    ['Uploaded', (r) => date(r.createdAt)],
    ['Published', (r) => date(r.publishedAt)],
  ], rows);
}

async function grantsCsv({ status, providerType }) {
  const filter = {};
  if (status) filter.status = status;
  if (providerType) filter.providerType = providerType;
  const grants = await Grant.find(filter).sort({ createdAt: -1 }).limit(MAX_ROWS).populate('incubator', 'name').lean();
  const counts = await GrantApplication.aggregate([
    { $match: { grant: { $in: grants.map((g) => g._id) }, status: { $ne: 'draft' } } },
    { $group: { _id: '$grant', n: { $sum: 1 } } },
  ]);
  const n = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  return toCsv([
    ['Title', (g) => g.title],
    ['Provider', (g) => g.provider],
    ['Provider type', (g) => g.providerType],
    ['Incubator', (g) => g.incubator?.name],
    ['Status', (g) => g.status],
    ['Minimum (Rs)', (g) => g.amount?.min],
    ['Maximum (Rs)', (g) => g.amount?.max],
    ['Sectors', (g) => list(g.sectors)],
    ['Stages', (g) => list(g.stages)],
    ['Eligibility', (g) => list(g.eligibility)],
    ['Opens', (g) => date(g.opensAt)],
    ['Deadline', (g) => date(g.deadline)],
    ['Registration link', (g) => g.applicationUrl],
    ['Applications on FounderSpace', (g) => n[String(g._id)] || 0],
    ['Description', (g) => g.description],
  ], grants);
}

async function supportCsv({ status, q }) {
  const filter = {};
  if (status) filter.status = status;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { subject: rx }, { message: rx }];
  }
  const rows = await SupportTicket.find(filter).sort({ createdAt: -1 }).limit(MAX_ROWS).lean();
  return toCsv([
    ['Received', (t) => date(t.createdAt)],
    ['Name', (t) => t.name],
    ['Email', (t) => t.email],
    ['Role', (t) => t.role],
    ['Topic', (t) => t.category],
    ['Subject', (t) => t.subject],
    ['Message', (t) => t.message],
    ['Status', (t) => t.status],
    ['Replies sent', (t) => (t.replies || []).length],
    ['Last reply', (t) => (t.replies?.length ? t.replies[t.replies.length - 1].body : '')],
    ['Admin note', (t) => t.adminNote],
    ['Sent from', (t) => t.source],
    ['Page', (t) => t.page],
  ], rows);
}

async function startupsCsv({ q }) {
  const filter = {};
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { cin: rx }, { dippNumber: rx }];
  }
  const rows = await Startup.find(filter).sort({ createdAt: -1 }).limit(MAX_ROWS).populate('owner', 'name email phone status').lean();
  return toCsv([
    ['Startup', (s) => s.name],
    ['Owner', (s) => s.owner?.name],
    ['Owner email', (s) => s.owner?.email],
    ['Owner phone', (s) => s.owner?.phone],
    ['Account status', (s) => s.owner?.status],
    ['Sector', (s) => s.sector],
    ['Stage', (s) => s.stage],
    ['CIN', (s) => s.cin],
    ['DIPP number', (s) => s.dippNumber],
    ['Startup email', (s) => s.email],
    ['Website', (s) => s.website],
    ['Tagline', (s) => s.tagline],
    ['City', (s) => s.address?.city],
    ['State', (s) => s.address?.state],
    ['Team size', (s) => s.teamSize],
    ['Founded', (s) => date(s.foundedOn)],
    ['Problem', (s) => s.problemStatement],
    ['Solution', (s) => s.solution],
    ['Joined', (s) => date(s.createdAt)],
  ], rows);
}

// One user's full detail: account, everything they entered in their profile, totals and the whole timeline
const flatten = (value, path = '', out = []) => {
  if (value === null || value === undefined || value === '') return out;
  if (Array.isArray(value)) {
    if (value.every((v) => typeof v !== 'object' || v === null)) out.push([path, value.join('; ')]);
    else value.forEach((v, i) => flatten(v, `${path} ${i + 1}`, out));
  } else if (value instanceof Date) out.push([path, value.toISOString()]);
  else if (typeof value === 'object') {
    if (typeof value.toHexString === 'function') out.push([path, String(value)]);
    else Object.entries(value).forEach(([k, v]) => flatten(v, path ? `${path} / ${k}` : k, out));
  } else out.push([path, value]);
  return out;
};

async function userDetailCsv(userId) {
  const d = await activity.userDetail(userId);
  if (!d) return null;
  const rows = [];
  const add = (section, field, value) => rows.push({ section, field, value });
  flatten(d.user).forEach(([f, v]) => add('Account', f, v));
  flatten(d.totals).forEach(([f, v]) => add('Totals', f, v));
  flatten(d.profile).forEach(([f, v]) => add('Profile', f, v));
  d.timeline.forEach((t) => add('Timeline', `${date(t.at)} ${t.kind}`, t.text));
  return toCsv([['Section', (r) => r.section], ['Field', (r) => r.field], ['Value', (r) => r.value]], rows);
}

module.exports = {
  usersCsv, toolsCsv, paymentsCsv, mentorsCsv, videosCsv, grantsCsv, supportCsv, startupsCsv, userDetailCsv,
};
