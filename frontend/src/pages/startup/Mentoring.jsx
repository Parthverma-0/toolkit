import { useState } from 'react'
import CouponBox from '../../components/dashboard/CouponBox.jsx'
import { ExternalLink } from 'lucide-react'
import { Badge, Card, Empty } from '../../components/dashboard/Card.jsx'
import { Button, Chips, Detail, Drawer, PageHeader, SearchInput, StatusPill, Tabs, useToast } from '../../components/dashboard/ui.jsx'
import { ErrorText, Field, Pills, Textarea } from '../../components/ui/Field.jsx'
import { TextInput } from '../../components/ui/Field.jsx'
import Async from '../../components/dashboard/Async.jsx'
import Avatar from '../../components/dashboard/Avatar.jsx'
import { durationLabel, priceLabel } from '../../components/dashboard/OfferingsEditor.jsx'
import { VIDEO_CATEGORIES } from '../../constants/enums.js'
import { useAuth } from '../../context/AuthContext.jsx'
import useApi from '../../hooks/useApi.js'
import useDebounced from '../../hooks/useDebounced.js'
import usePolling from '../../hooks/usePolling.js'
import { errorMessage, get, isProfileRequired, patch, post } from '../../api/client.js'
import { formatDateTime, humanize, relativeDays } from '../../utils/format.js'
import { isCancelled, payForOrder } from '../../utils/razorpay.js'

const EXPERTISE = [{ id: 'all', label: 'All' }, ...VIDEO_CATEGORIES.filter((c) => c !== 'other').map((c) => ({ id: c, label: humanize(c) }))]
const MODES = [{ id: 'online', label: 'Online' }, { id: 'offline', label: 'In person' }]
const LIVE = ['requested', 'proposed', 'confirmed']

const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : null)

export default function Mentoring() {
  const [tab, setTab] = useState('find')
  const sessions = useApi(() => get('/mentoring/sessions', { limit: 50 }).then((r) => r.data))
  usePolling(sessions.reload) // mentor replies, new times and payment status show up without a refresh
  const todo = (sessions.data ?? []).filter((s) => s.status === 'proposed' || (s.status === 'confirmed' && s.paymentStatus === 'pending')).length

  return (
    <div>
      <PageHeader title="Mentoring" subtitle="Book 1:1 sessions with mentors who have done it before." />
      <Tabs
        tabs={[{ id: 'find', label: 'Find a mentor' }, { id: 'sessions', label: 'My sessions', count: todo || undefined }]}
        value={tab} onChange={setTab}
      />
      {tab === 'find'
        ? <FindMentor onBooked={() => { sessions.reload(); setTab('sessions') }} />
        : <Async state={sessions}>{(list) => <MySessions sessions={list} reload={sessions.reload} />}</Async>}
    </div>
  )
}

function FindMentor({ onBooked }) {
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [expertise, setExpertise] = useState('all')
  const [pick, setPick] = useState(null) // { mentor, offering }
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [sent, setSent] = useState(false)
  const q = useDebounced(query.trim(), 300)

  // GET /api/mentors -> approved MentorProfile docs with user { _id, name, avatar }
  const state = useApi(() => get('/mentors', {
    limit: 50, q: q || undefined, expertise: expertise === 'all' ? undefined : expertise,
  }).then((r) => r.data.map((p) => ({ ...p, _id: p.user?._id, name: p.user?.name }))), [q, expertise])

  const open = (mentor, offering) => { setSent(false); setPick({ mentor, offering }); setForm({ agenda: '', date: '', time: '', mode: 'online' }); setError('') }

  const request = async () => {
    if (saving || sent) return // a second click while sending (or after sending) does nothing
    if (form.agenda.trim().length < 10) return setError('Add an agenda (at least 10 characters) so the mentor can prepare')
    if (!form.date || !form.time) return setError('Date and time are required')
    const scheduledAt = new Date(`${form.date}T${form.time}`)
    if (scheduledAt < new Date(Date.now() + 60 * 60 * 1000)) return setError('Book at least 1 hour in advance')
    setSaving(true)
    try {
      await post('/mentoring/sessions', {
        mentor: pick.mentor._id, offering: pick.offering._id, agenda: form.agenda.trim(),
        scheduledAt: scheduledAt.toISOString(), mode: form.mode,
      })
      setSent(true)
      toast(`Request sent to ${pick.mentor.name}`)
      setTimeout(() => { setPick(null); onBooked() }, 1200)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="mb-5 grid gap-3">
        <SearchInput value={query} onChange={setQuery} placeholder="Search mentors" />
        <Chips options={EXPERTISE} value={expertise} onChange={setExpertise} />
      </div>

      <Async state={state}>{(list) => (list.length === 0 ? <Card><Empty>No mentors match these filters.</Empty></Card> : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((m) => (
            <Card key={m._id} className="flex flex-col">
              <div className="flex items-start gap-4">
                <Avatar src={m.photo} name={m.name} size={72} />
                <div className="min-w-0">
                <p className="text-lg font-semibold text-ink">{m.name}</p>
                <p className="text-sm text-ink-soft">{[m.designation, m.organization].filter(Boolean).join(', ')}{m.yearsOfExperience != null && ` · ${m.yearsOfExperience} yrs`}</p>
                {safeUrl(m.linkedin) && (
                  <a href={safeUrl(m.linkedin)} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
                    LinkedIn <ExternalLink size={14} aria-hidden="true" />
                  </a>
                )}
                </div>
              </div>
              <p className="mt-3 text-sm text-ink">{m.bio}</p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {(m.expertise ?? []).map((e) => <Badge key={e} tone="brand">{humanize(e)}</Badge>)}
              </div>
              {m.availability?.length > 0 && (
                <p className="mt-3 text-xs text-ink-soft">Usually free: {m.availability.map((a) => `${humanize(a.day)} ${a.from}-${a.to}`).join(', ')}</p>
              )}
              <ul className="mt-4 flex-1 divide-y divide-line rounded-lg border border-line">
                {(m.offerings ?? []).filter((o) => o.active).map((o) => (
                  <li key={o._id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">{o.topic}</p>
                      <p className="text-xs text-ink-soft">{durationLabel(o.durationMinutes)} · <span className="font-semibold text-ink">{priceLabel(o.price)}</span></p>
                    </div>
                    <Button size="sm" onClick={() => open(m, o)}>Book</Button>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      ))}</Async>

      <Drawer
        open={Boolean(pick)} title="Request a session" subtitle={pick && `with ${pick.mentor.name}`} onClose={() => setPick(null)}
        footer={<><Button variant="ghost" disabled={saving} onClick={() => setPick(null)}>{sent ? 'Close' : 'Cancel'}</Button><Button onClick={request} disabled={saving || sent}>{sent ? 'Sent' : saving ? 'Sending...' : 'Send request'}</Button></>}
      >
        {form && (
          <div className="grid gap-5">
            <div className="rounded-lg border border-line bg-canvas/40 p-4">
              <p className="text-base font-semibold text-ink">{pick.offering.topic}</p>
              <p className="text-sm text-ink-soft">{durationLabel(pick.offering.durationMinutes)} · {priceLabel(pick.offering.price)}</p>
              {pick.offering.description && <p className="mt-1 text-sm text-ink">{pick.offering.description}</p>}
              {pick.offering.price > 0 && <p className="mt-2 text-xs text-ink-soft">You pay only after the mentor confirms the time.</p>}
            </div>
            <Field label="Agenda" htmlFor="sagenda" required hint="What do you want to cover and walk away with?">
              <Textarea id="sagenda" rows={3} value={form.agenda} onChange={(e) => setForm({ ...form, agenda: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Date" htmlFor="sdate" required>
                <TextInput id="sdate" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </Field>
              <Field label="Time" htmlFor="stime" required>
                <TextInput id="stime" type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
              </Field>
            </div>
            <Field label="Mode" required>
              <Pills label="Mode" options={MODES} value={form.mode} onChange={(mode) => setForm({ ...form, mode })} />
            </Field>
            {error && <p className="text-xs text-red-600">{error}</p>}
          </div>
        )}
      </Drawer>
    </>
  )
}

function MySessions({ sessions, reload }) {
  const toast = useToast()
  const { user } = useAuth()
  const [selected, setSelected] = useState(null)
  const [rating, setRating] = useState(0)
  const [coupon, setCoupon] = useState('')
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const now = new Date()
  const upcoming = sessions.filter((s) => LIVE.includes(s.status) && new Date(s.scheduledAt) >= now)
    .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))
  const past = sessions.filter((s) => !upcoming.includes(s)).sort((a, b) => new Date(b.scheduledAt) - new Date(a.scheduledAt))

  // Keep the open drawer in step with fresh data from polling
  const current = selected && (sessions.find((x) => x._id === selected._id) || selected)

  const act = async (fn, msg) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      setSelected(null)
      if (msg) toast(msg)
      reload()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const pay = (s) => act(async () => {
    try {
      const order = (await post('/payments/session-orders', { sessionId: s._id, couponCode: coupon || undefined })).data
      await payForOrder(order, { name: user?.name, email: user?.email })
      toast('Payment received. Your session is confirmed.')
    } catch (err) {
      if (isCancelled(err)) toast('Payment cancelled. You have not been charged.')
      else if (!isProfileRequired(err)) throw err
    }
  })

  const needs = (s) => (s.status === 'proposed' ? 'Respond' : s.status === 'confirmed' && s.paymentStatus === 'pending' ? 'Pay now' : null)

  const row = (s) => (
    <li key={s._id}>
      <button type="button" onClick={() => { setSelected(s); setCoupon(''); setRating(s.feedback?.rating || 0); setComment(''); setError('') }}
        className="flex w-full flex-wrap items-center justify-between gap-3 py-3 text-left hover:bg-brand-soft/60">
        <div className="flex items-center gap-3">
          <Avatar src={s.mentorPhoto} name={s.mentor?.name} size={40} />
          <div>
          <p className="text-sm font-medium text-ink">{s.topic}</p>
          <p className="text-xs text-ink-soft">{s.mentor?.name} · {formatDateTime(s.scheduledAt)} · {s.durationMinutes} min · {priceLabel(s.price)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {needs(s) && <Badge tone="warning">{needs(s)}</Badge>}
          {s.status === 'completed' && !s.feedback?.rating && <Badge tone="warning">Feedback due</Badge>}
          <StatusPill status={s.status} />
        </div>
      </button>
    </li>
  )

  const s = current
  const payable = s?.status === 'confirmed' && s.paymentStatus === 'pending'
  return (
    <div className="grid gap-6">
      <Card title="Upcoming">
        {upcoming.length ? <ul className="divide-y divide-line">{upcoming.map(row)}</ul> : <Empty>No upcoming sessions.</Empty>}
      </Card>
      <Card title="Past">
        {past.length ? <ul className="divide-y divide-line">{past.map(row)}</ul> : <Empty>No past sessions yet.</Empty>}
      </Card>

      <Drawer
        open={Boolean(s)} title={s?.topic} subtitle={s && `with ${s.mentor?.name}`} onClose={() => setSelected(null)}
        footer={s && (
          <>
            {error && <ErrorText>{error}</ErrorText>}
            {LIVE.includes(s.status) && (
              <Button variant="danger" className="mr-auto" disabled={busy}
                onClick={() => act(() => patch(`/mentoring/sessions/${s._id}/cancel`, {}), s.status === 'proposed' ? 'Suggested time declined' : 'Session cancelled')}>
                {s.status === 'proposed' ? 'Decline' : 'Cancel session'}
              </Button>
            )}
            {s.status === 'proposed' && (
              <Button disabled={busy} onClick={() => act(() => patch(`/mentoring/sessions/${s._id}/accept`, {}), 'New time accepted')}>Accept new time</Button>
            )}
            {payable && s.price > 0 && <div className="mr-auto"><CouponBox purpose="session" amount={s.price} value={coupon} onChange={setCoupon} disabled={busy} /></div>}
            {payable && <Button disabled={busy} onClick={() => pay(s)}>Pay {priceLabel(s.price)}</Button>}
            {s.status === 'completed' && !s.feedback?.rating && (
              <Button disabled={!rating || busy}
                onClick={() => act(() => post(`/mentoring/sessions/${s._id}/feedback`, { rating, comment: comment.trim() || undefined }), 'Thanks for the feedback')}>Submit feedback</Button>
            )}
            <Button variant="ghost" onClick={() => setSelected(null)}>Close</Button>
          </>
        )}
      >
        {s && (
          <div className="grid gap-5">
            <div className="flex items-center gap-4">
              <Avatar src={s.mentorPhoto} name={s.mentor?.name} size={72} />
              <div><p className="text-lg font-semibold text-ink">{s.mentor?.name}</p><p className="text-sm text-ink-soft">Your mentor</p></div>
            </div>
            <dl className="grid gap-2">
              <Detail label="Status"><StatusPill status={s.status} /></Detail>
              <Detail label="When">{formatDateTime(s.scheduledAt)} · {relativeDays(s.scheduledAt)}</Detail>
              <Detail label="Duration">{durationLabel(s.durationMinutes)}</Detail>
              <Detail label="Price">{priceLabel(s.price)}{s.price > 0 && ` · ${humanize(s.paymentStatus.replace('_', ' '))}`}</Detail>
              <Detail label="Mode">{humanize(s.mode)}</Detail>
              {s.meetingLink && <Detail label="Meeting link"><a href={safeUrl(s.meetingLink) || '#'} target="_blank" rel="noreferrer" className="text-brand hover:underline">{s.meetingLink}</a></Detail>}
              {s.location && s.mode === 'offline' && <Detail label="Location">{s.location}</Detail>}
            </dl>
            {s.status === 'requested' && <p className="text-sm text-ink-soft">Waiting for the mentor to confirm.</p>}
            {s.status === 'proposed' && (
              <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                The mentor suggested this time instead of {s.proposal?.previousScheduledAt ? formatDateTime(s.proposal.previousScheduledAt) : 'your request'}.
                {s.proposal?.note && <> They said: "{s.proposal.note}"</>}
              </p>
            )}
            {payable && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">The mentor confirmed. Pay {priceLabel(s.price)} to lock in the session and see the meeting details.</p>}
            {s.status === 'cancelled' && s.paymentStatus === 'refund_due' && <p className="text-sm text-ink-soft">This paid session was cancelled. Your payment will be refunded.</p>}
            {s.status === 'cancelled' && s.paymentStatus === 'refunded' && <p className="text-sm text-ink-soft">Your payment for this session was refunded.</p>}
            {s.status === 'completed' && (
              s.feedback?.rating ? <p className="text-sm text-ink">You rated this session {s.feedback.rating} out of 5.</p> : (
                <div className="grid gap-4 border-t border-line pt-5">
                  <Field label="How useful was this session?" required>
                    <Pills label="Rating" options={[1, 2, 3, 4, 5].map((n) => ({ id: n, label: String(n) }))} value={rating} onChange={setRating} />
                  </Field>
                  <Field label="Comment" htmlFor="fcomment" optional>
                    <Textarea id="fcomment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
                  </Field>
                </div>
              )
            )}
          </div>
        )}
      </Drawer>
    </div>
  )
}
