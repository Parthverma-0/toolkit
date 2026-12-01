import { Link } from 'react-router-dom'
import { Card, Stat } from '../../components/dashboard/Card.jsx'
import { PageHeader } from '../../components/dashboard/ui.jsx'
import Async from '../../components/dashboard/Async.jsx'
import useApi from '../../hooks/useApi.js'
import { get } from '../../api/client.js'

const count = (users, role, key = 'total') => users?.[role]?.[key] || 0

// One place to see the whole platform and what needs the admin's attention
export default function AdminHome() {
  const state = useApi(() => Promise.all([
    get('/admin/stats').then((r) => r.data),
    get('/support/tickets', { status: 'open', limit: 1 }),
    get('/admin/investor-network/stats').then((r) => r.data).catch(() => null),
    get('/admin/videos', { status: 'pending', limit: 1 }).then((r) => r.pending || 0).catch(() => 0),
  ]).then(([stats, tickets, investors, pendingVideos]) => ({ stats, openTickets: tickets.open || 0, investors, pendingVideos })))

  return (
    <div>
      <PageHeader title="Overview" subtitle="Everything on Startup Toolkit at a glance, and what needs you." />
      <Async state={state}>
        {({ stats, openTickets, investors, pendingVideos }) => {
          const pendingInvestors = (investors?.pending || 0) + (investors?.infoRequired || 0)
          const todo = [
            { to: '/admin/mentors', label: 'Mentors waiting for approval', n: stats.pendingReview.mentors },
            { to: '/admin/videos', label: 'Videos waiting for approval', n: pendingVideos },
            { to: '/admin/investors', label: 'Investors waiting for verification', n: pendingInvestors },
            { to: '/admin/support', label: 'Open support messages', n: openTickets },
          ]
          return (
            <div className="grid gap-6">
              <Card title="Needs attention">
                <ul className="divide-y divide-line">
                  {todo.map((t) => (
                    <li key={t.to}>
                      <Link to={t.to} className="flex items-center justify-between py-3 text-base text-ink hover:text-brand">
                        {t.label}
                        <span className={`rounded-full px-3 py-0.5 text-sm font-semibold ${t.n ? 'bg-amber-100 text-amber-800' : 'bg-canvas text-ink-soft'}`}>{t.n}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
              <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
                <Card><Stat value={count(stats.users, 'startup')} label="Startups" /></Card>
                <Card><Stat value={count(stats.users, 'mentor')} label="Mentors" /></Card>
                <Card><Stat value={count(stats.users, 'investor')} label="Investors" /></Card>
                <Card><Stat value={stats.openGrants} label="Open grants" /></Card>
                <Card><Stat value={count(stats.users, 'startup', 'suspended') + count(stats.users, 'mentor', 'suspended') + count(stats.users, 'investor', 'suspended')} label="Suspended accounts" /></Card>
              </div>
              <p className="text-sm text-ink-soft">Open Activity to see what any user did, and to suspend or delete an account.</p>
            </div>
          )
        }}
      </Async>
    </div>
  )
}
