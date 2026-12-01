// CSV exports for the admin: every user with their contact details and activity totals, who used which tool,
// and every payment. Opens directly in Excel / Google Sheets.
const { User, Startup, MentorProfile, InvestorProfile, Incubator } = require('../models');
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

module.exports = { usersCsv, toolsCsv, paymentsCsv };
