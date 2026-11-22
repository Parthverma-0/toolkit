// Report catalog. Every report is a function over the dashboard context that returns a table:
//   { columns: [{ key, label, type }], rows: [{ key: value }], summary?: [{ label, value }] }
// type: text | number | money | percent | date. Filters: fy, year, from, to, scheme, sector, stage, status, manager, startup.
const { SeatAllocation, Space, StartupFunding } = require('../models');
const ApiError = require('../utils/ApiError');
const C = require('../utils/crm');
const dash = require('./crmDashboard.service');
const health = require('./health.service');
const { fyOf } = require('../utils/financialYear');

const col = (key, label, type = 'text') => ({ key, label, type });
const h = (s) => String(s ?? '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
const d = (v) => (v ? new Date(v) : null);
const sumOf = C.sum;
const latestApproved = (ctx) => {
  const m = new Map();
  ctx.reports.forEach((r) => {
    const k = String(r.startup);
    if (!m.has(k) || health.periodOrder(r) > health.periodOrder(m.get(k))) m.set(k, r);
  });
  return m;
};
const needStartup = (ctx) => {
  const id = ctx.filters.startup;
  const record = id && ctx.byId.get(String(id));
  if (!record) throw ApiError.badRequest('Choose a startup for this report');
  return record;
};
const rangeText = (f) => [f.fy && `FY ${f.fy}`, f.year && `Year ${f.year}`, f.from && `From ${f.from}`, f.to && `To ${f.to}`].filter(Boolean).join(' · ');

const REPORTS = [];
const def = (group, id, title, description, run, extra = {}) => REPORTS.push({ group, id, title, description, run, ...extra });

/* ---------------------------- Institutional ---------------------------- */
def('institutional', 'annual_performance', 'Annual institutional performance report', 'Every headline indicator of the incubator in one table.', async (ctx, f, services) => {
  const dashboard = await services.dashboard();
  return {
    columns: [col('metric', 'Indicator'), col('value', 'Value', 'text')],
    rows: dashboard.kpis.map((k) => ({ metric: k.label, value: k.format === 'inr' ? `INR ${Math.round(k.value).toLocaleString('en-IN')}` : String(k.value) })),
  };
});

def('institutional', 'portfolio', 'Startup portfolio report', 'All startups with status, classification, funding and health.', async (ctx, f, services) => {
  const insights = await services.insights();
  const fund = new Map();
  ctx.fundings.forEach((x) => fund.set(String(x.startup._id), (fund.get(String(x.startup._id)) || 0) + sumOf(x.tranches, (t) => t.amount)));
  return {
    columns: [col('registrationNo', 'Reg. no.'), col('name', 'Startup'), col('status', 'Status'), col('sector', 'Sector'), col('stage', 'Stage'), col('city', 'City'), col('state', 'State'),
      col('onboardedOn', 'Onboarded', 'date'), col('funding', 'Funding received', 'money'), col('health', 'Health score', 'number')],
    rows: ctx.records.map((r) => ({
      registrationNo: r.registrationNo, name: r.name, status: h(r.status), sector: h(r.classification?.sector), stage: h(r.classification?.stage), city: r.address?.city, state: r.address?.state,
      onboardedOn: d(r.onboardedOn), funding: fund.get(String(r._id)) || 0, health: insights.get(String(r._id))?.health.score ?? null,
    })),
  };
});

def('institutional', 'centre_performance', 'Incubation centre performance report', 'Portfolio, programmes, money, activity and people.', async (ctx, f, services) => {
  const dashboard = await services.dashboard();
  const rows = [];
  dashboard.portfolio.status.forEach((s) => rows.push({ section: 'Startups by status', metric: h(s.id), value: s.value }));
  rows.push(
    { section: 'Programmes', metric: 'Active schemes', value: dashboard.schemes.active },
    { section: 'Programmes', metric: 'Completed schemes', value: dashboard.schemes.completed },
    { section: 'Programmes', metric: 'Applications under evaluation', value: dashboard.schemes.underEvaluation },
    { section: 'Funds', metric: 'Received by the incubator (INR)', value: dashboard.schemes.utilisation.received },
    { section: 'Funds', metric: 'Utilised (INR)', value: dashboard.schemes.utilisation.utilised },
    { section: 'Survival', metric: 'Survival rate (%)', value: dashboard.portfolio.survival.survivalRate ?? 0 },
  );
  ['mentors', 'events', 'sessions', 'employment'].forEach((k) => rows.push({ section: 'Activity', metric: dashboard.kpis.find((x) => x.key === k).label, value: dashboard.kpis.find((x) => x.key === k).value }));
  return { columns: [col('section', 'Section'), col('metric', 'Indicator'), col('value', 'Value', 'number')], rows };
});

def('institutional', 'sector_wise', 'Sector-wise startup report', 'Startups, outcomes and funding per sector.', async (ctx) => {
  const latest = latestApproved(ctx);
  const by = new Map();
  ctx.records.forEach((r) => {
    const k = r.classification?.sector || 'unknown';
    const row = by.get(k) || { sector: h(k), total: 0, active: 0, graduated: 0, discontinued: 0, revenue: 0, funding: 0, jobs: 0 };
    row.total += 1;
    if (C.ACTIVE_STARTUP.includes(r.status)) row.active += 1;
    if (r.status === 'graduated') row.graduated += 1;
    if (C.CEASED_STARTUP.includes(r.status)) row.discontinued += 1;
    const rep = latest.get(String(r._id));
    if (rep) row.jobs += rep.employment?.jobsGenerated ?? 0;
    by.set(k, row);
  });
  ctx.reports.forEach((r) => { const row = by.get(ctx.byId.get(String(r.startup))?.classification?.sector || 'unknown'); if (row) row.revenue += Math.round(dash.revenueOfReport(r)); });
  ctx.fundings.forEach((x) => { const row = by.get(ctx.byId.get(String(x.startup._id))?.classification?.sector || 'unknown'); if (row) row.funding += sumOf(x.tranches, (t) => t.amount); });
  return {
    columns: [col('sector', 'Sector'), col('total', 'Startups', 'number'), col('active', 'Active', 'number'), col('graduated', 'Graduated', 'number'), col('discontinued', 'Discontinued', 'number'),
      col('revenue', 'Revenue', 'money'), col('funding', 'Funding received', 'money'), col('jobs', 'Jobs generated', 'number')],
    rows: [...by.values()].sort((a, b) => b.total - a.total),
  };
});

def('institutional', 'survival', 'Startup survival report', 'Survival and discontinuation by year of onboarding.', async (ctx) => {
  const by = new Map();
  ctx.records.filter((r) => ['selected', 'agreement_pending', 'incubated', 'accelerated', 'graduated', 'alumni', 'dormant', 'discontinued', 'agreement_terminated'].includes(r.status)).forEach((r) => {
    const y = new Date(r.onboardedOn || r.createdAt).getFullYear();
    const row = by.get(y) || { year: String(y), onboarded: 0, graduated: 0, dormant: 0, discontinued: 0 };
    row.onboarded += 1;
    if (['graduated', 'alumni'].includes(r.status)) row.graduated += 1;
    if (r.status === 'dormant') row.dormant += 1;
    if (C.CEASED_STARTUP.includes(r.status)) row.discontinued += 1;
    by.set(y, row);
  });
  return {
    columns: [col('year', 'Onboarding year'), col('onboarded', 'Onboarded', 'number'), col('graduated', 'Graduated / alumni', 'number'), col('dormant', 'Dormant', 'number'), col('discontinued', 'Discontinued', 'number'), col('survival', 'Survival', 'percent')],
    rows: [...by.values()].sort((a, b) => a.year - b.year).map((r) => ({ ...r, survival: r.onboarded ? Math.round(((r.onboarded - r.discontinued) / r.onboarded) * 100) : null })),
  };
});

def('institutional', 'employment', 'Employment generation report', 'Latest approved employment figures per startup.', async (ctx) => {
  const latest = latestApproved(ctx);
  const rows = [...latest.values()].map((r) => ({
    startup: ctx.byId.get(String(r.startup))?.name, period: r.periodKey, fullTime: r.employment?.fullTime ?? 0, partTime: r.employment?.partTime ?? 0, interns: r.employment?.interns ?? 0,
    women: r.employment?.women ?? 0, technical: r.employment?.technical ?? 0, jobs: r.employment?.jobsGenerated ?? 0,
  }));
  return {
    columns: [col('startup', 'Startup'), col('period', 'As of'), col('fullTime', 'Full-time', 'number'), col('partTime', 'Part-time', 'number'), col('interns', 'Interns', 'number'),
      col('women', 'Women', 'number'), col('technical', 'Technical', 'number'), col('jobs', 'Jobs generated', 'number')],
    rows,
    summary: [{ label: 'Jobs generated', value: sumOf(rows, (r) => r.jobs) }],
  };
});

def('institutional', 'revenue', 'Revenue generation report', 'Revenue reported by startups (approved reports).', async (ctx) => {
  const by = new Map();
  ctx.reports.forEach((r) => {
    const k = String(r.startup);
    const row = by.get(k) || { startup: ctx.byId.get(k)?.name, reports: 0, revenue: 0 };
    row.reports += 1;
    row.revenue += Math.round(dash.revenueOfReport(r));
    by.set(k, row);
  });
  const rows = [...by.values()].sort((a, b) => b.revenue - a.revenue);
  return { columns: [col('startup', 'Startup'), col('reports', 'Reports', 'number'), col('revenue', 'Revenue', 'money')], rows, summary: [{ label: 'Total revenue', value: sumOf(rows, (r) => r.revenue) }] };
});

def('institutional', 'funding_mobilisation', 'Funding mobilisation report', 'Funding by category: sanctioned, disbursed and utilised.', async (ctx) => {
  const by = new Map();
  ctx.fundings.forEach((x) => {
    const row = by.get(x.fundingType) || { type: h(x.fundingType), records: 0, sanctioned: 0, disbursed: 0, utilised: 0 };
    row.records += 1;
    row.sanctioned += x.approvedAmount ?? x.sanctionedAmount ?? 0;
    row.disbursed += sumOf(x.tranches, (t) => t.amount);
    row.utilised += sumOf(x.tranches, (t) => t.utilised);
    by.set(x.fundingType, row);
  });
  return { columns: [col('type', 'Funding type'), col('records', 'Records', 'number'), col('sanctioned', 'Sanctioned / approved', 'money'), col('disbursed', 'Disbursed', 'money'), col('utilised', 'Utilised', 'money')], rows: [...by.values()] };
});

def('institutional', 'infrastructure', 'Infrastructure utilisation report', 'Seat occupancy per space.', async (ctx) => {
  const [spaces, allocations] = await Promise.all([
    Space.find({ incubator: ctx.incubator._id, kind: { $in: C.SEAT_KINDS } }),
    SeatAllocation.find({ incubator: ctx.incubator._id, status: 'active' }),
  ]);
  return {
    columns: [col('space', 'Space'), col('kind', 'Type'), col('floor', 'Floor'), col('seats', 'Seats', 'number'), col('occupied', 'Occupied', 'number'), col('vacant', 'Vacant', 'number'), col('percent', 'Occupancy', 'percent'), col('revenue', 'Monthly revenue', 'money')],
    rows: spaces.map((s) => {
      const mine = allocations.filter((a) => String(a.space) === String(s._id));
      const occupied = sumOf(mine, (a) => a.seats);
      return { space: s.name, kind: h(s.kind), floor: s.floor, seats: s.seats, occupied, vacant: Math.max(0, s.seats - occupied), percent: s.seats ? Math.round((occupied / s.seats) * 100) : null, revenue: sumOf(mine, (a) => a.monthlyCharges) };
    }),
  };
});

def('institutional', 'mentor_engagement', 'Mentor engagement report', 'Sessions, hours and ratings per mentor.', async (ctx) => {
  const rows = ctx.mentors.map((m) => {
    const done = m.assignments.flatMap((a) => a.sessions).filter((s) => s.status === 'completed' && dash.inRange(ctx.range, s.date));
    const rated = done.filter((s) => s.rating);
    return {
      mentor: m.name, domains: m.categories.map(h).join(', '), startups: m.assignments.length, sessions: done.length,
      hours: Math.round((sumOf(done, (s) => s.durationMinutes) / 60) * 10) / 10, rating: rated.length ? Math.round((sumOf(rated, (s) => s.rating) / rated.length) * 10) / 10 : null,
    };
  });
  return { columns: [col('mentor', 'Mentor'), col('domains', 'Domains'), col('startups', 'Startups', 'number'), col('sessions', 'Sessions', 'number'), col('hours', 'Hours', 'number'), col('rating', 'Avg. rating', 'number')], rows };
});

def('institutional', 'event_performance', 'Event performance report', 'Participation and spend per event.', async (ctx) => ({
  columns: [col('title', 'Event'), col('category', 'Category'), col('date', 'Date', 'date'), col('participants', 'Participants', 'number'), col('attended', 'Attended', 'number'),
    col('startups', 'Startups', 'number'), col('budget', 'Budget', 'money'), col('expenditure', 'Expenditure', 'money')],
  rows: ctx.events.filter((e) => e.status !== 'cancelled' && dash.inRange(ctx.range, e.startsAt)).map((e) => ({
    title: e.title, category: h(e.type), date: e.startsAt, participants: e.participants.length, attended: e.participants.filter((p) => p.attendance === 'attended').length,
    startups: new Set([...e.startups.map(String), ...e.participants.map((p) => p.startup && String(p.startup)).filter(Boolean)]).size, budget: e.budget, expenditure: e.expenditure,
  })),
}));

/* -------------------------------- Schemes -------------------------------- */
const schemesIn = (ctx) => ctx.schemes.filter((s) => !C.SCHEME_PIPELINE.includes(s.status) && !['rejected', 'withdrawn'].includes(s.status));

def('scheme', 'scheme_progress', 'Scheme progress report', 'Status, money and milestones of every programme.', async (ctx) => ({
  columns: [col('scheme', 'Scheme'), col('status', 'Status'), col('sanctioned', 'Sanctioned', 'money'), col('received', 'Received', 'money'), col('utilised', 'Utilised', 'money'), col('balance', 'Balance', 'money'),
    col('beneficiaries', 'Beneficiaries', 'number'), col('milestones', 'Milestones done')],
  rows: schemesIn(ctx).map((s) => ({
    scheme: s.name, status: h(s.status), sanctioned: s.sanctionedAmount, received: s.fundsReceived, utilised: s.fundsUtilised, balance: s.fundsRemaining, beneficiaries: s.beneficiaries.length,
    milestones: `${s.milestones.filter((m) => m.status === 'completed').length} of ${s.milestones.length}`,
  })),
}));

def('scheme', 'beneficiaries', 'Startup beneficiary report', 'Startups supported under each scheme.', async (ctx) => ({
  columns: [col('scheme', 'Scheme'), col('startup', 'Startup'), col('registrationNo', 'Reg. no.'), col('since', 'Since', 'date'), col('grant', 'Grant amount', 'money'), col('status', 'Startup status')],
  rows: schemesIn(ctx).flatMap((s) => s.beneficiaries.map((b) => {
    const r = ctx.byId.get(String(b.startup));
    return { scheme: s.name, startup: r?.name, registrationNo: r?.registrationNo, since: b.since, grant: b.grantAmount, status: h(r?.status) };
  })),
}));

def('scheme', 'fund_disbursement', 'Fund disbursement report', 'Every tranche paid to a startup.', async (ctx) => ({
  columns: [col('scheme', 'Scheme'), col('startup', 'Startup'), col('date', 'Date', 'date'), col('amount', 'Amount', 'money'), col('reference', 'Reference'), col('fy', 'Financial year')],
  rows: ctx.fundings.filter((x) => x.scheme || x.fundingType === 'government_grant').flatMap((x) => x.tranches.filter((t) => dash.inRange(ctx.range, t.date)).map((t) => ({
    scheme: ctx.schemes.find((s) => String(s._id) === String(x.scheme))?.name || 'Direct', startup: x.startup?.name, date: t.date, amount: t.amount, reference: t.reference, fy: t.date ? fyOf(t.date) : '',
  }))).sort((a, b) => new Date(a.date) - new Date(b.date)),
}));

def('scheme', 'financial_utilisation', 'Financial utilisation report', 'Received, spent and balance per scheme and financial year.', async (ctx) => {
  const rows = [];
  ctx.schemes.forEach((s) => {
    const years = new Set([...s.tranches.map((t) => t.financialYear || fyOf(t.date)), ...s.expenditures.map((e) => e.financialYear || fyOf(e.date))].filter(Boolean));
    [...years].sort().forEach((fy) => {
      const received = sumOf(s.tranches.filter((t) => (t.financialYear || fyOf(t.date)) === fy), (t) => t.amount);
      const utilised = sumOf(s.expenditures.filter((e) => (e.financialYear || fyOf(e.date)) === fy), (e) => e.amount);
      rows.push({ scheme: s.name, fy, received, utilised, balance: received - utilised, percent: received ? Math.round((utilised / received) * 100) : null });
    });
  });
  return { columns: [col('scheme', 'Scheme'), col('fy', 'Financial year'), col('received', 'Received', 'money'), col('utilised', 'Utilised', 'money'), col('balance', 'Balance', 'money'), col('percent', 'Utilised', 'percent')], rows };
});

def('scheme', 'milestone_achievement', 'Milestone achievement report', 'Target against achievement for every milestone.', async (ctx) => ({
  columns: [col('scheme', 'Scheme'), col('milestone', 'Milestone'), col('unit', 'Unit'), col('target', 'Target', 'number'), col('achieved', 'Achieved', 'number'), col('percent', 'Achievement', 'percent'), col('status', 'Status')],
  rows: ctx.schemes.flatMap((s) => s.milestones.map((m) => ({
    scheme: s.name, milestone: m.title, unit: m.unit === 'inr' ? 'INR' : 'Count', target: m.target, achieved: m.achieved, percent: m.target ? Math.round((m.achieved / m.target) * 100) : null, status: h(m.status),
  }))),
}));

def('scheme', 'quarterly_progress', 'Quarterly progress report', 'Deliverables and reporting deadlines by quarter.', async (ctx) => ({
  columns: [col('scheme', 'Scheme'), col('quarter', 'Quarter'), col('deliverable', 'Deliverable'), col('due', 'Due', 'date'), col('status', 'Status')],
  rows: ctx.schemes.flatMap((s) => s.deliverables.map((x) => ({ scheme: s.name, quarter: x.quarter, deliverable: x.title, due: x.dueDate, status: h(x.status) }))),
}));

def('scheme', 'annual_progress', 'Annual progress report', 'Money in and out per financial year, with beneficiaries and milestones.', async (ctx) => ({
  columns: [col('scheme', 'Scheme'), col('fy', 'Financial year'), col('received', 'Received', 'money'), col('spent', 'Expenditure', 'money'), col('beneficiaries', 'Beneficiaries', 'number'), col('milestones', 'Milestones done')],
  rows: ctx.schemes.flatMap((s) => {
    const years = [...new Set([...s.tranches.map((t) => t.financialYear || fyOf(t.date)), ...s.expenditures.map((e) => e.financialYear || fyOf(e.date))].filter(Boolean))].sort();
    return years.map((fy) => ({
      scheme: s.name, fy, received: sumOf(s.tranches.filter((t) => (t.financialYear || fyOf(t.date)) === fy), (t) => t.amount),
      spent: sumOf(s.expenditures.filter((e) => (e.financialYear || fyOf(e.date)) === fy), (e) => e.amount), beneficiaries: s.beneficiaries.length,
      milestones: `${s.milestones.filter((m) => m.status === 'completed').length} of ${s.milestones.length}`,
    }));
  }),
}));

def('scheme', 'scheme_completion', 'Scheme completion report', 'Completed and closed schemes with outcomes.', async (ctx) => ({
  columns: [col('scheme', 'Scheme'), col('start', 'Start', 'date'), col('end', 'End', 'date'), col('sanctioned', 'Sanctioned', 'money'), col('utilised', 'Utilised', 'money'), col('beneficiaries', 'Beneficiaries', 'number'), col('outcomes', 'Outcomes')],
  rows: ctx.schemes.filter((s) => C.SCHEME_ARCHIVE.slice(0, 2).includes(s.status)).map((s) => ({
    scheme: s.name, start: s.startDate, end: s.endDate || s.closedAt, sanctioned: s.sanctionedAmount, utilised: s.fundsUtilised, beneficiaries: s.beneficiaries.length, outcomes: s.outcomes,
  })),
}));

/* -------------------------------- Startups -------------------------------- */
def('startup', 'profile', 'Startup profile report', 'Master profile of one startup.', async (ctx) => {
  const r = needStartup(ctx);
  const rows = [
    ['Registration number', r.registrationNo], ['Name', r.name], ['Brand name', r.brandName], ['Status', h(r.status)], ['Website', r.website], ['Email', r.email], ['Phone', r.phone],
    ['City', r.address?.city], ['State', r.address?.state], ['Entity type', h(r.company?.entityType)], ['CIN / LLPIN', r.company?.cin], ['PAN', r.company?.pan], ['GSTIN', r.company?.gstin],
    ['DIPP number', r.company?.dippNumber], ['Udyam', r.company?.udyam], ['Sector', h(r.classification?.sector)], ['Sub-sector', r.classification?.subSector], ['Stage', h(r.classification?.stage)],
    ['TRL', r.classification?.trl], ['Business model', r.classification?.businessModel], ['Revenue stage', r.classification?.revenueStage], ['Funding stage', r.classification?.fundingStage],
    ...r.founders.map((x) => [x.isCoFounder ? 'Co-founder' : 'Founder', `${x.name}${x.designation ? `, ${x.designation}` : ''}${x.ownershipPercent ? ` (${x.ownershipPercent}%)` : ''}`]),
  ].filter(([, v]) => v !== undefined && v !== null && v !== '').map(([field, value]) => ({ field, value: String(value) }));
  return { columns: [col('field', 'Field'), col('value', 'Details')], rows, title: `Startup profile: ${r.name}` };
});

def('startup', 'growth', 'Startup growth report', 'Reported metrics period by period.', async (ctx) => {
  const r = needStartup(ctx);
  return {
    columns: [col('period', 'Period'), col('revenue', 'Revenue', 'money'), col('customers', 'Customers', 'number'), col('employees', 'Full-time staff', 'number'), col('funding', 'External funding', 'money'),
      col('runway', 'Runway (months)', 'number'), col('stage', 'Product stage')],
    rows: ctx.reports.filter((x) => String(x.startup) === String(r._id)).sort((a, b) => health.periodOrder(a) - health.periodOrder(b)).map((x) => ({
      period: x.periodKey, revenue: Math.round(dash.revenueOfReport(x)), customers: x.business?.customers, employees: x.employment?.fullTime, funding: x.financial?.externalFunding, runway: x.financial?.runwayMonths, stage: h(x.product?.stage),
    })),
    title: `Growth report: ${r.name}`,
  };
});

def('startup', 'review_history', 'Review meeting history', 'Every formal review and its score.', async (ctx) => {
  const r = needStartup(ctx);
  return {
    columns: [col('date', 'Date', 'date'), col('type', 'Type'), col('status', 'Status'), col('score', 'Score /100', 'number'), col('attended', 'Startup attended'), col('summary', 'Summary')],
    rows: ctx.reviews.filter((x) => String(x.startup._id) === String(r._id)).sort((a, b) => a.date - b.date).map((x) => ({
      date: x.date, type: h(x.type), status: h(x.status), score: x.totalScore, attended: x.startupAttended === false ? 'No' : 'Yes', summary: x.mom?.summary,
    })),
    title: `Review history: ${r.name}`,
  };
});

def('startup', 'mentoring_history', 'Mentoring history', 'Sessions held for one startup.', async (ctx) => {
  const r = needStartup(ctx);
  return {
    columns: [col('date', 'Date', 'date'), col('mentor', 'Mentor'), col('duration', 'Minutes', 'number'), col('status', 'Status'), col('recommendations', 'Recommendations'), col('rating', 'Rating', 'number')],
    rows: ctx.mentors.flatMap((m) => m.assignments.filter((a) => String(a.startup?._id || a.startup) === String(r._id)).flatMap((a) => a.sessions.map((s) => ({
      date: s.date, mentor: m.name, duration: s.durationMinutes, status: h(s.status), recommendations: s.recommendations, rating: s.rating,
    })))).sort((a, b) => new Date(a.date) - new Date(b.date)),
    title: `Mentoring history: ${r.name}`,
  };
});

def('startup', 'funding_history', 'Funding history', 'Every funding record of one startup.', async (ctx) => {
  const r = needStartup(ctx);
  return {
    columns: [col('type', 'Type'), col('source', 'Source'), col('approved', 'Approved', 'money'), col('disbursed', 'Disbursed', 'money'), col('utilised', 'Utilised', 'money'), col('outstanding', 'Outstanding', 'money'), col('status', 'Status')],
    rows: ctx.fundings.filter((x) => String(x.startup._id) === String(r._id)).map((x) => ({
      type: h(x.fundingType), source: x.source, approved: x.approvedAmount ?? x.sanctionedAmount, disbursed: x.disbursedAmount ?? sumOf(x.tranches, (t) => t.amount), utilised: sumOf(x.tranches, (t) => t.utilised),
      outstanding: Math.max(0, (x.approvedAmount ?? x.sanctionedAmount ?? 0) - sumOf(x.tranches, (t) => t.amount)), status: h(x.status),
    })),
    title: `Funding history: ${r.name}`,
  };
});

def('startup', 'agreement_history', 'Agreement history', 'All agreements of one startup.', async (ctx) => {
  const r = needStartup(ctx);
  return {
    columns: [col('no', 'Agreement'), col('type', 'Type'), col('start', 'Start', 'date'), col('end', 'End', 'date'), col('signed', 'Signed', 'date'), col('condition', 'Condition'), col('value', 'Value', 'money')],
    rows: ctx.agreements.filter((a) => String(a.startup._id) === String(r._id)).map((a) => ({
      no: a.agreementNo, type: h(a.type), start: a.startDate, end: a.endDate, signed: a.signedDate, condition: h(require('./crmAlerts.service').conditionOf(a)), value: a.value,
    })),
    title: `Agreement history: ${r.name}`,
  };
});

def('startup', 'document_compliance', 'Document compliance report', 'Onboarding document checklist of one startup.', async (ctx) => {
  const r = needStartup(ctx);
  return {
    columns: [col('item', 'Document'), col('required', 'Required'), col('status', 'Status'), col('received', 'Received', 'date')],
    rows: r.checklist.map((c) => ({ item: c.item, required: c.required ? 'Yes' : 'No', status: h(c.status), received: c.receivedAt })),
    summary: [{ label: 'Received', value: `${r.checklist.filter((c) => ['received', 'verified', 'not_applicable'].includes(c.status)).length} of ${r.checklist.length}` }],
    title: `Document compliance: ${r.name}`,
  };
});

/* ------------------------------ Public API ------------------------------ */
const catalog = () => REPORTS.map(({ group, id, title, description }) => ({
  group, id, title, description, needsStartup: group === 'startup',
}));

const run = async (incubator, id, filters = {}) => {
  const report = REPORTS.find((r) => r.id === id);
  if (!report) throw ApiError.notFound('Unknown report');
  const ctx = await dash.loadContext(incubator, filters);
  const services = {
    dashboard: () => dash.buildDashboard(incubator, filters),
    insights: () => health.loadInsights(incubator, ctx.records),
  };
  const out = await report.run(ctx, filters, services);
  return {
    id: report.id, group: report.group, title: out.title || report.title, description: report.description, incubator: incubator.name, generatedAt: new Date(),
    filters: rangeText(filters), columns: out.columns, rows: out.rows, summary: out.summary || [],
  };
};

// Applies a saved template (agency format): column subset/order, title, header and footer notes
const applyTemplate = (report, template) => {
  const columns = template.columns?.length ? template.columns.map((k) => report.columns.find((c) => c.key === k)).filter(Boolean) : report.columns;
  return {
    ...report, columns, title: template.title || report.title, headerNote: template.headerNote, footerNote: template.footerNote, agency: template.agency,
  };
};

module.exports = { catalog, run, applyTemplate, StartupFunding };
