import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Card, Empty, Stat } from '../../../components/dashboard/Card.jsx'
import { Button, Chips, Drawer, PageHeader, StatusPill, useToast } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import HBarList from '../../../components/dashboard/HBarList.jsx'
import { ErrorText, Field, Select, TextInput } from '../../../components/ui/Field.jsx'
import CrudPage from '../../../components/crm/CrudPage.jsx'
import { CRM_BASE, useCrm } from '../../../components/crm/CrmContext.jsx'
import { FormGrid, initForm, toPayload, validate, useLookupOptions } from '../../../components/crm/fields.jsx'
import { SECTORS } from '../../../constants/startup.js'
import { MENTOR_CATEGORIES, PARTNER_CATEGORIES, PARTNER_GROUPS, PARTNER_INTERACTIONS, opts } from '../../../constants/crm.js'
import useApi from '../../../hooks/useApi.js'
import { del, errorMessage, fieldErrors, get, patch, post } from '../../../api/client.js'
import { formatDate, formatDateTime, humanize } from '../../../utils/format.js'

/* -------------------------------- Mentors -------------------------------- */
const MENTOR_FIELDS = [
  { key: 'name', label: 'Full name', type: 'text', required: true },
  { key: 'designation', label: 'Designation', type: 'text' },
  { key: 'organisation', label: 'Organisation', type: 'text' },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'phone', label: 'Contact number', type: 'text' },
  { key: 'location', label: 'Location', type: 'text' },
  { key: 'linkedin', label: 'LinkedIn profile', type: 'url' },
  { key: 'experience', label: 'Professional experience', type: 'text' },
  { key: 'education', label: 'Educational qualification', type: 'text' },
  { key: 'industryExperience', label: 'Industry experience', type: 'text' },
  { key: 'mentoringExperience', label: 'Mentoring experience', type: 'text' },
  { key: 'categories', label: 'Mentor categories', type: 'multiselect', options: opts(MENTOR_CATEGORIES) },
  { key: 'expertise', label: 'Areas of expertise', type: 'tags' },
  { key: 'industries', label: 'Industry specialisation', type: 'multiselect', options: SECTORS },
  { key: 'engagementType', label: 'Engagement type', type: 'select', required: true, default: 'voluntary', options: opts(['voluntary', 'paid', 'retainer', 'honorary']) },
  { key: 'status', label: 'Mentor status', type: 'select', required: true, default: 'active', options: opts(['active', 'inactive', 'on_hold']) },
  { key: 'availability', label: 'Availability', type: 'text', span: 2, placeholder: 'e.g. Tuesdays and Thursdays, 4 to 7 pm' },
  { key: 'bio', label: 'Biography', type: 'textarea' },
]

export function Mentors() {
  const [platform, setPlatform] = useState(false)
  const { can } = useCrm()
  return (
    <>
      <CrudPage
        title="Mentors" subtitle="The incubator's mentor network: profiles, assignments to startups, sessions and performance."
        endpoint="/mentors" module="network" newLabel="Add mentor" wide fields={MENTOR_FIELDS} empty="No mentors yet."
        actions={can('network') && <Button variant="secondary" onClick={() => setPlatform(true)}>Add from platform</Button>}
        filters={[{ key: 'status', label: 'Status', options: opts(['active', 'inactive', 'on_hold']) }, { key: 'category', label: 'Domain', options: opts(MENTOR_CATEGORIES) }]}
        header={() => <MentorStats />}
        columns={[
          { key: 'mentorId', label: 'ID' },
          { key: 'name', label: 'Mentor', render: (m) => <><span className="font-medium">{m.name}</span><span className="block text-xs text-ink-soft">{[m.designation, m.organisation].filter(Boolean).join(', ')}</span></> },
          { key: 'categories', label: 'Domains', render: (m) => <div className="flex flex-wrap gap-1">{m.categories?.slice(0, 3).map((c) => <Badge key={c}>{humanize(c)}</Badge>)}{m.categories?.length > 3 && <span className="text-xs text-ink-soft">+{m.categories.length - 3}</span>}</div> },
          { key: 'engagementType', label: 'Engagement', render: (m) => humanize(m.engagementType) },
          { key: 'startups', label: 'Startups', align: 'right', render: (m) => m.assignments?.filter((a) => a.status === 'active').length },
          { key: 'status', label: 'Status', render: (m) => <StatusPill status={m.status} /> },
        ]}
        drawerExtra={(row, { reload, canWrite }) => <Assignments mentorId={row._id} canWrite={canWrite} onChange={reload} />}
      />
      <PlatformMentors open={platform} onClose={() => setPlatform(false)} />
    </>
  )
}

function MentorStats() {
  const state = useApi(() => get(`${CRM_BASE}/mentors/stats`).then((r) => r.data))
  return (
    <Async state={state}>
      {(s) => (
        <div className="mb-6 grid gap-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <Card><Stat value={s.activeMentors} label="Active mentors" /></Card>
            <Card><Stat value={s.sessions} label="Sessions held" /></Card>
            <Card><Stat value={s.startupsMentored} label="Startups mentored" /></Card>
            <Card><Stat value={s.hours} label="Hours contributed" /></Card>
            <Card><Stat value={s.satisfaction ?? '-'} label={`Satisfaction (of 5)${s.ratings ? `, ${s.ratings} ratings` : ''}`} /></Card>
          </div>
          {(s.mostActive.length > 0 || s.byDomain.length > 0) && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card title="Most active mentors">{s.mostActive.length === 0 ? <Empty>No sessions yet.</Empty> : <HBarList ariaLabel="Most active mentors" rows={s.mostActive.map((m) => ({ label: m.name, value: m.value }))} />}</Card>
              <Card title="Mentors by domain"><HBarList ariaLabel="Mentors by domain" rows={s.byDomain.map((d) => ({ label: humanize(d.id), value: d.value }))} /></Card>
            </div>
          )}
        </div>
      )}
    </Async>
  )
}

function PlatformMentors({ open, onClose }) {
  const { reload } = useCrm()
  const toast = useToast()
  const state = useApi(() => (open ? get(`${CRM_BASE}/mentors/platform`).then((r) => r.data) : Promise.resolve([])), [open])
  const add = async (m) => {
    try {
      await post(`${CRM_BASE}/mentors/platform`, { userId: m.userId })
      toast(`${m.name} added to your network`)
      state.reload()
      reload()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }
  return (
    <Drawer open={open} onClose={onClose} title="Mentors on the platform" subtitle="Mentors who signed up on the platform can join your network in one click.">
      <Async state={state}>
        {(list) => (list.length === 0 ? <Empty>No more platform mentors to add.</Empty> : (
          <ul className="divide-y divide-line">
            {list.map((m) => (
              <li key={m.userId} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0"><p className="font-medium text-ink">{m.name}</p><p className="truncate text-sm text-ink-soft">{[m.designation, m.organisation].filter(Boolean).join(', ') || m.email}</p></div>
                <Button size="sm" variant="secondary" onClick={() => add(m)}>Add</Button>
              </li>
            ))}
          </ul>
        ))}
      </Async>
    </Drawer>
  )
}

const SESSION_FIELDS = [
  { key: 'date', label: 'Date and time', type: 'datetime', required: true },
  { key: 'durationMinutes', label: 'Duration (minutes)', type: 'number' },
  { key: 'mode', label: 'Mode', type: 'select', required: true, default: 'online', options: opts(['online', 'offline']) },
  { key: 'status', label: 'Status', type: 'select', required: true, default: 'scheduled', options: opts(['scheduled', 'completed', 'cancelled']) },
  { key: 'recommendations', label: 'Recommendations', type: 'textarea' },
  { key: 'actionPoints', label: 'Action points', type: 'rows', addLabel: 'Add action point', fields: [{ key: 'text', label: 'Action', type: 'text', required: true, span: 2 }, { key: 'done', label: 'Status', type: 'checkbox', placeholder: 'Completed' }] },
  { key: 'followUpStatus', label: 'Follow-up status', type: 'select', required: true, default: 'none', options: opts(['none', 'pending', 'done']) },
  { key: 'rating', label: 'Startup rating (1-5)', type: 'number', min: 1, max: 5 },
  { key: 'mentorFeedback', label: 'Mentor feedback', type: 'textarea', rows: 2 },
  { key: 'startupFeedback', label: 'Startup feedback', type: 'textarea', rows: 2 },
]

export function SessionDrawer({ target, onClose, onSaved }) {
  // target = { mentorId, assignmentId, session? }
  const [form, setForm] = useState(() => initForm(SESSION_FIELDS, target.session ?? {}))
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const base = `${CRM_BASE}/mentors/${target.mentorId}/assignments/${target.assignmentId}/sessions`
  const save = async () => {
    const e = validate(SESSION_FIELDS, form)
    setErrors(e)
    if (Object.keys(e).length) return setError('Fix the highlighted fields to continue.')
    setBusy(true)
    try {
      const body = toPayload(SESSION_FIELDS, form)
      await (target.session ? patch(`${base}/${target.session._id}`, body) : post(base, body))
      onSaved()
    } catch (err) {
      setError(errorMessage(err))
      setErrors(fieldErrors(err))
    } finally {
      setBusy(false)
    }
    return undefined
  }
  const remove = async () => {
    if (!window.confirm('Delete this session?')) return
    await del(`${base}/${target.session._id}`).then(onSaved).catch((err) => setError(errorMessage(err)))
  }
  return (
    <Drawer open width="wide" onClose={onClose} title={target.session ? 'Edit session' : 'Add session'}
      footer={(<>{error && <div className="mr-auto self-center"><ErrorText>{error}</ErrorText></div>}{target.session && <Button variant="ghost" onClick={remove}>Delete</Button>}<Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Save'}</Button></>)}>
      <FormGrid fields={SESSION_FIELDS} form={form} setForm={setForm} errors={errors} />
    </Drawer>
  )
}

function Assignments({ mentorId, canWrite, onChange }) {
  const state = useApi(() => get(`${CRM_BASE}/mentors/${mentorId}`).then((r) => r.data), [mentorId])
  const startups = useLookupOptions('startup')
  const toast = useToast()
  const [adding, setAdding] = useState(null)
  const [session, setSession] = useState(null)
  const refresh = () => { state.reload(); onChange() }
  const addAssignment = async () => {
    try {
      await post(`${CRM_BASE}/mentors/${mentorId}/assignments`, adding)
      setAdding(null)
      refresh()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }
  return (
    <section className="grid gap-4 rounded-xl border border-line p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg font-bold text-ink">Assigned startups and sessions</h3>
        {canWrite && !adding && <Button size="sm" variant="secondary" onClick={() => setAdding({ startup: '', objectives: '' })}>Assign to a startup</Button>}
      </div>
      {adding && (
        <div className="grid gap-3 rounded-lg bg-canvas/60 p-4">
          <Field label="Startup" htmlFor="as-st" required><Select id="as-st" value={adding.startup} placeholder="Select" options={startups} onChange={(e) => setAdding({ ...adding, startup: e.target.value })} /></Field>
          <Field label="Mentoring objectives" htmlFor="as-ob" optional><TextInput id="as-ob" value={adding.objectives} onChange={(e) => setAdding({ ...adding, objectives: e.target.value })} /></Field>
          <div className="flex gap-2"><Button size="sm" disabled={!adding.startup} onClick={addAssignment}>Assign</Button><Button size="sm" variant="ghost" onClick={() => setAdding(null)}>Cancel</Button></div>
        </div>
      )}
      <Async state={state}>
        {(m) => (m.assignments.length === 0 ? <p className="text-sm text-ink-soft">Not assigned to any startup yet.</p> : m.assignments.map((a) => (
          <div key={a._id} className="rounded-lg border border-line p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><Link to={`/incubator/startups/${a.startup?._id}`} className="font-semibold text-ink hover:text-brand">{a.startup?.name}</Link><span className="ml-2 text-sm text-ink-soft">since {formatDate(a.assignedOn)}</span> <StatusPill status={a.status} /></div>
              {canWrite && <Button size="sm" variant="secondary" onClick={() => setSession({ mentorId, assignmentId: a._id })}>Add session</Button>}
            </div>
            {a.objectives && <p className="mt-1 text-sm text-ink-soft">{a.objectives}</p>}
            {a.sessions.length > 0 && (
              <ul className="mt-3 divide-y divide-line text-sm">
                {a.sessions.map((s) => (
                  <li key={s._id} className="flex items-center justify-between gap-3 py-2">
                    <span>{formatDateTime(s.date)} · {s.durationMinutes ?? '-'} min <StatusPill status={s.status} />{s.rating ? ` · ${s.rating}/5` : ''}</span>
                    <button type="button" className="font-medium text-brand" onClick={() => setSession({ mentorId, assignmentId: a._id, session: s })}>{canWrite ? 'Edit' : 'View'}</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )))}
      </Async>
      {session && <SessionDrawer target={session} onClose={() => setSession(null)} onSaved={() => { setSession(null); refresh() }} />}
    </section>
  )
}

/* ----------------------------- Mentoring sessions ----------------------------- */
export function MentoringSessions() {
  const [status, setStatus] = useState('all')
  const [target, setTarget] = useState(null)
  const state = useApi(() => get(`${CRM_BASE}/mentors/sessions`, { status: status === 'all' ? undefined : status }).then((r) => r.data), [status])
  return (
    <div>
      <PageHeader title="Mentoring Sessions" subtitle="Every mentoring session across the network. Add sessions from a mentor's profile, under Mentors." />
      <div className="mb-5"><Chips value={status} onChange={setStatus} options={[{ id: 'all', label: 'All' }, ...opts(['scheduled', 'completed', 'cancelled'])]} /></div>
      <Card>
        <Async state={state}>
          {(rows) => (rows.length === 0 ? <Empty>No sessions yet.</Empty> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line text-left text-xs text-ink-soft"><th className="py-2 pr-4 font-medium">Date</th><th className="py-2 pr-4 font-medium">Mentor</th><th className="py-2 pr-4 font-medium">Startup</th><th className="py-2 pr-4 font-medium">Minutes</th><th className="py-2 pr-4 font-medium">Status</th><th className="py-2 pr-4 font-medium">Follow-up</th><th className="py-2 pr-4 font-medium">Rating</th><th /></tr></thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => (
                    <tr key={r._id}><td className="py-3 pr-4">{formatDateTime(r.date)}</td><td className="py-3 pr-4 font-medium text-ink">{r.mentor}</td><td className="py-3 pr-4">{r.startup}</td><td className="py-3 pr-4">{r.durationMinutes ?? '-'}</td><td className="py-3 pr-4"><StatusPill status={r.status} /></td><td className="py-3 pr-4">{humanize(r.followUpStatus)}</td><td className="py-3 pr-4">{r.rating ?? '-'}</td>
                      <td className="py-3 text-right"><button type="button" className="font-medium text-brand" onClick={() => setTarget({ mentorId: r.mentorId, assignmentId: r.assignmentId, session: r })}>Open</button></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </Async>
      </Card>
      {target && <SessionDrawer target={target} onClose={() => setTarget(null)} onSaved={() => { setTarget(null); state.reload() }} />}
    </div>
  )
}

/* -------------------------------- Partners -------------------------------- */
const PARTNER_FIELDS = (group) => [
  { key: 'name', label: 'Organisation name', type: 'text', required: true },
  { key: 'category', label: 'Organisation category', type: 'select', required: true, default: PARTNER_GROUPS[group][0], options: opts(PARTNER_GROUPS[group] ?? PARTNER_CATEGORIES) },
  { key: 'contactPerson', label: 'Contact person', type: 'text' },
  { key: 'designation', label: 'Designation', type: 'text' },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'phone', label: 'Phone', type: 'text' },
  { key: 'website', label: 'Website', type: 'url' },
  { key: 'location', label: 'Location', type: 'text' },
  { key: 'areasOfInterest', label: 'Areas of interest', type: 'tags', span: 2 },
  { key: 'schemes', label: 'Associated schemes', type: 'multilookup', lookup: 'scheme' },
  { key: 'mouStatus', label: 'MoU status', type: 'select', required: true, default: 'none', options: opts(['none', 'proposed', 'signed', 'expired']) },
  { key: 'partnershipStart', label: 'Partnership start date', type: 'date' },
  { key: 'partnershipExpiry', label: 'Partnership expiry', type: 'date' },
  { key: 'startupsReferred', label: 'Startups referred', type: 'number' },
  { key: 'activities', label: 'Activities conducted', type: 'textarea' },
  { key: 'supportProvided', label: 'Support provided', type: 'textarea' },
  { key: 'outcomes', label: 'Partnership outcomes', type: 'textarea' },
  {
    key: 'interactions', label: 'Partnership tracking', type: 'rows', addLabel: 'Log an interaction',
    fields: [
      { key: 'type', label: 'Type', type: 'select', required: true, default: 'meeting', options: opts(PARTNER_INTERACTIONS) }, { key: 'date', label: 'Date', type: 'date', required: true },
      { key: 'notes', label: 'Notes', type: 'text', span: 2 },
    ],
  },
]
const PARTNER_TEXT = {
  investors: ['Investors', 'Investors, angel networks and venture capital firms the incubator works with.'],
  industry: ['Industry Partners', 'Corporates, industry associations and technology partners.'],
  institutional: ['Institutional Partners', 'Universities, government departments, financial institutions, research organisations and other support organisations.'],
}

export function Partners({ group }) {
  const [title, subtitle] = PARTNER_TEXT[group]
  const expiring = (p) => p.partnershipExpiry && new Date(p.partnershipExpiry) < new Date(Date.now() + 60 * 86400000)
  return (
    <CrudPage
      key={group} title={title} subtitle={subtitle} endpoint="/partners" module="network" params={{ group }} newLabel="Add organisation" wide fields={PARTNER_FIELDS(group)} empty="No organisations yet."
      filters={[{ key: 'category', label: 'Category', options: opts(PARTNER_GROUPS[group]) }, { key: 'mouStatus', label: 'MoU', options: opts(['none', 'proposed', 'signed', 'expired']) }]}
      columns={[
        { key: 'name', label: 'Organisation', render: (p) => <><span className="font-medium">{p.name}</span><span className="block text-xs text-ink-soft">{humanize(p.category)}</span></> },
        { key: 'contact', label: 'Contact', render: (p) => <>{p.contactPerson}<span className="block text-xs text-ink-soft">{[p.email, p.phone].filter(Boolean).join(' · ')}</span></> },
        { key: 'location', label: 'Location' },
        { key: 'mou', label: 'MoU', render: (p) => <StatusPill status={p.mouStatus} /> },
        { key: 'expiry', label: 'Expires', render: (p) => <span className={expiring(p) ? 'text-amber-700' : ''}>{formatDate(p.partnershipExpiry)}</span> },
        { key: 'referred', label: 'Referred', align: 'right', render: (p) => p.startupsReferred ?? 0 },
      ]}
    />
  )
}
