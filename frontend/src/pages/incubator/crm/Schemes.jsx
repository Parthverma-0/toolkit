import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, StatusPill, useToast } from '../../../components/dashboard/ui.jsx'
import { Field, Select, TextInput } from '../../../components/ui/Field.jsx'
import CrudPage from '../../../components/crm/CrudPage.jsx'
import { CRM_BASE } from '../../../components/crm/CrmContext.jsx'
import { SECTORS } from '../../../constants/startup.js'
import { REPORTING_FREQUENCIES, SCHEME_ARCHIVE, SCHEME_PIPELINE, SCHEME_RUNNING, SCHEME_STATUSES, opts } from '../../../constants/crm.js'
import { errorMessage, post } from '../../../api/client.js'
import { formatDate, formatINRShort } from '../../../utils/format.js'

export const MASTER_FIELDS = [
  { key: 'name', label: 'Scheme name', type: 'text', required: true },
  { key: 'abbreviation', label: 'Scheme abbreviation', type: 'text' },
  { key: 'fundingAuthority', label: 'Funding authority', type: 'text' },
  { key: 'ministry', label: 'Ministry / department', type: 'text' },
  { key: 'implementingAgency', label: 'Implementing agency', type: 'text' },
  { key: 'category', label: 'Scheme category', type: 'text' },
  { key: 'sectorFocus', label: 'Sector focus', type: 'multiselect', options: SECTORS },
  { key: 'durationMonths', label: 'Programme duration (months)', type: 'number' },
  { key: 'applicationOpens', label: 'Application opening date', type: 'date' },
  { key: 'applicationCloses', label: 'Application closing date', type: 'date' },
  { key: 'maxGrantAmount', label: 'Maximum grant amount (INR)', type: 'money' },
  { key: 'sanctionedAmount', label: 'Total sanctioned amount (INR)', type: 'money' },
  { key: 'matchingContribution', label: 'Matching contribution requirement', type: 'text' },
  { key: 'startupsToSupport', label: 'Number of startups to be supported', type: 'number' },
  { key: 'reportingFrequency', label: 'Reporting frequency', type: 'select', options: opts(REPORTING_FREQUENCIES) },
  { key: 'coordinator', label: 'Scheme coordinator', type: 'lookup', lookup: 'member' },
  { key: 'guidelinesUrl', label: 'Scheme guidelines (link)', type: 'url', span: 2 },
  { key: 'guidelines', label: 'Scheme guidelines (summary)', type: 'textarea' },
]

export const APPLICATION_FIELDS = [
  { key: 'application.referenceNumber', label: 'Application reference number', type: 'text' },
  { key: 'application.department', label: 'Department', type: 'text' },
  { key: 'application.applicationDate', label: 'Application date', type: 'date' },
  { key: 'application.owner', label: 'Application owner', type: 'lookup', lookup: 'member' },
  { key: 'application.proposalAmount', label: 'Proposal amount (INR)', type: 'money' },
  { key: 'application.expectedDurationMonths', label: 'Expected programme duration (months)', type: 'number' },
  { key: 'application.lastCommunicationAt', label: 'Last communication received on', type: 'date' },
  { key: 'application.nextFollowUp', label: 'Next follow-up date', type: 'date' },
  { key: 'application.expectedDecision', label: 'Expected decision date', type: 'date' },
  { key: 'application.proposalUrl', label: 'Proposal document (link)', type: 'url' },
  { key: 'application.lastCommunication', label: 'Last communication', type: 'textarea', rows: 2 },
  { key: 'application.remarks', label: 'Remarks', type: 'textarea', rows: 2 },
]

const STATUS_FIELD = { key: 'status', label: 'Status', type: 'select', required: true, default: 'identified', options: opts(SCHEME_STATUSES), showIf: (f) => !f._id, local: false }
const FIELDS = [STATUS_FIELD, ...MASTER_FIELDS, { type: 'heading', label: 'Government application' }, ...APPLICATION_FIELDS]

const VIEWS = {
  active: {
    title: 'Active Government Schemes', status: SCHEME_RUNNING, subtitle: 'Approved programmes under execution. Open a scheme for its workspace: budget, milestones, beneficiaries and reporting.',
    newLabel: 'Add scheme', initial: () => ({ status: 'approved' }),
  },
  pipeline: {
    title: 'Scheme Applications', status: SCHEME_PIPELINE, subtitle: 'The application pipeline for schemes the incubator has identified or applied for, from identification to a decision.',
    newLabel: 'Add application', initial: () => ({ status: 'identified' }),
  },
  archive: {
    title: 'Completed Schemes', status: SCHEME_ARCHIVE, subtitle: 'Closed, completed, rejected and withdrawn schemes. They are read-only, never deleted, and stay searchable.',
    newLabel: 'Add', noCreate: true,
  },
}

const money = (v) => (v ? formatINRShort(v) : '-')

export default function Schemes({ view }) {
  const cfg = VIEWS[view]
  const pipeline = view === 'pipeline'
  const columns = pipeline ? [
    { key: 'name', label: 'Scheme', render: (s) => <><span className="font-medium">{s.name}</span><span className="block text-xs text-ink-soft">{s.fundingAuthority}</span></> },
    { key: 'ref', label: 'Reference', render: (s) => s.application?.referenceNumber ?? '-' },
    { key: 'department', label: 'Department', render: (s) => s.application?.department ?? s.ministry ?? '-' },
    { key: 'date', label: 'Applied', render: (s) => formatDate(s.application?.applicationDate) },
    { key: 'owner', label: 'Owner', render: (s) => s.application?.owner?.name ?? '-' },
    { key: 'amount', label: 'Proposal', align: 'right', render: (s) => money(s.application?.proposalAmount) },
    { key: 'status', label: 'Status', render: (s) => <StatusPill status={s.status} /> },
    { key: 'follow', label: 'Next follow-up', render: (s) => formatDate(s.application?.nextFollowUp) },
    { key: 'decision', label: 'Decision expected', render: (s) => formatDate(s.application?.expectedDecision) },
  ] : [
    { key: 'name', label: 'Scheme', render: (s) => <><Link to={`/incubator/schemes/${s._id}`} onClick={(e) => e.stopPropagation()} className="font-medium hover:text-brand">{s.name}</Link><span className="block text-xs text-ink-soft">{s.fundingAuthority}</span></> },
    { key: 'status', label: 'Status', render: (s) => <StatusPill status={s.status} /> },
    { key: 'sanctioned', label: 'Sanctioned', align: 'right', render: (s) => money(s.sanctionedAmount) },
    { key: 'received', label: 'Received', align: 'right', render: (s) => money(s.fundsReceived) },
    { key: 'utilised', label: 'Utilised', align: 'right', render: (s) => money(s.fundsUtilised) },
    { key: 'beneficiaries', label: 'Beneficiaries', align: 'right', render: (s) => `${s.beneficiaries?.length ?? 0}${s.startupsToSupport ? ` / ${s.startupsToSupport}` : ''}` },
    { key: 'milestones', label: 'Milestones', render: (s) => `${s.milestones?.filter((m) => m.status === 'completed').length ?? 0} of ${s.milestones?.length ?? 0}` },
    { key: 'ends', label: 'Ends', render: (s) => formatDate(s.endDate) },
  ]

  return (
    <CrudPage
      key={view}
      title={cfg.title} subtitle={cfg.subtitle} endpoint="/schemes" module="schemes" params={{ view }} newLabel={cfg.newLabel} noCreate={cfg.noCreate} wide
      fields={FIELDS} initial={cfg.initial} columns={columns} empty="No schemes here yet."
      readOnlyRow={(row) => SCHEME_ARCHIVE.includes(row.status)}
      filters={[{ key: 'status', label: 'Status', options: opts(cfg.status) }]}
      drawerExtra={(row, { reload, canWrite }) => <StatusChange scheme={row} reload={reload} canWrite={canWrite} />}
    />
  )
}

// Changing status keeps the whole history (who, when, note)
function StatusChange({ scheme, reload, canWrite }) {
  const toast = useToast()
  const [status, setStatus] = useState(scheme.status)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const apply = async () => {
    setBusy(true)
    setError('')
    try {
      await post(`${CRM_BASE}/schemes/${scheme._id}/status`, { status, note })
      toast('Status updated')
      setNote('')
      reload()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="grid gap-4 rounded-xl border border-line p-5">
      <h3 className="font-display text-lg font-bold text-ink">Lifecycle status</h3>
      <p className="text-sm text-ink-soft">Current: <StatusPill status={scheme.status} /> · <Link to={`/incubator/schemes/${scheme._id}`} className="font-semibold text-brand">Open the programme workspace</Link></p>
      {canWrite && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Move to" htmlFor="ns"><Select id="ns" value={status} options={opts(SCHEME_STATUSES)} onChange={(e) => setStatus(e.target.value)} /></Field>
            <Field label="Note" htmlFor="nn" optional><TextInput id="nn" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Sanction letter received" /></Field>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button className="w-fit" variant="secondary" disabled={busy || status === scheme.status} onClick={apply}>{busy ? 'Updating...' : 'Update status'}</Button>
        </>
      )}
      {scheme.statusHistory?.length > 0 && (
        <ol className="grid gap-1.5 border-t border-line pt-3 text-sm text-ink-soft">
          {[...scheme.statusHistory].reverse().map((h) => <li key={h._id}><StatusPill status={h.status} /> {formatDate(h.at)}{h.note ? ` · ${h.note}` : ''}</li>)}
        </ol>
      )}
    </div>
  )
}
