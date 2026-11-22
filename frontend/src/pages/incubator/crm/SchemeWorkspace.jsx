import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Badge, Card, Empty, Progress, Stat } from '../../../components/dashboard/Card.jsx'
import { StatusPill, Tabs, useToast } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import HBarList from '../../../components/dashboard/HBarList.jsx'
import SectionForm from '../../../components/crm/SectionForm.jsx'
import { CRM_BASE, useCrm } from '../../../components/crm/CrmContext.jsx'
import { APPLICATION_FIELDS, MASTER_FIELDS } from './Schemes.jsx'
import { EXPENDITURE_CATEGORIES, SCHEME_ARCHIVE, opts } from '../../../constants/crm.js'
import useApi from '../../../hooks/useApi.js'
import { fileUrl, get, post } from '../../../api/client.js'
import { formatDate, formatINR, formatINRShort, humanize } from '../../../utils/format.js'

const rowsField = (key, label, addLabel, fields) => ({ key, label, type: 'rows', addLabel, fields })
const STATUS3 = ['pending', 'in_progress', 'completed', 'missed']

const EXECUTION = [
  { key: 'objectives', label: 'Programme objectives', type: 'textarea' },
  { key: 'startDate', label: 'Programme start', type: 'date' },
  { key: 'endDate', label: 'Programme end', type: 'date' },
  { key: 'approvedBudget', label: 'Approved budget (INR)', type: 'money' },
  { type: 'heading', label: 'Milestones' },
  rowsField('milestones', 'Programme milestones (targets are configurable)', 'Add milestone', [
    { key: 'title', label: 'Milestone', type: 'text', required: true, span: 2 }, { key: 'target', label: 'Target', type: 'number' }, { key: 'achieved', label: 'Achievement', type: 'number' },
    { key: 'unit', label: 'Measured in', type: 'select', required: true, default: 'count', options: [{ id: 'count', label: 'Count' }, { id: 'inr', label: 'Amount (INR)' }] },
    { key: 'status', label: 'Status', type: 'select', required: true, default: 'pending', options: opts(STATUS3) }, { key: 'dueDate', label: 'Due date', type: 'date' },
  ]),
  { type: 'heading', label: 'Activities and deliverables' },
  rowsField('activities', 'Programme activities', 'Add activity', [{ key: 'title', label: 'Activity', type: 'text', required: true }, { key: 'date', label: 'Date', type: 'date' }, { key: 'notes', label: 'Notes', type: 'text', span: 2 }]),
  rowsField('deliverables', 'Quarterly deliverables', 'Add deliverable', [
    { key: 'title', label: 'Deliverable', type: 'text', required: true }, { key: 'quarter', label: 'Quarter', type: 'text', placeholder: 'e.g. Q2 FY 2026-27' },
    { key: 'dueDate', label: 'Due date', type: 'date' }, { key: 'status', label: 'Status', type: 'select', required: true, default: 'pending', options: opts(['pending', 'submitted', 'accepted']) },
  ]),
  { type: 'heading', label: 'Reporting and compliance' },
  rowsField('reportingDeadlines', 'Reporting deadlines', 'Add deadline', [
    { key: 'title', label: 'Report', type: 'text', required: true }, { key: 'dueDate', label: 'Due date', type: 'date', required: true },
    { key: 'status', label: 'Status', type: 'select', required: true, default: 'pending', options: opts(['pending', 'submitted']) },
  ]),
  rowsField('utilisationCertificates', 'Utilisation certificates', 'Add certificate', [
    { key: 'title', label: 'Certificate', type: 'text', required: true }, { key: 'financialYear', label: 'Financial year', type: 'text', placeholder: '2025-26' },
    { key: 'status', label: 'Status', type: 'select', required: true, default: 'pending', options: opts(['pending', 'submitted', 'approved']) }, { key: 'url', label: 'Document (link)', type: 'url' },
  ]),
  { key: 'outcomes', label: 'Programme outcomes', type: 'textarea' },
]

const FINANCE = [
  rowsField('tranches', 'Funds received (tranche-wise)', 'Add tranche', [
    { key: 'amount', label: 'Amount (INR)', type: 'money', required: true }, { key: 'date', label: 'Date received', type: 'date', required: true },
    { key: 'reference', label: 'Transaction reference', type: 'text' }, { key: 'note', label: 'Note', type: 'text' },
  ]),
  rowsField('expenditures', 'Expenditure', 'Add expenditure', [
    { key: 'category', label: 'Category', type: 'select', required: true, default: 'programme_delivery', options: opts(EXPENDITURE_CATEGORIES) }, { key: 'amount', label: 'Amount (INR)', type: 'money', required: true },
    { key: 'date', label: 'Date', type: 'date', required: true }, { key: 'reference', label: 'Reference', type: 'text' }, { key: 'description', label: 'Description', type: 'text', span: 2 },
  ]),
]

const BENEFICIARIES = [rowsField('beneficiaries', 'Startup beneficiaries', 'Add beneficiary', [
  { key: 'startup', label: 'Startup', type: 'lookup', lookup: 'startup', required: true }, { key: 'since', label: 'Beneficiary since', type: 'date' },
  { key: 'grantAmount', label: 'Grant amount (INR)', type: 'money' }, { key: 'notes', label: 'Notes', type: 'text' },
])]

const TABS = [['overview', 'Overview'], ['master', 'Scheme details'], ['execution', 'Execution'], ['finance', 'Funds'], ['beneficiaries', 'Beneficiaries'], ['application', 'Application'], ['documents', 'Documents']]

export default function SchemeWorkspace() {
  const { id } = useParams()
  const state = useApi(() => get(`${CRM_BASE}/schemes/${id}/workspace`).then((r) => r.data), [id])
  const [tab, setTab] = useState('overview')
  return (
    <Async state={state}>
      {(d) => {
        const { scheme } = d
        const back = SCHEME_ARCHIVE.includes(scheme.status) ? '/incubator/completed-schemes' : '/incubator/schemes'
        const common = { row: scheme, endpoint: `/schemes/${id}`, module: 'schemes', readOnly: d.archived, onSaved: state.reload }
        return (
          <div>
            <Link to={back} className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-dark"><ArrowLeft size={15} /> Schemes</Link>
            <header className="mb-6">
              <h1 className="font-display text-4xl leading-tight font-extrabold tracking-[-0.03em] text-ink">{scheme.name}{scheme.abbreviation && <span className="text-ink-soft"> ({scheme.abbreviation})</span>}</h1>
              <p className="mt-1 text-base text-ink-soft">{[scheme.fundingAuthority, scheme.ministry].filter(Boolean).join(' · ')}</p>
              <div className="mt-2 flex items-center gap-3"><StatusPill status={scheme.status} />{d.archived && <Badge>Read-only archive</Badge>}</div>
              {d.archived && <p className="mt-3 max-w-3xl rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">This scheme is closed, so its workspace is read-only for regular users. Nothing here is deleted and everything stays searchable. The incubator head can reopen it from the scheme list.</p>}
            </header>
            <Tabs value={tab} onChange={setTab} tabs={TABS.map(([i, l]) => ({ id: i, label: l }))} />
            {tab === 'overview' && <Overview d={d} />}
            {tab === 'master' && <SectionForm title="Scheme master data" fields={MASTER_FIELDS} {...common} />}
            {tab === 'execution' && <SectionForm title="Programme execution" fields={EXECUTION} {...common} />}
            {tab === 'finance' && <Funds d={d} common={common} reload={state.reload} />}
            {tab === 'beneficiaries' && <SectionForm title="Beneficiaries" fields={BENEFICIARIES} {...common} />}
            {tab === 'application' && <SectionForm title="Government application" fields={APPLICATION_FIELDS} {...common} />}
            {tab === 'documents' && <Documents d={d} />}
          </div>
        )
      }}
    </Async>
  )
}

const pct = (a, b) => (b ? Math.min(100, Math.round((a / b) * 100)) : 0)

function Overview({ d }) {
  const { scheme, finance } = d
  const money = (v) => formatINRShort(v ?? 0)
  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        {[['Sanctioned', finance.sanctioned], ['Approved budget', finance.budget], ['Received', finance.received], ['Utilised', finance.utilised], ['Remaining', finance.remaining], ['Given to startups', finance.disbursedToStartups]].map(([l, v]) => (
          <Card key={l}><Stat value={money(v)} label={l} /></Card>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Milestone tracker">
          {scheme.milestones.length === 0 ? <Empty>No milestones yet. Add them under Execution.</Empty> : (
            <table className="w-full text-sm">
              <thead><tr className="border-b border-line text-left text-xs text-ink-soft"><th className="py-2 pr-3 font-medium">Milestone</th><th className="py-2 pr-3 text-right font-medium">Target</th><th className="py-2 pr-3 text-right font-medium">Achievement</th><th className="py-2 pr-3 font-medium">Status</th></tr></thead>
              <tbody className="divide-y divide-line">
                {scheme.milestones.map((m) => {
                  const f = (v) => (m.unit === 'inr' ? formatINRShort(v) : v ?? '-')
                  return <tr key={m._id}><td className="py-2.5 pr-3 text-ink">{m.title}<div className="mt-1 w-32"><Progress value={m.achieved} total={m.target} /></div></td><td className="py-2.5 pr-3 text-right tabular-nums">{f(m.target)}</td><td className="py-2.5 pr-3 text-right tabular-nums">{f(m.achieved)}</td><td className="py-2.5 pr-3"><StatusPill status={m.status} /></td></tr>
                })}
              </tbody>
            </table>
          )}
        </Card>
        <div className="grid gap-6">
          <Card title="Startup selection">
            <HBarList ariaLabel="Selection" format={(v) => v} rows={[{ label: 'Selected so far', value: scheme.beneficiaries.length }, { label: 'Target', value: scheme.startupsToSupport ?? 0 }]} />
            <p className="mt-3 text-sm text-ink-soft">{scheme.startupsToSupport ? `${pct(scheme.beneficiaries.length, scheme.startupsToSupport)}% of the selection target` : 'No target set.'}</p>
          </Card>
          <Card title="Status history">
            <ol className="grid gap-2 text-sm">{[...scheme.statusHistory].reverse().map((h) => <li key={h._id}><StatusPill status={h.status} /> <span className="text-ink-soft">{formatDate(h.at)}{h.by?.name ? ` · ${h.by.name}` : ''}{h.note ? ` · ${h.note}` : ''}</span></li>)}</ol>
          </Card>
          <Card title="Reporting deadlines">
            {scheme.reportingDeadlines.length === 0 ? <p className="text-sm text-ink-soft">None added.</p> : (
              <ul className="grid gap-2 text-sm">{scheme.reportingDeadlines.map((r) => <li key={r._id} className="flex justify-between"><span>{r.title}</span><span className="text-ink-soft">{formatDate(r.dueDate)} · <StatusPill status={r.status} /></span></li>)}</ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

function Funds({ d, common, reload }) {
  const { scheme, fundings } = d
  const { can } = useCrm()
  return (
    <div className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Card><Stat value={formatINR(scheme.fundsReceived)} label="Received" /></Card>
        <Card><Stat value={formatINR(scheme.fundsUtilised)} label="Utilised" /></Card>
        <Card><Stat value={formatINR(scheme.fundsRemaining)} label="Remaining" /></Card>
      </div>
      <SectionForm title="Funds received and expenditure" fields={FINANCE} {...common} onSaved={reload} />
      <Card title="Disbursed to startups" action={can('finance', 'read') && <Link to="/incubator/startup-funding" className="text-sm font-semibold text-brand">Startup funding</Link>}>
        {fundings.length === 0 ? <Empty>No startup funding is linked to this scheme.</Empty> : (
          <ul className="divide-y divide-line text-sm">
            {fundings.map((f) => <li key={f._id} className="flex justify-between py-2.5"><span>{f.startup?.name} <span className="text-ink-soft">· {humanize(f.fundingType)}</span></span><span className="tabular-nums">{formatINR(f.tranches.reduce((t, x) => t + (x.amount || 0), 0))}</span></li>)}
          </ul>
        )}
      </Card>
    </div>
  )
}

function Documents({ d }) {
  const { scheme, documents } = d
  const toast = useToast()
  const open = async (doc) => {
    try {
      const { data } = await post(`${CRM_BASE}/documents/${doc._id}/download`, {})
      window.open(fileUrl(data.url), '_blank', 'noopener')
    } catch { toast('Could not open the file', 'error') }
  }
  return (
    <Card title="Scheme documents" action={<Link to={`/incubator/documents?scheme=${scheme._id}`} className="text-sm font-semibold text-brand">Open repository</Link>}>
      <p className="mb-4 text-sm text-ink-soft">Original proposal, sanction letter, agreement, financial records, utilisation certificates, completion and audit reports are kept in the document repository and linked to this scheme.</p>
      {documents.length === 0 ? <Empty>No documents are linked to this scheme yet.</Empty> : (
        <ul className="divide-y divide-line text-sm">
          {documents.map((doc) => <li key={doc._id} className="flex items-center justify-between py-2.5"><span>{doc.title} <span className="text-ink-soft">· {humanize(doc.docType)} · v{doc.versions.length}</span></span><button type="button" className="font-medium text-brand" onClick={() => open(doc)}>Open</button></li>)}
        </ul>
      )}
    </Card>
  )
}
