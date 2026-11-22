import { Link } from 'react-router-dom'
import { Card, Empty, Stat } from '../../../components/dashboard/Card.jsx'
import { Button, PageHeader, StatusPill, useToast } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import CrudPage from '../../../components/crm/CrudPage.jsx'
import { CRM_BASE, useCrm } from '../../../components/crm/CrmContext.jsx'
import { useAuth } from '../../../context/AuthContext.jsx'
import { COMM_FIELDS, TASK_FIELDS } from './crmFields.js'
import { COMM_TYPES, TASK_PRIORITIES, opts } from '../../../constants/crm.js'
import useApi from '../../../hooks/useApi.js'
import { errorMessage, get, post } from '../../../api/client.js'
import { formatDate, formatDateTime, humanize } from '../../../utils/format.js'

/* ------------------------------ Tasks and approvals ------------------------------ */
const overdue = (t) => t.dueDate && new Date(t.dueDate) < new Date() && !['done', 'cancelled', 'approved', 'rejected'].includes(t.status)

export function Tasks({ kind = 'task' }) {
  const approvals = kind === 'approval'
  const toast = useToast()
  const { lookups } = useCrm()
  const { user } = useAuth()
  const canDecide = (t) => t.kind === 'approval' && t.status === 'pending' && (['head', 'manager'].includes(lookups.role) || t.assignee?._id === user?.id)
  const decide = async (t, decision, reload) => {
    const note = decision === 'rejected' ? window.prompt('Reason for rejecting (optional)') ?? '' : ''
    try {
      await post(`${CRM_BASE}/tasks/${t._id}/decision`, { decision, note })
      toast(decision === 'approved' ? 'Approved' : 'Rejected')
      reload()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }
  return (
    <CrudPage
      key={kind} title={approvals ? 'Approvals' : 'Tasks'} module="operations" endpoint="/tasks" params={{ kind }} newLabel={approvals ? 'Request approval' : 'Add task'}
      subtitle={approvals ? 'Requests that need a manager or named approver to say yes or no.' : 'Work for the team, with owners, due dates and priorities.'}
      fields={TASK_FIELDS(kind)} initial={() => ({ kind })} empty={approvals ? 'No approval requests.' : 'No tasks yet.'}
      filters={[{ key: 'status', label: 'Status', options: opts(approvals ? ['pending', 'approved', 'rejected'] : ['todo', 'in_progress', 'done', 'cancelled']) }, ...(approvals ? [] : [{ key: 'priority', label: 'Priority', options: opts(TASK_PRIORITIES) }])]}
      columns={[
        { key: 'title', label: approvals ? 'Request' : 'Task', render: (t) => <><span className="font-medium">{t.title}</span>{(t.startup || t.scheme) && <span className="block text-xs text-ink-soft">{[t.startup?.name, t.scheme?.name].filter(Boolean).join(' · ')}</span>}</> },
        { key: 'assignee', label: approvals ? 'Approver' : 'Assigned to', render: (t) => t.assignee?.name ?? 'Unassigned' },
        { key: 'due', label: 'Due', render: (t) => <span className={overdue(t) ? 'font-medium text-red-600' : ''}>{formatDate(t.dueDate)}</span> },
        { key: 'priority', label: 'Priority', render: (t) => humanize(t.priority) },
        { key: 'status', label: 'Status', render: (t) => <StatusPill status={t.status} /> },
      ]}
      rowActions={(t, reload) => (canDecide(t) ? (
        <span className="mr-2 inline-flex gap-2"><Button size="sm" onClick={() => decide(t, 'approved', reload)}>Approve</Button><Button size="sm" variant="secondary" onClick={() => decide(t, 'rejected', reload)}>Reject</Button></span>
      ) : null)}
    />
  )
}

/* ------------------------------ Communication logs ------------------------------ */
export function Communications() {
  return (
    <CrudPage
      title="Communication Logs" subtitle="Every call, email and meeting with a startup, with follow-ups." endpoint="/communications" module="operations" newLabel="Log communication" wide
      fields={COMM_FIELDS(true)} empty="Nothing logged yet."
      filters={[{ key: 'type', label: 'Type', options: opts(COMM_TYPES) }, { key: 'followUpDone', label: 'Follow-up', options: [{ id: 'false', label: 'Open' }, { id: 'true', label: 'Done' }] }]}
      columns={[
        { key: 'date', label: 'Date', render: (c) => formatDateTime(c.date) },
        { key: 'startup', label: 'Startup', render: (c) => <Link to={`/incubator/startups/${c.startup?._id}`} onClick={(e) => e.stopPropagation()} className="font-medium hover:text-brand">{c.startup?.name}</Link> },
        { key: 'type', label: 'Type', render: (c) => humanize(c.type) },
        { key: 'subject', label: 'Subject', render: (c) => <>{c.subject}{c.summary && <span className="block max-w-md truncate text-xs text-ink-soft">{c.summary}</span>}</> },
        { key: 'who', label: 'From to', render: (c) => [c.sender, c.recipient].filter(Boolean).join(' to ') || '-' },
        { key: 'follow', label: 'Follow-up', render: (c) => (c.followUpRequired ? (c.followUpDone ? <StatusPill status="done" /> : <span className={c.nextFollowUp && new Date(c.nextFollowUp) < new Date() ? 'text-red-600' : ''}>{formatDate(c.nextFollowUp)}</span>) : '-') },
      ]}
    />
  )
}

/* ---------------------------------- Compliance ---------------------------------- */
export function Compliance() {
  const state = useApi(() => get(`${CRM_BASE}/documents/compliance`).then((r) => r.data))
  return (
    <div>
      <PageHeader title="Compliance Tracker" subtitle="Missing documents, expired certificates, unsigned agreements, upcoming reporting deadlines, incomplete startup files and pending utilisation certificates." />
      <Async state={state}>
        {(d) => (
          <div className="grid gap-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
              {[['Startups missing documents', d.missingMandatory.length], ['Expired documents', d.expired.length], ['Expiring in 60 days', d.expiringSoon.length], ['Unsigned agreements', d.pendingAgreements.length], ['Reporting deadlines', d.reportingDeadlines.length], ['Pending certificates', d.pendingUtilisation.length]].map(([l, v]) => (
                <Card key={l}><Stat value={v} label={l} /></Card>
              ))}
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card title="Incomplete startup files" action={<Link to="/incubator/onboarding" className="text-sm font-semibold text-brand">Onboarding</Link>}>
                {d.missingMandatory.length === 0 ? <Empty>Every active startup has its mandatory documents.</Empty> : (
                  <ul className="divide-y divide-line text-sm">{d.missingMandatory.map((s) => <li key={s._id} className="py-2.5"><Link to={`/incubator/startups/${s._id}`} className="font-medium text-ink hover:text-brand">{s.name}</Link><span className="text-ink-soft"> · {s.done} of {s.total} received</span><p className="text-ink-soft">Missing: {s.missing.join(', ')}</p></li>)}</ul>
                )}
              </Card>
              <Card title="Expired and expiring documents" action={<Link to="/incubator/documents" className="text-sm font-semibold text-brand">Repository</Link>}>
                {d.expired.length + d.expiringSoon.length === 0 ? <Empty>Nothing is expiring.</Empty> : (
                  <ul className="divide-y divide-line text-sm">{[...d.expired.map((x) => ({ ...x, late: true })), ...d.expiringSoon].map((x) => <li key={x._id} className="flex justify-between py-2.5"><span>{x.title} <span className="text-ink-soft">· {humanize(x.group)}</span></span><span className={x.late ? 'font-medium text-red-600' : 'text-ink-soft'}>{x.late ? 'Expired ' : ''}{formatDate(x.expiryDate)}</span></li>)}</ul>
                )}
              </Card>
              <Card title="Agreements awaiting signature" action={<Link to="/incubator/agreements" className="text-sm font-semibold text-brand">Agreements</Link>}>
                {d.pendingAgreements.length === 0 ? <Empty>None.</Empty> : <ul className="divide-y divide-line text-sm">{d.pendingAgreements.map((a) => <li key={a._id} className="flex justify-between py-2.5"><span>{a.startup} <span className="text-ink-soft">· {a.agreementNo}</span></span><span className="text-ink-soft">since {formatDate(a.since)}</span></li>)}</ul>}
              </Card>
              <Card title="Upcoming reporting deadlines">
                {d.reportingDeadlines.length === 0 ? <Empty>None in the next 60 days.</Empty> : <ul className="divide-y divide-line text-sm">{d.reportingDeadlines.map((r) => <li key={`${r.schemeId}${r.dueDate}`} className="flex justify-between py-2.5"><Link to={`/incubator/schemes/${r.schemeId}`} className="hover:text-brand">{r.scheme}{r.title ? `: ${r.title}` : ''}</Link><span className={new Date(r.dueDate) < new Date() ? 'font-medium text-red-600' : 'text-ink-soft'}>{formatDate(r.dueDate)}</span></li>)}</ul>}
              </Card>
              <Card title="Pending utilisation certificates" className="lg:col-span-2">
                {d.pendingUtilisation.length === 0 ? <Empty>None pending.</Empty> : <ul className="divide-y divide-line text-sm">{d.pendingUtilisation.map((u) => <li key={`${u.scheme}${u.title}`} className="py-2.5">{u.title} <span className="text-ink-soft">· {u.scheme}</span></li>)}</ul>}
              </Card>
              {d.pendingApproval.length > 0 && (
                <Card title="Documents awaiting approval" className="lg:col-span-2">
                  <ul className="divide-y divide-line text-sm">{d.pendingApproval.map((x) => <li key={x._id} className="py-2.5">{x.title} <span className="text-ink-soft">· {humanize(x.group)}</span></li>)}</ul>
                </Card>
              )}
            </div>
          </div>
        )}
      </Async>
    </div>
  )
}
