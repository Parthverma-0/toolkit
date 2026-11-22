import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Card, Empty } from '../../../components/dashboard/Card.jsx'
import { Button, Drawer, PageHeader, StatusPill, Tabs, useToast } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import BarChart from '../../../components/dashboard/BarChart.jsx'
import { ErrorText, Field, Textarea } from '../../../components/ui/Field.jsx'
import { CRM_BASE, useCrm } from '../../../components/crm/CrmContext.jsx'
import { FormGrid, initForm, toPayload, validate } from '../../../components/crm/fields.jsx'
import { HEALTH_LABEL, RISK_TONE } from '../../../constants/crm.js'
import { METRIC_LABELS, PERIOD_FIELDS, PROGRESS_FIELDS, PROGRESS_SECTIONS } from '../../../constants/progressFields.js'
import useApi from '../../../hooks/useApi.js'
import { errorMessage, fieldErrors, get, post } from '../../../api/client.js'
import { formatDate, formatINRShort, humanize } from '../../../utils/format.js'

const healthTone = (s) => (s >= 70 ? 'success' : s >= 40 ? 'warning' : 'danger')

export default function Progress() {
  const [tab, setTab] = useState('startups')
  const [open, setOpen] = useState(null)
  return (
    <div>
      {tab === 'startups' ? (
        <Overview onOpen={setOpen} tab={tab} setTab={setTab} />
      ) : (
        <>
          <PageHeader title="Startup Progress" subtitle="Reports submitted by startups. Review them, request corrections, approve and add internal observations." />
          <Tabs value={tab} onChange={setTab} tabs={[{ id: 'startups', label: 'By startup' }, { id: 'reports', label: 'All reports' }]} />
          <Reports onOpen={setOpen} />
        </>
      )}
      {open && <StartupDrawer startup={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function Overview({ onOpen, tab, setTab }) {
  const state = useApi(() => get(`${CRM_BASE}/progress/overview`).then((r) => ({ rows: r.data, weights: r.weights })))
  return (
    <>
      <PageHeader title="Startup Progress" subtitle="Is each startup actually progressing? Reports, health score (0-100, only from approved evidence) and risk flags." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'startups', label: 'By startup' }, { id: 'reports', label: 'All reports' }]} />
      <Async state={state}>
        {({ rows, weights }) => (
          <div className="grid gap-6">
            <Card>
              {rows.length === 0 ? <Empty>Startups under incubation appear here.</Empty> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b border-line text-left text-xs text-ink-soft"><th className="py-2 pr-4 font-medium">Startup</th><th className="py-2 pr-4 font-medium">This period</th><th className="py-2 pr-4 font-medium">Last report</th><th className="py-2 pr-4 font-medium">To review</th><th className="py-2 pr-4 font-medium">Health</th><th className="py-2 pr-4 font-medium">Risks</th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {rows.map((r) => (
                        <tr key={r._id} className="cursor-pointer hover:bg-canvas/60" onClick={() => onOpen(r)}>
                          <td className="py-3 pr-4"><span className="font-medium text-ink">{r.name}</span><span className="block text-xs text-ink-soft">{r.registrationNo}</span></td>
                          <td className="py-3 pr-4"><StatusPill status={r.currentStatus} /> <span className="text-xs text-ink-soft">{r.currentPeriod}</span></td>
                          <td className="py-3 pr-4 text-ink-soft">{r.lastReport ? r.lastReport.periodKey : 'None'}</td>
                          <td className="py-3 pr-4">{r.pendingReview ? <Badge tone="brand">{r.pendingReview} submitted</Badge> : '-'}</td>
                          <td className="py-3 pr-4">{r.health.score != null ? <Badge tone={healthTone(r.health.score)}>{r.health.score}/100</Badge> : <span className="text-ink-soft" title={r.health.reason}>No evidence</span>}</td>
                          <td className="py-3 pr-4"><div className="flex flex-wrap gap-1">{r.risks.map((k) => <Badge key={k.key} tone={RISK_TONE[k.key] ?? 'warning'}>{k.label}</Badge>)}{r.risks.length === 0 && <span className="text-ink-soft">None</span>}</div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
            <Card title="How the health score works">
              <p className="mb-3 text-sm text-ink-soft">Each parameter is scored 0-100 from the startup's latest approved report and weighted as below (the head can change the weights under <Link to="/incubator/settings/system" className="text-brand">System Settings</Link>). With no approved report there is no score. It supports monitoring and is never an automatic investment or funding decision.</p>
              <div className="flex flex-wrap gap-2">{Object.entries(weights).map(([k, v]) => <Badge key={k}>{HEALTH_LABEL[k]}: {v}%</Badge>)}</div>
            </Card>
          </div>
        )}
      </Async>
    </>
  )
}

function Reports({ onOpen }) {
  const state = useApi(() => get(`${CRM_BASE}/progress`, { limit: 100 }).then((r) => r.data))
  return (
    <Card>
      <Async state={state}>
        {(list) => (list.length === 0 ? <Empty>No reports yet.</Empty> : (
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-left text-xs text-ink-soft"><th className="py-2 pr-4 font-medium">Startup</th><th className="py-2 pr-4 font-medium">Period</th><th className="py-2 pr-4 font-medium">Status</th><th className="py-2 pr-4 font-medium">Submitted</th></tr></thead>
            <tbody className="divide-y divide-line">
              {list.map((r) => (
                <tr key={r._id} className="cursor-pointer hover:bg-canvas/60" onClick={() => onOpen({ _id: r.startup._id, name: r.startup.name })}>
                  <td className="py-3 pr-4 font-medium text-ink">{r.startup?.name}</td><td className="py-3 pr-4">{r.periodKey}</td><td className="py-3 pr-4"><StatusPill status={r.status} /></td><td className="py-3 pr-4 text-ink-soft">{formatDate(r.submittedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </Async>
    </Card>
  )
}

const revenueOf = (r) => r.business?.monthlyRevenue ?? (r.business?.annualRevenue || 0) / 12

function StartupDrawer({ startup, onClose }) {
  const { can } = useCrm()
  const state = useApi(() => get(`${CRM_BASE}/progress/history/${startup._id}`).then((r) => r.data), [startup._id])
  const [entering, setEntering] = useState(false)
  const canWrite = can('progress')
  return (
    <Drawer open width="wide" onClose={onClose} title={startup.name} subtitle="Progress history"
      footer={<>{canWrite && <Button variant="secondary" onClick={() => setEntering(true)}>Enter a report</Button>}<Link to={`/incubator/startups/${startup._id}`} className="self-center text-sm font-semibold text-brand">Startup profile</Link></>}>
      <Async state={state}>
        {(list) => {
          const approved = list.filter((r) => r.status === 'approved')
          return (
            <div className="grid gap-6">
              {approved.length > 1 && <Card title="Revenue per month"><BarChart ariaLabel="Revenue" format={formatINRShort} data={approved.map((r) => ({ label: r.periodKey, value: Math.round(revenueOf(r)) }))} /></Card>}
              {list.length === 0 ? <Empty>No reports from this startup yet.</Empty> : list.slice().reverse().map((r) => <ReportCard key={r._id} r={r} canWrite={canWrite} reload={state.reload} previous={approved.filter((x) => x.periodKey < r.periodKey).at(-1)} />)}
            </div>
          )
        }}
      </Async>
      {entering && <EnterReport startup={startup} onClose={() => setEntering(false)} onSaved={() => { setEntering(false); state.reload() }} />}
    </Drawer>
  )
}

function ReportCard({ r, canWrite, reload, previous }) {
  const toast = useToast()
  const [show, setShow] = useState(r.status === 'submitted')
  const [note, setNote] = useState('')
  const [observation, setObservation] = useState('')
  const [error, setError] = useState('')
  const act = async (fn, msg) => {
    setError('')
    try { await fn(); toast(msg); setNote(''); setObservation(''); reload() } catch (err) { setError(errorMessage(err)) }
  }
  const value = (f) => f.key.split('.').reduce((o, k) => o?.[k], r)
  const prev = (f) => (previous ? f.key.split('.').reduce((o, k) => o?.[k], previous) : undefined)
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="font-display text-lg font-bold text-ink">{r.periodKey}</p><p className="text-sm text-ink-soft">{r.submittedAt ? `Submitted ${formatDate(r.submittedAt)}` : 'Not submitted'}</p></div>
        <div className="flex items-center gap-3"><StatusPill status={r.status} /><button type="button" className="text-sm font-semibold text-brand" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'} figures</button></div>
      </div>
      {r.correctionNote && <p className="mt-3 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-800">Correction requested: {r.correctionNote}</p>}
      {show && (
        <div className="mt-5 grid gap-5">
          {PROGRESS_SECTIONS.map((s) => {
            const rows = s.fields.filter((f) => value(f) !== undefined && value(f) !== null && value(f) !== '')
            return rows.length === 0 ? null : (
              <div key={s.title}>
                <h4 className="mb-2 text-sm font-semibold text-ink">{s.title}</h4>
                <dl className="grid gap-x-8 gap-y-1.5 text-sm sm:grid-cols-2">
                  {rows.map((f) => (
                    <div key={f.key} className="flex justify-between gap-3"><dt className="text-ink-soft">{METRIC_LABELS[f.key]}</dt>
                      <dd className="text-ink tabular-nums">{f.type === 'date' ? formatDate(value(f)) : String(value(f))}{typeof prev(f) === 'number' && typeof value(f) === 'number' && prev(f) !== value(f) && <span className={`ml-2 text-xs ${value(f) > prev(f) ? 'text-emerald-600' : 'text-red-600'}`}>{value(f) > prev(f) ? '▲' : '▼'} {humanize(String(Math.abs(value(f) - prev(f))))}</span>}</dd></div>
                  ))}
                </dl>
              </div>
            )
          })}
        </div>
      )}
      {r.internalObservations?.length > 0 && (
        <div className="mt-5 border-t border-line pt-4"><h4 className="mb-2 text-sm font-semibold text-ink">Internal observations</h4>
          <ul className="grid gap-2 text-sm">{r.internalObservations.map((o) => <li key={o._id}><span className="text-ink">{o.text}</span><span className="text-ink-soft"> · {o.by?.name} · {formatDate(o.at)}</span></li>)}</ul></div>
      )}
      {canWrite && (
        <div className="mt-5 grid gap-4 border-t border-line pt-4">
          {r.status === 'submitted' && (
            <div className="grid gap-2">
              <Field label="Correction note" htmlFor={`n-${r._id}`} hint="Required when requesting a correction"><Textarea id={`n-${r._id}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => act(() => post(`${CRM_BASE}/progress/${r._id}/review`, { action: 'approve' }), 'Approved')}>Approve</Button>
                <Button size="sm" variant="secondary" onClick={() => act(() => post(`${CRM_BASE}/progress/${r._id}/review`, { action: 'request_correction', note }), 'Correction requested')}>Request correction</Button>
              </div>
            </div>
          )}
          <div className="grid gap-2">
            <Field label="Add an internal observation" htmlFor={`o-${r._id}`} hint="Only the incubator team can see this"><Textarea id={`o-${r._id}`} rows={2} value={observation} onChange={(e) => setObservation(e.target.value)} /></Field>
            <Button size="sm" variant="secondary" className="w-fit" disabled={!observation.trim()} onClick={() => act(() => post(`${CRM_BASE}/progress/${r._id}/observations`, { text: observation }), 'Observation added')}>Add observation</Button>
          </div>
          {error && <ErrorText>{error}</ErrorText>}
        </div>
      )}
    </Card>
  )
}

const ENTER = [...PERIOD_FIELDS, ...PROGRESS_FIELDS]
function EnterReport({ startup, onClose, onSaved }) {
  const [form, setForm] = useState(() => initForm(ENTER, {}))
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    const e = validate(ENTER, form)
    setErrors(e)
    if (Object.keys(e).length) return setError('Fix the highlighted fields to continue.')
    setBusy(true)
    try {
      await post(`${CRM_BASE}/progress`, { ...toPayload(ENTER, form), startup: startup._id })
      onSaved()
    } catch (err) {
      setError(errorMessage(err))
      setErrors(fieldErrors(err))
    } finally {
      setBusy(false)
    }
    return undefined
  }
  return (
    <Drawer open width="wide" onClose={onClose} title={`Enter a report for ${startup.name}`} subtitle="Entered by the incubator, so it is approved straight away. Replaces any report for the same period."
      footer={(<>{error && <div className="mr-auto self-center"><ErrorText>{error}</ErrorText></div>}<Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Save and approve'}</Button></>)}>
      <FormGrid fields={ENTER} form={form} setForm={setForm} errors={errors} />
    </Drawer>
  )
}
