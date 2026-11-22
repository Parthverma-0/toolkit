import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, Empty } from '../../../components/dashboard/Card.jsx'
import { Drawer, StatusPill } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import CrudPage from '../../../components/crm/CrudPage.jsx'
import { CRM_BASE } from '../../../components/crm/CrmContext.jsx'
import { AGREEMENT_TYPES, opts } from '../../../constants/crm.js'
import useApi from '../../../hooks/useApi.js'
import { get } from '../../../api/client.js'
import { formatDate, formatINR, humanize } from '../../../utils/format.js'

export const conditionOf = (a) => {
  if (a.terminated) return 'terminated'
  if (!a.signedDate) return 'unsigned'
  if (a.endDate && new Date(a.endDate) < new Date()) return 'expired'
  return 'valid'
}
const daysLeft = (a) => (a.endDate ? Math.round((new Date(a.endDate) - new Date()) / 86400000) : null)

const FIELDS = [
  { key: 'startup', label: 'Startup', type: 'lookup', lookup: 'startup', required: true },
  { key: 'type', label: 'Agreement type', type: 'select', required: true, default: 'incubation', options: opts(AGREEMENT_TYPES) },
  { key: 'scheme', label: 'Associated scheme', type: 'lookup', lookup: 'scheme' },
  { key: 'value', label: 'Agreement value (INR), if applicable', type: 'money' },
  { key: 'startDate', label: 'Start date', type: 'date' },
  { key: 'endDate', label: 'End date', type: 'date' },
  { key: 'signedDate', label: 'Signed date', type: 'date', hint: 'Leave empty while the agreement is unsigned' },
  { key: 'renewalStatus', label: 'Renewal', type: 'select', required: true, default: 'none', options: opts(['none', 'due', 'renewed', 'declined']) },
  { key: 'incubatorSignatory', label: 'Incubator signatory', type: 'text' },
  { key: 'startupSignatory', label: 'Startup signatory', type: 'text' },
  { key: 'documentUrl', label: 'Agreement document (link)', type: 'url', span: 2 },
  { type: 'heading', label: 'Amendments' },
  {
    key: 'amendments', label: 'Amendment history', type: 'rows', addLabel: 'Add amendment',
    fields: [{ key: 'date', label: 'Date', type: 'date', required: true }, { key: 'summary', label: 'What changed', type: 'text', required: true }, { key: 'url', label: 'Document (link)', type: 'url', span: 2 }],
  },
  { type: 'heading', label: 'Termination' },
  { key: 'terminated', label: 'Termination status', type: 'checkbox', placeholder: 'This agreement has been terminated' },
  { key: 'terminatedOn', label: 'Terminated on', type: 'date', showIf: (f) => f.terminated },
  { key: 'terminationReason', label: 'Reason', type: 'textarea', showIf: (f) => f.terminated },
]

export default function Agreements() {
  return (
    <CrudPage
      title="Agreements" subtitle="Incubation and scheme agreements. Alerts go out 90, 60 and 30 days before expiry, on expiry, and while an agreement stays unsigned."
      endpoint="/agreements" module="agreements" newLabel="Add agreement" wide fields={FIELDS} empty="No agreements recorded yet."
      header={() => <Reconciliation />}
      filters={[{ key: 'condition', label: 'Condition', options: opts(['valid', 'expired', 'unsigned', 'terminated']) }, { key: 'type', label: 'Type', options: opts(AGREEMENT_TYPES) }]}
      columns={[
        { key: 'agreementNo', label: 'Agreement', render: (a) => a.agreementNo },
        { key: 'startup', label: 'Startup', render: (a) => <><span className="font-medium">{a.startup?.name}</span><span className="block text-xs text-ink-soft">{a.startup?.registrationNo}</span></> },
        { key: 'type', label: 'Type', render: (a) => <>{humanize(a.type)}{a.scheme && <span className="block text-xs text-ink-soft">{a.scheme.name}</span>}</> },
        { key: 'period', label: 'Period', render: (a) => `${formatDate(a.startDate)} to ${formatDate(a.endDate)}` },
        { key: 'signed', label: 'Signed', render: (a) => formatDate(a.signedDate) },
        { key: 'value', label: 'Value', align: 'right', render: (a) => (a.value ? formatINR(a.value) : '-') },
        {
          key: 'condition', label: 'Condition',
          render: (a) => {
            const c = conditionOf(a)
            const d = daysLeft(a)
            return <><StatusPill status={c} />{c === 'valid' && d !== null && d <= 90 && <span className="ml-2 text-xs text-amber-700">{d} days left</span>}</>
          },
        },
      ]}
    />
  )
}

// Signed, valid, expired, terminated, startup discontinued and operational-but-not-incubated are different conditions
function Reconciliation() {
  const state = useApi(() => get(`${CRM_BASE}/agreements/reconciliation`).then((r) => r.data))
  const [open, setOpen] = useState(null)
  return (
    <Card title="Agreement reconciliation" className="mb-6">
      <Async state={state}>
        {({ totals, buckets }) => (
          <>
            <div className="mb-5 grid gap-4 sm:grid-cols-3">
              <Total label="Historical agreements" value={totals.historicalAgreements} />
              <Total label="Startups currently associated" value={totals.currentStartups} />
              <Total label="Startups no longer incubated" value={totals.ceasedStartups} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
              {buckets.map((b) => (
                <button key={b.key} type="button" onClick={() => setOpen(b)} title={b.hint}
                  className="rounded-xl border border-line bg-white p-3 text-left transition hover:border-glow">
                  <p className="font-display text-2xl font-bold text-ink">{b.count}</p>
                  <p className="text-xs leading-snug text-ink-soft">{b.label}</p>
                </button>
              ))}
            </div>
          </>
        )}
      </Async>
      <Drawer open={Boolean(open)} onClose={() => setOpen(null)} width="wide" title={open?.label ?? ''} subtitle={open?.hint}>
        {open && (open.items.length === 0 ? <Empty>None.</Empty> : (
          <ul className="divide-y divide-line">
            {open.items.map((i) => (
              <li key={i._id ?? i.startupId} className="flex items-center justify-between gap-4 py-3 text-sm">
                <div>
                  <Link to={`/incubator/startups/${i.startupId}`} className="font-medium text-ink hover:text-brand">{i.startup}</Link>
                  <p className="text-ink-soft">{i.agreementNo ? `${i.agreementNo} · ${humanize(i.type)} · ${formatDate(i.startDate)} to ${formatDate(i.endDate)}` : i.registrationNo}</p>
                </div>
                <StatusPill status={i.condition ?? i.startupStatus} />
              </li>
            ))}
          </ul>
        ))}
      </Drawer>
    </Card>
  )
}
const Total = ({ label, value }) => <div><p className="font-display text-3xl font-bold text-ink">{value}</p><p className="text-sm text-ink-soft">{label}</p></div>
