import { useState } from 'react'
import { Badge, Card, Empty, Stat } from '../../components/dashboard/Card.jsx'
import { Chips, Detail, Drawer, PageHeader, SearchInput, Tabs, Button } from '../../components/dashboard/ui.jsx'
import Async from '../../components/dashboard/Async.jsx'
import useApi from '../../hooks/useApi.js'
import useDebounced from '../../hooks/useDebounced.js'
import { Field, TextInput } from '../../components/ui/Field.jsx'
import { useToast } from '../../components/dashboard/ui.jsx'
import { del, download, errorMessage, get, patch } from '../../api/client.js'
import { TOOLS } from '../../constants/tools.js'
import { formatDate, formatDateTime, formatINR, humanize } from '../../utils/format.js'

const BASE = '/admin/activity'
const money = (n) => formatINR(Math.round((n || 0) * 100) / 100)
const toolName = (type) => TOOLS.find((t) => t.type === type)?.name || humanize(type)
const ROLES = [{ id: '', label: 'Everyone' }, { id: 'startup', label: 'Startups' }, { id: 'mentor', label: 'Mentors' }, { id: 'investor', label: 'Investors' }]
const PURPOSES = [{ id: '', label: 'All' }, { id: 'tool_report', label: 'Tool reports' }, { id: 'video', label: 'Videos' }, { id: 'series', label: 'Series' }, { id: 'event', label: 'Events' }]
const PAY_TONE = { paid: 'success', failed: 'danger', created: 'neutral', refunded: 'warning' }

// Who uses what: usage per tool, per user, and every payment, with search
// Downloads the CSV for a tab with the filters currently applied
function ExportButton({ kind, params, label }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = async () => {
    if (busy) return
    setBusy(true)
    try {
      await download(`${BASE}/export/${kind}`, `${kind}.csv`, params)
      toast('Download started')
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setBusy(false)
    }
  }
  return <Button size="sm" variant="secondary" disabled={busy} onClick={run}>{busy ? 'Preparing...' : label}</Button>
}

export default function AdminActivity() {
  const [tab, setTab] = useState('overview')
  const [openUser, setOpenUser] = useState(null)
  const [openTool, setOpenTool] = useState(null)
  const [version, setVersion] = useState(0) // bumps after a suspend / delete so the list refreshes
  return (
    <div>
      <PageHeader title="Users and activity" subtitle="Everything each user did on Startup Toolkit, with the power to suspend or delete any account." />
      <Tabs
        tabs={[{ id: 'overview', label: 'Overview' }, { id: 'users', label: 'Users' }, { id: 'tools', label: 'Tools' }, { id: 'payments', label: 'Payments' }]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'overview' && <Overview onTool={(t) => { setOpenTool(t); setTab('tools') }} />}
      {tab === 'users' && <Users key={version} onOpen={setOpenUser} />}
      {tab === 'tools' && <Tools initial={openTool} onOpenUser={setOpenUser} />}
      {tab === 'payments' && <Payments onOpenUser={setOpenUser} />}
      <UserDrawer id={openUser} onClose={() => setOpenUser(null)} onChanged={() => setVersion((v) => v + 1)} />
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
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <ExportButton kind="users" params={{ role: role || undefined, q: search || undefined }} label="Download contacts and activity (CSV)" />
        <Chips options={[{ id: 'recent', label: 'Recently active' }, { id: 'joined', label: 'Newest' }]} value={sort} onChange={(v) => { setSort(v); setPage(1) }} />
      </div>
      <Async state={state}>
        {({ data, pagination }) => (
          <Card>
            {data.length === 0 ? <Empty>No users match.</Empty> : (
              <ul className="divide-y divide-line">
                {data.map((u) => (
                  <li key={u._id}>
                    <button type="button" onClick={() => onOpen(u._id)} className="flex w-full flex-wrap items-center justify-between gap-3 py-3.5 text-left hover:bg-brand-soft/60">
                      <div className="min-w-0">
                        <p className="font-medium text-ink">{u.stats?.startup?.name || u.name} <Badge>{humanize(u.role)}</Badge> {u.status !== 'active' && <Badge tone="danger">{humanize(u.status)}</Badge>}</p>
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
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Chips options={TOOLS.map((t) => ({ id: t.type, label: t.name }))} value={type} onChange={(v) => { setType(v); setPage(1) }} />
        <div className="flex gap-2">
          <ExportButton kind="tools" params={{ type }} label="Download this tool (CSV)" />
          <ExportButton kind="tools" params={{}} label="Download all tools (CSV)" />
        </div>
      </div>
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

const KIND_LABEL = { support: 'Support', admin: 'Admin', tool: 'Tool', payment: 'Payment', session: 'Session', investor: 'Investor', grant: 'Grant', event: 'Event', purchase: 'Purchase', video: 'Video', sale: 'Sale', shortlist: 'Shortlist', login: 'Sign-in', signup: 'Sign-up' }

// Suspend / reactivate / permanently delete, each recorded in the admin audit trail
function AccountControls({ data, onChanged, onDeleted }) {
  const toast = useToast()
  const { user } = data
  const [mode, setMode] = useState(null) // 'suspend' | 'delete'
  const [reason, setReason] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (user.role === 'admin') return null
  const suspended = user.status === 'suspended'

  const run = async (fn, message, done) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      toast(message)
      setMode(null)
      setReason('')
      setConfirm('')
      done()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-ink">Account: <Badge tone={suspended ? 'danger' : 'success'}>{humanize(user.status)}</Badge></p>
        {!mode && (
          <div className="flex gap-2">
            {suspended
              ? <Button size="sm" variant="secondary" onClick={() => run(() => patch(`/admin/users/${user._id}/status`, { status: 'active' }), 'Account reactivated', onChanged)}>Reactivate</Button>
              : <Button size="sm" variant="secondary" onClick={() => setMode('suspend')}>Suspend</Button>}
            <Button size="sm" variant="danger" onClick={() => setMode('delete')}>Delete account</Button>
          </div>
        )}
      </div>
      {suspended && user.suspension?.reason && <p className="mt-2 text-sm text-ink-soft">Reason: {user.suspension.reason}</p>}
      {mode === 'suspend' && (
        <div className="mt-4 grid gap-3">
          <p className="text-sm text-ink-soft">They are signed out everywhere and cannot sign in. They get an email with the reason.</p>
          <Field label="Reason" htmlFor="sus-r" optional><TextInput id="sus-r" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} /></Field>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setMode(null)}>Cancel</Button>
            <Button size="sm" variant="danger" disabled={busy} onClick={() => run(() => patch(`/admin/users/${user._id}/status`, { status: 'suspended', reason: reason.trim() || undefined }), 'Account suspended', onChanged)}>Suspend account</Button>
          </div>
        </div>
      )}
      {mode === 'delete' && (
        <div className="mt-4 grid gap-3">
          <p className="text-sm text-red-700">This permanently deletes the account and its profile, reports, sessions, videos and connections. Payments and payouts are kept for accounting. It cannot be undone.</p>
          <Field label={`Type ${user.email} to confirm`} htmlFor="del-c"><TextInput id="del-c" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setMode(null)}>Cancel</Button>
            <Button size="sm" variant="danger" disabled={busy || confirm.trim().toLowerCase() !== user.email}
              onClick={() => run(() => del(`/admin/users/${user._id}`, { data: { confirmEmail: confirm.trim() } }), 'Account deleted', onDeleted)}>Delete permanently</Button>
          </div>
        </div>
      )}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  )
}

// Generic read-only view of a stored document: nested objects and lists, dates formatted, ids and empty values hidden
const SKIP = new Set(['_id', 'id', '__v', 'user', 'owner', 'startup', 'password', 'createdAt', 'updatedAt'])
const isDateString = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)
const label = (k) => humanize(k.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase())
const empty = (v) => v == null || v === '' || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0)

function Value({ v }) {
  if (typeof v === 'boolean') return <>{v ? 'Yes' : 'No'}</>
  if (isDateString(v)) return <>{formatDateTime(v)}</>
  if (typeof v === 'string' && /^https?:\/\//i.test(v)) return <a href={v} target="_blank" rel="noreferrer" className="text-brand hover:underline">{v}</a>
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x !== 'object')) return <>{v.map((x) => (typeof x === 'string' ? humanize(x) : String(x))).join(', ')}</>
    return <div className="grid gap-2">{v.map((x, i) => <div key={i} className="rounded-lg border border-line p-3"><Fields data={x} /></div>)}</div>
  }
  if (typeof v === 'object') return <Fields data={v} />
  return <>{typeof v === 'string' && v.length < 40 && /^[a-z_]+$/.test(v) ? humanize(v) : String(v)}</>
}

function Fields({ data }) {
  const rows = Object.entries(data).filter(([k, v]) => !SKIP.has(k) && !empty(v))
  if (!rows.length) return <p className="text-sm text-ink-soft">Nothing added.</p>
  return (
    <dl className="grid gap-1.5">
      {rows.map(([k, v]) => (
        <div key={k} className="grid gap-0.5 text-sm sm:grid-cols-[190px_1fr] sm:gap-3">
          <dt className="text-ink-soft">{label(k)}</dt>
          <dd className="min-w-0 break-words text-ink"><Value v={v} /></dd>
        </div>
      ))}
    </dl>
  )
}

function ProfileSections({ data }) {
  const { user, profile } = data
  const account = { name: user.name, email: user.email, phone: user.phone, emailVerified: user.isEmailVerified, phoneVerified: user.isPhoneVerified, role: user.role, status: user.status, joined: user.createdAt, lastSignIn: user.lastLoginAt, incubatorRole: user.incubatorRole, signedUpVia: user.acquisition?.source }
  const sections = [
    ['Account', account],
    ['Startup profile', profile.startup],
    ['Founders', profile.founders?.length ? profile.founders : null],
    ['Mentor profile', profile.mentor],
    ['Investor profile', profile.investor],
  ].filter(([, v]) => v)
  return (
    <div className="grid gap-4">
      {sections.map(([title, v], i) => (
        <details key={title} open={i < 2} className="rounded-xl border border-line p-4">
          <summary className="cursor-pointer text-sm font-semibold text-ink">{title}</summary>
          <div className="mt-3">{Array.isArray(v) ? <Value v={v} /> : <Fields data={v} />}</div>
        </details>
      ))}
    </div>
  )
}

function UserDrawer({ id, onClose, onChanged }) {
  const state = useApi(() => (id ? get(`${BASE}/users/${id}`).then((r) => r.data) : Promise.resolve(null)), [id])
  const d = state.data
  return (
    <Drawer open={Boolean(id)} width="wide" title={d?.startup?.name || d?.user?.name || 'User'} subtitle={d ? `${humanize(d.user.role)} · ${d.user.email}` : ''} onClose={onClose}>
      {id && (
        <Async state={state}>
          {(data) => data && (
            <div className="grid gap-6">
              <AccountControls data={data} onChanged={() => { state.reload(); onChanged() }} onDeleted={() => { onChanged(); onClose() }} />
              <ProfileSections data={data} />
              <dl className="grid gap-2">
                <Detail label="Joined">{formatDate(data.user.createdAt)}</Detail>
                <Detail label="Last sign-in">{data.user.lastLoginAt ? formatDateTime(data.user.lastLoginAt) : 'Never'}</Detail>
                <Detail label="Status">{humanize(data.user.status)}</Detail>
                {data.startup && <Detail label="Startup">{[data.startup.name, humanize(data.startup.sector), humanize(data.startup.stage)].filter(Boolean).join(' · ')}</Detail>}
                <Detail label="Total paid">{money(data.totals.paid)} ({data.totals.payments} payments)</Detail>
                <Detail label="Reports generated">{data.totals.reports}</Detail>
                <Detail label="Notifications received">{data.notifications}</Detail>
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
