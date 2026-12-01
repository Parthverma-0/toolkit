import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, Empty } from '../../../components/dashboard/Card.jsx'
import { Drawer, PageHeader } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import HBarList from '../../../components/dashboard/HBarList.jsx'
import { Select, TextInput } from '../../../components/ui/Field.jsx'
import { CRM_BASE, useCrm } from '../../../components/crm/CrmContext.jsx'
import { SECTORS, STAGES } from '../../../constants/startup.js'
import { STARTUP_STATUSES, opts } from '../../../constants/crm.js'
import useApi from '../../../hooks/useApi.js'
import { get } from '../../../api/client.js'
import { formatDate, formatINR, formatINRShort, humanize } from '../../../utils/format.js'

const fyOptions = () => {
  const now = new Date()
  const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
  return Array.from({ length: 6 }, (_, i) => {
    const y = start - i
    return { id: `${y}-${String((y + 1) % 100).padStart(2, '0')}`, label: `FY ${y}-${String((y + 1) % 100).padStart(2, '0')}` }
  })
}
const yearOptions = () => Array.from({ length: 6 }, (_, i) => ({ id: String(new Date().getFullYear() - i), label: String(new Date().getFullYear() - i) }))
const any = (label, list) => [{ id: '', label }, ...list]
const display = (kpi) => (kpi.format === 'inr' ? formatINRShort(kpi.value) : kpi.value.toLocaleString('en-IN'))
const rows = (list, fn = humanize) => (list ?? []).map((d) => ({ label: fn(d.id), value: d.value }))

const TYPE_LABEL = {
  review: 'Review', mentor_meeting: 'Mentor meeting', event: 'Event', reporting_deadline: 'Reporting deadline', agreement_renewal: 'Agreement renewal',
  milestone: 'Milestone', pending_documentation: 'Documentation', task: 'Task',
}

export default function Dashboard() {
  const { lookups } = useCrm()
  const [filters, setFilters] = useState({})
  const [kpi, setKpi] = useState(null)
  const key = JSON.stringify(filters)
  const state = useApi(() => get(`${CRM_BASE}/dashboard`, filters).then((r) => r.data), [key])
  const set = (k, v) => setFilters((f) => ({ ...f, [k]: v || undefined }))
  const fyYear = (v) => setFilters((f) => ({ ...f, fy: v || undefined, year: undefined }))
  const calYear = (v) => setFilters((f) => ({ ...f, year: v || undefined, fy: undefined }))

  return (
    <div>
      <PageHeader title="Dashboard" subtitle={`${lookups.incubator.name}: a snapshot of the incubator's performance. Select any figure to see the records behind it.`} />

      <Card className="mb-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Filter label="Financial year"><Select value={filters.fy ?? ''} options={any('All years', fyOptions())} onChange={(e) => fyYear(e.target.value)} /></Filter>
          <Filter label="Calendar year"><Select value={filters.year ?? ''} options={any('All years', yearOptions())} onChange={(e) => calYear(e.target.value)} /></Filter>
          <Filter label="Government scheme"><Select value={filters.scheme ?? ''} options={any('All schemes', lookups.schemes.map((s) => ({ id: s._id, label: s.name })))} onChange={(e) => set('scheme', e.target.value)} /></Filter>
          <Filter label="Programme manager"><Select value={filters.manager ?? ''} options={any('All managers', (state.data?.managers ?? lookups.members).map((m) => ({ id: m._id, label: m.name })))} onChange={(e) => set('manager', e.target.value)} /></Filter>
          <Filter label="Sector"><Select value={filters.sector ?? ''} options={any('All sectors', SECTORS)} onChange={(e) => set('sector', e.target.value)} /></Filter>
          <Filter label="Stage"><Select value={filters.stage ?? ''} options={any('All stages', STAGES)} onChange={(e) => set('stage', e.target.value)} /></Filter>
          <Filter label="Startup status"><Select value={filters.status ?? ''} options={any('All statuses', opts(STARTUP_STATUSES))} onChange={(e) => set('status', e.target.value)} /></Filter>
          <Filter label="Date range">
            <div className="flex gap-2">
              <TextInput type="date" aria-label="From" value={filters.from ?? ''} onChange={(e) => set('from', e.target.value)} />
              <TextInput type="date" aria-label="To" value={filters.to ?? ''} onChange={(e) => set('to', e.target.value)} />
            </div>
          </Filter>
        </div>
        {Object.keys(filters).some((k) => filters[k]) && (
          <button type="button" onClick={() => setFilters({})} className="mt-4 text-sm font-semibold text-brand hover:text-brand-dark">Clear filters</button>
        )}
      </Card>

      <Async state={state}>
        {(d) => (
          <div className="grid gap-6">
            <section aria-label="Institutional overview">
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
                {d.kpis.map((k) => (
                  <button key={k.key} type="button" onClick={() => setKpi(k)}
                    className="rounded-xl border border-line bg-white p-4 text-left shadow-[0_4px_16px_-6px_rgba(15,23,42,0.08)] transition hover:border-glow focus-visible:outline-2 focus-visible:outline-brand">
                    <p className="font-display text-2xl leading-tight sm:text-[28px] font-bold tracking-tight text-ink">{display(k)}</p>
                    <p className="mt-1 text-sm leading-snug text-ink-soft">{k.label}</p>
                  </button>
                ))}
              </div>
            </section>

            <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
              <Chart title="Startup status" data={d.portfolio.status} />
              <Chart title="Sector distribution" data={d.portfolio.sector} />
              <Chart title="Incorporation status" data={d.portfolio.incorporation} />
              <Chart title="Geographical distribution" data={d.portfolio.geography} fmt={(x) => x} />
              <Chart title="Stage distribution" data={d.portfolio.stage} />
              <Chart title="Funding stage" data={d.portfolio.funding} />
              <Card title="Startup performance comparison">
                {d.portfolio.performance.length === 0 ? <Empty>Health scores appear once progress reports are approved.</Empty>
                  : <HBarList ariaLabel="Health score by startup" rows={d.portfolio.performance.map((p) => ({ label: p.id, value: p.value }))} format={(v) => `${v}/100`} />}
              </Card>
              <Card title="Survival and discontinuation">
                <Survival s={d.portfolio.survival} />
              </Card>
            </div>

            <Card title="Government programmes" to="/incubator/schemes">
              <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr_1fr]">
                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                  <Mini label="Active schemes" value={d.schemes.active} />
                  <Mini label="Completed schemes" value={d.schemes.completed} />
                  <Mini label="Applications submitted" value={d.schemes.applicationsSubmitted} />
                  <Mini label="Under evaluation" value={d.schemes.underEvaluation} />
                  <Mini label="Awaiting approval" value={d.schemes.awaitingApproval} />
                  <Mini label="Financial utilisation" value={`${d.schemes.utilisation.percent}%`} note={`${formatINRShort(d.schemes.utilisation.utilised)} of ${formatINRShort(d.schemes.utilisation.received)} received`} />
                </dl>
                <div>
                  <h3 className="mb-3 text-sm font-semibold text-ink">Reporting deadlines</h3>
                  {d.schemes.reportingDeadlines.length === 0 ? <p className="text-sm text-ink-soft">No pending deadlines.</p> : (
                    <ul className="grid gap-2 text-sm">
                      {d.schemes.reportingDeadlines.map((r) => (
                        <li key={`${r.schemeId}${r.dueDate}${r.title}`} className="flex justify-between gap-3">
                          <Link to={`/incubator/schemes/${r.schemeId}`} className="truncate text-ink hover:text-brand">{r.scheme}{r.title ? `: ${r.title}` : ''}</Link>
                          <span className={`shrink-0 ${r.daysLeft < 0 ? 'text-red-600' : 'text-ink-soft'}`}>{formatDate(r.dueDate)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <h3 className="mb-3 text-sm font-semibold text-ink">Beneficiaries by programme</h3>
                  {d.schemes.beneficiaries.length === 0 ? <p className="text-sm text-ink-soft">No beneficiaries linked yet.</p>
                    : <HBarList ariaLabel="Beneficiaries by programme" rows={d.schemes.beneficiaries.map((b) => ({ label: b.id, value: b.value }))} />}
                </div>
              </div>
            </Card>

            <Card title="Upcoming activities">
              {d.upcoming.length === 0 ? <Empty>Nothing scheduled.</Empty> : (
                <ul className="divide-y divide-line">
                  {d.upcoming.map((u) => (
                    <li key={`${u.type}${u.title}${u.date}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                      <span className="w-40 shrink-0 text-xs font-semibold tracking-wide text-brand uppercase">{TYPE_LABEL[u.type] ?? humanize(u.type)}</span>
                      <Link to={`/incubator/${u.link}`} className="min-w-0 flex-1 truncate text-base text-ink hover:text-brand">{u.title}</Link>
                      <span className="text-sm text-ink-soft">{u.detail}</span>
                      <span className="w-24 text-right text-sm text-ink-soft">{formatDate(u.date)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        )}
      </Async>

      <KpiDrawer kpi={kpi} filters={filters} onClose={() => setKpi(null)} />
    </div>
  )
}

const Filter = ({ label, children }) => (
  <label className="grid gap-1.5 text-sm font-medium text-ink-soft">{label}{children}</label>
)

function Chart({ title, data, fmt = humanize }) {
  return (
    <Card title={title}>
      {data.length === 0 ? <Empty>No data yet.</Empty> : <HBarList ariaLabel={title} rows={rows(data.slice(0, 8), fmt)} />}
    </Card>
  )
}

const Mini = ({ label, value, note }) => (
  <div>
    <dt className="text-ink-soft">{label}</dt>
    <dd className="font-display text-2xl font-bold text-ink">{value}</dd>
    {note && <p className="text-xs text-ink-soft">{note}</p>}
  </div>
)

function Survival({ s }) {
  if (!s.onboarded) return <Empty>Survival rates appear once startups are onboarded.</Empty>
  return (
    <div className="grid gap-4 text-sm">
      <div className="grid grid-cols-2 gap-4">
        <Mini label="Survival rate" value={`${s.survivalRate}%`} />
        <Mini label="Discontinuation rate" value={`${s.discontinuationRate}%`} />
      </div>
      <p className="text-ink-soft">{s.onboarded} onboarded · {s.ceased} discontinued · {s.dormant} dormant</p>
    </div>
  )
}

function KpiDrawer({ kpi, filters, onClose }) {
  const state = useApi(() => (kpi ? get(`${CRM_BASE}/dashboard/kpi/${kpi.key}`, filters).then((r) => r.data) : Promise.resolve(null)), [kpi?.key, JSON.stringify(filters)])
  return (
    <Drawer open={Boolean(kpi)} onClose={onClose} width="wide" title={kpi?.label ?? ''} subtitle={state.data ? `${state.data.format === 'inr' ? formatINR(state.data.total) : state.data.total} in total` : undefined}>
      {kpi && (
        <Async state={state}>
          {(d) => (!d || d.rows.length === 0 ? <Empty>No records behind this figure.</Empty> : (
            <ul className="divide-y divide-line">
              {d.rows.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <Link to={`/incubator/${r.link}`} onClick={onClose} className="block truncate font-medium text-ink hover:text-brand">{r.title}</Link>
                    <p className="text-sm text-ink-soft">{r.subtitle}</p>
                  </div>
                  {r.amount !== undefined && <span className="shrink-0 font-medium text-ink tabular-nums">{d.format === 'inr' ? formatINR(r.amount) : r.amount}</span>}
                </li>
              ))}
            </ul>
          ))}
        </Async>
      )}
    </Drawer>
  )
}
