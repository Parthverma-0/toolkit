import { Badge, Card, Empty } from '../../../components/dashboard/Card.jsx'
import { StatusPill } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import BarChart from '../../../components/dashboard/BarChart.jsx'
import CrudPage from '../../../components/crm/CrudPage.jsx'
import { CRM_BASE } from '../../../components/crm/CrmContext.jsx'
import { REVIEW_ASSESSMENT, REVIEW_SCORES, REVIEW_TYPES, opts } from '../../../constants/crm.js'
import useApi from '../../../hooks/useApi.js'
import { get } from '../../../api/client.js'
import { formatDate, formatDateTime, humanize } from '../../../utils/format.js'

const FIELDS = [
  { key: 'startup', label: 'Startup', type: 'lookup', lookup: 'startup', required: true },
  { key: 'scheme', label: 'Associated scheme', type: 'lookup', lookup: 'scheme' },
  { key: 'type', label: 'Review type', type: 'select', required: true, default: 'monthly', options: opts(REVIEW_TYPES) },
  { key: 'date', label: 'Date and time', type: 'datetime', required: true },
  { key: 'venue', label: 'Venue', type: 'text' },
  { key: 'meetingLink', label: 'Meeting link', type: 'url' },
  { key: 'panel', label: 'Review panel', type: 'tags', span: 2, placeholder: 'Names, separated by commas' },
  { key: 'manager', label: 'Programme manager', type: 'lookup', lookup: 'member' },
  { key: 'status', label: 'Status', type: 'select', required: true, default: 'scheduled', options: opts(['scheduled', 'completed', 'cancelled']) },
  { key: 'agenda', label: 'Meeting agenda', type: 'textarea' },
  { key: 'startupAttended', label: 'Attendance', type: 'checkbox', default: true, placeholder: 'The startup founders attended' },
  { type: 'heading', label: 'Assessment' },
  ...REVIEW_ASSESSMENT.map(([key, label]) => ({ key: `assessment.${key}`, label, type: 'textarea', rows: 2 })),
  { type: 'heading', label: 'Scoring (out of 100)' },
  ...REVIEW_SCORES.map((s) => ({ key: `scores.${s.key}`, label: `${s.label} (max ${s.max})`, type: 'number', min: 0, max: s.max })),
  { type: 'heading', label: 'Minutes of meeting' },
  { key: 'mom.participants', label: 'Meeting participants', type: 'tags', span: 2 },
  { key: 'mom.summary', label: 'Discussion summary', type: 'textarea' },
  { key: 'mom.observations', label: 'Observations', type: 'textarea' },
  { key: 'mom.achievements', label: 'Achievements', type: 'textarea' },
  { key: 'mom.challenges', label: 'Challenges', type: 'textarea' },
  { key: 'mom.recommendations', label: 'Recommendations', type: 'textarea' },
  {
    key: 'mom.actionPoints', label: 'Action points', type: 'rows', addLabel: 'Add action point',
    fields: [
      { key: 'text', label: 'Action', type: 'text', required: true, span: 2 }, { key: 'owner', label: 'Responsible person', type: 'text' },
      { key: 'dueDate', label: 'Target completion date', type: 'date' }, { key: 'done', label: 'Status', type: 'checkbox', placeholder: 'Completed' },
    ],
  },
  { key: 'mom.nextReviewDate', label: 'Next review date', type: 'date' },
]

const total = (r) => (r.totalScore != null ? <Badge tone={r.totalScore >= 70 ? 'success' : r.totalScore >= 40 ? 'warning' : 'danger'}>{r.totalScore}/100</Badge> : '-')

export default function Reviews() {
  return (
    <CrudPage
      title="Startup Reviews" subtitle="Formal review meetings: schedule, assess, score out of 100 and keep structured minutes. Separate from ordinary mentoring sessions."
      endpoint="/reviews" module="reviews" newLabel="Schedule review" wide fields={FIELDS} empty="No reviews scheduled yet." search={false}
      filters={[{ key: 'status', label: 'Status', options: opts(['scheduled', 'completed', 'cancelled']) }, { key: 'type', label: 'Type', options: opts(REVIEW_TYPES) }]}
      columns={[
        { key: 'reviewNo', label: 'Review' },
        { key: 'startup', label: 'Startup', render: (r) => <><span className="font-medium">{r.startup?.name}</span>{r.scheme && <span className="block text-xs text-ink-soft">{r.scheme.name}</span>}</> },
        { key: 'type', label: 'Type', render: (r) => humanize(r.type) },
        { key: 'date', label: 'Date', render: (r) => formatDateTime(r.date) },
        { key: 'panel', label: 'Panel', render: (r) => r.panel?.join(', ') || '-' },
        { key: 'status', label: 'Status', render: (r) => <StatusPill status={r.status} /> },
        { key: 'score', label: 'Score', render: total },
      ]}
      drawerExtra={(row) => <History startupId={row.startup?._id} />}
    />
  )
}

// Every review of the startup, to compare performance across cycles
function History({ startupId }) {
  const state = useApi(() => get(`${CRM_BASE}/reviews`, { startup: startupId, limit: 50 }).then((r) => r.data.slice().reverse()), [startupId])
  return (
    <Card title="Review history">
      <Async state={state}>
        {(list) => {
          const scored = list.filter((r) => r.totalScore != null)
          return list.length <= 1 ? <Empty>This is the only review of this startup so far.</Empty> : (
            <div className="grid gap-5">
              {scored.length > 1 && <BarChart data={scored.map((r) => ({ label: formatDate(r.date), value: r.totalScore }))} ariaLabel="Review scores over time" />}
              <ul className="divide-y divide-line text-sm">
                {list.map((r) => <li key={r._id} className="flex items-center justify-between py-2"><span>{formatDate(r.date)} · {humanize(r.type)}</span>{total(r)}</li>)}
              </ul>
            </div>
          )
        }}
      </Async>
    </Card>
  )
}
