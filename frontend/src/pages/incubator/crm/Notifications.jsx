import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Bell, Info } from 'lucide-react'
import { Card, Empty } from '../../../components/dashboard/Card.jsx'
import { Chips, PageHeader } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import { CRM_BASE } from '../../../components/crm/CrmContext.jsx'
import useApi from '../../../hooks/useApi.js'
import { get } from '../../../api/client.js'
import { formatDate, humanize } from '../../../utils/format.js'

const ICON = { critical: AlertTriangle, warning: Bell, info: Info }
const TONE = { critical: 'text-red-600 bg-red-50', warning: 'text-amber-600 bg-amber-50', info: 'text-brand bg-brand-soft' }

// The alert feed is computed from live data, so it is always current. The head also gets it by email each week.
export default function Notifications() {
  const state = useApi(() => get(`${CRM_BASE}/alerts`).then((r) => ({ list: r.data, counts: r.counts })))
  const [severity, setSeverity] = useState('all')
  const [type, setType] = useState('all')
  return (
    <div>
      <PageHeader title="Notifications" subtitle="Agreement expiry, pending reports, upcoming reviews and mentor sessions, government deadlines, tasks and document expiry. The head also receives this by email every week." />
      <Async state={state}>
        {({ list, counts }) => {
          const types = [...new Set(list.map((a) => a.type))]
          const shown = list.filter((a) => (severity === 'all' || a.severity === severity) && (type === 'all' || a.type === type))
          return (
            <div className="grid gap-5">
              <div className="grid gap-3">
                <Chips value={severity} onChange={setSeverity} options={[
                  { id: 'all', label: `All (${counts.total})` }, { id: 'critical', label: `Urgent (${counts.critical})` }, { id: 'warning', label: `Needs attention (${counts.warning})` }, { id: 'info', label: 'For information' },
                ]} />
                {types.length > 1 && <Chips value={type} onChange={setType} options={[{ id: 'all', label: 'Every type' }, ...types.map((t) => ({ id: t, label: humanize(t) }))]} />}
              </div>
              <Card>
                {shown.length === 0 ? <Empty title="You are all caught up">Nothing needs attention right now.</Empty> : (
                  <ul className="divide-y divide-line">
                    {shown.map((a) => {
                      const Icon = ICON[a.severity]
                      return (
                        <li key={a.id} className="flex items-start gap-4 py-3.5">
                          <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-full ${TONE[a.severity]}`}><Icon size={16} /></span>
                          <div className="min-w-0 flex-1">
                            <Link to={a.link} className="font-medium text-ink hover:text-brand">{a.title}</Link>
                            <p className="text-sm text-ink-soft">{humanize(a.type)}{a.detail ? ` · ${a.detail}` : ''}</p>
                          </div>
                          <span className="shrink-0 text-sm text-ink-soft">{formatDate(a.date)}</span>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </Card>
            </div>
          )
        }}
      </Async>
    </div>
  )
}
