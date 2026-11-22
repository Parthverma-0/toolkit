import { PRODUCT_STAGES, opts } from './crm.js'

// The metrics of a monthly / quarterly progress report, grouped as in the incubator's spec.
// Used by the startup's own report form and by the incubator when it enters a report on a startup's behalf.
const n = (group, key, label, extra = {}) => ({ key: `${group}.${key}`, label, type: 'number', ...extra })
const m = (group, key, label) => n(group, key, label, { type: 'money', hint: 'INR' })

export const PROGRESS_SECTIONS = [
  {
    title: 'Business metrics',
    fields: [
      m('business', 'monthlyRevenue', 'Monthly revenue'), m('business', 'annualRevenue', 'Annual revenue'), m('business', 'mrr', 'Monthly recurring revenue (MRR)'), m('business', 'arr', 'Annual recurring revenue (ARR)'),
      n('business', 'customers', 'Number of customers'), n('business', 'activeUsers', 'Number of active users'), n('business', 'transactions', 'Number of transactions'),
      m('business', 'averageOrderValue', 'Average order value'), m('business', 'customerAcquisitionCost', 'Customer acquisition cost'), n('business', 'retentionPercent', 'Customer retention (%)', { max: 100 }),
      { key: 'business.marketExpansion', label: 'Market expansion', type: 'textarea', rows: 2 },
    ],
  },
  {
    title: 'Financial metrics',
    fields: [
      m('financial', 'externalFunding', 'Total external funding raised'), m('financial', 'founderContribution', 'Founder contribution'), m('financial', 'grants', 'Government grants received'),
      m('financial', 'debt', 'Debt raised'), m('financial', 'equity', 'Equity funding'), m('financial', 'expenditure', 'Total expenditure'), m('financial', 'burnRate', 'Monthly burn rate'),
      n('financial', 'runwayMonths', 'Cash runway (months)'), { key: 'financial.profitLoss', label: 'Profit / loss (INR, negative for a loss)', type: 'number', min: -1e12 }, m('financial', 'valuation', 'Valuation, if disclosed'),
    ],
  },
  {
    title: 'Employment metrics',
    fields: [
      n('employment', 'fullTime', 'Full-time employees'), n('employment', 'partTime', 'Part-time employees'), n('employment', 'interns', 'Interns'),
      n('employment', 'women', 'Women employees'), n('employment', 'technical', 'Technical employees'), n('employment', 'jobsGenerated', 'Jobs generated during incubation'),
    ],
  },
  {
    title: 'Product and technology metrics',
    fields: [
      { key: 'product.stage', label: 'Product development stage', type: 'select', options: opts(PRODUCT_STAGES) }, { key: 'product.prototypeStatus', label: 'Prototype status', type: 'text' },
      { key: 'product.mvpStatus', label: 'MVP status', type: 'text' }, { key: 'product.launchDate', label: 'Product launch date', type: 'date' },
      n('product', 'trl', 'Technology readiness level (1-9)', { min: 1, max: 9 }), n('product', 'patentsFiled', 'Patents filed'), n('product', 'patentsGranted', 'Patents granted'),
      n('product', 'trademarks', 'Trademarks'), n('product', 'publications', 'Research publications'), n('product', 'certifications', 'Product certifications'),
    ],
  },
  {
    title: 'Market metrics',
    fields: [
      n('market', 'states', 'States served'), n('market', 'countries', 'Countries served'), n('market', 'distributionPartners', 'Distribution partners'),
      n('market', 'institutionalCustomers', 'Institutional customers'), n('market', 'b2bClients', 'B2B clients'), n('market', 'b2cCustomers', 'B2C customers'), n('market', 'strategicPartnerships', 'Strategic partnerships'),
    ],
  },
]

export const PROGRESS_FIELDS = PROGRESS_SECTIONS.flatMap((s) => [{ type: 'heading', label: s.title }, ...s.fields])

export const PERIOD_FIELDS = [
  { key: 'periodType', label: 'Reporting period', type: 'select', required: true, default: 'monthly', options: [{ id: 'monthly', label: 'Monthly' }, { id: 'quarterly', label: 'Quarterly' }] },
  { key: 'year', label: 'Year', type: 'number', required: true, min: 2000, max: 2100, default: () => new Date().getFullYear() },
  { key: 'month', label: 'Month', type: 'select', required: true, showIf: (f) => f.periodType !== 'quarterly', default: () => String(new Date().getMonth() + 1), options: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((l, i) => ({ id: String(i + 1), label: l })) },
  { key: 'quarter', label: 'Quarter', type: 'select', required: true, showIf: (f) => f.periodType === 'quarterly', default: '1', options: [1, 2, 3, 4].map((q) => ({ id: String(q), label: `Q${q}` })) },
]

export const METRIC_LABELS = Object.fromEntries(PROGRESS_SECTIONS.flatMap((s) => s.fields.map((f) => [f.key, f.label])))
