import { useState } from 'react'
import { Badge, Card, Empty, Stat } from '../../components/dashboard/Card.jsx'
import { Chips, Detail, Drawer, PageHeader, SearchInput, Tabs, Button } from '../../components/dashboard/ui.jsx'
import Async from '../../components/dashboard/Async.jsx'
import useApi from '../../hooks/useApi.js'
import useDebounced from '../../hooks/useDebounced.js'
import { get } from '../../api/client.js'
import { TOOLS } from '../../constants/tools.js'
import { formatDate, formatDateTime, formatINR, humanize } from '../../utils/format.js'

const BASE = '/admin/activity'
const money = (n) => formatINR(Math.round((n || 0) * 100) / 100)
const toolName = (type) => TOOLS.find((t) => t.type === type)?.name || humanize(type)
const ROLES = [{ id: '', label: 'Everyone' }, { id: 'startup', label: 'Startups' }, { id: 'mentor', label: 'Mentors' }, { id: 'investor', label: 'Investors' }]
const PURPOSES = [{ id: '', label: 'All' }, { id: 'tool_report', label: 'Tool reports' }, { id: 'video', label: 'Videos' }, { id: 'series', label: 'Series' }, { id: 'event', label: 'Events' }]
const PAY_TONE = { paid: 'success', failed: 'danger', created: 'neutral', refunded: 'warning' }

// Who uses what: usage per tool, per user, and every payment, with search
export default function AdminActivity() {
  const [tab, setTab] = useState('overview')
  const [openUser, setOpenUser] = useState(null)
  const [openTool, setOpenTool] = useState(null)
  return (
    <div>
      <PageHeader title="Activity" subtitle="What startups, mentors and investors do on Startup Toolkit: tool usage, payments, sessions and connections." />
      <Tabs
        tabs={[{ id: 'overview', label: 'Overview' }, { id: 'users', label: 'Users' }, { id: 'tools', label: 'Tools' }, { id: 'payments', label: 'Payments' }]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'overview' && <Overview onTool={(t) => { setOpenTool(t); setTab('tools') }} />}
      {tab === 'users' && <Users onOpen={setOpenUser} />}
      {tab === 'tools' && <Tools initial={openTool} onOpenUser={setOpenUser} />}
      {tab === 'payments' && <Payments onOpenUser={setOpenUser} />}
      <UserDrawer id={openUser} onClose={() => setOpenUser(null)} />
    </div>
  )
}

function Overview({ onTool }) {
  const state = useApi(() => get(`${BASE}/overview`).then((r) => r.data))
  return (
    <Async state={state}>
      {(d) => (
        <div className="grid gap-6">
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
            <Card><Stat value={d.users.startup || 0} label="Startups" /></Card>
            <Card><Stat value={d.users.mentor || 0} label="Mentors" /></Card>
            <Card><Stat value={d.users.investor || 0} label="Investors" /></Card>
            <Card><Stat value={money(d.revenue)} label="Total paid in" /></Card>
            <Card><Stat value={d.active.last7Days} label="Signed in, last 7 days" /></Card>
            <Card><Stat value={d.active.last30Days} label="Signed in, last 30 days" /></Card>
            <Card><Stat value={d.tools.reduce((t, x) => t + x.completed, 0)} label="Reports generated" /></Card>
            <Card><Stat value={d.tools.reduce((t, x) => t + x.failed, 0)} label="Reports failed" /></Card>
          </div>
          <Card title="Tool usage">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-line text-left text-ink-soft"><th className="py-2 pr-4 font-medium">Tool</th><th className="py-2 pr-4 font-medium">Reports</th><th className="py-2 pr-4 font-medium">Failed</th><th className="py-2 pr-4 font-medium">Startups</th><th className="py-2" /></tr></thead>
              <tbody className="divide-y divide-line">
                {d.tools.map((t) => (
                  <tr key={t.type}>
                    <td className="py-2.5 pr-4 font-medium text-ink">{toolName(t.type)}</td>
                    <td className="py-2.5 pr-4 tabular-nums">{t.completed}</td>
                    <td className="py-2.5 pr-4 tabular-nums">{t.failed}</td>
                    <td className="py-2.5 pr-4 tabular-nums">{t.startups}</td>
                    <td className="py-2.5 text-right"><Button size="sm" variant="secondary" onClick={() => onTool(t.type)}>Who used it</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card title="Payments received">
            <div className="grid gap-4 sm:grid-cols-4">
              {PURPOSES.slice(1).map((p) => (
                <div key={p.id}>
                  <p className="font-display text-2xl font-bold text-ink">{money(d.payments[p.id]?.amount)}</p>
                  <p className="text-sm text-ink-soft">{p.label} ({d.payments[p.id]?.count || 0})</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </Async>
  )
}

function Pager({ pagination, page, setPage }) {
  if (!pagination || pagination.totalPages <= 1) return null
  return (
    <div className="mt-4 flex items-center justify-end gap-3 text-sm text-ink-soft">
      <Button size="sm" variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
      Page {page} of {pagination.totalPages}
      <Button size="sm" variant="secondary" disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
    </div>
  )
}

function statsLine(u) {
  const s = u.stats || {}
  if (u.role === 'startup') return `${s.reports ?? 0} reports · ${s.sessions ?? 0} sessions · ${s.investorConnections ?? 0} investor connections · paid ${money(s.payments)}`
  if (u.role === 'mentor') return `${s.videos ?? 0} videos · ${s.sessions ?? 0} sessions · ${s.sales ?? 0} sales · earned ${money(s.earned)}`
  if (u.role === 'investor') return `${s.shortlisted ?? 0} shortlisted · ${s.connections ?? 0} connections`
  return ''
}

function Users({ onOpen }) {
  const [role, setRole] = useState('')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('recent')
  const [page, setPage] = useState(1)
  const search = useDebounced(q)
  const state = useApi(() => get(`${BASE}/users`, { role: role || undefined, q: search || undefined, sort, page, limit: 20 }), [role, search, sort, page])
  return (
    <div>
      <div className="mb-5 grid gap-3 lg:grid-cols-[1fr_auto] lg:items-center">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Search by name, email or startup name" />
        <Chips options={ROLES} value={role} onChange={(v) => { setRole(v); setPage(1) }} />
      </div>
      <div className="mb-3 flex justify-end"><Chips options={[{ id: 'recent', label: 'Recently active' }, { id: 'joined', label: 'Newest' }]} value={sort} onChange={(v) => { setSort(v); setPage(1) }} /></div>
      <Async state={state}>
        {({ data, pagination }) => (
          <Card>
            {data.length === 0 ? <Empty>No users match.</Empty> : (
              <ul className="divide-y divide-line">
                {data.map((u) => (
                  <li key={u._id}>
                    <button type="button" onClick={() => onOpen(u._id)} className="flex w-full flex-wrap items-center justify-between gap-3 py-3.5 text-left hover:bg-brand-soft/60">
                      <div className="min-w-0">
                        <p className="font-medium text-ink">{u.stats?.startup?.name || u.name} <Badge>{humanize(u.role)}</Badge></p>
                        <p className="text-sm text-ink-soft">{u.email}</p>
                        <p className="mt-0.5 text-sm text-ink-soft">{statsLine(u)}</p>
                      </div>
                      <p className="text-sm text-ink-soft">{u.lastLoginAt ? `Last seen ${formatDate(u.lastLoginAt)}` : 'Never signed in'}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Pager pagination={pagination} page={page} setPage={setPage} />
          </Card>
        )}
      </Async>
    </div>
  )
}

function Tools({ initial, onOpenUser }) {
  const [type, setType] = useState(initial || TOOLS[0].type)
  const [page, setPage] = useState(1)
  const state = useApi(() => get(`${BASE}/tools/${type}`, { page, limit: 25 }), [type, page])
  return (
    <div>
      <div className="mb-5"><Chips options={TOOLS.map((t) => ({ id: t.type, label: t.name }))} value={type} onChange={(v) => { setType(v); setPage(1) }} /></div>
      <Async state={state}>
        {({ data, pagination }) => (
          <Card title={`Startups that used ${toolName(type)}`}>
            {data.length === 0 ? <Empty>No startup has used this tool yet.</Empty> : (
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line text-left text-ink-soft"><th className="py-2 pr-4 font-medium">Startup</th><th className="py-2 pr-4 font-medium">Reports</th><th className="py-2 pr-4 font-medium">Failed</th><th className="py-2 pr-4 font-medium">Paid</th><th className="py-2 font-medium">Last used</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {data.map((r) => (
                    <tr key={r.startupId} className="cursor-pointer hover:bg-brand-soft/60" onClick={() => r.userId && onOpenUser(r.userId)}>
                      <td className="py-2.5 pr-4"><p className="font-medium text-ink">{r.name || 'Deleted startup'}</p><p className="text-xs text-ink-soft">{r.email}</p></td>
                      <td className="py-2.5 pr-4 tabular-nums">{r.completed}</td>
                      <td className="py-2.5 pr-4 tabular-nums">{r.failed}</td>
                      <td className="py-2.5 pr-4 tabular-nums">{money(r.paid)}</td>
                      <td className="py-2.5 text-ink-soft">{formatDate(r.lastUsed)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <Pager pagination={pagination} page={page} setPage={setPage} />
          </Card>
        )}
      </Async>
    </div>
  )
}

function Payments({ onOpenUser }) {
  const [purpose, setPurpose] = useState('')
  const [status, setStatus] = useState('paid')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const search = useDebounced(q)
  const state = useApi(() => get(`${BASE}/payments`, { purpose: purpose || undefined, status: status || undefined, q: search || undefined, page, limit: 30 }), [purpose, status, search, page])
  return (
    <div>
      <div className="mb-4 grid gap-3 lg:grid-cols-[1fr_auto] lg:items-center">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Search by payer name, email or startup name" />
        <Chips options={PURPOSES} value={purpose} onChange={(v) => { setPurpose(v); setPage(1) }} />
      </div>
      <div className="mb-4"><Chips options={[{ id: 'paid', label: 'Paid' }, { id: 'failed', label: 'Failed' }, { id: 'created', label: 'Not completed' }, { id: '', label: 'Any status' }]} value={status} onChange={(v) => { setStatus(v); setPage(1) }} /></div>
      <Async state={state}>
        {({ data, summary, pagination }) => (
          <Card title={`${summary?.paidCount ?? 0} paid, ${money(summary?.paidTotal)}`}>
            {data.length === 0 ? <Empty>No payments match.</Empty> : (
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line text-left text-ink-soft"><th className="py-2 pr-4 font-medium">Who</th><th className="py-2 pr-4 font-medium">For</th><th className="py-2 pr-4 font-medium">Amount</th><th className="py-2 pr-4 font-medium">Status</th><th className="py-2 font-medium">Date</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {data.map((p) => (
                    <tr key={p._id} className="cursor-pointer hover:bg-brand-soft/60" onClick={() => p.user && onOpenUser(p.user._id)}>
                      <td className="py-2.5 pr-4"><p className="font-medium text-ink">{p.startupName || p.user?.name}</p><p className="text-xs text-ink-soft">{p.user?.email}</p></td>
                      <td className="py-2.5 pr-4"><p className="text-ink">{p.description || humanize(p.purpose)}</p><p className="text-xs text-ink-soft">{humanize(p.purpose)}</p></td>
                      <td className="py-2.5 pr-4 font-medium tabular-nums">{money(p.amount)}</td>
                      <td className="py-2.5 pr-4"><Badge tone={PAY_TONE[p.status]}>{humanize(p.status)}</Badge></td>
                      <td className="py-2.5 text-ink-soft">{formatDateTime(p.paidAt || p.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <Pager pagination={pagination} page={page} setPage={setPage} />
          </Card>
        )}
      </Async>
    </div>
  )
}

const KIND_LABEL = { tool: 'Tool', payment: 'Payment', session: 'Session', investor: 'Investor', grant: 'Grant', event: 'Event', purchase: 'Purchase', video: 'Video', sale: 'Sale', shortlist: 'Shortlist', login: 'Sign-in', signup: 'Sign-up' }

function UserDrawer({ id, onClose }) {
  const state = useApi(() => (id ? get(`${BASE}/users/${id}`).then((r) => r.data) : Promise.resolve(null)), [id])
  const d = state.data
  return (
    <Drawer open={Boolean(id)} width="wide" title={d?.startup?.name || d?.user?.name || 'User'} subtitle={d ? `${humanize(d.user.role)} · ${d.user.email}` : ''} onClose={onClose}>
      {id && (
        <Async state={state}>
          {(data) => data && (
            <div className="grid gap-6">
              <dl className="grid gap-2">
                <Detail label="Joined">{formatDate(data.user.createdAt)}</Detail>
                <Detail label="Last sign-in">{data.user.lastLoginAt ? formatDateTime(data.user.lastLoginAt) : 'Never'}</Detail>
                <Detail label="Status">{humanize(data.user.status)}</Detail>
                {data.startup && <Detail label="Startup">{[data.startup.name, humanize(data.startup.sector), humanize(data.startup.stage)].filter(Boolean).join(' · ')}</Detail>}
                <Detail label="Total paid">{money(data.totals.paid)} ({data.totals.payments} payments)</Detail>
                <Detail label="Reports generated">{data.totals.reports}</Detail>
              </dl>
              {Object.keys(data.totals.toolsByType).length > 0 && (
                <div>
                  <p className="mb-2 text-sm font-semibold text-ink">Tools used</p>
                  <ul className="grid gap-1 text-sm">
                    {Object.entries(data.totals.toolsByType).map(([t, n]) => <li key={t} className="flex justify-between"><span>{toolName(t)}</span><span className="font-medium">{n}</span></li>)}
                  </ul>
                </div>
              )}
              <div>
                <p className="mb-2 text-sm font-semibold text-ink">Activity log</p>
                <ul className="divide-y divide-line">
                  {data.timeline.map((x, i) => (
                    <li key={i} className="flex items-start justify-between gap-4 py-2.5 text-sm">
                      <span className="text-ink"><Badge>{KIND_LABEL[x.kind] || x.kind}</Badge> <span className="ml-1.5">{x.text}</span></span>
                      <span className="shrink-0 text-ink-soft">{formatDate(x.at)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </Async>
      )}
    </Drawer>
  )
}
