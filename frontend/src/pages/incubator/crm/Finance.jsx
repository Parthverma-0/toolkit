import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, Empty, Stat } from '../../../components/dashboard/Card.jsx'
import { Button, Drawer, PageHeader, StatusPill, useToast } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import HBarList from '../../../components/dashboard/HBarList.jsx'
import { ErrorText } from '../../../components/ui/Field.jsx'
import CrudPage from '../../../components/crm/CrudPage.jsx'
import { CRM_BASE, useCrm } from '../../../components/crm/CrmContext.jsx'
import { FormGrid, initForm, toPayload, validate } from '../../../components/crm/fields.jsx'
import { ReportPicker } from './Reports.jsx'
import { EXPENDITURE_CATEGORIES, FUNDING_CATEGORIES, opts } from '../../../constants/crm.js'
import useApi from '../../../hooks/useApi.js'
import { errorMessage, get, post } from '../../../api/client.js'
import { formatDate, formatINR, formatINRShort, humanize } from '../../../utils/format.js'

const useSummary = () => useApi(() => get(`${CRM_BASE}/finance/summary`).then((r) => r.data))
const Totals = ({ t }) => (
  <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
    {[['Sanctioned', t.sanctioned], ['Received', t.received], ['Utilised', t.utilised], ['Disbursed to startups', t.disbursed], ['Pending disbursement', t.pendingDisbursement]].map(([l, v]) => (
      <Card key={l}><Stat value={formatINRShort(v)} label={l} /></Card>
    ))}
  </div>
)
const Head = ({ th }) => <thead><tr className="border-b border-line text-left text-xs text-ink-soft">{th.map((h, i) => <th key={h} className={`py-2 pr-4 font-medium ${i > 0 && h.startsWith('#') ? 'text-right' : ''}`}>{h.replace(/^#/, '')}</th>)}</tr></thead>

/* ----------------------------- Grants received ----------------------------- */
const TRANCHE = [
  { key: 'scheme', label: 'Scheme', type: 'lookup', lookup: 'scheme', required: true, local: true },
  { key: 'amount', label: 'Amount received (INR)', type: 'money', required: true },
  { key: 'date', label: 'Payment date', type: 'date', required: true },
  { key: 'reference', label: 'Transaction reference', type: 'text' },
  { key: 'note', label: 'Note', type: 'text' },
]
const EXPENSE = [
  { key: 'scheme', label: 'Scheme', type: 'lookup', lookup: 'scheme', required: true, local: true },
  { key: 'category', label: 'Expenditure category', type: 'select', required: true, default: 'programme_delivery', options: opts(EXPENDITURE_CATEGORIES) },
  { key: 'amount', label: 'Amount (INR)', type: 'money', required: true },
  { key: 'date', label: 'Date', type: 'date', required: true },
  { key: 'reference', label: 'Reference', type: 'text' },
  { key: 'description', label: 'Description', type: 'text', span: 2 },
]

function QuickAdd({ open, title, fields, path, onClose, onDone }) {
  const toast = useToast()
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (open && !form) setForm(initForm(fields, {}))
  if (!open && form) setForm(null)
  const save = async () => {
    const e = validate(fields, form)
    if (Object.keys(e).length) return setError('Fill in the required fields.')
    setBusy(true)
    setError('')
    try {
      await post(`${CRM_BASE}/schemes/${form.scheme}/${path}`, toPayload(fields, form))
      toast('Recorded')
      onDone()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
    return undefined
  }
  return (
    <Drawer open={open} onClose={onClose} title={title}
      footer={(<>{error && <div className="mr-auto self-center"><ErrorText>{error}</ErrorText></div>}<Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Save'}</Button></>)}>
      {form && <FormGrid fields={fields} form={form} setForm={setForm} />}
    </Drawer>
  )
}

export function GrantsReceived() {
  const state = useSummary()
  const { can } = useCrm()
  const [adding, setAdding] = useState(false)
  return (
    <div>
      <PageHeader title="Grants Received" subtitle="Funds received from government schemes, tranche by tranche."
        action={can('finance') && <Button onClick={() => setAdding(true)}>Record a tranche</Button>} />
      <Async state={state}>
        {(d) => (
          <>
            <Totals t={d.totals} />
            <Card>
              {d.receipts.length === 0 ? <Empty>No tranches recorded yet.</Empty> : (
                <div className="overflow-x-auto"><table className="w-full text-sm">
                  <Head th={['Date', 'Scheme', 'Financial year', 'Reference', '#Amount']} />
                  <tbody className="divide-y divide-line">
                    {d.receipts.map((r) => <tr key={r._id}><td className="py-3 pr-4">{formatDate(r.date)}</td><td className="py-3 pr-4"><Link to={`/incubator/schemes/${r.schemeId}`} className="font-medium text-ink hover:text-brand">{r.scheme}</Link></td><td className="py-3 pr-4">{r.financialYear}</td><td className="py-3 pr-4 text-ink-soft">{r.reference}{r.note && ` · ${r.note}`}</td><td className="py-3 pr-4 text-right tabular-nums">{formatINR(r.amount)}</td></tr>)}
                  </tbody>
                </table></div>
              )}
            </Card>
          </>
        )}
      </Async>
      <QuickAdd open={adding} title="Record a tranche" fields={TRANCHE} path="tranches" onClose={() => setAdding(false)} onDone={() => { setAdding(false); state.reload() }} />
    </div>
  )
}

/* ---------------------------- Startup funding ---------------------------- */
const FUNDING_FIELDS = [
  { key: 'startup', label: 'Startup', type: 'lookup', lookup: 'startup', required: true },
  { key: 'fundingType', label: 'Funding type', type: 'select', required: true, default: 'government_grant', options: opts(FUNDING_CATEGORIES) },
  { key: 'source', label: 'Funding source', type: 'text', placeholder: 'e.g. Startup India Seed Fund Scheme, Seedfold Ventures' },
  { key: 'scheme', label: 'Government scheme', type: 'lookup', lookup: 'scheme' },
  { key: 'sanctionedAmount', label: 'Sanctioned amount (INR)', type: 'money' },
  { key: 'approvedAmount', label: 'Approved amount (INR)', type: 'money' },
  { key: 'status', label: 'Funding status', type: 'select', required: true, default: 'proposed', options: opts(['proposed', 'sanctioned', 'partially_disbursed', 'disbursed', 'closed', 'cancelled']), hint: 'Moves to partially disbursed / disbursed by itself as tranches are added' },
  {
    key: 'tranches', label: 'Tranches (disbursement and utilisation)', type: 'rows', addLabel: 'Add tranche',
    fields: [
      { key: 'amount', label: 'Disbursed (INR)', type: 'money', required: true }, { key: 'date', label: 'Disbursement date', type: 'date', required: true },
      { key: 'utilised', label: 'Utilised so far (INR)', type: 'money' }, { key: 'reference', label: 'Reference', type: 'text' }, { key: 'note', label: 'Note', type: 'text', span: 2 },
    ],
  },
  { key: 'ucStatus', label: 'Utilisation certificate', type: 'select', required: true, default: 'not_required', options: opts(['not_required', 'pending', 'submitted', 'approved']) },
  { key: 'utilisationCertificateUrl', label: 'Certificate (link)', type: 'url' },
  { key: 'notes', label: 'Notes', type: 'textarea' },
]
const fundingColumns = [
  { key: 'startup', label: 'Startup', render: (f) => <span className="font-medium">{f.startup?.name}</span> },
  { key: 'type', label: 'Type / source', render: (f) => <>{humanize(f.fundingType)}<span className="block text-xs text-ink-soft">{[f.source, f.scheme?.name].filter(Boolean).join(' · ')}</span></> },
  { key: 'approved', label: 'Approved', align: 'right', render: (f) => formatINRShort(f.approvedAmount ?? f.sanctionedAmount) },
  { key: 'disbursed', label: 'Disbursed', align: 'right', render: (f) => formatINRShort(f.disbursedAmount) },
  { key: 'utilised', label: 'Utilised', align: 'right', render: (f) => formatINRShort(f.utilisedAmount) },
  { key: 'outstanding', label: 'Outstanding', align: 'right', render: (f) => formatINRShort(f.outstandingAmount) },
  { key: 'uc', label: 'UC', render: (f) => <StatusPill status={f.ucStatus} /> },
  { key: 'status', label: 'Status', render: (f) => <StatusPill status={f.status} /> },
]

export function StartupFunding({ kind }) {
  const grants = kind === 'grants'
  return (
    <CrudPage
      key={kind ?? 'all'} title={grants ? 'Fund Disbursement' : 'Startup Funding'} wide
      subtitle={grants ? 'Government grants sanctioned to startups, disbursed in tranches, with utilisation and certificates.' : 'Everything each startup has raised or been given: grants, seed, equity, debt, convertibles and more.'}
      endpoint="/startup-funding" module="finance" params={kind ? { kind } : undefined} newLabel={grants ? 'Record disbursement' : 'Add funding'} fields={FUNDING_FIELDS} columns={fundingColumns}
      initial={() => (grants ? { fundingType: 'government_grant' } : {})} empty="No funding recorded yet."
      filters={[{ key: 'status', label: 'Status', options: opts(['proposed', 'sanctioned', 'partially_disbursed', 'disbursed', 'closed']) }, ...(grants ? [] : [{ key: 'fundingType', label: 'Type', options: opts(FUNDING_CATEGORIES) }])]}
    />
  )
}

/* -------------------------- Budget and utilisation -------------------------- */
export function Budget() {
  const state = useSummary()
  const { can } = useCrm()
  const [adding, setAdding] = useState(false)
  return (
    <div>
      <PageHeader title="Budget & Utilisation" subtitle="Approved budget against actual expenditure, scheme by scheme and year by year. Financial tracking and reconciliation only, not a replacement for accounting software."
        action={can('finance') && <Button onClick={() => setAdding(true)}>Record expenditure</Button>} />
      <Async state={state}>
        {(d) => (
          <div className="grid gap-6">
            <Totals t={d.totals} />
            <Card title="Scheme-wise utilisation">
              {d.schemeUtilisation.length === 0 ? <Empty>No scheme has funds yet.</Empty> : (
                <div className="overflow-x-auto"><table className="w-full text-sm">
                  <Head th={['Scheme', '#Sanctioned', '#Budget', '#Received', '#Utilised', '#Remaining', '#Used', '#To startups']} />
                  <tbody className="divide-y divide-line">
                    {d.schemeUtilisation.map((s) => <tr key={s._id}><td className="py-3 pr-4"><Link to={`/incubator/schemes/${s._id}`} className="font-medium text-ink hover:text-brand">{s.name}</Link></td>{[s.sanctioned, s.budget, s.received, s.utilised, s.remaining].map((v, i) => <td key={i} className="py-3 pr-4 text-right tabular-nums">{formatINRShort(v)}</td>)}<td className="py-3 pr-4 text-right tabular-nums">{s.percent}%</td><td className="py-3 pr-4 text-right tabular-nums">{formatINRShort(s.disbursedToStartups)}</td></tr>)}
                  </tbody>
                </table></div>
              )}
            </Card>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card title="Budget versus actual">
                {d.budgetVsActual.length === 0 ? <Empty>Set an approved budget on a scheme to compare.</Empty> : (
                  <ul className="grid gap-4">{d.budgetVsActual.map((b) => <li key={b.name}><p className="mb-1 flex justify-between text-sm"><span className="text-ink">{b.name}</span><span className={b.variance < 0 ? 'text-red-600' : 'text-ink-soft'}>{b.variance < 0 ? 'Over by' : 'Under by'} {formatINRShort(Math.abs(b.variance))}</span></p><HBarList ariaLabel={b.name} format={formatINRShort} rows={[{ label: 'Budget', value: b.budget }, { label: 'Actual', value: b.actual }]} /></li>)}</ul>
                )}
              </Card>
              <Card title="Expenditure by financial year">
                {d.expenditureByYear.length === 0 ? <Empty>No expenditure recorded.</Empty> : (
                  <div className="grid gap-5">{d.expenditureByYear.map((y) => (
                    <div key={y.fy}><p className="mb-2 flex justify-between text-sm font-semibold text-ink"><span>FY {y.fy}</span><span>{formatINR(y.total)}</span></p>
                      <HBarList ariaLabel={`FY ${y.fy}`} format={formatINRShort} rows={Object.entries(y.byCategory).map(([k, v]) => ({ label: humanize(k), value: v }))} /></div>
                  ))}</div>
                )}
              </Card>
            </div>
          </div>
        )}
      </Async>
      <QuickAdd open={adding} title="Record expenditure" fields={EXPENSE} path="expenditures" onClose={() => setAdding(false)} onDone={() => { setAdding(false); state.reload() }} />
    </div>
  )
}

/* ----------------------------- Financial reports ----------------------------- */
export function FinanceReports() {
  const state = useSummary()
  return (
    <div>
      <PageHeader title="Financial Reports" subtitle="Scheme-wise utilisation, startup-wise funding, disbursement statements, pending disbursements, unutilised grants and budget against actual." />
      <div className="grid gap-6">
        <Card title="Download a report"><ReportPicker ids={['financial_utilisation', 'fund_disbursement', 'funding_mobilisation', 'annual_progress', 'scheme_progress']} /></Card>
        <Async state={state}>
          {(d) => (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card title="Pending disbursements">
                {d.pendingDisbursements.length === 0 ? <Empty>Nothing pending.</Empty> : <ul className="divide-y divide-line text-sm">{d.pendingDisbursements.map((f) => <li key={f._id} className="flex justify-between py-2.5"><span>{f.startup?.name} <span className="text-ink-soft">· {f.scheme?.name ?? humanize(f.fundingType)}</span></span><span className="tabular-nums">{formatINR(f.outstandingAmount)}</span></li>)}</ul>}
              </Card>
              <Card title="Unutilised grants">
                {d.unutilisedGrants.length === 0 ? <Empty>No unutilised grant balances.</Empty> : <ul className="divide-y divide-line text-sm">{d.unutilisedGrants.map((f) => <li key={f._id} className="flex justify-between py-2.5"><span>{f.startup} <span className="text-ink-soft">· {f.scheme}</span></span><span className="tabular-nums">{formatINR(f.unutilised)}</span></li>)}</ul>}
              </Card>
              <Card title="Funding source distribution" className="lg:col-span-2">
                {d.sourceDistribution.length === 0 ? <Empty>No startup funding yet.</Empty> : <HBarList ariaLabel="Funding by type" format={formatINRShort} rows={d.sourceDistribution.map((s) => ({ label: humanize(s.id), value: s.value }))} />}
              </Card>
            </div>
          )}
        </Async>
      </div>
    </div>
  )
}
