const {
  PortfolioRecord, Incubator, Enrollment, CohortApplication, Startup, Founder,
} = require('../models');
const ApiError = require('../utils/ApiError');
const {
  STARTUP_STATUSES, DEFAULT_CHECKLIST, ONBOARDING_STEPS, UNDER_INCUBATION,
} = require('../utils/crm');

const initials = (name) => (String(name).match(/[A-Za-z]+/g) || ['IC']).map((w) => w[0]).join('').toUpperCase().slice(0, 4) || 'IC';

// SIC-2026-0007: unique per incubator, never reused. The counter is incremented atomically.
const nextRegistrationNo = async (incubator) => {
  const updated = await Incubator.findByIdAndUpdate(incubator._id, { $inc: { 'settings.registrationSeq': 1 } }, { new: true });
  const prefix = incubator.settings?.registrationPrefix || initials(incubator.name);
  return `${prefix}-${new Date().getFullYear()}-${String(updated.settings.registrationSeq).padStart(4, '0')}`;
};

const checklistFor = (incubator) => {
  const custom = incubator.settings?.checklist;
  return (custom?.length ? custom : DEFAULT_CHECKLIST).map((c) => ({ item: c.item, required: Boolean(c.required) }));
};

// Records the change with who / when / why
const applyStatus = (record, status, { by, reason } = {}) => {
  if (!STARTUP_STATUSES.includes(status)) throw ApiError.badRequest(`status must be one of: ${STARTUP_STATUSES.join(', ')}`);
  if (record.status === status && record.statusHistory.length) return false;
  record.statusHistory.push({ status, at: new Date(), by, note: reason });
  record.status = status;
  if (UNDER_INCUBATION.includes(status) && !record.onboardedOn) record.onboardedOn = new Date();
  if (['graduated', 'alumni'].includes(status)) record.exit.alumniNetwork = true;
  if (['discontinued', 'agreement_terminated', 'graduated'].includes(status) && !record.exit.date) record.exit.date = new Date();
  return true;
};

// Gives the startup its registration number the first time it is more than a lead
const ensureRegistration = async (incubator, record) => {
  if (!record.registrationNo && record.status !== 'lead') record.registrationNo = await nextRegistrationNo(incubator);
};

const APPLICATION_STATUS = {
  submitted: 'applied', under_review: 'screening', shortlisted: 'shortlisted', accepted: 'selected', rejected: 'rejected',
};
const ENROLLMENT_STATUS = {
  active: 'incubated', graduated: 'graduated', exited: 'discontinued', dropped: 'discontinued',
};
const STEP_FOR_STATUS = {
  applied: ['applicationReceived'], screening: ['applicationReceived', 'screening'], shortlisted: ['applicationReceived', 'screening', 'evaluation'],
  selected: ['applicationReceived', 'screening', 'evaluation', 'committeeApproval', 'selected'],
};

const fromAccount = async (startup) => {
  const founders = await Founder.find({ startup: startup._id }).sort({ isPrimary: -1 });
  return {
    name: startup.name,
    logo: startup.logo,
    website: startup.website,
    email: startup.startupEmail,
    foundedOn: startup.foundedOn,
    address: { city: startup.address?.city, state: startup.address?.state, country: startup.address?.country, pincode: startup.address?.pincode },
    company: { cin: startup.cin, dippNumber: startup.dippNumber, incorporationDate: startup.foundedOn },
    classification: { sector: startup.sector, stage: startup.stage },
    founders: founders.map((f, i) => ({
      name: f.fullName, isCoFounder: i > 0, designation: f.designation, email: f.email, phone: f.phone, linkedin: f.linkedin, ownershipPercent: f.equityPercent,
    })),
  };
};

// Creates / updates a PortfolioRecord for every startup that applied to or is enrolled in this incubator's cohorts.
// Never downgrades a status the incubator set by hand: it only moves records forward from what the platform knows.
const syncFromPlatform = async (incubator, userId) => {
  const [enrollments, applications, records] = await Promise.all([
    Enrollment.find({ incubator: incubator._id }).populate('startup'),
    CohortApplication.find({ incubator: incubator._id, status: { $ne: 'withdrawn' } }).populate('startup'),
    PortfolioRecord.find({ incubator: incubator._id, account: { $ne: null } }).select('account status statusHistory'),
  ]);
  const byAccount = new Map(records.map((r) => [String(r.account), r]));
  const wanted = new Map(); // account id -> { startup, status, enrollment, cohort }
  applications.forEach((a) => {
    if (!a.startup) return;
    wanted.set(String(a.startup._id), { startup: a.startup, status: APPLICATION_STATUS[a.status] || 'applied', cohort: a.cohort });
  });
  enrollments.forEach((e) => {
    if (!e.startup) return;
    wanted.set(String(e.startup._id), {
      startup: e.startup, status: ENROLLMENT_STATUS[e.status] || 'incubated', cohort: e.cohort, program: e.program, enrollment: e,
    });
  });

  let created = 0;
  for (const [accountId, w] of wanted) {
    let record = byAccount.get(accountId);
    if (!record) {
      // eslint-disable-next-line no-await-in-loop
      const profile = await fromAccount(w.startup);
      record = new PortfolioRecord({
        ...profile, incubator: incubator._id, account: w.startup._id, cohort: w.cohort, program: w.program, checklist: checklistFor(incubator),
        milestones: (w.enrollment?.milestones || []).map((m) => ({ title: m.title, dueDate: m.dueDate, status: m.status, completedAt: m.completedAt })),
      });
      applyStatus(record, w.status, { by: userId, reason: 'Imported from cohort records' });
      created += 1;
    } else if (record.statusHistory.every((h) => String(h.note || '').startsWith('Imported')) && record.status !== w.status) {
      // only follow the platform while nobody has changed the status manually
      applyStatus(record, w.status, { by: userId, reason: 'Imported from cohort records' });
    } else {
      // eslint-disable-next-line no-continue
      continue;
    }
    (STEP_FOR_STATUS[w.status] || ONBOARDING_STEPS.map((s) => s.key)).forEach((k) => {
      if (!record.onboarding.steps.get(k)) record.onboarding.steps.set(k, new Date());
    });
    // eslint-disable-next-line no-await-in-loop
    await ensureRegistration(incubator, record);
    // eslint-disable-next-line no-await-in-loop
    await record.save();
  }
  return created;
};

/* ----------------------------- CSV bulk import ----------------------------- */
const IMPORT_COLUMNS = {
  name: 'name', startup_name: 'name', brand_name: 'brandName', website: 'website', email: 'email', phone: 'phone', city: 'address.city', state: 'address.state',
  country: 'address.country', address: 'address.line1', pincode: 'address.pincode', status: 'status', sector: 'classification.sector', sub_sector: 'classification.subSector',
  stage: 'classification.stage', business_model: 'classification.businessModel', funding_stage: 'classification.fundingStage', revenue_stage: 'classification.revenueStage',
  entity_type: 'company.entityType', incorporation_date: 'company.incorporationDate', cin: 'company.cin', pan: 'company.pan', gstin: 'company.gstin',
  dipp_number: 'company.dippNumber', udyam: 'company.udyam', founder_name: 'founder.name', founder_email: 'founder.email', founder_phone: 'founder.phone',
  founder_designation: 'founder.designation', onboarded_on: 'onboardedOn', lead_source: 'leadSource',
};

const IMPORT_TEMPLATE = Object.keys(IMPORT_COLUMNS).filter((k) => k !== 'startup_name');

const setPath = (obj, path, value) => {
  const keys = path.split('.');
  keys.slice(0, -1).forEach((k) => { obj[k] ||= {}; obj = obj[k]; }); // eslint-disable-line no-param-reassign
  obj[keys.at(-1)] = value;
};

// rows: [{ column: value }] with the header names above (case/space insensitive)
const importRows = async (incubator, rows, userId) => {
  const result = { created: 0, skipped: 0, errors: [] };
  const existing = new Set((await PortfolioRecord.find({ incubator: incubator._id }).select('name')).map((r) => r.name.trim().toLowerCase()));
  for (let i = 0; i < rows.length; i += 1) {
    const raw = rows[i];
    const data = {};
    Object.entries(raw).forEach(([k, v]) => {
      const col = IMPORT_COLUMNS[String(k).trim().toLowerCase().replace(/[\s-]+/g, '_')];
      if (col && String(v ?? '').trim() !== '') setPath(data, col, String(v).trim());
    });
    const line = i + 2; // header is line 1
    if (!data.name) { result.errors.push({ line, message: 'Startup name is missing' }); continue; } // eslint-disable-line no-continue
    if (existing.has(data.name.toLowerCase())) { result.skipped += 1; continue; } // eslint-disable-line no-continue
    const status = (data.status || 'incubated').toLowerCase().replace(/\s+/g, '_');
    if (!STARTUP_STATUSES.includes(status)) { result.errors.push({ line, message: `Unknown status "${data.status}"` }); continue; } // eslint-disable-line no-continue
    try {
      const { founder, ...rest } = data;
      const record = new PortfolioRecord({
        ...rest, incubator: incubator._id, checklist: checklistFor(incubator),
        founders: founder?.name ? [founder] : [],
      });
      applyStatus(record, status, { by: userId, reason: 'Imported from file' });
      // eslint-disable-next-line no-await-in-loop
      await ensureRegistration(incubator, record);
      // eslint-disable-next-line no-await-in-loop
      await record.save();
      existing.add(data.name.toLowerCase());
      result.created += 1;
    } catch (err) {
      result.errors.push({ line, message: err.message.replace(/^PortfolioRecord validation failed: /, '') });
    }
  }
  return result;
};

module.exports = {
  nextRegistrationNo, checklistFor, applyStatus, ensureRegistration, syncFromPlatform, importRows, IMPORT_TEMPLATE, initials,
};
