// Enums and small helpers for the incubator CRM (schemes, portfolio, reviews, infrastructure ...)

const SCHEME_STATUSES = [
  'identified', 'under_consideration', 'application_preparation', 'application_submitted', 'under_evaluation',
  'clarification_requested', 'approved', 'agreement_signed', 'active', 'extended', 'completed', 'closed',
  'rejected', 'withdrawn',
];
const SCHEME_PIPELINE = SCHEME_STATUSES.slice(0, 6);
const SCHEME_RUNNING = ['approved', 'agreement_signed', 'active', 'extended'];
// A scheme in one of these is read-only for regular users. Its data is never deleted.
const SCHEME_ARCHIVE = ['completed', 'closed', 'rejected', 'withdrawn'];
const REPORTING_FREQUENCIES = ['monthly', 'quarterly', 'half_yearly', 'annual', 'one_time'];

const STARTUP_STATUSES = [
  'lead', 'applied', 'screening', 'shortlisted', 'selected', 'agreement_pending', 'incubated', 'accelerated',
  'graduated', 'alumni', 'dormant', 'discontinued', 'agreement_terminated', 'rejected',
];
const ACTIVE_STARTUP = ['selected', 'agreement_pending', 'incubated', 'accelerated'];
const UNDER_INCUBATION = ['incubated', 'accelerated'];
const CEASED_STARTUP = ['discontinued', 'agreement_terminated'];
const ENTITY_TYPES = ['private_limited', 'llp', 'partnership', 'proprietorship', 'opc', 'section_8', 'public_limited', 'unregistered'];

const ONBOARDING_STEPS = [
  { key: 'applicationReceived', label: 'Application received' },
  { key: 'screening', label: 'Preliminary screening' },
  { key: 'evaluation', label: 'Evaluation' },
  { key: 'committeeApproval', label: 'Selection committee approval' },
  { key: 'selected', label: 'Startup selected' },
  { key: 'kycDocuments', label: 'KYC and document collection' },
  { key: 'agreementGenerated', label: 'Agreement generation' },
  { key: 'agreementSigned', label: 'Agreement signing' },
  { key: 'finalOnboarding', label: 'Final onboarding' },
  { key: 'profileActivated', label: 'Startup profile activation' },
];

const DEFAULT_CHECKLIST = [
  ['Company incorporation certificate', true], ['PAN card', true], ['GST certificate, if applicable', false],
  ['DPIIT recognition certificate, if applicable', false], ['Founder Aadhaar/KYC documents, where legally required', false],
  ['Founder PAN', true], ['Shareholding pattern', true], ['Pitch deck', true], ['Business plan', false],
  ['Financial projections', false], ['Bank details and cancelled cheque', true], ['Startup declaration', true],
  ['Intellectual property details', false], ['Board resolution, where applicable', false], ['Previous funding details', false],
  ['Signed incubation agreement', true],
].map(([item, required]) => ({ item, required }));

const AGREEMENT_TYPES = ['incubation', 'pre_incubation', 'acceleration', 'scheme', 'nda', 'other'];

const PROGRESS_PERIODS = ['monthly', 'quarterly'];
const PROGRESS_STATUSES = ['draft', 'submitted', 'approved', 'correction_requested'];
const PRODUCT_STAGES = ['idea', 'prototype', 'mvp', 'launched', 'scaled'];

const REVIEW_TYPES = ['monthly', 'quarterly', 'half_yearly', 'annual', 'funding', 'milestone', 'special', 'exit'];
// Review scoring (out of 100)
const REVIEW_SCORE_MAX = {
  businessProgress: 20, productDevelopment: 15, revenueTraction: 20, teamDevelopment: 10,
  marketExpansion: 10, fundingReadiness: 10, milestoneCompletion: 15,
};

const MENTOR_CATEGORIES = [
  'business_strategy', 'technology', 'product_development', 'marketing', 'sales', 'finance', 'fundraising', 'legal',
  'intellectual_property', 'human_resources', 'manufacturing', 'export', 'government_schemes', 'industry_specific',
];

const PARTNER_CATEGORIES = [
  'corporate', 'university', 'government_department', 'financial_institution', 'bank', 'investor', 'angel_network',
  'venture_capital', 'industry_association', 'technology_partner', 'research_organisation', 'other_incubator',
  'startup_support_organisation',
];
const PARTNER_GROUPS = {
  investors: ['investor', 'angel_network', 'venture_capital'],
  industry: ['corporate', 'industry_association', 'technology_partner'],
  institutional: ['university', 'government_department', 'financial_institution', 'bank', 'research_organisation', 'other_incubator', 'startup_support_organisation'],
};
const PARTNER_INTERACTIONS = ['meeting', 'mou', 'industry_collaboration', 'investor_interaction', 'startup_referral', 'corporate_challenge', 'joint_event', 'funding_opportunity'];

const SPACE_KINDS = ['coworking', 'cabin', 'workstation', 'meeting_room', 'conference_room', 'boardroom', 'innovation_lab', 'testing_facility', 'maker_space'];
const ROOM_KINDS = ['meeting_room', 'conference_room', 'boardroom'];
const LAB_KINDS = ['innovation_lab', 'testing_facility', 'maker_space'];
const SEAT_KINDS = ['coworking', 'cabin', 'workstation'];
const ASSET_CATEGORIES = ['computer_server', 'projector', 'lab_equipment', 'networking', 'furniture', 'audio_visual', 'other'];

const DOC_GROUPS = ['institutional', 'scheme', 'startup', 'mentor', 'event', 'template', 'sop'];
const DOC_TYPES = {
  institutional: ['registration', 'approval', 'recognition_certificate', 'government_agreement', 'mou', 'annual_report', 'audited_financials', 'policy'],
  scheme: ['guidelines', 'proposal', 'sanction_letter', 'government_agreement', 'progress_report', 'utilisation_certificate', 'completion_report', 'audit', 'outcome_report'],
  startup: ['incorporation_certificate', 'founder_kyc', 'pitch_deck', 'business_plan', 'financial_projections', 'agreement', 'funding_document', 'review_report', 'exit_document'],
  mentor: ['profile', 'cv', 'engagement_agreement', 'declaration', 'session_report'],
  event: ['proposal', 'approval_note', 'attendance_sheet', 'photographs', 'feedback', 'completion_report'],
  template: ['template'],
  sop: ['sop'],
};

const FUNDING_CATEGORIES = [
  'government_grant', 'seed_funding', 'equity_investment', 'debt', 'convertible_instrument', 'founder_contribution',
  'angel_investment', 'venture_capital', 'corporate_funding',
];
const EXPENDITURE_CATEGORIES = ['programme_delivery', 'mentoring', 'events', 'infrastructure', 'salaries', 'startup_grants', 'travel', 'marketing', 'equipment', 'admin', 'other'];

const EVENT_CATEGORIES = [
  'workshop', 'mentoring_session', 'investor_interaction', 'pitching_session', 'demo_day', 'bootcamp', 'hackathon',
  'edp', 'fdp', 'accelerator_programme', 'industry_visit', 'networking', 'government_scheme_event', 'webinar', 'other',
];

const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const COMM_TYPES = ['email', 'call', 'meeting', 'whatsapp', 'site_visit', 'notice', 'other'];

// Sidebar modules a role can be given access to
const MODULES = [
  'dashboard', 'startups', 'schemes', 'agreements', 'progress', 'reviews', 'network', 'infrastructure',
  'activities', 'finance', 'documents', 'operations', 'reports', 'settings',
];
const MODULE_LABELS = {
  dashboard: 'Dashboard', startups: 'Startup portfolio & onboarding', schemes: 'Government schemes', agreements: 'Agreements',
  progress: 'Startup progress', reviews: 'Reviews', network: 'Mentors & partners', infrastructure: 'Infrastructure',
  activities: 'Events & activities', finance: 'Finance', documents: 'Documents & compliance', operations: 'Tasks & communication',
  reports: 'Reports', settings: 'Administration',
};
const MEMBER_ROLES = ['head', 'manager', 'finance', 'member', 'viewer'];
const ALL = (level) => Object.fromEntries(MODULES.map((m) => [m, level]));
const DEFAULT_PERMISSIONS = {
  head: ALL('write'),
  manager: { ...ALL('write'), settings: 'read' },
  finance: {
    ...ALL('read'), finance: 'write', documents: 'write', reports: 'write', settings: 'none',
  },
  member: { ...ALL('write'), finance: 'read', settings: 'none' },
  viewer: { ...ALL('read'), settings: 'none' },
};

const DEFAULT_HEALTH_WEIGHTS = {
  traction: 25, product: 20, funding: 15, team: 10, market: 15, milestones: 15,
};

const DAY = 24 * 60 * 60 * 1000;
const daysBetween = (a, b) => Math.round((new Date(a) - new Date(b)) / DAY);
const sum = (list, pick = (x) => x) => list.reduce((t, x) => t + (Number(pick(x)) || 0), 0);
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = {
  SCHEME_STATUSES, SCHEME_PIPELINE, SCHEME_RUNNING, SCHEME_ARCHIVE, REPORTING_FREQUENCIES,
  STARTUP_STATUSES, ACTIVE_STARTUP, UNDER_INCUBATION, CEASED_STARTUP, ENTITY_TYPES, ONBOARDING_STEPS, DEFAULT_CHECKLIST,
  AGREEMENT_TYPES, PROGRESS_PERIODS, PROGRESS_STATUSES, PRODUCT_STAGES, REVIEW_TYPES, REVIEW_SCORE_MAX,
  MENTOR_CATEGORIES, PARTNER_CATEGORIES, PARTNER_GROUPS, PARTNER_INTERACTIONS,
  SPACE_KINDS, ROOM_KINDS, LAB_KINDS, SEAT_KINDS, ASSET_CATEGORIES, DOC_GROUPS, DOC_TYPES,
  FUNDING_CATEGORIES, EXPENDITURE_CATEGORIES, EVENT_CATEGORIES, TASK_PRIORITIES, COMM_TYPES,
  MODULES, MODULE_LABELS, MEMBER_ROLES, DEFAULT_PERMISSIONS, DEFAULT_HEALTH_WEIGHTS,
  DAY, daysBetween, sum, escapeRegex,
};
