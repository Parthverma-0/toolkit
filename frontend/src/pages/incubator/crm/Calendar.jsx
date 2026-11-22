import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Card } from '../../../components/dashboard/Card.jsx'
import { Button, PageHeader } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import { CRM_BASE } from '../../../components/crm/CrmContext.jsx'
import useApi from '../../../hooks/useApi.js'
import { get } from '../../../api/client.js'
import { humanize } from '../../../utils/format.js'

const TONE = {
  event: 'bg-blue-50 text-blue-700', review: 'bg-violet-50 text-violet-700', booking: 'bg-teal-50 text-teal-700', mentor_session: 'bg-emerald-50 text-emerald-700',
  deadline: 'bg-red-50 text-red-700', agreement: 'bg-amber-50 text-amber-700', milestone: 'bg-orange-50 text-orange-700', task: 'bg-slate-100 text-slate-700',
  follow_up: 'bg-pink-50 text-pink-700',
}
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const key = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
const time = (d) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })

export default function Calendar() {
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [selected, setSelected] = useState(null)
  const from = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
  const to = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0, 23, 59, 59)
  const state = useApi(() => get(`${CRM_BASE}/calendar`, { from: from.toISOString(), to: to.toISOString() }).then((r) => r.data), [cursor.getTime()])
  const move = (n) => { setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + n, 1)); setSelected(null) }

  // Monday-first grid
  const lead = (from.getDay() + 6) % 7
  const cells = Array.from({ length: Math.ceil((lead + to.getDate()) / 7) * 7 }, (_, i) => {
    const day = i - lead + 1
    return day >= 1 && day <= to.getDate() ? new Date(cursor.getFullYear(), cursor.getMonth(), day) : null
  })

  return (
    <div>
      <PageHeader title="Calendar" subtitle="Events, reviews, bookings, mentor sessions, scheme deadlines, agreement end dates, milestones, tasks and follow-ups in one place."
        action={(
          <div className="flex items-center gap-2">
            <Button variant="secondary" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={18} /></Button>
            <span className="w-40 text-center font-display text-lg font-bold">{cursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</span>
            <Button variant="secondary" aria-label="Next month" onClick={() => move(1)}><ChevronRight size={18} /></Button>
          </div>
        )} />
      <Async state={state}>
        {(items) => {
          const byDay = new Map()
          items.forEach((it) => { const k = key(new Date(it.date)); byDay.set(k, [...(byDay.get(k) ?? []), it]) })
          const sel = selected ? byDay.get(key(selected)) ?? [] : null
          return (
            <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
              <Card>
                <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-line bg-line text-sm">
                  {DAYS.map((d) => <div key={d} className="bg-canvas px-2 py-1.5 text-center text-xs font-semibold text-ink-soft">{d}</div>)}
                  {cells.map((day, i) => {
                    const list = day ? byDay.get(key(day)) ?? [] : []
                    const today = day && key(day) === key(new Date())
                    return (
                      <button key={day ? key(day) : `e${i}`} type="button" disabled={!day} onClick={() => setSelected(day)}
                        className={`min-h-24 bg-white p-1.5 text-left align-top transition ${day ? 'hover:bg-brand-soft/40' : 'bg-canvas/40'} ${selected && day && key(selected) === key(day) ? 'ring-2 ring-brand ring-inset' : ''}`}>
                        {day && <span className={`inline-grid size-6 place-items-center rounded-full text-xs ${today ? 'bg-brand font-semibold text-white' : 'text-ink-soft'}`}>{day.getDate()}</span>}
                        <div className="mt-1 grid gap-0.5">
                          {list.slice(0, 3).map((it) => <span key={`${it.type}${it.title}${it.date}`} className={`truncate rounded px-1 py-0.5 text-[11px] ${TONE[it.type] ?? TONE.task}`}>{it.title}</span>)}
                          {list.length > 3 && <span className="text-[11px] text-ink-soft">+{list.length - 3} more</span>}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </Card>
              <Card title={selected ? selected.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }) : 'This month'}>
                {(sel ?? items).length === 0 ? <p className="text-sm text-ink-soft">Nothing scheduled.</p> : (
                  <ul className="grid gap-3">
                    {(sel ?? items).map((it) => (
                      <li key={`${it.type}${it.title}${it.date}`} className="text-sm">
                        <span className={`mr-2 rounded px-1.5 py-0.5 text-[11px] font-medium ${TONE[it.type] ?? TONE.task}`}>{humanize(it.type)}</span>
                        <Link to={`/incubator/${it.link}`} className="text-ink hover:text-brand">{it.title}</Link>
                        <span className="block text-ink-soft">
                          {new Date(it.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                          {['event', 'review', 'booking', 'mentor_session'].includes(it.type) && ` · ${time(it.date)}`}
                        </span>
                      </li>
                    ))}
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
