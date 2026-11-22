import { SECTORS, STAGES } from '../../../constants/startup.js'
import { ENTITY_TYPES, STARTUP_STATUSES, opts } from '../../../constants/crm.js'

// Field groups for a startup's master profile. Used by "Add startup" and the profile tabs.
export const BASIC = [
  { key: 'name', label: 'Startup name', type: 'text', required: true },
  { key: 'brandName', label: 'Brand name', type: 'text' },
  { key: 'website', label: 'Website', type: 'url', placeholder: 'https://' },
  { key: 'email', label: 'Startup email', type: 'email' },
  { key: 'phone', label: 'Contact number', type: 'text' },
  { key: 'foundedOn', label: 'Date of establishment', type: 'date' },
  { key: 'address.line1', label: 'Registered office address', type: 'text', span: 2 },
  { key: 'address.city', label: 'City', type: 'text' },
  { key: 'address.state', label: 'State', type: 'text' },
  { key: 'address.country', label: 'Country', type: 'text', default: 'India' },
  { key: 'address.pincode', label: 'PIN code', type: 'text' },
  { key: 'operatingLocation', label: 'Operating location', type: 'text', span: 2 },
]

export const FOUNDERS = [
  {
    key: 'founders', label: 'Founders and co-founders', type: 'rows', addLabel: 'Add founder',
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'isCoFounder', label: 'Role', type: 'checkbox', placeholder: 'This person is a co-founder' },
      { key: 'designation', label: 'Designation', type: 'text' },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'phone', label: 'Contact number', type: 'text' },
      { key: 'linkedin', label: 'LinkedIn profile', type: 'url' },
      { key: 'education', label: 'Educational background', type: 'text' },
      { key: 'experience', label: 'Professional experience', type: 'text' },
      { key: 'ownershipPercent', label: 'Ownership (%)', type: 'number', max: 100 },
    ],
  },
]

export const COMPANY = [
  { key: 'company.entityType', label: 'Legal entity type', type: 'select', options: opts(ENTITY_TYPES) },
  { key: 'company.incorporationDate', label: 'Incorporation date', type: 'date' },
  { key: 'company.cin', label: 'CIN / LLPIN', type: 'text' },
  { key: 'company.pan', label: 'PAN', type: 'text' },
  { key: 'company.gstin', label: 'GSTIN', type: 'text' },
  { key: 'company.dippNumber', label: 'DIPP recognition number', type: 'text' },
  { key: 'company.udyam', label: 'Udyam registration number', type: 'text' },
  { key: 'company.startupIndiaStatus', label: 'Startup India recognition', type: 'select', options: [{ id: 'recognised', label: 'Recognised' }, { id: 'applied', label: 'Applied' }, { id: 'not_applied', label: 'Not applied' }] },
  { key: 'company.certificateUrl', label: 'Company registration certificate (link)', type: 'url', span: 2 },
]

export const CLASSIFICATION = [
  { key: 'classification.sector', label: 'Sector', type: 'select', options: SECTORS },
  { key: 'classification.subSector', label: 'Sub-sector', type: 'text' },
  { key: 'classification.businessModel', label: 'Business model', type: 'text' },
  { key: 'classification.technologyCategory', label: 'Technology category', type: 'text' },
  { key: 'classification.stage', label: 'Startup stage', type: 'select', options: STAGES },
  { key: 'classification.trl', label: 'TRL level (1-9)', type: 'number', min: 1, max: 9 },
  { key: 'classification.revenueStage', label: 'Revenue stage', type: 'text' },
  { key: 'classification.fundingStage', label: 'Funding stage', type: 'text' },
  { key: 'classification.geographicMarket', label: 'Geographic market', type: 'text' },
  { key: 'classification.targetCustomer', label: 'Target customer segment', type: 'text' },
]

export const MANAGER = [{ key: 'manager', label: 'Programme manager', type: 'lookup', lookup: 'member' }, { key: 'leadSource', label: 'Lead source', type: 'text' }]

export const NEW_STARTUP = [
  { key: 'status', label: 'Status', type: 'select', required: true, default: 'lead', options: opts(STARTUP_STATUSES) },
  { key: 'reason', label: 'Reason / note', type: 'text', hint: 'Recorded in the status history' },
  ...BASIC,
  ...CLASSIFICATION.slice(0, 1), CLASSIFICATION[4],
  COMPANY[0],
  ...FOUNDERS,
  ...MANAGER,
]
