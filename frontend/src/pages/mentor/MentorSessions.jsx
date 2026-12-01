import { useState } from 'react'
import { Badge, Card, Empty } from '../../components/dashboard/Card.jsx'
import { Button, Detail, Drawer, PageHeader, StatusPill, Tabs, useToast } from '../../components/dashboard/ui.jsx'
import { ErrorText, Field, Textarea, TextInput } from '../../components/ui/Field.jsx'
import Async from '../../components/dashboard/Async.jsx'
import useApi from '../../hooks/useApi.js'
import usePolling from '../../hooks/usePolling.js'
import { priceLabel } from '../../components/dashboard/OfferingsEditor.jsx'
import { errorMessage, get, patch } from '../../api/client.js'
import { formatDateTime, humanize, relativeDays } from '../../utils/format.js'

export default function MentorSessions() {
  const state = useApi(() => get('/mentoring/sessions', { limit: 50 }).then((r) => r.data))
  usePolling(state.reload) // new requests appear without a refresh
  return <Async state={state}>{(list) => <SessionsView sessions={list} reload={state.reload} />}</Async>
}

function SessionsView({ sessions, reload }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('requests')
  const [selected, setSelected] = useState(null)
  const [link, setLink] = useState('')
  const [notes, setNotes] = useState('')
  const [reason, setReason] = useState('')
  const [alt, setAlt] = useState({ date: '', time: '', note: '' })

  const now = new Date()
  const requests = sessions.filter((s) => s.status === 'requested')
  const awaiting = sessions.filter((s) => s.status === 'proposed' && new Date(s.scheduledAt) >= now)
  const upcoming = sessions.filter((s) => s.status === 'confirmed' && new Date(s.scheduledAt) >= now)
  // Confirmed sessions whose time has passed still need to be marked complete
  const toClose = sessions.filter((s) => s.status === 'confirmed' && new Date(s.scheduledAt) < now)
  const past = sessions.filter((s) => ['completed', 'cancelled', 'rejected'].includes(s.status))
  const lists = { requests, upcoming: [...toClose, ...awaiting, ...upcoming], past }

  const open = (s) => { setSelected(s); setLink(s.meetingLink || ''); setNotes(s.mentorNotes || ''); setReason(''); setAlt({ date: '', time: '', note: '' }); setError('') }
  // action = confirm | reject | cancel | complete (PATCH /api/mentoring/sessions/:id/:action)
  const update = async (action, body, msg) => {
    setBusy(true)
    setError('')
    try {
      await patch(`/mentoring/sessions/${selected._id}/${action}`, body)
      setSelected(null)
      toast(msg)
      reload()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const s = selected
  const isPast = s && new Date(s.scheduledAt) < now

  return (
    <div>
      <PageHeader title="Sessions" subtitle="Confirm requests, share meeting links and close sessions with notes." />
      <Tabs value={tab} onChange={setTab} tabs={[
        { id: 'requests', label: 'Requests', count: requests.length },
        { id: 'upcoming', label: 'Upcoming', count: upcoming.length + toClose.length + awaiting.length },
        { id: 'past', label: 'Past' },
      ]} />

      <Card>
        {lists[tab].length === 0 ? <Empty>{tab === 'requests' ? 'No requests waiting.' : tab === 'upcoming' ? 'Nothing scheduled.' : 'No past sessions yet.'}</Empty> : (
          <ul className="-my-3 divide-y divide-line">
            {[...lists[tab]].sort((a, b) => (tab === 'past' ? new Date(b.scheduledAt) - new Date(a.scheduledAt) : new Date(a.scheduledAt) - new Date(b.scheduledAt))).map((x) => (
              <li key={x._id}>
                <button type="button" onClick={() => open(x)} className="flex w-full flex-wrap items-center justify-between gap-3 py-3 text-left hover:bg-brand-soft/60">
                  <div>
                    <p className="text-sm font-medium text-ink">{x.topic}</p>
                    <p className="text-xs text-ink-soft">{x.startup?.name} · {formatDateTime(x.scheduledAt)} · {x.durationMinutes} min · {priceLabel(x.price)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {toClose.includes(x) && (x.price > 0 && x.paymentStatus !== 'paid' ? <Badge tone="danger">Unpaid</Badge> : <Badge tone="warning">Mark complete</Badge>)}
                    {x.status === 'confirmed' && x.price > 0 && (x.paymentStatus === 'paid' ? <Badge tone="success">Paid</Badge> : !toClose.includes(x) && <Badge tone="warning">Awaiting payment</Badge>)}
                    {x.status === 'proposed' && <Badge tone="warning">Awaiting founder</Badge>}
                    {x.feedback?.rating && <span className="text-xs text-ink-soft">Rated {x.feedback.rating}/5</span>}
                    <StatusPill status={x.status} />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Drawer open={Boolean(s)} title={s?.topic} subtitle={s?.startup?.name} onClose={() => setSelected(null)}
        footer={s && (
          <>
            {error && <ErrorText>{error}</ErrorText>}
            {s.status === 'requested' && (
              <>
                <Button variant="danger" className="mr-auto" disabled={busy || !reason.trim()} onClick={() => update('reject', { reason: reason.trim() }, 'Request declined')}>Decline</Button>
                <Button disabled={busy || (s.mode === 'online' && !link.trim())}
                  onClick={() => update('confirm', s.mode === 'online' ? { meetingLink: link.trim() } : { location: link.trim() || undefined }, 'Session confirmed')}>Confirm</Button>
              </>
            )}
            {s.status === 'requested' && (
              <Button variant="secondary" disabled={busy || !alt.date || !alt.time || (s.mode === 'online' && !link.trim())}
                onClick={() => update('propose', { scheduledAt: new Date(`${alt.date}T${alt.time}`).toISOString(), note: alt.note.trim() || undefined, ...(s.mode === 'online' ? { meetingLink: link.trim() } : link.trim() ? { location: link.trim() } : {}) }, 'New time sent to the founder')}>Suggest this time</Button>
            )}
            {s.status === 'proposed' && <Button variant="danger" className="mr-auto" disabled={busy} onClick={() => update('cancel', { reason: 'Mentor withdrew the suggested time' }, 'Suggestion withdrawn')}>Withdraw suggestion</Button>}
            {s.status === 'confirmed' && !isPast && <Button variant="danger" className="mr-auto" disabled={busy || !reason.trim()} onClick={() => update('cancel', { reason: reason.trim() }, 'Session cancelled')}>Cancel session</Button>}
            {s.status === 'confirmed' && isPast && <Button disabled={busy || (s.price > 0 && s.paymentStatus !== 'paid')} onClick={() => update('complete', { mentorNotes: notes.trim() || undefined }, 'Session marked complete')}>Mark complete</Button>}
          </>
        )}>
        {s && (
          <div className="grid gap-5">
            <dl className="grid gap-2">
              <Detail label="Status"><StatusPill status={s.status} /></Detail>
              <Detail label="When">{formatDateTime(s.scheduledAt)} · {relativeDays(s.scheduledAt)}</Detail>
              <Detail label="Duration">{s.durationMinutes} min</Detail>
              <Detail label="Mode">{humanize(s.mode)}</Detail>
              <Detail label="Price">{priceLabel(s.price)}{s.price > 0 && ` · ${humanize(s.paymentStatus.replace('_', ' '))}`}</Detail>
              <Detail label="Agenda">{s.agenda}</Detail>
            </dl>
            {s.status === 'requested' && (
              <Field label={s.mode === 'online' ? 'Meeting link' : 'Location'} htmlFor="ml" required={s.mode === 'online'} optional={s.mode !== 'online'}>
                <TextInput id="ml" value={link} placeholder={s.mode === 'online' ? 'https://meet.google.com/...' : 'Office address'} onChange={(e) => setLink(e.target.value)} />
              </Field>
            )}
            {(s.status === 'confirmed' || s.status === 'proposed') && (s.meetingLink || s.location) && (
              <Detail label={s.meetingLink ? 'Meeting link' : 'Location'}>{s.meetingLink || s.location}</Detail>
            )}
            {s.status === 'requested' && (
              <div className="grid gap-3 rounded-lg border border-line p-4">
                <p className="text-sm font-medium text-ink">Another time works better? Suggest it and the founder can accept.</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Date" htmlFor="ad"><TextInput id="ad" type="date" value={alt.date} onChange={(e) => setAlt({ ...alt, date: e.target.value })} /></Field>
                  <Field label="Time" htmlFor="at"><TextInput id="at" type="time" value={alt.time} onChange={(e) => setAlt({ ...alt, time: e.target.value })} /></Field>
                </div>
                <Field label="Note" htmlFor="an" optional><TextInput id="an" value={alt.note} maxLength={500} onChange={(e) => setAlt({ ...alt, note: e.target.value })} /></Field>
              </div>
            )}
            {s.status === 'proposed' && <p className="text-sm text-ink-soft">Waiting for the founder to accept the time you suggested.</p>}
            {s.status === 'confirmed' && s.price > 0 && s.paymentStatus !== 'paid' && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Waiting for the founder to pay {priceLabel(s.price)}. You can mark the session complete once it is paid.</p>}
            {['requested', 'confirmed'].includes(s.status) && !isPast && (
              <Field label={s.status === 'requested' ? 'Reason, if declining' : 'Reason, if cancelling'} htmlFor="mr" optional hint="Sent to the founder.">
                <Textarea id="mr" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
            )}
            {s.status === 'confirmed' && isPast && (
              <Field label="Session notes" htmlFor="mn" optional hint="Private to you and the startup.">
                <Textarea id="mn" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
            )}
            {s.status === 'completed' && (
              <dl className="grid gap-2 border-t border-line pt-5">
                <Detail label="Your notes">{s.mentorNotes}</Detail>
                <Detail label="Founder rating">{s.feedback?.rating ? `${s.feedback.rating} / 5` : 'Not rated yet'}</Detail>
                {s.feedback?.comment && <Detail label="Comment">{s.feedback.comment}</Detail>}
              </dl>
            )}
          </div>
        )}
      </Drawer>
    </div>
  )
}
