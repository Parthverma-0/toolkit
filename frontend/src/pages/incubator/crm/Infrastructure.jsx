import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, Empty, Progress, Stat } from '../../../components/dashboard/Card.jsx'
import { Button, Drawer, PageHeader, StatusPill, useToast } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import { ErrorText, TextInput } from '../../../components/ui/Field.jsx'
import CrudPage from '../../../components/crm/CrudPage.jsx'
import { CRM_BASE, useCrm } from '../../../components/crm/CrmContext.jsx'
import { FormGrid, initForm, toPayload, validate } from '../../../components/crm/fields.jsx'
import { ASSET_CATEGORIES, SPACE_GROUPS, opts } from '../../../constants/crm.js'
import useApi from '../../../hooks/useApi.js'
import { errorMessage, get, post } from '../../../api/client.js'
import { formatDate, formatINR, formatINRShort, humanize } from '../../../utils/format.js'

/* ----------------------------- Spaces / labs ----------------------------- */
const spaceFields = (group) => [
  { key: 'name', label: 'Space name', type: 'text', required: true },
  { key: 'kind', label: 'Type', type: 'select', required: true, default: SPACE_GROUPS[group][0], options: opts(SPACE_GROUPS[group]) },
  { key: 'floor', label: 'Floor', type: 'text' },
  { key: 'location', label: 'Location', type: 'text' },
  { key: 'capacity', label: 'Capacity (people)', type: 'number' },
  ...(group === 'seats' ? [{ key: 'seats', label: 'Number of seats', type: 'number' }] : []),
  { key: 'monthlyRental', label: 'Monthly rental (INR)', type: 'money' },
  { key: 'maintenanceCharges', label: 'Maintenance charges (INR)', type: 'money' },
  { key: 'electricityCharges', label: 'Electricity charges (INR)', type: 'money' },
  { key: 'status', label: 'Availability', type: 'select', required: true, default: 'active', options: opts(['active', 'maintenance', 'inactive']) },
  { key: 'bookingRules', label: 'Booking rules', type: 'textarea' },
]
const TEXT = {
  seats: ['Coworking Spaces', 'Coworking areas, cabins and workstations with their capacity, occupancy and charges.'],
  rooms: ['Manage Meeting Rooms', 'Meeting rooms, conference rooms and boardrooms. Bookings are under Meeting Rooms.'],
  labs: ['Manage Laboratories', 'Innovation labs, testing facilities and maker spaces. Bookings are under Laboratories.'],
}

export function Spaces({ group }) {
  const [title, subtitle] = TEXT[group]
  return (
    <CrudPage
      key={group} title={title} subtitle={subtitle} endpoint="/spaces" module="infrastructure" params={{ group }} newLabel="Add space" fields={spaceFields(group)} empty="No spaces yet."
      header={group === 'seats' ? () => <Utilisation /> : undefined}
      filters={[{ key: 'kind', label: 'Type', options: opts(SPACE_GROUPS[group]) }, { key: 'status', label: 'Availability', options: opts(['active', 'maintenance', 'inactive']) }]}
      columns={[
        { key: 'spaceId', label: 'ID' },
        { key: 'name', label: 'Space', render: (s) => <><span className="font-medium">{s.name}</span><span className="block text-xs text-ink-soft">{[s.floor && `Floor ${s.floor}`, s.location].filter(Boolean).join(' · ')}</span></> },
        { key: 'kind', label: 'Type', render: (s) => humanize(s.kind) },
        { key: 'capacity', label: 'Capacity', align: 'right', render: (s) => s.capacity ?? '-' },
        ...(group === 'seats' ? [{ key: 'seats', label: 'Seats', align: 'right', render: (s) => s.seats }] : []),
        { key: 'rent', label: 'Monthly rental', align: 'right', render: (s) => (s.monthlyRental ? formatINR(s.monthlyRental) : '-') },
        { key: 'status', label: 'Availability', render: (s) => <StatusPill status={s.status} /> },
      ]}
    />
  )
}

export function Utilisation() {
  const state = useApi(() => get(`${CRM_BASE}/infrastructure/utilisation`, { days: 30 }).then((r) => r.data))
  return (
    <Async state={state}>
      {(u) => (
        <div className="mb-6 grid gap-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <Card><Stat value={u.seats.total} label="Seats available" /></Card>
            <Card><Stat value={u.seats.occupied} label="Occupied" /></Card>
            <Card><Stat value={u.seats.vacant} label="Vacant" /></Card>
            <Card><Stat value={`${u.seats.percent}%`} label="Occupancy" /></Card>
            <Card><Stat value={formatINRShort(u.revenue.monthlyFromSeats)} label="Monthly seat revenue" /></Card>
          </div>
          <Card title="Utilisation, last 30 days">
            <div className="grid gap-6 sm:grid-cols-3">
              <Util label="Meeting rooms" count={`${u.meetingRooms.count} rooms`} percent={u.meetingRooms.percent} note={`${u.meetingRooms.hoursBooked} hours booked`} />
              <Util label="Laboratories" count={`${u.labs.count} labs`} percent={u.labs.percent} note={`${u.labs.hoursBooked} hours booked`} />
              <div><p className="text-sm font-semibold text-ink">Equipment</p><p className="mt-1 text-sm text-ink-soft">{u.equipment.available} of {u.equipment.total} available · {u.equipment.hoursLogged} hours logged</p></div>
            </div>
            {u.revenue.overdue > 0 && <p className="mt-4 text-sm text-red-700">{formatINR(u.revenue.overdue)} of monthly charges is overdue. Deposits held: {formatINR(u.revenue.depositsHeld)}.</p>}
          </Card>
        </div>
      )}
    </Async>
  )
}
const Util = ({ label, count, percent, note }) => (
  <div><p className="text-sm font-semibold text-ink">{label} <span className="font-normal text-ink-soft">· {count}</span></p><div className="mt-2"><Progress value={percent} total={100} /></div><p className="mt-1 text-sm text-ink-soft">{percent}% · {note}</p></div>
)

/* ----------------------------- Seat allocation ----------------------------- */
const ALLOCATION_FIELDS = [
  { key: 'space', label: 'Space', type: 'lookup', lookup: 'space', required: true },
  { key: 'startup', label: 'Startup', type: 'lookup', lookup: 'startup', required: true },
  { key: 'seats', label: 'Number of seats allocated', type: 'number', required: true, min: 1 },
  { key: 'allocatedOn', label: 'Allocation date', type: 'date', required: true },
  { key: 'durationMonths', label: 'Allocation duration (months)', type: 'number' },
  { key: 'monthlyCharges', label: 'Monthly charges (INR)', type: 'money' },
  { key: 'securityDeposit', label: 'Security deposit (INR)', type: 'money' },
  { key: 'paymentStatus', label: 'Payment status', type: 'select', required: true, default: 'pending', options: opts(['paid', 'pending', 'partial', 'overdue', 'waived']) },
  { key: 'status', label: 'Allocation status', type: 'select', required: true, default: 'active', options: opts(['active', 'ended']) },
]
export function Seats() {
  return (
    <CrudPage
      title="Seat Allocation" subtitle="Which startup sits where, for how long, and what they pay. Seats are checked against each space's capacity."
      endpoint="/allocations" module="infrastructure" newLabel="Allocate seats" fields={ALLOCATION_FIELDS} empty="No seats allocated yet." search={false}
      filters={[{ key: 'status', label: 'Status', options: opts(['active', 'ended']) }, { key: 'paymentStatus', label: 'Payment', options: opts(['paid', 'pending', 'partial', 'overdue', 'waived']) }]}
      columns={[
        { key: 'startup', label: 'Startup', render: (a) => <span className="font-medium">{a.startup?.name}</span> },
        { key: 'space', label: 'Space', render: (a) => a.space?.name },
        { key: 'seats', label: 'Seats', align: 'right' },
        { key: 'from', label: 'From', render: (a) => formatDate(a.allocatedOn) },
        { key: 'to', label: 'Until', render: (a) => formatDate(a.endsOn) },
        { key: 'charges', label: 'Monthly', align: 'right', render: (a) => (a.monthlyCharges ? formatINR(a.monthlyCharges) : '-') },
        { key: 'pay', label: 'Payment', render: (a) => <StatusPill status={a.paymentStatus} /> },
        { key: 'status', label: 'Status', render: (a) => <StatusPill status={a.status} /> },
      ]}
    />
  )
}

/* -------------------------------- Assets -------------------------------- */
const ASSET_FIELDS = [
  { key: 'name', label: 'Asset name', type: 'text', required: true },
  { key: 'category', label: 'Asset category', type: 'select', required: true, default: 'other', options: opts(ASSET_CATEGORIES) },
  { key: 'manufacturer', label: 'Manufacturer', type: 'text' },
  { key: 'purchaseDate', label: 'Purchase date', type: 'date' },
  { key: 'purchaseValue', label: 'Purchase value (INR)', type: 'money' },
  { key: 'warrantyUntil', label: 'Warranty until', type: 'date' },
  { key: 'location', label: 'Location', type: 'text' },
  { key: 'space', label: 'Space', type: 'lookup', lookup: 'space' },
  { key: 'assignedTo', label: 'Assigned user', type: 'text' },
  { key: 'available', label: 'Availability', type: 'checkbox', default: true, placeholder: 'Available for use' },
  {
    key: 'maintenanceHistory', label: 'Maintenance history', type: 'rows', addLabel: 'Add maintenance entry',
    fields: [{ key: 'date', label: 'Date', type: 'date', required: true }, { key: 'type', label: 'Type of work', type: 'text' }, { key: 'cost', label: 'Cost (INR)', type: 'money' }, { key: 'notes', label: 'Notes', type: 'text' }],
  },
  {
    key: 'utilisationLog', label: 'Utilisation log', type: 'rows', addLabel: 'Log usage',
    fields: [{ key: 'date', label: 'Date', type: 'date', required: true }, { key: 'user', label: 'Used by', type: 'text' }, { key: 'hours', label: 'Hours', type: 'number' }, { key: 'purpose', label: 'Purpose', type: 'text' }],
  },
]
export function Assets() {
  return (
    <CrudPage
      title="Equipment & Assets" subtitle="Computers, servers, projectors and lab equipment, with warranty, maintenance and usage." endpoint="/assets" module="infrastructure" newLabel="Add asset" wide
      fields={ASSET_FIELDS} empty="No assets recorded yet."
      filters={[{ key: 'category', label: 'Category', options: opts(ASSET_CATEGORIES) }]}
      columns={[
        { key: 'assetId', label: 'ID' },
        { key: 'name', label: 'Asset', render: (a) => <><span className="font-medium">{a.name}</span><span className="block text-xs text-ink-soft">{a.manufacturer}</span></> },
        { key: 'category', label: 'Category', render: (a) => humanize(a.category) },
        { key: 'location', label: 'Location', render: (a) => a.space?.name ?? a.location ?? '-' },
        { key: 'value', label: 'Value', align: 'right', render: (a) => (a.purchaseValue ? formatINR(a.purchaseValue) : '-') },
        { key: 'warranty', label: 'Warranty', render: (a) => <span className={a.warrantyUntil && new Date(a.warrantyUntil) < new Date() ? 'text-red-600' : ''}>{formatDate(a.warrantyUntil)}</span> },
        { key: 'available', label: 'Availability', render: (a) => (a.available ? <StatusPill status="active" label="Available" /> : <StatusPill status="inactive" label={a.assignedTo ? `With ${a.assignedTo}` : 'In use'} />) },
      ]}
    />
  )
}

/* -------------------------------- Bookings -------------------------------- */
const REPEAT = [{ id: 'none', label: 'Does not repeat' }, { id: 'daily', label: 'Every day' }, { id: 'weekly', label: 'Every week' }]
const dayStart = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }

export function Bookings({ group }) {
  const { lookups, can, level } = useCrm()
  const toast = useToast()
  const [from, setFrom] = useState(() => dayStart(new Date()))
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const kinds = SPACE_GROUPS[group]
  const spaces = lookups.spaces.filter((s) => kinds.includes(s.kind) && s.status !== 'inactive')
  const to = new Date(from.getTime() + 7 * 86400000)
  const state = useApi(() => get(`${CRM_BASE}/bookings`, { from: from.toISOString(), to: to.toISOString() }).then((r) => r.data.filter((b) => kinds.includes(b.space?.kind))), [from.getTime(), group])
  const canWrite = can('infrastructure')
  const isManager = level('infrastructure') === 'write' && ['head', 'manager'].includes(lookups.role)
  const fields = [
    { key: 'space', label: group === 'rooms' ? 'Room' : 'Laboratory', type: 'select', required: true, options: spaces.map((s) => ({ id: s._id, label: s.name })) },
    { key: 'title', label: 'Purpose', type: 'text', required: true },
    { key: 'start', label: 'Starts', type: 'datetime', required: true },
    { key: 'end', label: 'Ends', type: 'datetime', required: true },
    { key: 'startup', label: 'Startup', type: 'lookup', lookup: 'startup' },
    { key: 'attendees', label: 'Attendees', type: 'number' },
    { key: 'repeat', label: 'Recurrence', type: 'select', required: true, default: 'none', options: REPEAT },
    { key: 'until', label: 'Repeat until', type: 'date', required: true, showIf: (f) => f.repeat !== 'none' },
  ]
  const save = async () => {
    const e = validate(fields, draft)
    if (Object.keys(e).length) return setError('Fill in the required fields.')
    setBusy(true)
    setError('')
    try {
      const res = await post(`${CRM_BASE}/bookings`, toPayload(fields, draft))
      toast(res.message ?? 'Booked')
      setDraft(null)
      state.reload()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
    return undefined
  }
  const decide = async (b, decision, series) => {
    try {
      await post(`${CRM_BASE}/bookings/${b._id}/decision`, { decision, series })
      toast(decision === 'approved' ? 'Approved' : decision === 'rejected' ? 'Rejected' : 'Cancelled')
      state.reload()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }
  const label = group === 'rooms' ? 'Meeting Rooms' : 'Laboratories'
  const days = Array.from({ length: 7 }, (_, i) => new Date(from.getTime() + i * 86400000))
  return (
    <div>
      <PageHeader title={label} subtitle="Bookings by day. Clashes are blocked, recurring bookings are supported, and requests from the team wait for a manager to approve."
        action={(
          <div className="flex gap-2">
            <Link to={`/incubator/${group}/manage`} className="inline-flex items-center rounded-xl border border-line bg-white px-5 py-2.5 text-base font-semibold text-ink hover:border-glow hover:text-brand">Manage {group === 'rooms' ? 'rooms' : 'labs'}</Link>
            {canWrite && <Button disabled={spaces.length === 0} onClick={() => { setDraft(initForm(fields, {})); setError('') }}>{spaces.length ? 'New booking' : 'Add a space first'}</Button>}
          </div>
        )} />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Button size="sm" variant="secondary" onClick={() => setFrom(new Date(from.getTime() - 7 * 86400000))}>Previous week</Button>
        <TextInput type="date" aria-label="Week starting" className="w-44" value={from.toISOString().slice(0, 10)} onChange={(e) => e.target.value && setFrom(dayStart(e.target.value))} />
        <Button size="sm" variant="secondary" onClick={() => setFrom(new Date(from.getTime() + 7 * 86400000))}>Next week</Button>
      </div>
      <Async state={state}>
        {(bookings) => (
          <div className="grid gap-4">
            {days.map((d) => {
              const list = bookings.filter((b) => dayStart(b.start).getTime() === d.getTime())
              return (
                <Card key={d.getTime()} title={d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}>
                  {list.length === 0 ? <p className="text-sm text-ink-soft">No bookings.</p> : (
                    <ul className="divide-y divide-line">
                      {list.map((b) => (
                        <li key={b._id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                          <span><span className="font-medium text-ink">{b.space?.name}</span> · {new Date(b.start).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} to {new Date(b.end).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} · {b.title}{b.startup && ` · ${b.startup.name}`}{b.groupId && <span className="ml-1 text-xs text-ink-soft">(recurring)</span>} <StatusPill status={b.status} /></span>
                          <span className="flex gap-3">
                            {b.status === 'pending' && isManager && (<><button type="button" className="font-medium text-brand" onClick={() => decide(b, 'approved')}>Approve</button><button type="button" className="font-medium text-red-600" onClick={() => decide(b, 'rejected')}>Reject</button></>)}
                            {canWrite && ['pending', 'approved'].includes(b.status) && <button type="button" className="font-medium text-ink-soft hover:text-red-600" onClick={() => decide(b, 'cancelled', b.groupId && window.confirm('Cancel the whole recurring series? OK = all, Cancel = just this one.'))}>Cancel</button>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              )
            })}
            {bookings.length === 0 && <Empty>Nothing booked this week.</Empty>}
          </div>
        )}
      </Async>
      <Drawer open={Boolean(draft)} onClose={() => setDraft(null)} title="New booking"
        footer={(<>{error && <div className="mr-auto self-center"><ErrorText>{error}</ErrorText></div>}<Button variant="ghost" onClick={() => setDraft(null)}>Cancel</Button><Button disabled={busy} onClick={save}>{busy ? 'Booking...' : 'Book'}</Button></>)}>
        {draft && <FormGrid fields={fields} form={draft} setForm={setDraft} />}
      </Drawer>
    </div>
  )
}
