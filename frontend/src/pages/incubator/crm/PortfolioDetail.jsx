import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Camera } from 'lucide-react'
import { Badge, Card, Empty } from '../../../components/dashboard/Card.jsx'
import { Button, Drawer, StatusPill, Tabs, useToast } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import BarChart from '../../../components/dashboard/BarChart.jsx'
import HBarList from '../../../components/dashboard/HBarList.jsx'
import { ErrorText, Field, Select, Textarea } from '../../../components/ui/Field.jsx'
import { CRM_BASE, useCrm } from '../../../components/crm/CrmContext.jsx'
import { FormGrid, initForm, toPayload, validate } from '../../../components/crm/fields.jsx'
import { BASIC, CLASSIFICATION, COMPANY, FOUNDERS, MANAGER } from './portfolioFields.js'
import { COMM_FIELDS } from './crmFields.js'
import { HEALTH_LABEL, RISK_TONE, STARTUP_STATUSES, STATUS_HELP, opts } from '../../../constants/crm.js'
import useApi from '../../../hooks/useApi.js'
import { errorMessage, fieldErrors, fileUrl, get, patch, post } from '../../../api/client.js'
import { formatDate, formatDateTime, formatINR, formatINRShort, humanize } from '../../../utils/format.js'

const TABS = [
  'overview', 'founders', 'company', 'agreements', 'schemes', 'funding', 'financial', 'growth', 'mentorship', 'reviews', 'milestones', 'events', 'coworking',
  'documents', 'tasks', 'communication', 'exit',
]
const TAB_LABEL = {
  overview: 'Overview', founders: 'Founders', company: 'Company Details', agreements: 'Agreements', schemes: 'Government Schemes', funding: 'Funding', financial: 'Financial Information',
  growth: 'Growth Metrics', mentorship: 'Mentorship', reviews: 'Review Meetings', milestones: 'Milestones', events: 'Events & Participation', coworking: 'Coworking Allocation',
  documents: 'Documents', tasks: 'Tasks & Follow-ups', communication: 'Communication History', exit: 'Exit & Alumni Information',
}

export default function PortfolioDetail() {
  const { id } = useParams()
  const state = useApi(() => get(`${CRM_BASE}/portfolio/${id}`).then((r) => r.data), [id])
  const [tab, setTab] = useState('overview')
  return (
    <Async state={state}>
      {(d) => (
        <div>
          <Link to="/incubator/startups" className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-dark"><ArrowLeft size={15} /> All startups</Link>
          <Header d={d} reload={state.reload} />
          <Tabs tabs={TABS.map((t) => ({ id: t, label: TAB_LABEL[t] }))} value={tab} onChange={setTab} />
          <Tab id={tab} d={d} reload={state.reload} />
        </div>
      )}
    </Async>
  )
}

function Header({ d, reload }) {
  const { record } = d
  const { can, reload: reloadCrm } = useCrm()
  const toast = useToast()
  const [changing, setChanging] = useState(false)
  const fileRef = useRef(null)
  const canWrite = can('startups')

  const upload = async (file) => {
    if (!file) return
    const fd = new FormData()
    fd.append('logo', file)
    try {
      await post(`${CRM_BASE}/portfolio/${record._id}/logo`, fd)
      toast('Logo updated')
      reload()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }
  return (
    <div className="mb-8 flex flex-wrap items-center gap-5">
      <div className="relative">
        <span className="grid size-20 place-items-center overflow-hidden rounded-2xl border border-line bg-white font-display text-3xl font-bold text-brand">
          {record.logo ? <img src={fileUrl(record.logo)} alt="" className="size-full object-cover" /> : record.name.slice(0, 1)}
        </span>
        {canWrite && (
          <>
            <button type="button" aria-label="Change logo" onClick={() => fileRef.current?.click()} className="absolute -right-2 -bottom-2 grid size-8 place-items-center rounded-full border border-line bg-white text-ink-soft shadow hover:text-brand"><Camera size={15} /></button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
          </>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-4xl leading-tight font-extrabold tracking-[-0.03em] text-ink">{record.name}</h1>
        <p className="mt-1 text-base text-ink-soft">
          {record.registrationNo ?? 'No registration number yet'}{record.brandName ? ` · ${record.brandName}` : ''}
          {record.address?.city ? ` · ${record.address.city}` : ''}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2"><StatusPill status={record.status} />{d.risks.length > 0 && <Badge tone="warning">{d.risks.length} risk flag{d.risks.length === 1 ? '' : 's'}</Badge>}</div>
      </div>
      {canWrite && <Button variant="secondary" onClick={() => setChanging(true)}>Change status</Button>}
      <StatusDrawer open={changing} record={record} onClose={() => setChanging(false)} onDone={() => { setChanging(false); reload(); reloadCrm() }} />
    </div>
  )
}

function StatusDrawer({ open, record, onClose, onDone }) {
  const [status, setStatus] = useState(record.status)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await post(`${CRM_BASE}/portfolio/${record._id}/status`, { status, reason })
      setReason('')
      onDone()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Drawer open={open} onClose={onClose} title="Change lifecycle status" subtitle="The date, your name and the reason are kept in the status history."
      footer={(<>{error && <div className="mr-auto self-center"><ErrorText>{error}</ErrorText></div>}<Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={busy || status === record.status} onClick={save}>{busy ? 'Saving...' : 'Change status'}</Button></>)}>
      <div className="grid gap-5">
        <Field label="New status" htmlFor="st" required hint={STATUS_HELP[status]}>
          <Select id="st" value={status} options={opts(STARTUP_STATUSES)} onChange={(e) => setStatus(e.target.value)} />
        </Field>
        <Field label="Reason" htmlFor="why" required><Textarea id="why" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Selection committee approved on 12 Nov" /></Field>
      </div>
    </Drawer>
  )
}

// Edits part of the record with the shared field configs and saves with PATCH
function SectionForm({ fields, record, reload, title }) {
  const { can } = useCrm()
  const toast = useToast()
  const canWrite = can('startups')
  const all = fields
  const [form, setForm] = useState(() => initForm(all, record))
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    const e = validate(all, form)
    setErrors(e)
    if (Object.keys(e).length) return setError('Fix the highlighted fields to continue.')
    setBusy(true)
    setError('')
    try {
      await patch(`${CRM_BASE}/portfolio/${record._id}`, toPayload(all, form))
      toast('Saved')
      reload()
    } catch (err) {
      setError(errorMessage(err))
      setErrors(fieldErrors(err))
    } finally {
      setBusy(false)
    }
    return undefined
  }
  return (
    <Card title={title}>
      <FormGrid fields={all} form={form} setForm={setForm} errors={errors} disabled={!canWrite} />
      {canWrite && (
        <div className="mt-6 flex items-center justify-end gap-3">
          {error && <ErrorText>{error}</ErrorText>}
          <Button disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Save changes'}</Button>
        </div>
      )}
    </Card>
  )
}

const ListLink = ({ to, children }) => <Link to={to} className="text-sm font-semibold text-brand hover:text-brand-dark">{children}</Link>
const Table = ({ head, children, empty }) => (children?.length === 0 ? <Empty>{empty}</Empty> : (
  <div className="overflow-x-auto">
    <table className="w-full text-sm">
      <thead><tr className="border-b border-line text-left text-xs text-ink-soft">{head.map((h) => <th key={h} className="py-2 pr-4 font-medium">{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-line">{children}</tbody>
    </table>
  </div>
))
const Td = ({ children, right }) => <td className={`py-3 pr-4 text-ink ${right ? 'text-right tabular-nums' : ''}`}>{children ?? '-'}</td>

function Tab({ id, d, reload }) {
  const { record } = d
  switch (id) {
    case 'overview': return <Overview d={d} reload={reload} />
    case 'founders': return <SectionForm title="Founders" fields={FOUNDERS} record={record} reload={reload} />
    case 'company': return <SectionForm title="Company information" fields={COMPANY} record={record} reload={reload} />
    case 'agreements': return (
      <Card title="Agreements" action={<ListLink to="/incubator/agreements">Manage agreements</ListLink>}>
        <Table head={['Agreement', 'Type', 'Start', 'End', 'Signed', 'Condition', 'Value']} empty="No agreements yet.">
          {d.agreements.map((a) => (
            <tr key={a._id}><Td>{a.agreementNo}</Td><Td>{humanize(a.type)}</Td><Td>{formatDate(a.startDate)}</Td><Td>{formatDate(a.endDate)}</Td><Td>{formatDate(a.signedDate)}</Td>
              <Td><StatusPill status={a.terminated ? 'terminated' : !a.signedDate ? 'unsigned' : a.endDate && new Date(a.endDate) < new Date() ? 'expired' : 'valid'} /></Td><Td right>{a.value ? formatINR(a.value) : '-'}</Td></tr>
          ))}
        </Table>
      </Card>
    )
    case 'schemes': return (
      <Card title="Government schemes" action={<ListLink to="/incubator/beneficiaries">Beneficiary management</ListLink>}>
        <Table head={['Scheme', 'Status', 'Beneficiary since', 'Grant']} empty="Not a beneficiary of any scheme.">
          {d.schemes.map((s) => <tr key={s._id}><Td><Link to={`/incubator/schemes/${s._id}`} className="hover:text-brand">{s.name}</Link></Td><Td><StatusPill status={s.status} /></Td><Td>{formatDate(s.since)}</Td><Td right>{s.grantAmount ? formatINR(s.grantAmount) : '-'}</Td></tr>)}
        </Table>
      </Card>
    )
    case 'funding': return (
      <Card title="Funding" action={<ListLink to="/incubator/startup-funding">Manage funding</ListLink>}>
        <Table head={['Type', 'Source', 'Scheme', 'Approved', 'Disbursed', 'Utilised', 'Outstanding', 'Status']} empty="No funding recorded.">
          {d.fundings.map((f) => (
            <tr key={f._id}><Td>{humanize(f.fundingType)}</Td><Td>{f.source}</Td><Td>{f.scheme?.name}</Td><Td right>{formatINRShort(f.approvedAmount ?? f.sanctionedAmount)}</Td>
              <Td right>{formatINRShort(f.disbursedAmount)}</Td><Td right>{formatINRShort(f.utilisedAmount)}</Td><Td right>{formatINRShort(f.outstandingAmount)}</Td><Td><StatusPill status={f.status} /></Td></tr>
          ))}
        </Table>
      </Card>
    )
    case 'financial': return <Financial d={d} />
    case 'growth': return <Growth d={d} />
    case 'mentorship': return (
      <Card title="Mentorship" action={<ListLink to="/incubator/mentors">Mentor network</ListLink>}>
        {d.mentoring.length === 0 ? <Empty>No mentor assigned yet.</Empty> : d.mentoring.map(({ mentor, assignments }) => assignments.map((a) => (
          <div key={a._id} className="mb-5 last:mb-0">
            <p className="font-semibold text-ink">{mentor.name} <span className="font-normal text-ink-soft">· assigned {formatDate(a.assignedOn)} · <StatusPill status={a.status} /></span></p>
            {a.objectives && <p className="mt-1 text-sm text-ink-soft">{a.objectives}</p>}
            <Table head={['Date', 'Minutes', 'Status', 'Recommendations', 'Follow-up', 'Rating']} empty="No sessions yet.">
              {a.sessions.map((s) => <tr key={s._id}><Td>{formatDateTime(s.date)}</Td><Td>{s.durationMinutes}</Td><Td><StatusPill status={s.status} /></Td><Td>{s.recommendations}</Td><Td>{humanize(s.followUpStatus)}</Td><Td>{s.rating}</Td></tr>)}
            </Table>
          </div>
        )))}
      </Card>
    )
    case 'reviews': return <Reviews d={d} />
    case 'milestones': return <Milestones record={record} reload={reload} />
    case 'events': return (
      <Card title="Events and participation">
        <Table head={['Event', 'Type', 'Date', 'Attendance']} empty="No event participation recorded.">
          {d.events.map((e) => <tr key={e._id}><Td>{e.title}</Td><Td>{humanize(e.type)}</Td><Td>{formatDate(e.startsAt)}</Td><Td>{e.attendance ? <StatusPill status={e.attendance} /> : '-'}</Td></tr>)}
        </Table>
      </Card>
    )
    case 'coworking': return (
      <Card title="Coworking allocation" action={<ListLink to="/incubator/seats">Seat allocation</ListLink>}>
        <Table head={['Space', 'Seats', 'Since', 'Ends', 'Monthly charges', 'Deposit', 'Payment', 'Status']} empty="No space allocated.">
          {d.seats.map((s) => <tr key={s._id}><Td>{s.space?.name}</Td><Td right>{s.seats}</Td><Td>{formatDate(s.allocatedOn)}</Td><Td>{formatDate(s.endsOn)}</Td><Td right>{formatINR(s.monthlyCharges)}</Td><Td right>{formatINR(s.securityDeposit)}</Td><Td><StatusPill status={s.paymentStatus} /></Td><Td><StatusPill status={s.status} /></Td></tr>)}
        </Table>
      </Card>
    )
    case 'documents': return <Documents d={d} />
    case 'tasks': return (
      <div className="grid gap-6">
        <Card title="Tasks" action={<ListLink to="/incubator/tasks">All tasks</ListLink>}>
          <Table head={['Task', 'Assigned to', 'Due', 'Priority', 'Status']} empty="No tasks for this startup.">
            {d.tasks.map((t) => <tr key={t._id}><Td>{t.title}</Td><Td>{t.assignee?.name}</Td><Td>{formatDate(t.dueDate)}</Td><Td>{humanize(t.priority)}</Td><Td><StatusPill status={t.status} /></Td></tr>)}
          </Table>
        </Card>
        <Card title="Follow-ups due">
          <Table head={['Next follow-up', 'Subject', 'Type']} empty="No follow-ups pending.">
            {d.comms.filter((c) => c.followUpRequired && !c.followUpDone).map((c) => <tr key={c._id}><Td>{formatDate(c.nextFollowUp)}</Td><Td>{c.subject}</Td><Td>{humanize(c.type)}</Td></tr>)}
          </Table>
        </Card>
      </div>
    )
    case 'communication': return <Communication d={d} reload={reload} />
    case 'exit': return (
      <SectionForm title="Exit and alumni information" record={record} reload={reload}
        fields={[
          { key: 'exit.date', label: 'Exit / graduation date', type: 'date' }, { key: 'exit.type', label: 'Exit type', type: 'text', placeholder: 'Graduation, termination, voluntary exit...' },
          { key: 'exit.reason', label: 'Reason', type: 'textarea' }, { key: 'exit.currentStatus', label: 'Current status of the business', type: 'text' },
          { key: 'exit.alumniNetwork', label: 'Alumni network', type: 'checkbox', placeholder: 'Part of the alumni network' }, { key: 'exit.alumniNote', label: 'Alumni notes', type: 'textarea' },
        ]} />
    )
    default: return null
  }
}

function Overview({ d, reload }) {
  const { record, health, risks } = d
  const { lookups } = useCrm()
  const customFields = lookups.customFields.map((f) => ({ key: `custom.${f.key}`, label: f.label, type: f.type === 'select' ? 'select' : f.type, options: f.options.map((o) => ({ id: o, label: o })) }))
  const fields = [...BASIC, ...CLASSIFICATION, ...MANAGER, ...(customFields.length ? [{ type: 'heading', label: 'Custom fields' }, ...customFields] : [])]
  const done = d.onboardingSteps.filter((s) => s.doneAt).length
  return (
    <div className="grid gap-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Startup health score">
          {health.score == null ? <Empty>{health.reason}. The score is calculated from approved progress reports and is never used as an automatic funding decision.</Empty> : (
            <div className="grid gap-4">
              <p className="font-display text-5xl font-bold text-ink">{health.score}<span className="text-xl text-ink-soft">/100</span></p>
              <p className="text-sm text-ink-soft">Based on {health.evidence} approved report{health.evidence === 1 ? '' : 's'}, latest {health.asOf}. Internal monitoring aid only.</p>
              <HBarList ariaLabel="Health components" rows={Object.entries(health.components).filter(([, v]) => v !== undefined).map(([k, v]) => ({ label: HEALTH_LABEL[k], value: v, note: `weight ${health.weights[k]}%` }))} format={(v) => `${v}`} />
            </div>
          )}
        </Card>
        <Card title="Risk flags">
          {risks.length === 0 ? <Empty>No risks flagged.</Empty> : (
            <ul className="grid gap-3">{risks.map((r) => <li key={r.key} className="flex items-start gap-3"><Badge tone={RISK_TONE[r.key] ?? 'warning'}>{r.label}</Badge>{r.detail && <span className="text-sm text-ink-soft">{r.detail}</span>}</li>)}</ul>
          )}
        </Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Onboarding progress" action={<ListLink to="/incubator/onboarding">Onboarding board</ListLink>}>
          <p className="mb-3 text-sm text-ink-soft">{done} of {d.onboardingSteps.length} steps complete</p>
          <ol className="grid gap-1.5 text-sm">{d.onboardingSteps.map((s) => <li key={s.key} className={s.doneAt ? 'text-ink' : 'text-ink-soft'}>{s.doneAt ? '✓' : '○'} {s.label}{s.doneAt && <span className="text-ink-soft"> · {formatDate(s.doneAt)}</span>}</li>)}</ol>
        </Card>
        <Card title="Status history">
          <ol className="grid gap-3 text-sm">
            {[...record.statusHistory].reverse().map((h) => (
              <li key={h._id}><StatusPill status={h.status} /> <span className="text-ink-soft">{formatDateTime(h.at)}</span>{h.note && <p className="mt-0.5 text-ink-soft">{h.note}</p>}</li>
            ))}
          </ol>
        </Card>
      </div>
      <SectionForm title="Profile and classification" fields={fields} record={record} reload={reload} />
    </div>
  )
}

const numeric = (list, get) => list.map((r) => ({ label: r.periodKey, value: Math.round(get(r) || 0) }))

function Financial({ d }) {
  const approved = d.reports.filter((r) => r.status === 'approved').slice().reverse()
  return (
    <Card title="Financial information" action={<ListLink to="/incubator/progress">Progress reports</ListLink>}>
      <p className="mb-4 text-sm text-ink-soft">From approved progress reports. Figures in INR.</p>
      <Table head={['Period', 'External funding', 'Founder contribution', 'Grants', 'Debt', 'Equity', 'Expenditure', 'Burn rate', 'Runway (mo)', 'Profit / loss', 'Valuation']} empty="No approved reports yet.">
        {approved.map((r) => { const f = r.financial ?? {}; return <tr key={r._id}><Td>{r.periodKey}</Td><Td right>{formatINRShort(f.externalFunding)}</Td><Td right>{formatINRShort(f.founderContribution)}</Td><Td right>{formatINRShort(f.grants)}</Td><Td right>{formatINRShort(f.debt)}</Td><Td right>{formatINRShort(f.equity)}</Td><Td right>{formatINRShort(f.expenditure)}</Td><Td right>{formatINRShort(f.burnRate)}</Td><Td right>{f.runwayMonths}</Td><Td right>{formatINRShort(f.profitLoss)}</Td><Td right>{formatINRShort(f.valuation)}</Td></tr> })}
      </Table>
    </Card>
  )
}

function Growth({ d }) {
  const approved = d.reports.filter((r) => r.status === 'approved').slice().reverse()
  const scores = d.reviews.filter((r) => r.totalScore != null).slice().reverse().map((r) => ({ label: formatDate(r.date), value: r.totalScore }))
  if (!approved.length) return <Card><Empty>Growth charts appear once progress reports are approved.</Empty></Card>
  const rev = (r) => (r.business?.monthlyRevenue ?? (r.business?.annualRevenue || 0) / 12)
  const charts = [
    ['Revenue growth (INR / month)', numeric(approved, rev), formatINRShort], ['Funding growth (INR raised)', numeric(approved, (r) => r.financial?.externalFunding), formatINRShort],
    ['Employment growth (full-time)', numeric(approved, (r) => r.employment?.fullTime), (v) => v], ['Customer growth', numeric(approved, (r) => r.business?.customers), (v) => v],
    ['Product development (TRL)', numeric(approved, (r) => r.product?.trl), (v) => v], ['Review score (out of 100)', scores, (v) => v],
  ]
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {charts.map(([title, data, fmt]) => (
        <Card key={title} title={title}>{data.length === 0 ? <Empty>No data yet.</Empty> : <BarChart data={data} format={fmt} ariaLabel={title} />}</Card>
      ))}
      <Card title="Product development" className="lg:col-span-2">
        <Table head={['Period', 'Stage', 'Prototype', 'MVP', 'Launch', 'TRL', 'Patents (filed / granted)', 'Trademarks', 'Publications', 'Certifications']} empty="No data.">
          {approved.map((r) => <tr key={r._id}><Td>{r.periodKey}</Td><Td>{humanize(r.product?.stage)}</Td><Td>{r.product?.prototypeStatus}</Td><Td>{r.product?.mvpStatus}</Td><Td>{formatDate(r.product?.launchDate)}</Td><Td>{r.product?.trl}</Td><Td>{r.product?.patentsFiled ?? 0} / {r.product?.patentsGranted ?? 0}</Td><Td>{r.product?.trademarks}</Td><Td>{r.product?.publications}</Td><Td>{r.product?.certifications}</Td></tr>)}
        </Table>
      </Card>
    </div>
  )
}

function Reviews({ d }) {
  const scored = d.reviews.filter((r) => r.totalScore != null).slice().reverse()
  return (
    <div className="grid gap-6">
      {scored.length > 1 && <Card title="Score across review cycles"><BarChart data={scored.map((r) => ({ label: formatDate(r.date), value: r.totalScore }))} ariaLabel="Review scores" /></Card>}
      <Card title="Review meetings" action={<ListLink to="/incubator/reviews">Manage reviews</ListLink>}>
        <Table head={['Date', 'Review', 'Type', 'Scheme', 'Status', 'Score', 'Attended']} empty="No reviews yet.">
          {d.reviews.map((r) => <tr key={r._id}><Td>{formatDate(r.date)}</Td><Td>{r.reviewNo}</Td><Td>{humanize(r.type)}</Td><Td>{r.scheme?.name}</Td><Td><StatusPill status={r.status} /></Td><Td right>{r.totalScore ?? '-'}</Td><Td>{r.startupAttended === false ? 'No' : 'Yes'}</Td></tr>)}
        </Table>
      </Card>
    </div>
  )
}

function Milestones({ record, reload }) {
  const fields = [{
    key: 'milestones', label: 'Milestones', type: 'rows', addLabel: 'Add milestone',
    fields: [
      { key: 'title', label: 'Milestone', type: 'text', required: true, span: 2 }, { key: 'dueDate', label: 'Due date', type: 'date' },
      { key: 'status', label: 'Status', type: 'select', required: true, default: 'pending', options: opts(['pending', 'in_progress', 'completed', 'missed']) }, { key: 'notes', label: 'Notes', type: 'text', span: 2 },
    ],
  }]
  return <SectionForm title="Milestones" fields={fields} record={record} reload={reload} />
}

function Documents({ d }) {
  const { record } = d
  const toast = useToast()
  const open = async (doc) => {
    try {
      const { data } = await post(`${CRM_BASE}/documents/${doc._id}/download`, {})
      window.open(fileUrl(data.url), '_blank', 'noopener')
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }
  return (
    <div className="grid gap-6">
      <Card title="Onboarding checklist" action={<ListLink to="/incubator/onboarding">Open onboarding board</ListLink>}>
        <Table head={['Document', 'Required', 'Status', 'Received']} empty="No checklist.">
          {record.checklist.map((c) => <tr key={c._id}><Td>{c.item}</Td><Td>{c.required ? 'Yes' : 'No'}</Td><Td><StatusPill status={c.status} /></Td><Td>{formatDate(c.receivedAt)}</Td></tr>)}
        </Table>
      </Card>
      <Card title="Documents" action={<ListLink to={`/incubator/documents?startup=${record._id}`}>Open repository</ListLink>}>
        <Table head={['Title', 'Type', 'Version', 'Approval', 'Expires', '']} empty="No documents uploaded for this startup.">
          {d.documents.map((doc) => <tr key={doc._id}><Td>{doc.title}</Td><Td>{humanize(doc.docType)}</Td><Td>v{doc.versions.length}</Td><Td><StatusPill status={doc.approvalStatus} /></Td><Td>{formatDate(doc.expiryDate)}</Td><Td right><button type="button" onClick={() => open(doc)} className="text-sm font-medium text-brand hover:text-brand-dark">Open</button></Td></tr>)}
        </Table>
      </Card>
    </div>
  )
}

function Communication({ d, reload }) {
  const { can } = useCrm()
  const toast = useToast()
  const fields = COMM_FIELDS(false)
  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    const e = validate(fields, form)
    setErrors(e)
    if (Object.keys(e).length) return setError('Fix the highlighted fields to continue.')
    setBusy(true)
    try {
      await post(`${CRM_BASE}/communications`, { ...toPayload(fields, form), startup: d.record._id })
      toast('Logged')
      setForm(null)
      reload()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
    return undefined
  }
  return (
    <Card title="Communication history" action={can('operations') && <Button size="sm" onClick={() => { setForm(initForm(fields, {})); setError(''); setErrors({}) }}>Log communication</Button>}>
      <Table head={['Date', 'Type', 'Subject', 'From', 'To', 'Summary', 'Follow-up']} empty="Nothing logged yet.">
        {d.comms.map((c) => <tr key={c._id}><Td>{formatDateTime(c.date)}</Td><Td>{humanize(c.type)}</Td><Td>{c.subject}</Td><Td>{c.sender}</Td><Td>{c.recipient}</Td><Td>{c.summary}</Td><Td>{c.followUpRequired ? (c.followUpDone ? 'Done' : formatDate(c.nextFollowUp)) : '-'}</Td></tr>)}
      </Table>
      <Drawer open={Boolean(form)} onClose={() => setForm(null)} title="Log communication"
        footer={(<>{error && <div className="mr-auto self-center"><ErrorText>{error}</ErrorText></div>}<Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Save'}</Button></>)}>
        {form && <FormGrid fields={fields} form={form} setForm={setForm} errors={errors} />}
      </Drawer>
    </Card>
  )
}
