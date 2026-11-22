// Incubator CRM models. Every document belongs to one incubator.
//
// Naming: PortfolioRecord is the incubator's own master record of a startup (it can exist for a lead or a
// historical startup that never signed up on the platform). Every `startup` field below points at a
// PortfolioRecord, NOT at the platform's Startup model; PortfolioRecord.account links to that when it exists.
const mongoose = require('mongoose');
const C = require('../utils/crm');

const { Schema } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
// setup(schema) adds virtuals / hooks; it must run before mongoose.model() compiles the schema
const make = (name, definition, indexes = [], setup = null) => {
  const schema = new Schema(definition, { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } });
  indexes.forEach((ix) => schema.index(...ix));
  setup?.(schema);
  return mongoose.model(name, schema);
};
const total = (list, key) => (list || []).reduce((t, x) => t + (Number(x[key]) || 0), 0);
const file = { name: String, url: String };
const statusEntry = { status: String, at: { type: Date, default: Date.now }, by: ref('User'), note: String };

/* ------------------------------ Schemes ------------------------------ */
const Scheme = make('Scheme', {
  incubator: ref('Incubator', { required: true }),
  name: { type: String, required: true, trim: true },
  abbreviation: { type: String, trim: true },
  fundingAuthority: String,
  ministry: String,
  implementingAgency: String,
  category: String,
  guidelines: String,
  guidelinesUrl: String,
  sectorFocus: [String],
  durationMonths: Number,
  applicationOpens: Date,
  applicationCloses: Date,
  maxGrantAmount: Number,
  sanctionedAmount: { type: Number, default: 0 },
  matchingContribution: String,
  startupsToSupport: Number,
  reportingFrequency: { type: String, enum: C.REPORTING_FREQUENCIES },
  coordinator: ref('User'),
  status: { type: String, enum: C.SCHEME_STATUSES, default: 'identified' },
  statusHistory: [statusEntry],
  closedAt: Date,

  // Programme execution workspace (once approved)
  objectives: String,
  startDate: Date,
  endDate: Date,
  approvedBudget: { type: Number, default: 0 },
  tranches: [{ amount: Number, date: Date, reference: String, financialYear: String, note: String }],
  expenditures: [{ category: { type: String, enum: C.EXPENDITURE_CATEGORIES }, amount: Number, date: Date, financialYear: String, description: String, reference: String }],
  milestones: [{
    title: { type: String, required: true }, target: Number, achieved: { type: Number, default: 0 },
    unit: { type: String, enum: ['count', 'inr'], default: 'count' }, dueDate: Date,
    status: { type: String, enum: ['pending', 'in_progress', 'completed', 'missed'], default: 'pending' },
  }],
  activities: [{ title: String, date: Date, notes: String }],
  deliverables: [{ title: String, quarter: String, dueDate: Date, status: { type: String, enum: ['pending', 'submitted', 'accepted'], default: 'pending' } }],
  reportingDeadlines: [{ title: String, dueDate: Date, status: { type: String, enum: ['pending', 'submitted'], default: 'pending' } }],
  utilisationCertificates: [{ title: String, financialYear: String, status: { type: String, enum: ['pending', 'submitted', 'approved'], default: 'pending' }, url: String }],
  outcomes: String,
  beneficiaries: [{ startup: ref('PortfolioRecord'), since: Date, grantAmount: Number, notes: String }],

  // Government application pipeline
  application: {
    referenceNumber: String, department: String, applicationDate: Date, owner: ref('User'), proposalAmount: Number,
    expectedDurationMonths: Number, lastCommunication: String, lastCommunicationAt: Date, nextFollowUp: Date,
    expectedDecision: Date, remarks: String, proposalUrl: String, submittedDocuments: [file],
  },
}, [[{ incubator: 1, status: 1 }]], (schema) => {
  schema.virtual('fundsReceived').get(function fundsReceived() { return total(this.tranches, 'amount'); });
  schema.virtual('fundsUtilised').get(function fundsUtilised() { return total(this.expenditures, 'amount'); });
  schema.virtual('fundsRemaining').get(function fundsRemaining() { return total(this.tranches, 'amount') - total(this.expenditures, 'amount'); });
});

/* ---------------------------- Portfolio ---------------------------- */
const founderSub = {
  name: { type: String, trim: true }, isCoFounder: { type: Boolean, default: false }, designation: String, email: String, phone: String,
  linkedin: String, education: String, experience: String, ownershipPercent: { type: Number, min: 0, max: 100 },
};
const PortfolioRecord = make('PortfolioRecord', {
  incubator: ref('Incubator', { required: true }),
  account: ref('Startup'), // the platform account, when the startup has one
  registrationNo: String,
  name: { type: String, required: true, trim: true },
  brandName: String,
  logo: String,
  website: String,
  email: { type: String, lowercase: true, trim: true },
  phone: String,
  address: { line1: String, city: String, state: String, country: { type: String, default: 'India' }, pincode: String },
  operatingLocation: String,
  foundedOn: Date,
  founders: [founderSub],
  company: {
    entityType: { type: String, enum: C.ENTITY_TYPES }, incorporationDate: Date, cin: String, pan: String, gstin: String,
    dippNumber: String, udyam: String, startupIndiaStatus: { type: String, enum: ['recognised', 'applied', 'not_applied'] }, certificateUrl: String,
  },
  classification: {
    sector: String, subSector: String, businessModel: String, technologyCategory: String, stage: String, trl: { type: Number, min: 1, max: 9 },
    revenueStage: String, fundingStage: String, geographicMarket: String, targetCustomer: String,
  },
  status: { type: String, enum: C.STARTUP_STATUSES, default: 'lead' },
  statusHistory: [statusEntry],
  leadSource: String,
  cohort: ref('Cohort'),
  program: ref('Program'),
  onboardedOn: Date,
  manager: ref('User'),
  onboarding: { steps: { type: Map, of: Date, default: {} } },
  checklist: [{
    item: { type: String, required: true }, required: { type: Boolean, default: false },
    status: { type: String, enum: ['pending', 'received', 'verified', 'not_applicable'], default: 'pending' },
    url: String, receivedAt: Date, note: String,
  }],
  milestones: [{
    title: { type: String, required: true }, dueDate: Date,
    status: { type: String, enum: ['pending', 'in_progress', 'completed', 'missed'], default: 'pending' }, completedAt: Date, notes: String,
  }],
  exit: { date: Date, type: { type: String }, reason: String, currentStatus: String, alumniNote: String, alumniNetwork: { type: Boolean, default: false } },
  custom: { type: Map, of: Schema.Types.Mixed, default: {} },
  lastActivityAt: Date,
}, [
  [{ incubator: 1, status: 1 }],
  [{ incubator: 1, account: 1 }, { unique: true, partialFilterExpression: { account: { $type: 'objectId' } } }],
  [{ incubator: 1, registrationNo: 1 }, { unique: true, partialFilterExpression: { registrationNo: { $type: 'string' } } }],
  [{ name: 'text', brandName: 'text' }],
]);

/* ---------------------------- Agreements ---------------------------- */
const Agreement = make('Agreement', {
  incubator: ref('Incubator', { required: true }),
  startup: ref('PortfolioRecord', { required: true }),
  agreementNo: String,
  type: { type: String, enum: C.AGREEMENT_TYPES, default: 'incubation' },
  scheme: ref('Scheme'),
  startDate: Date,
  endDate: Date,
  durationMonths: Number,
  signedDate: Date,
  incubatorSignatory: String,
  startupSignatory: String,
  value: Number,
  documentUrl: String,
  amendments: [{ date: Date, summary: String, url: String }],
  renewalStatus: { type: String, enum: ['none', 'due', 'renewed', 'declined'], default: 'none' },
  terminated: { type: Boolean, default: false },
  terminatedOn: Date,
  terminationReason: String,
}, [[{ incubator: 1, startup: 1 }], [{ incubator: 1, endDate: 1 }]]);

/* --------------------------- Growth tracking --------------------------- */
const num = { type: Number, min: 0 };
const ProgressReport = make('ProgressReport', {
  incubator: ref('Incubator', { required: true }),
  startup: ref('PortfolioRecord', { required: true }),
  periodType: { type: String, enum: C.PROGRESS_PERIODS, default: 'monthly' },
  year: { type: Number, required: true },
  month: { type: Number, min: 1, max: 12 }, // monthly
  quarter: { type: Number, min: 1, max: 4 }, // quarterly
  periodKey: { type: String, required: true }, // 2026-04 | 2026-Q1
  status: { type: String, enum: C.PROGRESS_STATUSES, default: 'draft' },
  submittedAt: Date,
  submittedBy: ref('User'),
  reviewedBy: ref('User'),
  reviewedAt: Date,
  correctionNote: String,
  internalObservations: [{ text: String, by: ref('User'), at: { type: Date, default: Date.now } }],
  business: {
    monthlyRevenue: num, annualRevenue: num, mrr: num, arr: num, customers: num, activeUsers: num, transactions: num,
    averageOrderValue: num, customerAcquisitionCost: num, retentionPercent: { type: Number, min: 0, max: 100 }, marketExpansion: String,
  },
  financial: {
    externalFunding: num, founderContribution: num, grants: num, debt: num, equity: num, expenditure: num, burnRate: num,
    runwayMonths: num, profitLoss: Number, valuation: num,
  },
  employment: { fullTime: num, partTime: num, interns: num, women: num, technical: num, jobsGenerated: num },
  product: {
    stage: { type: String, enum: C.PRODUCT_STAGES }, prototypeStatus: String, mvpStatus: String, launchDate: Date,
    trl: { type: Number, min: 1, max: 9 }, patentsFiled: num, patentsGranted: num, trademarks: num, publications: num, certifications: num,
  },
  market: { states: num, countries: num, distributionPartners: num, institutionalCustomers: num, b2bClients: num, b2cCustomers: num, strategicPartnerships: num },
}, [[{ incubator: 1, startup: 1, periodKey: 1 }, { unique: true }], [{ incubator: 1, status: 1 }]]);

/* ------------------------------ Reviews ------------------------------ */
const scoreFields = Object.fromEntries(Object.entries(C.REVIEW_SCORE_MAX).map(([k, max]) => [k, { type: Number, min: 0, max }]));
const reviewSchemaDef = {
  incubator: ref('Incubator', { required: true }),
  startup: ref('PortfolioRecord', { required: true }),
  scheme: ref('Scheme'),
  reviewNo: String,
  type: { type: String, enum: C.REVIEW_TYPES, default: 'monthly' },
  date: { type: Date, required: true },
  venue: String,
  meetingLink: String,
  panel: [String],
  manager: ref('User'),
  agenda: String,
  status: { type: String, enum: ['scheduled', 'completed', 'cancelled'], default: 'scheduled' },
  startupAttended: { type: Boolean, default: true },
  assessment: {
    businessProgress: String, revenueGrowth: String, productDevelopment: String, customerAcquisition: String, fundingStatus: String,
    teamExpansion: String, marketExpansion: String, technologyDevelopment: String, milestoneCompletion: String, challengesAndSupport: String,
  },
  scores: scoreFields,
  totalScore: Number,
  mom: {
    participants: [String], summary: String, observations: String, achievements: String, challenges: String, recommendations: String,
    actionPoints: [{ text: String, owner: String, dueDate: Date, done: { type: Boolean, default: false } }],
    nextReviewDate: Date,
  },
};
const Review = make('Review', reviewSchemaDef, [[{ incubator: 1, startup: 1, date: -1 }], [{ incubator: 1, date: 1 }]], (schema) => {
  // total out of 100 from the seven scored parameters
  schema.pre('save', function scoreTotal(next) {
    const values = Object.keys(C.REVIEW_SCORE_MAX).map((k) => this.scores?.[k]);
    this.totalScore = values.some((v) => v != null) ? values.reduce((t, v) => t + (Number(v) || 0), 0) : undefined;
    next();
  });
});

/* ------------------------------ Mentors ------------------------------ */
const sessionSub = {
  date: Date, durationMinutes: Number, mode: { type: String, enum: ['online', 'offline'], default: 'online' },
  status: { type: String, enum: ['scheduled', 'completed', 'cancelled'], default: 'scheduled' },
  recommendations: String, actionPoints: [{ text: String, done: { type: Boolean, default: false } }],
  followUpStatus: { type: String, enum: ['none', 'pending', 'done'], default: 'none' },
  mentorFeedback: String, startupFeedback: String, rating: { type: Number, min: 1, max: 5 },
};
const IncubatorMentor = make('IncubatorMentor', {
  incubator: ref('Incubator', { required: true }),
  mentor: ref('User'), // platform mentor account, when linked
  mentorId: String,
  name: { type: String, required: true, trim: true },
  photo: String,
  designation: String,
  organisation: String,
  experience: String,
  education: String,
  industryExperience: String,
  linkedin: String,
  email: String,
  phone: String,
  location: String,
  bio: String,
  expertise: [String],
  industries: [String],
  categories: [{ type: String, enum: C.MENTOR_CATEGORIES }],
  mentoringExperience: String,
  engagementType: { type: String, enum: ['voluntary', 'paid', 'retainer', 'honorary'], default: 'voluntary' },
  availability: String,
  status: { type: String, enum: ['active', 'inactive', 'on_hold'], default: 'active' },
  assignments: [{
    startup: ref('PortfolioRecord', { required: true }), assignedOn: { type: Date, default: Date.now }, objectives: String,
    status: { type: String, enum: ['active', 'completed', 'ended'], default: 'active' }, sessions: [sessionSub],
  }],
}, [[{ incubator: 1, status: 1 }]]);

/* ------------------------------ Partners ------------------------------ */
const Partner = make('Partner', {
  incubator: ref('Incubator', { required: true }),
  name: { type: String, required: true, trim: true },
  category: { type: String, enum: C.PARTNER_CATEGORIES, required: true },
  contactPerson: String,
  designation: String,
  email: String,
  phone: String,
  website: String,
  location: String,
  areasOfInterest: [String],
  schemes: [ref('Scheme')],
  mouStatus: { type: String, enum: ['none', 'proposed', 'signed', 'expired'], default: 'none' },
  partnershipStart: Date,
  partnershipExpiry: Date,
  activities: String,
  startupsReferred: { type: Number, default: 0 },
  supportProvided: String,
  outcomes: String,
  interactions: [{ type: { type: String, enum: C.PARTNER_INTERACTIONS }, date: Date, notes: String }],
}, [[{ incubator: 1, category: 1 }]]);

/* --------------------------- Infrastructure --------------------------- */
const Space = make('Space', {
  incubator: ref('Incubator', { required: true }),
  spaceId: String,
  name: { type: String, required: true, trim: true },
  kind: { type: String, enum: C.SPACE_KINDS, required: true },
  floor: String,
  location: String,
  capacity: { type: Number, min: 0 },
  seats: { type: Number, min: 0, default: 0 },
  monthlyRental: Number,
  maintenanceCharges: Number,
  electricityCharges: Number,
  bookingRules: String,
  status: { type: String, enum: ['active', 'maintenance', 'inactive'], default: 'active' },
}, [[{ incubator: 1, kind: 1 }]]);

const SeatAllocation = make('SeatAllocation', {
  incubator: ref('Incubator', { required: true }),
  space: ref('Space', { required: true }),
  startup: ref('PortfolioRecord', { required: true }),
  seats: { type: Number, min: 1, required: true },
  allocatedOn: { type: Date, required: true },
  durationMonths: Number,
  endsOn: Date,
  monthlyCharges: Number,
  securityDeposit: Number,
  paymentStatus: { type: String, enum: ['paid', 'pending', 'partial', 'overdue', 'waived'], default: 'pending' },
  agreement: ref('Agreement'),
  status: { type: String, enum: ['active', 'ended'], default: 'active' },
}, [[{ incubator: 1, space: 1, status: 1 }]]);

const Booking = make('Booking', {
  incubator: ref('Incubator', { required: true }),
  space: ref('Space', { required: true }),
  startup: ref('PortfolioRecord'),
  bookedBy: ref('User'),
  title: { type: String, required: true, trim: true },
  start: { type: Date, required: true },
  end: { type: Date, required: true },
  attendees: Number,
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'cancelled'], default: 'pending' },
  groupId: String, // recurring bookings share one
  decisionBy: ref('User'),
  decisionNote: String,
}, [[{ incubator: 1, space: 1, start: 1, end: 1 }]]);

const Asset = make('Asset', {
  incubator: ref('Incubator', { required: true }),
  assetId: String,
  name: { type: String, required: true, trim: true },
  category: { type: String, enum: C.ASSET_CATEGORIES, default: 'other' },
  manufacturer: String,
  purchaseDate: Date,
  purchaseValue: Number,
  warrantyUntil: Date,
  location: String,
  space: ref('Space'),
  available: { type: Boolean, default: true },
  assignedTo: String,
  maintenanceHistory: [{ date: Date, type: { type: String }, cost: Number, notes: String }],
  utilisationLog: [{ date: Date, user: String, hours: Number, purpose: String }],
}, [[{ incubator: 1, category: 1 }]]);

/* ------------------------- Operations & documents ------------------------- */
const Task = make('Task', {
  incubator: ref('Incubator', { required: true }),
  kind: { type: String, enum: ['task', 'approval'], default: 'task' },
  title: { type: String, required: true, trim: true },
  description: String,
  assignee: ref('User'),
  createdBy: ref('User'),
  dueDate: Date,
  priority: { type: String, enum: C.TASK_PRIORITIES, default: 'medium' },
  status: { type: String, enum: ['todo', 'in_progress', 'done', 'cancelled', 'pending', 'approved', 'rejected'], default: 'todo' },
  startup: ref('PortfolioRecord'),
  scheme: ref('Scheme'),
  decisionNote: String,
  decidedBy: ref('User'),
  decidedAt: Date,
}, [[{ incubator: 1, status: 1, dueDate: 1 }]]);

const CommLog = make('CommLog', {
  incubator: ref('Incubator', { required: true }),
  startup: ref('PortfolioRecord', { required: true }),
  date: { type: Date, required: true, default: Date.now },
  type: { type: String, enum: C.COMM_TYPES, default: 'email' },
  subject: { type: String, required: true, trim: true },
  sender: String,
  recipient: String,
  summary: String,
  followUpRequired: { type: Boolean, default: false },
  nextFollowUp: Date,
  followUpDone: { type: Boolean, default: false },
  loggedBy: ref('User'),
}, [[{ incubator: 1, startup: 1, date: -1 }]]);

const RepoDocument = make('RepoDocument', {
  incubator: ref('Incubator', { required: true }),
  group: { type: String, enum: C.DOC_GROUPS, required: true },
  docType: String,
  title: { type: String, required: true, trim: true },
  description: String,
  tags: [String],
  startup: ref('PortfolioRecord'),
  scheme: ref('Scheme'),
  mentor: ref('IncubatorMentor'),
  event: ref('Event'),
  versions: [{ name: String, url: String, mimetype: String, size: Number, note: String, uploadedBy: ref('User'), uploadedAt: { type: Date, default: Date.now } }],
  approvalStatus: { type: String, enum: ['not_required', 'pending', 'approved', 'rejected'], default: 'not_required' },
  approvedBy: ref('User'),
  expiryDate: Date,
  mandatory: { type: Boolean, default: false },
  restricted: { type: Boolean, default: false },
  downloads: [{ user: ref('User'), at: { type: Date, default: Date.now } }],
  uploadedBy: ref('User'),
}, [[{ incubator: 1, group: 1 }], [{ title: 'text', tags: 'text' }]]);

/* -------------------------------- Finance -------------------------------- */
const StartupFunding = make('StartupFunding', {
  incubator: ref('Incubator', { required: true }),
  startup: ref('PortfolioRecord', { required: true }),
  fundingType: { type: String, enum: C.FUNDING_CATEGORIES, required: true },
  source: String,
  scheme: ref('Scheme'),
  sanctionedAmount: Number,
  approvedAmount: Number,
  tranches: [{ amount: Number, date: Date, reference: String, utilised: { type: Number, default: 0 }, note: String }],
  utilisationCertificateUrl: String,
  ucStatus: { type: String, enum: ['not_required', 'pending', 'submitted', 'approved'], default: 'not_required' },
  status: { type: String, enum: ['proposed', 'sanctioned', 'partially_disbursed', 'disbursed', 'closed', 'cancelled'], default: 'proposed' },
  notes: String,
}, [[{ incubator: 1, startup: 1 }], [{ incubator: 1, scheme: 1 }]], (schema) => {
  schema.virtual('disbursedAmount').get(function disbursedAmount() { return total(this.tranches, 'amount'); });
  schema.virtual('utilisedAmount').get(function utilisedAmount() { return total(this.tranches, 'utilised'); });
  schema.virtual('outstandingAmount').get(function outstandingAmount() {
    return Math.max(0, (this.approvedAmount ?? this.sanctionedAmount ?? 0) - total(this.tranches, 'amount'));
  });
});

const ReportTemplate = make('ReportTemplate', {
  incubator: ref('Incubator', { required: true }),
  name: { type: String, required: true, trim: true },
  agency: String,
  baseReport: { type: String, required: true },
  columns: [String],
  title: String,
  headerNote: String,
  footerNote: String,
  createdBy: ref('User'),
}, [[{ incubator: 1, baseReport: 1 }]]);

module.exports = {
  Scheme, PortfolioRecord, Agreement, ProgressReport, Review, IncubatorMentor, Partner, Space, SeatAllocation, Booking,
  Asset, Task, CommLog, RepoDocument, StartupFunding, ReportTemplate,
};
