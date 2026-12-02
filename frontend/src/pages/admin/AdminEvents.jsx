import { useState } from 'react'
import { Badge, Card, Empty } from '../../components/dashboard/Card.jsx'
import { Button, Chips, Detail, Drawer, PageHeader, SearchInput, useToast } from '../../components/dashboard/ui.jsx'
import Async from '../../components/dashboard/Async.jsx'
import { ErrorText, Field, Select, Textarea, TextInput } from '../../components/ui/Field.jsx'
import useApi from '../../hooks/useApi.js'
import useDebounced from '../../hooks/useDebounced.js'
import { del, errorMessage, get, patch, post } from '../../api/client.js'
import { formatDateTime, formatINR, humanize } from '../../utils/format.js'

const TYPES = ['workshop', 'webinar', 'demo_day', 'hackathon', 'networking', 'bootcamp', 'pitch_event', 'other'].map((id) => ({ id, label: humanize(id) }))
const MODES = [{ id: 'online', label: 'Online' }, { id: 'offline', label: 'In person' }, { id: 'hybrid', label: 'Hybrid' }]
const FILTERS = [{ id: 'pending', label: 'Waiting for approval' }, { id: '', label: 'All' }, { id: 'approved', label: 'Approved' }, { id: 'rejected', label: 'Rejected' }]
const STATUS_TONE = { draft: 'neutral', published: 'success', completed: 'neutral', cancelled: 'danger' }

// datetime-local wants "YYYY-MM-DDTHH:mm" in local time
const local = (d) => {
  if (!d) return ''
  const x = new Date(d)
  return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const BLANK = { title: '', type: 'webinar', mode: 'online', description: '', startsAt: '', endsAt: '', venue: '', meetingLink: '', capacity: '', price: '', bannerUrl: '', publish: true }

// Events: create your own, edit or cancel any event, and approve the ones mentors want to publish.
export default function AdminEvents() {
  const [approval, setApproval] = useState('pending')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState(null) // event being reviewed / edited
  const [creating, setCreating] = useState(false)
  const term = useDebounced(q, 300)
  const state = useApi(() => get('/admin/events', { approval: approval || undefined, q: term || undefined, page, limit: 20 }), [approval, term, page], { cache: false })
  const done = () => { setOpen(null); setCreating(false); state.reload() }

  return (
    <div>
      <PageHeader title="Events" subtitle="Create events, manage any event on the platform, and approve the events mentors want to publish."
        action={<Button onClick={() => setCreating(true)}>Create event</Button>} />
      <div className="mb-5 grid gap-3 lg:grid-cols-[1fr_auto] lg:items-center">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Search by event or organiser" />
        <Chips options={FILTERS} value={approval} onChange={(v) => { setApproval(v); setPage(1) }} />
      </div>
      <Async state={state}>
        {({ data, pagination, pending }) => (
          <Card>
            {pending > 0 && approval !== 'pending' && <p className="mb-3 text-sm font-medium text-amber-700">{pending} event(s) waiting for your approval.</p>}
            {data.length === 0 ? <Empty>{approval === 'pending' ? 'No events are waiting for approval.' : 'No events found.'}</Empty> : (
              <ul className="divide-y divide-line">
                {data.map((e) => (
                  <li key={e._id}>
                    <button type="button" onClick={() => setOpen(e)} className="flex w-full flex-wrap items-center justify-between gap-3 py-3.5 text-left hover:bg-brand-soft/60">
                      <div className="min-w-0">
                        <p className="font-medium text-ink">{e.title}</p>
                        <p className="text-sm text-ink-soft">
                          {humanize(e.type)} · {formatDateTime(e.startsAt)} · {e.organizer?.role === 'admin' ? 'FounderSpace' : e.organizer?.name || 'Organiser'} · {e.registered} registered{e.price ? ` · ${formatINR(e.price)}` : ' · free'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {e.approval?.status === 'pending' && <Badge tone="warning">Needs approval</Badge>}
                        {e.approval?.status === 'rejected' && <Badge tone="danger">Rejected</Badge>}
                        <Badge tone={STATUS_TONE[e.status]}>{humanize(e.status)}</Badge>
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
      {open && <EventDrawer event={open} onClose={() => setOpen(null)} onDone={done} />}
      {creating && <EventForm onClose={() => setCreating(false)} onDone={done} />}
    </div>
  )
}

function EventDrawer({ event, onClose, onDone }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reason, setReason] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [editing, setEditing] = useState(false)
  const pending = event.approval?.status === 'pending'
  const live = ['draft', 'published'].includes(event.status)

  const run = async (fn, message) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await fn()
      toast(message)
      onDone()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  if (editing) return <EventForm event={event} onClose={() => setEditing(false)} onDone={onDone} />

  return (
    <Drawer open title={event.title} subtitle={`${humanize(event.type)} · ${humanize(event.status)}`} onClose={onClose}
      footer={(
        <>
          {error && <ErrorText>{error}</ErrorText>}
          {pending && !rejecting && <Button variant="danger" disabled={busy} onClick={() => setRejecting(true)}>Reject</Button>}
          {pending && rejecting && <Button variant="danger" disabled={busy || !reason.trim()} onClick={() => run(() => patch(`/admin/events/${event._id}/review`, { decision: 'reject', reason: reason.trim() }), 'Event rejected')}>Confirm rejection</Button>}
          {pending && !rejecting && <Button disabled={busy} onClick={() => run(() => patch(`/admin/events/${event._id}/review`, { decision: 'approve' }), 'Event approved and live')}>Approve</Button>}
          {!pending && <Button variant="ghost" onClick={onClose}>Close</Button>}
        </>
      )}>
      <div className="grid gap-5">
        <dl className="grid gap-2">
          <Detail label="Organiser">{event.organizer?.role === 'admin' ? 'FounderSpace' : `${event.organizer?.name || ''} (${event.organizer?.email || ''})`}</Detail>
          <Detail label="When">{formatDateTime(event.startsAt)} to {formatDateTime(event.endsAt)}</Detail>
          <Detail label="Mode">{humanize(event.mode)}</Detail>
          <Detail label="Venue">{event.venue}</Detail>
          <Detail label="Meeting link">{event.meetingLink}</Detail>
          <Detail label="Ticket">{event.price ? formatINR(event.price) : 'Free'}</Detail>
          <Detail label="Capacity">{event.capacity || 'No limit'}</Detail>
          <Detail label="Registered">{event.registered}</Detail>
          {event.approval?.status === 'rejected' && <Detail label="Rejected because">{event.approval.reason}</Detail>}
        </dl>
        {event.description && <p className="text-sm whitespace-pre-line text-ink">{event.description}</p>}
        {rejecting && (
          <Field label="Reason for rejection" htmlFor="er" required hint="The organiser sees this and can edit the event and publish it again.">
            <Textarea id="er" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        )}
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          {live && <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>Edit event</Button>}
          {event.status === 'draft' && <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(() => patch(`/admin/events/${event._id}/status`, { status: 'published' }), 'Event published')}>Publish</Button>}
          {event.status === 'published' && <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(() => patch(`/admin/events/${event._id}/status`, { status: 'completed' }), 'Marked completed')}>Mark completed</Button>}
          {live && <Button size="sm" variant="danger" disabled={busy} onClick={() => run(() => patch(`/admin/events/${event._id}/status`, { status: 'cancelled' }), 'Event cancelled')}>Cancel event</Button>}
          {!event.registered && <Button size="sm" variant="danger" disabled={busy} onClick={() => run(() => del(`/admin/events/${event._id}`), 'Event deleted')}>Delete</Button>}
        </div>
      </div>
    </Drawer>
  )
}

function EventForm({ event, onClose, onDone }) {
  const toast = useToast()
  const [f, setF] = useState(event
    ? { ...BLANK, ...event, startsAt: local(event.startsAt), endsAt: local(event.endsAt), capacity: event.capacity ?? '', price: event.price || '', description: event.description || '', venue: event.venue || '', meetingLink: event.meetingLink || '', bannerUrl: event.bannerUrl || '' }
    : BLANK)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (p) => setF((x) => ({ ...x, ...p }))

  const save = async () => {
    if (busy) return
    if (!f.title.trim()) return setError('Enter the event title')
    if (!f.startsAt || !f.endsAt) return setError('Choose the start and end time')
    if (new Date(f.endsAt) <= new Date(f.startsAt)) return setError('The end must be after the start')
    if (f.price !== '' && f.price !== 0 && (Number(f.price) < 50 || Number(f.price) > 50000)) return setError('A ticket costs Rs 50 to Rs 50,000, or leave it empty for a free event')
    const body = {
      title: f.title.trim(), type: f.type, mode: f.mode, description: f.description.trim(),
      startsAt: new Date(f.startsAt).toISOString(), endsAt: new Date(f.endsAt).toISOString(),
      venue: f.venue.trim(), meetingLink: f.meetingLink.trim() || undefined, bannerUrl: f.bannerUrl.trim() || undefined,
      capacity: f.capacity === '' ? undefined : Number(f.capacity), price: f.price === '' ? undefined : Number(f.price),
    }
    setBusy(true)
    setError('')
    try {
      if (event) await patch(`/admin/events/${event._id}`, body)
      else await post('/admin/events', { ...body, publish: f.publish })
      toast(event ? 'Event updated' : f.publish ? 'Event created and live' : 'Event saved as a draft')
      onDone()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Drawer open title={event ? 'Edit event' : 'Create event'} onClose={onClose}
      footer={(
        <>
          {error && <ErrorText>{error}</ErrorText>}
          <Button variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={save}>{busy ? 'Saving...' : event ? 'Save changes' : f.publish ? 'Create and publish' : 'Save draft'}</Button>
        </>
      )}>
      <div className="grid gap-5">
        <Field label="Title" htmlFor="et" required><TextInput id="et" maxLength={200} value={f.title} onChange={(e) => set({ title: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Type" htmlFor="ety"><Select id="ety" options={TYPES} value={f.type} onChange={(e) => set({ type: e.target.value })} /></Field>
          <Field label="Mode" htmlFor="emo"><Select id="emo" options={MODES} value={f.mode} onChange={(e) => set({ mode: e.target.value })} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Starts" htmlFor="es" required><TextInput id="es" type="datetime-local" value={f.startsAt} onChange={(e) => set({ startsAt: e.target.value })} /></Field>
          <Field label="Ends" htmlFor="ee" required><TextInput id="ee" type="datetime-local" value={f.endsAt} onChange={(e) => set({ endsAt: e.target.value })} /></Field>
        </div>
        <Field label="Venue" htmlFor="ev" optional><TextInput id="ev" maxLength={300} value={f.venue} onChange={(e) => set({ venue: e.target.value })} /></Field>
        <Field label="Meeting link" htmlFor="el" optional hint="Shown to people who register"><TextInput id="el" type="url" placeholder="https://" value={f.meetingLink} onChange={(e) => set({ meetingLink: e.target.value })} /></Field>
        <Field label="Banner image link" htmlFor="eb" optional><TextInput id="eb" type="url" placeholder="https://" value={f.bannerUrl} onChange={(e) => set({ bannerUrl: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Capacity" htmlFor="ec" optional><TextInput id="ec" type="number" min="1" value={f.capacity} onChange={(e) => set({ capacity: e.target.value })} /></Field>
          <Field label="Ticket price (Rs)" htmlFor="ep" optional hint="Empty = free. FounderSpace keeps the whole ticket."><TextInput id="ep" type="number" min="0" value={f.price} onChange={(e) => set({ price: e.target.value })} /></Field>
        </div>
        <Field label="About the event" htmlFor="ed" optional><Textarea id="ed" rows={5} maxLength={10000} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field>
        {!event && (
          <label className="flex items-center gap-2.5 text-sm text-ink">
            <input type="checkbox" checked={f.publish} onChange={(e) => set({ publish: e.target.checked })} className="size-4 accent-brand" /> Publish now so startups can register
          </label>
        )}
      </div>
    </Drawer>
  )
}
