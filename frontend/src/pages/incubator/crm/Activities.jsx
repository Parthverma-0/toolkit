import { useState } from 'react'
import { Card, Empty, Stat } from '../../../components/dashboard/Card.jsx'
import { Button, Drawer, StatusPill } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import CrudPage from '../../../components/crm/CrudPage.jsx'
import { CRM_BASE } from '../../../components/crm/CrmContext.jsx'
import { EVENT_CATEGORIES, EVENT_GROUPS, opts } from '../../../constants/crm.js'
import useApi from '../../../hooks/useApi.js'
import { get } from '../../../api/client.js'
import { formatDate, formatDateTime, formatINR, formatINRShort, humanize } from '../../../utils/format.js'

const TEXT = {
  all: ['Events', 'Every workshop, demo day, bootcamp, hackathon and programme the incubator runs, with budget, participants and outcomes.'],
  workshops: ['Workshops', 'Workshops, bootcamps, hackathons, networking and investor sessions.'],
  accelerators: ['Accelerator Programmes', 'Accelerator cohorts and their sessions.'],
  edp: ['EDP Management', 'Entrepreneurship and Faculty Development Programmes.'],
}

const fieldsFor = (group) => {
  const categories = EVENT_GROUPS[group] ?? EVENT_CATEGORIES
  return [
    { key: 'title', label: 'Event title', type: 'text', required: true, span: 2 },
    { key: 'type', label: 'Event category', type: 'select', required: true, default: categories[0], options: opts(categories) },
    { key: 'status', label: 'Status', type: 'select', required: true, default: 'draft', options: opts(['draft', 'published', 'completed', 'cancelled']) },
    { key: 'startsAt', label: 'Starts', type: 'datetime', required: true },
    { key: 'endsAt', label: 'Ends', type: 'datetime', required: true },
    { key: 'mode', label: 'Mode', type: 'select', required: true, default: 'offline', options: opts(['online', 'offline', 'hybrid']) },
    { key: 'venue', label: 'Venue', type: 'text' },
    { key: 'meetingLink', label: 'Meeting link', type: 'url' },
    { key: 'coordinator', label: 'Event coordinator', type: 'text' },
    { key: 'scheme', label: 'Associated scheme', type: 'lookup', lookup: 'scheme' },
    { key: 'capacity', label: 'Capacity', type: 'number' },
    { key: 'visibility', label: 'Who can see it', type: 'select', required: true, default: 'public', options: opts(['public', 'incubator_only', 'cohort_only']) },
    { key: 'description', label: 'Description', type: 'textarea' },
    { key: 'startups', label: 'Associated startups', type: 'multilookup', lookup: 'startup' },
    { key: 'mentors', label: 'Mentor details', type: 'tags', span: 2, placeholder: 'Mentor names, separated by commas' },
    {
      key: 'speakers', label: 'Speaker details', type: 'rows', addLabel: 'Add speaker',
      fields: [{ key: 'name', label: 'Name', type: 'text', required: true }, { key: 'designation', label: 'Designation', type: 'text' }, { key: 'organisation', label: 'Organisation', type: 'text', span: 2 }],
    },
    { type: 'heading', label: 'Budget and outcome' },
    { key: 'budget', label: 'Event budget (INR)', type: 'money' },
    { key: 'expenditure', label: 'Actual expenditure (INR)', type: 'money' },
    { key: 'outcomes', label: 'Outcomes', type: 'textarea' },
    { key: 'reportUrl', label: 'Event report (link)', type: 'url' },
    { key: 'attendanceSheetUrl', label: 'Attendance sheet (link)', type: 'url' },
    { key: 'feedbackFormUrl', label: 'Feedback form (link)', type: 'url' },
    { key: 'photos', label: 'Photographs (links, one per line)', type: 'lines' },
    { type: 'heading', label: 'Participants' },
    {
      key: 'participants', label: 'Participant management', type: 'rows', addLabel: 'Add participant',
      fields: [
        { key: 'name', label: 'Name', type: 'text', required: true }, { key: 'organisation', label: 'Organisation', type: 'text' },
        { key: 'startup', label: 'Startup', type: 'lookup', lookup: 'startup' }, { key: 'category', label: 'Participant category', type: 'select', required: true, default: 'startup', options: opts(['startup', 'mentor', 'speaker', 'student', 'guest', 'other']) },
        { key: 'email', label: 'Email', type: 'email' }, { key: 'phone', label: 'Contact', type: 'text' },
        { key: 'attendance', label: 'Attendance status', type: 'select', required: true, default: 'registered', options: opts(['registered', 'attended', 'absent']) }, { key: 'feedback', label: 'Feedback', type: 'text' },
      ],
    },
  ]
}

export default function Activities({ group = 'all' }) {
  const [title, subtitle] = TEXT[group]
  const [outcomes, setOutcomes] = useState(false)
  const categories = EVENT_GROUPS[group]
  return (
    <>
      <CrudPage
        key={group} title={title} subtitle={subtitle} endpoint="/events" module="activities" params={categories ? { categories: categories.join(',') } : undefined}
        newLabel="Add event" wide fields={fieldsFor(group)} empty="No events yet."
        actions={<Button variant="secondary" onClick={() => setOutcomes(true)}>Outcome report</Button>}
        filters={[{ key: 'status', label: 'Status', options: opts(['draft', 'published', 'completed', 'cancelled']) }]}
        columns={[
          { key: 'title', label: 'Event', render: (e) => <><span className="font-medium">{e.title}</span><span className="block text-xs text-ink-soft">{humanize(e.type)}{e.scheme && ` · ${e.scheme.name}`}</span></> },
          { key: 'date', label: 'Date', render: (e) => formatDateTime(e.startsAt) },
          { key: 'venue', label: 'Venue', render: (e) => e.venue || humanize(e.mode) },
          { key: 'participants', label: 'Participants', align: 'right', render: (e) => `${e.participants?.filter((p) => p.attendance === 'attended').length ?? 0} / ${e.participants?.length ?? 0}` },
          { key: 'budget', label: 'Budget', align: 'right', render: (e) => (e.budget ? formatINRShort(e.budget) : '-') },
          { key: 'spent', label: 'Spent', align: 'right', render: (e) => (e.expenditure ? formatINRShort(e.expenditure) : '-') },
          { key: 'status', label: 'Status', render: (e) => <StatusPill status={e.status} /> },
        ]}
      />
      <Outcomes open={outcomes} onClose={() => setOutcomes(false)} />
    </>
  )
}

function Outcomes({ open, onClose }) {
  const state = useApi(() => (open ? get(`${CRM_BASE}/events/outcomes`).then((r) => r.data) : Promise.resolve(null)), [open])
  return (
    <Drawer open={open} onClose={onClose} width="wide" title="Event outcome report" subtitle="Across all events that were not cancelled.">
      <Async state={state}>
        {(d) => (!d ? null : (
          <div className="grid gap-6">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Card><Stat value={d.totals.events} label="Events conducted" /></Card>
              <Card><Stat value={d.totals.participants} label="Participants" /></Card>
              <Card><Stat value={d.totals.attended} label="Attended" /></Card>
              <Card><Stat value={d.totals.startupParticipation} label="Startup participation" /></Card>
              <Card><Stat value={d.totals.mentorParticipation} label="Mentor participation" /></Card>
              <Card><Stat value={d.totals.speakerParticipation} label="Speakers" /></Card>
              <Card><Stat value={formatINRShort(d.totals.budget)} label="Budget" /></Card>
              <Card><Stat value={formatINRShort(d.totals.expenditure)} label="Expenditure" /></Card>
            </div>
            {d.events.length === 0 ? <Empty>No events yet.</Empty> : (
              <ul className="divide-y divide-line text-sm">
                {d.events.map((e) => (
                  <li key={e._id} className="py-3">
                    <p className="font-medium text-ink">{e.title} <span className="font-normal text-ink-soft">· {humanize(e.type)} · {formatDate(e.startsAt)}</span></p>
                    <p className="text-ink-soft">{e.participants} participants ({e.attended} attended) · budget {formatINR(e.budget)} · spent {formatINR(e.expenditure)}</p>
                    {e.outcomes && <p className="mt-1 text-ink">{e.outcomes}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </Async>
    </Drawer>
  )
}
