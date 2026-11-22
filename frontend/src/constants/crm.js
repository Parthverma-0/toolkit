import {
  Activity, Archive, Award, BadgeCheck, Banknote, Bell, BookOpen, Briefcase, Building, Building2, CalendarDays, CalendarRange, ClipboardCheck,
  ClipboardList, Cpu, FileCheck2, FileStack, FileText, FlaskConical, GraduationCap, Handshake, HardDrive, Landmark, Layers, LayoutDashboard,
  LifeBuoy, ListChecks, Mail, MessageSquareText, PieChart, PiggyBank, Presentation, Receipt, Rocket, Settings, ShieldCheck, SlidersHorizontal, Sparkles,
  Target, Trophy, UserCog, Users, UsersRound, Wallet, Warehouse, Wrench,
} from 'lucide-react'
import { humanize } from '../utils/format.js'

export const opts = (list) => list.map((x) => ({ id: x, label: humanize(x) }))
export const optsFrom = (map) => Object.entries(map).map(([id, label]) => ({ id, label }))

export const SCHEME_STATUSES = [
  'identified', 'under_consideration', 'application_preparation', 'application_submitted', 'under_evaluation', 'clarification_requested',
  'approved', 'agreement_signed', 'active', 'extended', 'completed', 'closed', 'rejected', 'withdrawn',
]
export const SCHEME_PIPELINE = SCHEME_STATUSES.slice(0, 6)
export const SCHEME_RUNNING = ['approved', 'agreement_signed', 'active', 'extended']
export const SCHEME_ARCHIVE = ['completed', 'closed', 'rejected', 'withdrawn']
export const REPORTING_FREQUENCIES = ['monthly', 'quarterly', 'half_yearly', 'annual', 'one_time']

export const STARTUP_STATUSES = [
  'lead', 'applied', 'screening', 'shortlisted', 'selected', 'agreement_pending', 'incubated', 'accelerated', 'graduated', 'alumni',
  'dormant', 'discontinued', 'agreement_terminated', 'rejected',
]
export const STATUS_HELP = {
  lead: 'Startup identified but not formally onboarded', applied: 'Application received', screening: 'Initial evaluation', shortlisted: 'Selected for further evaluation',
  selected: 'Approved for incubation', agreement_pending: 'Agreement preparation / signing', incubated: 'Active incubation', accelerated: 'Participating in accelerator',
  graduated: 'Completed incubation', alumni: "Part of the incubator's alumni network", dormant: 'Currently inactive', discontinued: 'Business discontinued',
  agreement_terminated: 'Formal agreement termination', rejected: 'Application not selected',
}
export const ENTITY_TYPES = ['private_limited', 'llp', 'partnership', 'proprietorship', 'opc', 'section_8', 'public_limited', 'unregistered']
export const AGREEMENT_TYPES = ['incubation', 'pre_incubation', 'acceleration', 'scheme', 'nda', 'other']
export const REVIEW_TYPES = ['monthly', 'quarterly', 'half_yearly', 'annual', 'funding', 'milestone', 'special', 'exit']
export const REVIEW_SCORES = [
  { key: 'businessProgress', label: 'Business progress', max: 20 }, { key: 'productDevelopment', label: 'Product development', max: 15 },
  { key: 'revenueTraction', label: 'Revenue and traction', max: 20 }, { key: 'teamDevelopment', label: 'Team development', max: 10 },
  { key: 'marketExpansion', label: 'Market expansion', max: 10 }, { key: 'fundingReadiness', label: 'Funding readiness', max: 10 },
  { key: 'milestoneCompletion', label: 'Milestone completion', max: 15 },
]
export const REVIEW_ASSESSMENT = [
  ['businessProgress', 'Business progress'], ['revenueGrowth', 'Revenue growth'], ['productDevelopment', 'Product development'], ['customerAcquisition', 'Customer acquisition'],
  ['fundingStatus', 'Funding status'], ['teamExpansion', 'Team expansion'], ['marketExpansion', 'Market expansion'], ['technologyDevelopment', 'Technology development'],
  ['milestoneCompletion', 'Milestone completion'], ['challengesAndSupport', 'Challenges and support required'],
]
export const MENTOR_CATEGORIES = [
  'business_strategy', 'technology', 'product_development', 'marketing', 'sales', 'finance', 'fundraising', 'legal', 'intellectual_property',
  'human_resources', 'manufacturing', 'export', 'government_schemes', 'industry_specific',
]
export const PARTNER_CATEGORIES = [
  'corporate', 'university', 'government_department', 'financial_institution', 'bank', 'investor', 'angel_network', 'venture_capital',
  'industry_association', 'technology_partner', 'research_organisation', 'other_incubator', 'startup_support_organisation',
]
export const PARTNER_GROUPS = {
  investors: ['investor', 'angel_network', 'venture_capital'],
  industry: ['corporate', 'industry_association', 'technology_partner'],
  institutional: ['university', 'government_department', 'financial_institution', 'bank', 'research_organisation', 'other_incubator', 'startup_support_organisation'],
}
export const PARTNER_INTERACTIONS = ['meeting', 'mou', 'industry_collaboration', 'investor_interaction', 'startup_referral', 'corporate_challenge', 'joint_event', 'funding_opportunity']
export const SPACE_KINDS = ['coworking', 'cabin', 'workstation', 'meeting_room', 'conference_room', 'boardroom', 'innovation_lab', 'testing_facility', 'maker_space']
export const SPACE_GROUPS = {
  seats: ['coworking', 'cabin', 'workstation'], rooms: ['meeting_room', 'conference_room', 'boardroom'], labs: ['innovation_lab', 'testing_facility', 'maker_space'],
}
export const ASSET_CATEGORIES = ['computer_server', 'projector', 'lab_equipment', 'networking', 'furniture', 'audio_visual', 'other']
export const DOC_GROUPS = ['institutional', 'scheme', 'startup', 'mentor', 'event', 'template', 'sop']
export const DOC_TYPES = {
  institutional: ['registration', 'approval', 'recognition_certificate', 'government_agreement', 'mou', 'annual_report', 'audited_financials', 'policy'],
  scheme: ['guidelines', 'proposal', 'sanction_letter', 'government_agreement', 'progress_report', 'utilisation_certificate', 'completion_report', 'audit', 'outcome_report'],
  startup: ['incorporation_certificate', 'founder_kyc', 'pitch_deck', 'business_plan', 'financial_projections', 'agreement', 'funding_document', 'review_report', 'exit_document'],
  mentor: ['profile', 'cv', 'engagement_agreement', 'declaration', 'session_report'],
  event: ['proposal', 'approval_note', 'attendance_sheet', 'photographs', 'feedback', 'completion_report'],
  template: ['template'], sop: ['sop'],
}
export const FUNDING_CATEGORIES = [
  'government_grant', 'seed_funding', 'equity_investment', 'debt', 'convertible_instrument', 'founder_contribution', 'angel_investment', 'venture_capital', 'corporate_funding',
]
export const EXPENDITURE_CATEGORIES = ['programme_delivery', 'mentoring', 'events', 'infrastructure', 'salaries', 'startup_grants', 'travel', 'marketing', 'equipment', 'admin', 'other']
export const EVENT_CATEGORIES = [
  'workshop', 'mentoring_session', 'investor_interaction', 'pitching_session', 'demo_day', 'bootcamp', 'hackathon', 'edp', 'fdp', 'accelerator_programme',
  'industry_visit', 'networking', 'government_scheme_event', 'webinar', 'other',
]
export const EVENT_GROUPS = {
  all: null,
  workshops: ['workshop', 'bootcamp', 'hackathon', 'networking', 'webinar', 'industry_visit', 'demo_day', 'pitching_session', 'investor_interaction', 'government_scheme_event', 'other'],
  accelerators: ['accelerator_programme'], edp: ['edp', 'fdp'],
}
export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent']
export const COMM_TYPES = ['email', 'call', 'meeting', 'whatsapp', 'site_visit', 'notice', 'other']
export const PRODUCT_STAGES = ['idea', 'prototype', 'mvp', 'launched', 'scaled']
export const MEMBER_ROLES = ['head', 'manager', 'finance', 'member', 'viewer']
export const ROLE_LABEL = { head: 'Head', manager: 'Programme manager', finance: 'Finance', member: 'Staff', viewer: 'Viewer' }
export const HEALTH_LABEL = { traction: 'Revenue and business traction', product: 'Product development', funding: 'Funding and financial stability', team: 'Team and employment', market: 'Market validation', milestones: 'Milestone completion' }
export const RISK_TONE = { dormant: 'danger', agreement_expired: 'danger', no_report: 'warning', revenue_decline: 'danger', milestones_overdue: 'warning', absent_reviews: 'warning', communication_stopped: 'warning', funding_delay: 'warning' }

export const inrKeys = ['sanctioned', 'received', 'disbursed', 'revenue']

// Sidebar. `module` ties an item to the role permissions (hidden when the member has no access).
const item = (to, label, icon, module, extra = {}) => ({ to: `/incubator${to}`, label, icon, module, ...extra })
export const INCUBATOR_NAV = [
  { heading: 'Overview' },
  item('', 'Dashboard', LayoutDashboard, 'dashboard', { end: true }),
  item('/calendar', 'Calendar', CalendarDays),
  item('/notifications', 'Notifications', Bell),
  { heading: 'Startup ecosystem' },
  item('/startups', 'All Startups', Rocket, 'startups'),
  item('/cohorts', 'Startup Applications', ClipboardList, 'startups'),
  item('/onboarding', 'Onboarding', ListChecks, 'startups'),
  item('/agreements', 'Agreements', FileCheck2, 'agreements'),
  item('/progress', 'Startup Progress', Activity, 'progress'),
  item('/reviews', 'Startup Reviews', Presentation, 'reviews'),
  item('/alumni', 'Alumni Network', Award, 'startups'),
  item('/achievements', 'Achievements', Trophy, 'startups'),
  item('/enrolled', 'Cohort Database', Layers, 'startups'),
  { heading: 'Programmes' },
  item('/schemes', 'Active Government Schemes', Landmark, 'schemes', { end: true }),
  item('/scheme-applications', 'Scheme Applications', ClipboardCheck, 'schemes'),
  item('/completed-schemes', 'Completed Schemes', Archive, 'schemes'),
  item('/milestones', 'Programme Milestones', Target, 'schemes'),
  item('/beneficiaries', 'Beneficiary Management', Users, 'schemes'),
  { heading: 'People & network' },
  item('/mentors', 'Mentors', GraduationCap, 'network'),
  item('/investors', 'Investors', PiggyBank, 'network'),
  item('/industry-partners', 'Industry Partners', Briefcase, 'network'),
  item('/institutional-partners', 'Institutional Partners', Handshake, 'network'),
  { heading: 'Infrastructure' },
  item('/spaces', 'Coworking Spaces', Building, 'infrastructure'),
  item('/seats', 'Seat Allocation', UsersRound, 'infrastructure'),
  item('/rooms', 'Meeting Rooms', CalendarRange, 'infrastructure'),
  item('/labs', 'Laboratories', FlaskConical, 'infrastructure'),
  item('/assets', 'Equipment & Assets', Cpu, 'infrastructure'),
  { heading: 'Activities' },
  item('/events', 'Events', CalendarDays, 'activities', { end: true }),
  item('/workshops', 'Workshops', Wrench, 'activities'),
  item('/accelerators', 'Accelerator Programmes', Rocket, 'activities'),
  item('/mentoring-sessions', 'Mentoring Sessions', MessageSquareText, 'network'),
  item('/edp', 'EDP Management', BookOpen, 'activities'),
  item('/event-registrations', 'Publishing & Registrations', Sparkles, 'activities'),
  { heading: 'Finance' },
  item('/grants-received', 'Grants Received', Banknote, 'finance'),
  item('/disbursements', 'Fund Disbursement', Wallet, 'finance'),
  item('/startup-funding', 'Startup Funding', PiggyBank, 'finance'),
  item('/budget', 'Budget & Utilisation', PieChart, 'finance'),
  item('/finance-reports', 'Financial Reports', Receipt, 'finance'),
  item('/funding', 'Funding Ledger', HardDrive, 'finance'),
  { heading: 'Documentation' },
  item('/documents', 'Document Repository', FileStack, 'documents'),
  item('/compliance', 'Compliance Tracker', ShieldCheck, 'documents'),
  item('/templates', 'Templates', FileText, 'documents'),
  item('/sops', 'SOP Repository', BookOpen, 'documents'),
  { heading: 'Internal operations' },
  item('/team', 'Team', UsersRound),
  item('/tasks', 'Tasks', ListChecks, 'operations'),
  item('/approvals', 'Approvals', BadgeCheck, 'operations'),
  item('/communication', 'Communication Logs', MessageSquareText, 'operations'),
  item('/campaigns', 'Email Campaigns', Mail, 'operations'),
  { heading: 'Analytics & reports' },
  item('/reports/institutional', 'Institutional Reports', Building2, 'reports'),
  item('/reports/scheme', 'Scheme Reports', Landmark, 'reports'),
  item('/reports/startup', 'Startup Reports', Rocket, 'reports'),
  item('/reports/custom', 'Custom Reports', SlidersHorizontal, 'reports'),
  item('/reports', 'Government Reports', FileText, 'reports', { end: true }),
  { heading: 'Administration' },
  item('/settings/organisation', 'Organisation Profile', Warehouse, 'settings'),
  item('/settings/users', 'User Management', UserCog, 'settings'),
  item('/settings/roles', 'Roles & Permissions', ShieldCheck, 'settings'),
  item('/settings/fields', 'Custom Fields', SlidersHorizontal, 'settings'),
  item('/settings/system', 'System Settings', Settings, 'settings'),
  { to: '/support', label: 'Help & Support', icon: LifeBuoy },
]
