import { useState } from 'react'
import { Card, Empty, Stat } from '../../components/dashboard/Card.jsx'
import { Button, Drawer, PageHeader, StatusPill, useToast } from '../../components/dashboard/ui.jsx'
import Async from '../../components/dashboard/Async.jsx'
import BarChart from '../../components/dashboard/BarChart.jsx'
import HBarList from '../../components/dashboard/HBarList.jsx'
import LineChart from '../../components/dashboard/LineChart.jsx'
import { ErrorText } from '../../components/ui/Field.jsx'
import { FormGrid, initForm, toPayload, validate } from '../../components/crm/fields.jsx'
import { PERIOD_FIELDS, PROGRESS_FIELDS } from '../../constants/progressFields.js'
import useApi from '../../hooks/useApi.js'
import { errorMessage, fieldErrors, get, put } from '../../api/client.js'
import { formatDate, formatINR } from '../../utils/format.js'

const FIELDS = [...PERIOD_FIELDS, ...PROGRESS_FIELDS]

const TOOL_NAMES = {
  pitch_deck_review: 'Pitch deck review', marketing_plan: 'Marketing plan', competitor_analysis: 'Competitor analysis', idea_validation: 'Idea validation',
  market_research: 'Market research', gtm_strategy: 'Go-to-market strategy', swot_analysis: 'SWOT analysis', financial_projections: 'Financial projections',
}

// Everything the startup did on the platform (works without an incubator), then the incubator reports if it has one
export default function Progress() {
  const activity = useApi(() => get('/startups/me/activity-report').then((r) => r.data))
  return (
    <div>
      <PageHeader title="Progress report" subtitle="A summary of your journey on FounderSpace: mentoring, reports, investors, grants and events." />
      <Async state={activity}>
        {(a) => (
          <div className="grid gap-8">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <Card><Stat value={a.sessions.total} label="Mentoring sessions" /><p className="mt-2 text-sm text-ink-soft">{a.sessions.completed} completed, {a.sessions.upcoming} upcoming</p></Card>
              <Card><Stat value={a.reports.total} label="Reports generated" /><p className="mt-2 text-sm text-ink-soft">AI reports from the tools</p></Card>
              <Card><Stat value={a.investors.connected} label="Investors connected" /><p className="mt-2 text-sm text-ink-soft">{a.investors.pending} request(s) pending</p></Card>
              <Card><Stat value={a.grants.applied} label="Grants applied" /><p className="mt-2 text-sm text-ink-soft">{a.grants.approved} approved, {a.grants.inReview} in review</p></Card>
              <Card><Stat value={a.events.registered} label="Events registered" /><p className="mt-2 text-sm text-ink-soft">{a.events.attended} attended</p></Card>
              <Card><Stat value={a.learning.videosPurchased} label="Videos bought" /></Card>
              <Card><Stat value={a.metricsLogged} label="Metric entries logged" /></Card>
              <Card><Stat value={Object.keys(a.reports.byTool).length} label="Tools used" /><p className="mt-2 text-sm text-ink-soft">of 8</p></Card>
            </div>
            <Charts charts={a.charts} />
            <div className="grid gap-5 lg:grid-cols-2">
              <Card title="Reports by tool">
                {Object.keys(a.reports.byTool).length === 0 ? <Empty>No reports yet. Open Tools to generate your first one.</Empty> : (
                  <ul className="divide-y divide-line">
                    {Object.entries(a.reports.byTool).map(([type, n]) => (
                      <li key={type} className="flex items-center justify-between py-2.5 text-sm"><span className="text-ink">{TOOL_NAMES[type] || type}</span><span className="font-semibold text-ink">{n}</span></li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card title="Recent activity">
                {a.activity.length === 0 ? <Empty>Nothing yet. Your sessions, reports, investor connections and grant applications will appear here.</Empty> : (
                  <ul className="divide-y divide-line">
                    {a.activity.map((x, i) => (
                      <li key={i} className="flex items-start justify-between gap-4 py-2.5 text-sm"><span className="text-ink">{x.text}</span><span className="shrink-0 text-ink-soft">{formatDate(x.at)}</span></li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
            {a.startup.incubated && <IncubatorReports />}
          </div>
        )}
      </Async>
    </div>
  )
}

const KINDS = [['sessions', 'Mentoring sessions'], ['reports', 'Reports generated'], ['investors', 'Investor connections'], ['grants', 'Grant applications'], ['events', 'Event registrations']]

// Graphs of the same numbers: activity per month, what kind of activity, and the metrics the startup logged
function Charts({ charts }) {
  const monthly = charts?.monthly ?? []
  const metrics = charts?.metrics ?? []
  const totalActivity = monthly.reduce((t, m) => t + m.total, 0)
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Activity in the last 6 months">
        {totalActivity === 0 ? <Empty>No activity yet. Sessions, reports, investor connections, grants and events will be charted here.</Empty> : (
          <BarChart ariaLabel="Platform activity per month" height={180} data={monthly.map((m) => ({ label: m.label, value: m.total }))} />
        )}
      </Card>
      <Card title="What you spent time on">
        {totalActivity === 0 ? <Empty>Nothing to show yet.</Empty> : (
          <HBarList ariaLabel="Activity by kind, last 6 months" rows={KINDS.map(([k, label]) => ({ label, value: monthly.reduce((t, m) => t + m[k], 0) }))} />
        )}
      </Card>
      <Card title="Revenue and expenses" className="lg:col-span-2">
        {metrics.length < 2 ? <Empty>Log your monthly metrics for at least two months to see the trend.</Empty> : (
          <div className="grid gap-8 lg:grid-cols-2">
            <LineChart ariaLabel="Revenue and expenses by month" labels={metrics.map((m) => m.label)} format={(v) => formatINR(Math.round(v))}
              series={[{ name: 'Revenue', color: '#2563eb', values: metrics.map((m) => m.revenue) }, { name: 'Expenses', color: '#d97706', values: metrics.map((m) => m.expenses) }]} />
            <LineChart ariaLabel="Customers by month" labels={metrics.map((m) => m.label)}
              series={[{ name: 'Customers', color: '#059669', values: metrics.map((m) => m.customers) }]} />
          </div>
        )}
      </Card>
    </div>
  )
}

function IncubatorReports() {
  const state = useApi(() => get('/startups/me/progress').then((r) => ({ list: r.data, incubator: r.incubator?.name })))
  const [editing, setEditing] = useState(null)
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-bold text-ink">Reports to your incubator</h2>
        {state.data && <Button onClick={() => setEditing({})}>New report</Button>}
      </div>
      <p className="mb-5 text-ink-soft">Share your numbers with your incubator every month or quarter. They review them, may ask for a correction, and use the approved figures to track your progress.</p>
      <Async state={state}>
        {({ list, incubator }) => (
          <Card title={incubator ? `Reports to ${incubator}` : 'Reports'}>
            {list.length === 0 ? <Empty>You have not sent a report yet. Start one with "New report".</Empty> : (
              <ul className="divide-y divide-line">
                {list.map((r) => (
                  <li key={r._id} className="py-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div><p className="font-display text-lg font-bold text-ink">{r.periodKey}</p><p className="text-sm text-ink-soft">{r.submittedAt ? `Sent ${formatDate(r.submittedAt)}` : 'Not sent yet'}</p></div>
                      <div className="flex items-center gap-3">
                        <StatusPill status={r.status} />
                        {['draft', 'correction_requested'].includes(r.status) && <Button size="sm" variant="secondary" onClick={() => setEditing(r)}>{r.status === 'draft' ? 'Continue' : 'Correct and resend'}</Button>}
                      </div>
                    </div>
                    {r.correctionNote && <p className="mt-2 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-800">Your incubator asked for a correction: {r.correctionNote}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </Async>
      {editing && <Editor report={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); state.reload() }} />}
    </div>
  )
}

function Editor({ report, onClose, onSaved }) {
  const toast = useToast()
  const existing = Boolean(report._id)
  const [form, setForm] = useState(() => initForm(FIELDS, report))
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async (submit) => {
    const e = validate(PERIOD_FIELDS, form)
    setErrors(e)
    if (Object.keys(e).length) return setError('Choose the reporting period.')
    setBusy(true)
    setError('')
    try {
      await put('/startups/me/progress', { ...toPayload(FIELDS, form), submit })
      toast(submit ? 'Report sent to your incubator' : 'Draft saved')
      onSaved()
    } catch (err) {
      setError(errorMessage(err))
      setErrors(fieldErrors(err))
    } finally {
      setBusy(false)
    }
    return undefined
  }
  const fields = existing ? FIELDS.map((f) => (['periodType', 'year', 'month', 'quarter'].includes(f.key) ? { ...f, readOnly: true } : f)) : FIELDS
  return (
    <Drawer open width="wide" onClose={onClose} title={existing ? `Report for ${report.periodKey}` : 'New progress report'} subtitle="Fill in what applies to you. Leave the rest empty."
      footer={(<>{error && <div className="mr-auto self-center"><ErrorText>{error}</ErrorText></div>}<Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="secondary" disabled={busy} onClick={() => send(false)}>Save draft</Button><Button disabled={busy} onClick={() => send(true)}>{busy ? 'Sending...' : 'Send to incubator'}</Button></>)}>
      <FormGrid fields={fields} form={form} setForm={setForm} errors={errors} />
    </Drawer>
  )
}
