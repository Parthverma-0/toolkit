import { useState } from 'react'
import { Badge, Card, Empty } from '../../components/dashboard/Card.jsx'
import { Button, Chips, Drawer, PageHeader, useToast } from '../../components/dashboard/ui.jsx'
import Async from '../../components/dashboard/Async.jsx'
import { ErrorText, Field, Select, Textarea, TextInput } from '../../components/ui/Field.jsx'
import { SECTORS, STAGES } from '../../constants/startup.js'
import useApi from '../../hooks/useApi.js'
import { del, errorMessage, get, patch, post } from '../../api/client.js'
import ExportButton from '../../components/admin/ExportButton.jsx'
import { formatDate, humanize, rangeINR } from '../../utils/format.js'

const PROVIDER_TYPES = [
  { id: 'government', label: 'Government' }, { id: 'corporate', label: 'Corporate' },
  { id: 'foundation', label: 'Foundation' }, { id: 'other', label: 'Other' },
]
const STATUSES = [{ id: 'open', label: 'Open' }, { id: 'upcoming', label: 'Upcoming' }, { id: 'closed', label: 'Closed' }]
const FILTERS = [{ id: '', label: 'All' }, ...STATUSES]
const TONE = { open: 'success', upcoming: 'warning', closed: 'neutral' }

const BLANK = {
  title: '', provider: '', providerType: 'government', description: '', min: '', max: '', eligibility: '',
  sectors: [], stages: [], applicationUrl: '', opensAt: '', deadline: '', status: 'open',
}
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '')
const fromGrant = (g) => ({
  title: g.title || '', provider: g.provider || '', providerType: g.providerType === 'incubator' ? 'other' : g.providerType || 'government',
  description: g.description || '', min: g.amount?.min ?? '', max: g.amount?.max ?? '', eligibility: (g.eligibility || []).join('\n'),
  sectors: g.sectors || [], stages: g.stages || [], applicationUrl: g.applicationUrl || '', opensAt: day(g.opensAt), deadline: day(g.deadline), status: g.status || 'open',
})

// Grants that appear for every startup. Add them here by hand; each opens its official registration page.
export default function AdminGrants() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState(null) // null | 'new' | grant
  const state = useApi(() => get('/admin/grants', { status: status || undefined, page, limit: 20 }), [status, page], { cache: false })

  return (
    <div>
      <PageHeader title="Grants" subtitle="Add and manage the grants founders see. Each one sends them to its official registration page."
        action={<Button onClick={() => setEditing('new')}>Add grant</Button>} />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Chips options={FILTERS} value={status} onChange={(v) => { setStatus(v); setPage(1) }} />
        <ExportButton kind="grants" params={{ status: status || undefined }} label="Download grants (CSV)" />
      </div>
      <Async state={state}>
        {({ data, pagination }) => (
          <Card>
            {data.length === 0 ? <Empty>No grants yet. Add the first one.</Empty> : (
              <ul className="divide-y divide-line">
                {data.map((g) => (
                  <li key={g._id}>
                    <button type="button" disabled={g.providerType === 'incubator'} onClick={() => setEditing(g)}
                      className="flex w-full flex-wrap items-center justify-between gap-3 py-3.5 text-left hover:bg-brand-soft/60 disabled:cursor-default disabled:hover:bg-transparent">
                      <div className="min-w-0">
                        <p className="font-medium text-ink">{g.title}</p>
                        <p className="text-sm text-ink-soft">
                          {g.provider} · {humanize(g.providerType)}{g.amount?.max ? ` · ${rangeINR(g.amount.min, g.amount.max)}` : ''}{g.deadline ? ` · closes ${formatDate(g.deadline)}` : ''}
                        </p>
                        {!g.applicationUrl && g.providerType !== 'incubator' && <p className="text-xs text-red-600">No registration link yet</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        {g.providerType === 'incubator' && <Badge tone="neutral">Managed by {g.incubator?.name || 'incubator'}</Badge>}
                        <Badge tone={TONE[g.status]}>{humanize(g.status)}</Badge>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {pagination?.totalPages > 1 && (
              <div className="mt-4 flex items-center justify-end gap-3 text-sm text-ink-soft">
                <Button size="sm" variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
                Page {page} of {pagination.totalPages}
                <Button size="sm" variant="secondary" disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
              </div>
            )}
          </Card>
        )}
      </Async>
      {editing && <GrantDrawer grant={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); state.reload() }} />}
    </div>
  )
}

const Toggle = ({ options, value, onChange }) => (
  <div className="flex flex-wrap gap-1.5">
    {options.map((o) => {
      const on = value.includes(o.id)
      return (
        <button key={o.id} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o.id) : [...value, o.id])}
          className={`rounded-full border px-3 py-1 text-sm transition ${on ? 'border-brand bg-brand font-medium text-white' : 'border-line bg-white text-ink-soft hover:border-glow'}`}>
          {o.label}
        </button>
      )
    })}
  </div>
)

function GrantDrawer({ grant, onClose, onDone }) {
  const toast = useToast()
  const [f, setF] = useState(grant ? fromGrant(grant) : BLANK)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const set = (patchValues) => setF((x) => ({ ...x, ...patchValues }))

  const save = async () => {
    if (busy) return
    if (!f.title.trim() || !f.provider.trim()) return setError('Title and provider are required')
    if (f.applicationUrl && !/^https?:\/\/\S+\.\S+/i.test(f.applicationUrl.trim())) return setError('The registration link must start with https://')
    if (f.min !== '' && f.max !== '' && Number(f.min) > Number(f.max)) return setError('The minimum amount cannot be more than the maximum')
    if (f.opensAt && f.deadline && f.deadline <= f.opensAt) return setError('The deadline must be after the opening date')
    const body = {
      title: f.title.trim(), provider: f.provider.trim(), providerType: f.providerType, description: f.description.trim() || undefined,
      eligibility: f.eligibility.split('\n').map((l) => l.trim()).filter(Boolean), sectors: f.sectors, stages: f.stages,
      applicationUrl: f.applicationUrl.trim() || undefined, opensAt: f.opensAt || undefined, deadline: f.deadline || undefined, status: f.status,
    }
    if (f.min !== '' || f.max !== '') body.amount = { ...(f.min !== '' && { min: Number(f.min) }), ...(f.max !== '' && { max: Number(f.max) }) }
    setBusy(true)
    setError('')
    try {
      if (grant) await patch(`/admin/grants/${grant._id}`, body)
      else await post('/admin/grants', body)
      toast(grant ? 'Grant updated' : 'Grant added')
      onDone()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  const remove = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await del(`/admin/grants/${grant._id}`)
      toast('Grant deleted')
      onDone()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
      setConfirmDelete(false)
    }
  }

  return (
    <Drawer open title={grant ? 'Edit grant' : 'Add grant'} onClose={onClose}
      footer={(
        <>
          {error && <ErrorText>{error}</ErrorText>}
          {grant && !confirmDelete && <Button variant="danger" className="mr-auto" disabled={busy} onClick={() => setConfirmDelete(true)}>Delete</Button>}
          {grant && confirmDelete && <Button variant="danger" className="mr-auto" disabled={busy} onClick={remove}>{busy ? 'Deleting...' : 'Confirm delete'}</Button>}
          <Button variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={save}>{busy ? 'Saving...' : grant ? 'Save changes' : 'Add grant'}</Button>
        </>
      )}>
      <div className="grid gap-5">
        <Field label="Grant name" htmlFor="gt" required><TextInput id="gt" maxLength={200} value={f.title} onChange={(e) => set({ title: e.target.value })} /></Field>
        <Field label="Provider" htmlFor="gp" required hint="For example Startup India or a state government">
          <TextInput id="gp" maxLength={200} value={f.provider} onChange={(e) => set({ provider: e.target.value })} />
        </Field>
        <Field label="Provider type" htmlFor="gpt"><Select id="gpt" options={PROVIDER_TYPES} value={f.providerType} onChange={(e) => set({ providerType: e.target.value })} /></Field>
        <Field label="Official registration link" htmlFor="gu" hint="Founders are sent here when they choose to apply. Paste the official page, starting with https://">
          <TextInput id="gu" type="url" inputMode="url" placeholder="https://" value={f.applicationUrl} onChange={(e) => set({ applicationUrl: e.target.value })} />
        </Field>
        <Field label="About the grant" htmlFor="gd" optional><Textarea id="gd" rows={4} maxLength={5000} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Minimum amount (Rs)" htmlFor="gmin" optional><TextInput id="gmin" type="number" min="0" inputMode="numeric" value={f.min} onChange={(e) => set({ min: e.target.value })} /></Field>
          <Field label="Maximum amount (Rs)" htmlFor="gmax" optional><TextInput id="gmax" type="number" min="0" inputMode="numeric" value={f.max} onChange={(e) => set({ max: e.target.value })} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Opens on" htmlFor="gop" optional><TextInput id="gop" type="date" value={f.opensAt} onChange={(e) => set({ opensAt: e.target.value })} /></Field>
          <Field label="Deadline" htmlFor="gdl" optional><TextInput id="gdl" type="date" value={f.deadline} onChange={(e) => set({ deadline: e.target.value })} /></Field>
        </div>
        <Field label="Who can apply" htmlFor="ge" optional hint="One requirement per line"><Textarea id="ge" rows={4} value={f.eligibility} onChange={(e) => set({ eligibility: e.target.value })} /></Field>
        <Field label="Sectors" optional hint="Leave empty for all sectors"><Toggle options={SECTORS} value={f.sectors} onChange={(v) => set({ sectors: v })} /></Field>
        <Field label="Stages" optional hint="Leave empty for all stages"><Toggle options={STAGES} value={f.stages} onChange={(v) => set({ stages: v })} /></Field>
        <Field label="Status"><Chips options={STATUSES} value={f.status} onChange={(v) => set({ status: v })} /></Field>
      </div>
    </Drawer>
  )
}
