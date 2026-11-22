import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, Download, Upload } from 'lucide-react'
import { Badge, Card, Empty } from '../../../components/dashboard/Card.jsx'
import { Button, Chips, Drawer, PageHeader, SearchInput, StatusPill, useToast } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import { ErrorText, Select, TextInput } from '../../../components/ui/Field.jsx'
import { CRM_BASE, useCrm } from '../../../components/crm/CrmContext.jsx'
import { FormGrid, initForm, toPayload, validate } from '../../../components/crm/fields.jsx'
import { NEW_STARTUP } from './portfolioFields.js'
import { SECTORS, STAGES } from '../../../constants/startup.js'
import { ENTITY_TYPES, STARTUP_STATUSES, opts } from '../../../constants/crm.js'
import useApi from '../../../hooks/useApi.js'
import useDebounced from '../../../hooks/useDebounced.js'
import { errorMessage, fieldErrors, get, post } from '../../../api/client.js'
import { parseCsv, saveText } from '../../../utils/csv.js'
import { formatINRShort, humanize } from '../../../utils/format.js'

const AGREEMENT = [{ id: '', label: 'Any agreement' }, { id: 'valid', label: 'Valid' }, { id: 'expired', label: 'Expired' }, { id: 'unsigned', label: 'Unsigned' }, { id: 'terminated', label: 'Terminated' }, { id: 'none', label: 'No agreement' }]
const any = (label, list) => [{ id: '', label }, ...list]
const healthTone = (s) => (s >= 70 ? 'success' : s >= 40 ? 'warning' : 'danger')

// All Startups (group undefined) and the Alumni Network (group="alumni")
export default function Portfolio({ group }) {
  const { lookups, can } = useCrm()
  const navigate = useNavigate()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState({})
  const [page, setPage] = useState(1)
  const [adding, setAdding] = useState(false)
  const [importing, setImporting] = useState(false)
  const dq = useDebounced(q)
  const params = { q: dq || undefined, group, page, limit: 20, ...Object.fromEntries(Object.entries(filter).filter(([, v]) => v)) }
  const state = useApi(() => get(`${CRM_BASE}/portfolio`, params).then((r) => ({ rows: r.data, pagination: r.pagination, counts: r.counts })), [JSON.stringify(params)])
  const set = (k, v) => { setFilter((f) => ({ ...f, [k]: v })); setPage(1) }
  const canWrite = can('startups')
  const statusChips = group === 'alumni' ? [] : [{ id: '', label: 'All' }, ...STARTUP_STATUSES.map((s) => ({ id: s, label: `${humanize(s)}${state.data?.counts?.[s] ? ` (${state.data.counts[s]})` : ''}` }))]

  return (
    <div>
      <PageHeader title={group === 'alumni' ? 'Alumni Network' : 'All Startups'}
        subtitle={group === 'alumni' ? 'Startups that graduated or joined the alumni network.' : 'Every startup the incubator has identified, onboarded or supported, with its lifecycle status.'}
        action={canWrite && group !== 'alumni' && (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setImporting(true)}><Upload size={16} className="mr-2 inline" />Import</Button>
            <Button onClick={() => setAdding(true)}>Add startup</Button>
          </div>
        )} />

      <div className="mb-5 grid gap-3">
        {statusChips.length > 0 && <Chips options={statusChips} value={filter.status ?? ''} onChange={(v) => set('status', v)} />}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <div className="sm:col-span-2"><SearchInput value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Startup, founder, city or registration number" /></div>
          <Select aria-label="Sector" value={filter.sector ?? ''} options={any('Any sector', SECTORS)} onChange={(e) => set('sector', e.target.value)} />
          <Select aria-label="Stage" value={filter.stage ?? ''} options={any('Any stage', STAGES)} onChange={(e) => set('stage', e.target.value)} />
          <Select aria-label="Scheme" value={filter.scheme ?? ''} options={any('Any scheme', lookups.schemes.map((s) => ({ id: s._id, label: s.name })))} onChange={(e) => set('scheme', e.target.value)} />
          <Select aria-label="Incorporation" value={filter.entityType ?? ''} options={any('Any incorporation', opts(ENTITY_TYPES))} onChange={(e) => set('entityType', e.target.value)} />
          <Select aria-label="Agreement" value={filter.agreement ?? ''} options={AGREEMENT} onChange={(e) => set('agreement', e.target.value)} />
          <TextInput aria-label="State" placeholder="State" value={filter.state ?? ''} onChange={(e) => set('state', e.target.value)} />
          <TextInput aria-label="Minimum funding received" type="number" min={0} placeholder="Funding at least (INR)" value={filter.fundingMin ?? ''} onChange={(e) => set('fundingMin', e.target.value)} />
          <TextInput aria-label="Minimum revenue" type="number" min={0} placeholder="Revenue at least (INR)" value={filter.revenueMin ?? ''} onChange={(e) => set('revenueMin', e.target.value)} />
        </div>
      </div>

      <Card>
        <Async state={state}>
          {({ rows, pagination }) => (rows.length === 0 ? <Empty>No startups match. {canWrite && 'Add one, import a list, or startups appear here as they apply to your cohorts.'}</Empty> : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-ink-soft">
                      <th className="py-2 pr-4 font-medium">Startup</th><th className="py-2 pr-4 font-medium">Status</th><th className="py-2 pr-4 font-medium">Sector · stage</th>
                      <th className="py-2 pr-4 font-medium">Location</th><th className="py-2 pr-4 font-medium">Agreement</th>
                      <th className="py-2 pr-4 text-right font-medium">Funding</th><th className="py-2 pr-4 text-right font-medium">Revenue</th><th className="py-2 pr-4 font-medium">Health</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((r) => (
                      <tr key={r._id} className="cursor-pointer hover:bg-canvas/60" onClick={() => navigate(`/incubator/startups/${r._id}`)}>
                        <td className="py-3 pr-4">
                          <Link to={`/incubator/startups/${r._id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-ink hover:text-brand">{r.name}</Link>
                          <span className="block text-xs text-ink-soft">{r.registrationNo ?? 'No registration number yet'}</span>
                        </td>
                        <td className="py-3 pr-4"><StatusPill status={r.status} /></td>
                        <td className="py-3 pr-4 text-ink-soft">{[humanize(r.classification?.sector), humanize(r.classification?.stage)].filter((x) => x && x !== 'Unknown').join(' · ') || '-'}</td>
                        <td className="py-3 pr-4 text-ink-soft">{[r.address?.city, r.address?.state].filter(Boolean).join(', ') || '-'}</td>
                        <td className="py-3 pr-4">{r.agreementStatus === 'none' ? <span className="text-ink-soft">None</span> : <StatusPill status={r.agreementStatus} />}</td>
                        <td className="py-3 pr-4 text-right tabular-nums">{r.fundingReceived ? formatINRShort(r.fundingReceived) : '-'}</td>
                        <td className="py-3 pr-4 text-right tabular-nums">{r.revenueGenerated ? formatINRShort(r.revenueGenerated) : '-'}</td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          {r.health != null ? <Badge tone={healthTone(r.health)}>{r.health}/100</Badge> : <span className="text-ink-soft">No evidence</span>}
                          {r.riskCount > 0 && <span className="ml-2 inline-flex items-center gap-1 text-xs text-amber-700"><AlertTriangle size={13} />{r.riskCount}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {pagination?.totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between text-sm text-ink-soft">
                  <span>{pagination.total} startups · page {pagination.page} of {pagination.totalPages}</span>
                  <span className="flex gap-2">
                    <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                    <Button size="sm" variant="secondary" disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
                  </span>
                </div>
              )}
            </>
          ))}
        </Async>
      </Card>

      <AddStartup open={adding} onClose={() => setAdding(false)} onCreated={(r) => { setAdding(false); toast('Startup added'); navigate(`/incubator/startups/${r._id}`) }} />
      <ImportStartups open={importing} onClose={() => setImporting(false)} onDone={() => { state.reload() }} />
    </div>
  )
}

function AddStartup({ open, onClose, onCreated }) {
  const { reload } = useCrm()
  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (open && !form) setForm(initForm(NEW_STARTUP, {}))
  if (!open && form) setForm(null)
  const submit = async () => {
    const e = validate(NEW_STARTUP, form)
    setErrors(e)
    if (Object.keys(e).length) return setError('Fix the highlighted fields to continue.')
    setBusy(true)
    setError('')
    try {
      const { data } = await post(`${CRM_BASE}/portfolio`, toPayload(NEW_STARTUP, form))
      reload()
      onCreated(data)
    } catch (err) {
      setError(errorMessage(err))
      setErrors(fieldErrors(err))
    } finally {
      setBusy(false)
    }
    return undefined
  }
  return (
    <Drawer open={open} width="wide" onClose={onClose} title="Add startup" subtitle="A registration number is allocated as soon as the status moves beyond Lead."
      footer={(<>{error && <div className="mr-auto self-center"><ErrorText>{error}</ErrorText></div>}<Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={busy} onClick={submit}>{busy ? 'Saving...' : 'Add startup'}</Button></>)}>
      {form && <FormGrid fields={NEW_STARTUP} form={form} setForm={setForm} errors={errors} />}
    </Drawer>
  )
}

function ImportStartups({ open, onClose, onDone }) {
  const { reload } = useCrm()
  const fileRef = useRef(null)
  const [rows, setRows] = useState(null)
  const [name, setName] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const reset = () => { setRows(null); setResult(null); setError(''); setName('') }
  const close = () => { reset(); onClose() }

  const template = async () => {
    const { data } = await get(`${CRM_BASE}/portfolio/import-template`)
    saveText('startup-import-template.csv', `${data.join(',')}\r\n`)
  }
  const pick = async (file) => {
    if (!file) return
    setError('')
    setResult(null)
    try {
      const parsed = parseCsv(await file.text())
      if (!parsed.length) throw new Error('The file has no rows')
      setRows(parsed)
      setName(file.name)
    } catch (err) {
      setError(err.message)
    }
  }
  const run = async () => {
    setBusy(true)
    setError('')
    try {
      const { data } = await post(`${CRM_BASE}/portfolio/import`, { rows })
      setResult(data)
      setRows(null)
      onDone()
      reload()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Drawer open={open} onClose={close} title="Import startups" subtitle="Upload a CSV file (in Excel: File, Save as, CSV). Up to 1000 rows."
      footer={(<><Button variant="ghost" onClick={close}>{result ? 'Done' : 'Cancel'}</Button>{rows && <Button disabled={busy} onClick={run}>{busy ? 'Importing...' : `Import ${rows.length} rows`}</Button>}</>)}>
      <div className="grid gap-5 text-base text-ink-soft">
        <p>Use the template for the column names. Only <strong className="text-ink">name</strong> is required. Status defaults to Incubated; dates are YYYY-MM-DD. Startups already in your list (same name) are skipped.</p>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={template}><Download size={16} className="mr-2 inline" />Download template</Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()}><Upload size={16} className="mr-2 inline" />Choose file</Button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
        </div>
        {rows && <p className="rounded-lg bg-brand-soft px-4 py-3 text-ink">{name}: {rows.length} rows ready. Columns: {Object.keys(rows[0]).join(', ')}</p>}
        {error && <ErrorText>{error}</ErrorText>}
        {result && (
          <div className="grid gap-2 rounded-lg border border-line p-4 text-ink">
            <p><strong>{result.created}</strong> added, <strong>{result.skipped}</strong> skipped (already exist), <strong>{result.errors.length}</strong> with errors.</p>
            {result.errors.length > 0 && (
              <ul className="max-h-60 overflow-y-auto text-sm text-red-700">
                {result.errors.map((e) => <li key={`${e.line}${e.message}`}>Line {e.line}: {e.message}</li>)}
              </ul>
            )}
          </div>
        )}
      </div>
    </Drawer>
  )
}
