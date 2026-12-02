import { useState } from 'react'
import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge, Empty } from '../../components/dashboard/Card.jsx'
import { Button, Chips, Detail, Drawer, PageHeader, SearchInput, Tabs, useToast } from '../../components/dashboard/ui.jsx'
import Async from '../../components/dashboard/Async.jsx'
import { Field, Select, Textarea, TextInput } from '../../components/ui/Field.jsx'
import useApi from '../../hooks/useApi.js'
import useDebounced from '../../hooks/useDebounced.js'
import { del, errorMessage, get, patch, post } from '../../api/client.js'
import ExportButton from '../../components/admin/ExportButton.jsx'
import { formatDateTime } from '../../utils/format.js'
import { AUDIENCES, TICKET_CATEGORIES } from '../../constants/support.js'

const STATUSES = [{ id: 'open', label: 'Open' }, { id: 'in_progress', label: 'In progress' }, { id: 'resolved', label: 'Resolved' }]
const TONE = { open: 'warning', in_progress: 'brand', resolved: 'success' }
const labelOf = (list, id) => list.find((x) => x.id === id)?.label || id

function TicketDrawer({ ticket, onClose, onSaved }) {
  const toast = useToast()
  const [status, setStatus] = useState(ticket.status)
  const [note, setNote] = useState(ticket.adminNote || '')
  const [reply, setReply] = useState('')
  const [saving, setSaving] = useState(false)
  const save = async () => {
    setSaving(true)
    try {
      await patch(`/support/tickets/${ticket._id}`, { status, adminNote: note, reply: reply.trim() || undefined })
      toast(reply.trim() ? 'Reply emailed and ticket updated' : 'Ticket updated')
      onSaved()
      onClose()
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Drawer open title={ticket.subject || 'Support message'} subtitle={formatDateTime(ticket.createdAt)} onClose={onClose}
      footer={<Button onClick={save} disabled={saving}>{saving ? 'Saving...' : reply.trim() ? 'Send reply and save' : 'Save'}</Button>}>
      <dl className="space-y-3">
        <Detail label="From">{ticket.name}</Detail>
        <Detail label="Email"><a className="text-brand underline" href={`mailto:${ticket.email}?subject=${encodeURIComponent(`Re: ${ticket.subject || 'your FounderSpace support message'}`)}`}>{ticket.email}</a></Detail>
        <Detail label="Role">{ticket.role || 'Not signed in'}</Detail>
        <Detail label="Topic">{labelOf(TICKET_CATEGORIES, ticket.category)}</Detail>
        <Detail label="Sent from">{ticket.source === 'chat' ? 'Help chat' : 'Support page'}{ticket.page ? ` (${ticket.page})` : ''}</Detail>
      </dl>
      <p className="mt-5 rounded-xl bg-canvas/60 p-4 text-base whitespace-pre-wrap text-ink">{ticket.message}</p>
      {(ticket.replies ?? []).map((r, i) => (
        <p key={i} className="mt-3 rounded-xl border border-brand/30 bg-brand-soft/40 p-4 text-base whitespace-pre-wrap text-ink">
          <span className="mb-1 block text-xs text-ink-soft">Reply sent {formatDateTime(r.at)}{r.emailed === false ? ' (email failed)' : ''}</span>{r.body}
        </p>
      ))}
      <div className="mt-6 space-y-4">
        <Field label="Reply by email" htmlFor="t-reply" optional hint={`Sent to ${ticket.email}${ticket.user ? ' and shown as a notification in their account' : ''}.`}>
          <Textarea id="t-reply" rows={5} value={reply} maxLength={4000} onChange={(e) => setReply(e.target.value)} />
        </Field>
        <Field label="Status" htmlFor="t-status"><Select id="t-status" value={status} onChange={(e) => setStatus(e.target.value)} options={STATUSES} /></Field>
        <Field label="Internal note" htmlFor="t-note" optional hint="Only admins see this."><Textarea id="t-note" rows={4} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
    </Drawer>
  )
}

function Tickets() {
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState(null)
  const term = useDebounced(q, 300)
  const state = useApi(() => get('/support/tickets', { status: status || undefined, q: term || undefined, page, limit: 20 }), [status, term, page])
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-4">
        <Chips options={[{ id: '', label: 'All' }, ...STATUSES]} value={status} onChange={(v) => { setStatus(v); setPage(1) }} />
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Search name, email or message" />
        <ExportButton kind="support" params={{ status: status || undefined, q: term || undefined }} label="Download messages (CSV)" />
      </div>
      <Async state={state}>
        {(d) => (d.items.length === 0 ? <Empty title="No messages">Nothing here yet.</Empty> : (
          <>
            <p className="mb-3 text-sm text-ink-soft">{d.open} open</p>
            <ul className="divide-y divide-line rounded-xl border border-line bg-white">
              {d.items.map((t) => (
                <li key={t._id}>
                  <button type="button" onClick={() => setOpen(t)} className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 text-left hover:bg-brand-soft/40">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-ink">{t.subject || t.message}</span>
                      <span className="block text-sm text-ink-soft">{t.name} · {t.email} · {formatDateTime(t.createdAt)}</span>
                    </span>
                    <Badge tone={TONE[t.status]}>{labelOf(STATUSES, t.status)}</Badge>
                  </button>
                </li>
              ))}
            </ul>
            {d.totalPages > 1 && (
              <div className="mt-4 flex items-center justify-end gap-3 text-sm">
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                <span className="text-ink-soft">Page {d.page} of {d.totalPages}</span>
                <Button variant="secondary" size="sm" disabled={page >= d.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
              </div>
            )}
          </>
        ))}
      </Async>
      {open && <TicketDrawer ticket={open} onClose={() => setOpen(null)} onSaved={state.reload} />}
    </>
  )
}

const BLANK = { title: '', url: '', description: '', audience: 'all', order: 0, published: true }

function VideoDrawer({ video, onClose, onSaved }) {
  const toast = useToast()
  const [form, setForm] = useState(video ? { ...BLANK, ...video } : BLANK)
  const [saving, setSaving] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const save = async () => {
    if (!form.title.trim() || !form.url.trim()) return toast('Add a title and a YouTube link', 'error')
    setSaving(true)
    try {
      const body = { title: form.title.trim(), url: form.url.trim(), description: form.description || '', audience: form.audience, order: Number(form.order) || 0, published: !!form.published }
      if (video) await patch(`/support/videos/${video._id}`, body)
      else await post('/support/videos', body)
      toast('Video saved')
      onSaved()
      onClose()
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Drawer open title={video ? 'Edit video' : 'Add tutorial video'} onClose={onClose}
      footer={<Button onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save video'}</Button>}>
      <div className="space-y-4">
        <Field label="Title" htmlFor="v-title" required><TextInput id="v-title" value={form.title} onChange={set('title')} maxLength={200} /></Field>
        <Field label="YouTube or Vimeo link" htmlFor="v-url" required hint="Paste the normal watch link. Unlisted videos work too.">
          <TextInput id="v-url" value={form.url} onChange={set('url')} placeholder="https://www.youtube.com/watch?v=..." />
        </Field>
        <Field label="Description" htmlFor="v-desc" optional><Textarea id="v-desc" rows={3} value={form.description} onChange={set('description')} maxLength={1000} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Show to" htmlFor="v-aud"><Select id="v-aud" value={form.audience} onChange={set('audience')} options={AUDIENCES} /></Field>
          <Field label="Order" htmlFor="v-order" hint="Lower numbers come first."><TextInput id="v-order" type="number" min="0" value={form.order} onChange={set('order')} /></Field>
        </div>
        <label className="flex items-center gap-2.5 text-base text-ink"><input type="checkbox" checked={!!form.published} onChange={set('published')} className="size-4 accent-brand" /> Published (visible on the support page)</label>
      </div>
    </Drawer>
  )
}

function Videos() {
  const toast = useToast()
  const state = useApi(() => get('/support/videos/all').then((r) => r.items), [])
  const [editing, setEditing] = useState(null) // null | 'new' | video
  const remove = async (v) => {
    if (!window.confirm(`Remove "${v.title}" from the support page?`)) return
    try {
      await del(`/support/videos/${v._id}`)
      toast('Video removed')
      state.reload()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }
  return (
    <>
      <div className="mb-5 flex justify-end"><Button onClick={() => setEditing('new')}><Plus size={18} aria-hidden="true" /> Add video</Button></div>
      <Async state={state}>
        {(items) => (items.length === 0 ? <Empty title="No tutorial videos yet">Add a YouTube link and it appears on the support page.</Empty> : (
          <ul className="divide-y divide-line rounded-xl border border-line bg-white">
            {items.map((v) => (
              <li key={v._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">{v.title}</p>
                  <p className="text-sm text-ink-soft">{labelOf(AUDIENCES, v.audience)} · order {v.order}{!v.embedUrl && ' · link not recognised'}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={v.published ? 'success' : 'neutral'}>{v.published ? 'Published' : 'Hidden'}</Badge>
                  <a href={v.url} target="_blank" rel="noreferrer" aria-label="Open the video" className="grid size-9 place-items-center rounded-lg text-ink-soft hover:bg-brand-soft hover:text-brand"><ExternalLink size={18} aria-hidden="true" /></a>
                  <button type="button" onClick={() => setEditing(v)} aria-label="Edit" className="grid size-9 place-items-center rounded-lg text-ink-soft hover:bg-brand-soft hover:text-brand"><Pencil size={18} aria-hidden="true" /></button>
                  <button type="button" onClick={() => remove(v)} aria-label="Remove" className="grid size-9 place-items-center rounded-lg text-ink-soft hover:bg-red-50 hover:text-red-600"><Trash2 size={18} aria-hidden="true" /></button>
                </div>
              </li>
            ))}
          </ul>
        ))}
      </Async>
      {editing && <VideoDrawer video={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={state.reload} />}
    </>
  )
}

export default function AdminSupport() {
  const [tab, setTab] = useState('tickets')
  return (
    <div>
      <PageHeader title="Support" subtitle="Messages from users and the tutorial videos shown on the support page." />
      <Tabs tabs={[{ id: 'tickets', label: 'Messages' }, { id: 'videos', label: 'Tutorial videos' }]} value={tab} onChange={setTab} />
      {tab === 'tickets' ? <Tickets /> : <Videos />}
    </div>
  )
}
