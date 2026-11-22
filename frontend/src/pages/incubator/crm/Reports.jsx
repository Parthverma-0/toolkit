import { useState } from 'react'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import { Card, Empty } from '../../../components/dashboard/Card.jsx'
import { Button, Chips, PageHeader, useToast } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import MultiToggle from '../../../components/dashboard/MultiToggle.jsx'
import { ErrorText, Field, Select, Textarea, TextInput } from '../../../components/ui/Field.jsx'
import { CRM_BASE, useCrm } from '../../../components/crm/CrmContext.jsx'
import { SECTORS, STAGES } from '../../../constants/startup.js'
import { STARTUP_STATUSES, opts } from '../../../constants/crm.js'
import useApi from '../../../hooks/useApi.js'
import { del, download, errorMessage, get, post } from '../../../api/client.js'
import { formatDate, formatINR } from '../../../utils/format.js'

const GROUPS = {
  institutional: ['Institutional Reports', 'Performance of the incubation centre as a whole.'],
  scheme: ['Scheme Reports', 'Progress, money and beneficiaries of each government scheme.'],
  startup: ['Startup Reports', 'Everything about one startup: profile, growth, reviews, mentoring, funding, agreements and documents.'],
}
const any = (label, list) => [{ id: '', label }, ...list]
const fyOptions = () => {
  const now = new Date()
  const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
  return Array.from({ length: 6 }, (_, i) => { const y = start - i; const id = `${y}-${String((y + 1) % 100).padStart(2, '0')}`; return { id, label: `FY ${id}` } })
}
const cell = (v, type) => {
  if (v === null || v === undefined || v === '') return ''
  if (type === 'date') return formatDate(v)
  if (type === 'money') return formatINR(Number(v))
  if (type === 'percent') return `${v}%`
  return String(v)
}

const useCatalog = () => useApi(() => get(`${CRM_BASE}/reports`).then((r) => r.data))

// Pick one of a few reports and run it (used on the Financial Reports page)
export function ReportPicker({ ids }) {
  const catalog = useCatalog()
  const [id, setId] = useState(ids[0])
  return (
    <Async state={catalog}>
      {(list) => {
        const mine = list.filter((r) => ids.includes(r.id))
        return (
          <div className="grid gap-5">
            <Chips value={id} onChange={setId} options={mine.map((r) => ({ id: r.id, label: r.title }))} />
            <Runner report={mine.find((r) => r.id === id) ?? mine[0]} />
          </div>
        )
      }}
    </Async>
  )
}

export default function Reports({ group }) {
  const catalog = useCatalog()
  const [title, subtitle] = GROUPS[group]
  const [id, setId] = useState(null)
  return (
    <div>
      <PageHeader title={title} subtitle={`${subtitle} Export as PDF, Excel or CSV, filtered by financial year, date range or scheme.`} />
      <Async state={catalog}>
        {(list) => {
          const mine = list.filter((r) => r.group === group)
          const current = mine.find((r) => r.id === id) ?? mine[0]
          return (
            <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
              <Card className="h-fit">
                <ul className="grid gap-1">
                  {mine.map((r) => (
                    <li key={r.id}>
                      <button type="button" onClick={() => setId(r.id)} className={`w-full rounded-lg px-3 py-2.5 text-left text-sm transition ${current?.id === r.id ? 'bg-brand-soft font-semibold text-brand' : 'text-ink hover:bg-canvas'}`}>
                        {r.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
              <Runner key={current?.id} report={current} />
            </div>
          )
        }}
      </Async>
    </div>
  )
}

// Filters, a preview of the table and the three export buttons
function Runner({ report, templateId, columns, lockTitle }) {
  const { lookups } = useCrm()
  const toast = useToast()
  const [filters, setFilters] = useState({})
  const [run, setRun] = useState(0)
  const [busy, setBusy] = useState('')
  const [tpl, setTpl] = useState('')
  const templates = useApi(() => get(`${CRM_BASE}/report-templates`, { baseReport: report.id, limit: 100 }).then((r) => r.data), [report.id])
  const effectiveTemplate = templateId ?? tpl
  const params = {
    ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), ...(effectiveTemplate && { template: effectiveTemplate }), ...(columns?.length && { columns: columns.join(',') }),
  }
  const state = useApi(() => get(`${CRM_BASE}/reports/${report.id}`, { ...params, format: 'json' }).then((r) => r.data), [report.id, JSON.stringify(params), run])
  const set = (k, v) => setFilters((f) => ({ ...f, [k]: v }))

  const save = async (format) => {
    setBusy(format)
    try {
      await download(`${CRM_BASE}/reports/${report.id}`, `${report.id}.${format}`, { ...params, format })
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setBusy('')
    }
  }
  return (
    <div className="grid gap-5">
      <Card title={lockTitle ?? report.title}>
        <p className="mb-4 text-sm text-ink-soft">{report.description}</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Select aria-label="Financial year" value={filters.fy ?? ''} options={any('Any financial year', fyOptions())} onChange={(e) => set('fy', e.target.value)} />
          <TextInput type="date" aria-label="From" value={filters.from ?? ''} onChange={(e) => set('from', e.target.value)} />
          <TextInput type="date" aria-label="To" value={filters.to ?? ''} onChange={(e) => set('to', e.target.value)} />
          <Select aria-label="Scheme" value={filters.scheme ?? ''} options={any('Any scheme', lookups.schemes.map((s) => ({ id: s._id, label: s.name })))} onChange={(e) => set('scheme', e.target.value)} />
          {report.group !== 'scheme' && <Select aria-label="Sector" value={filters.sector ?? ''} options={any('Any sector', SECTORS)} onChange={(e) => set('sector', e.target.value)} />}
          {report.group !== 'scheme' && <Select aria-label="Stage" value={filters.stage ?? ''} options={any('Any stage', STAGES)} onChange={(e) => set('stage', e.target.value)} />}
          {report.group !== 'scheme' && <Select aria-label="Status" value={filters.status ?? ''} options={any('Any status', opts(STARTUP_STATUSES))} onChange={(e) => set('status', e.target.value)} />}
          {report.needsStartup && <Select aria-label="Startup" value={filters.startup ?? ''} options={any('Choose a startup', lookups.startups.map((s) => ({ id: s._id, label: s.name })))} onChange={(e) => set('startup', e.target.value)} />}
          {templateId === undefined && templates.data?.length > 0 && <Select aria-label="Agency format" value={tpl} options={any('Standard format', templates.data.map((t) => ({ id: t._id, label: `${t.name}${t.agency ? ` (${t.agency})` : ''}` })))} onChange={(e) => setTpl(e.target.value)} />}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setRun(run + 1)}>Refresh</Button>
          <Button size="sm" disabled={Boolean(busy)} onClick={() => save('pdf')}><FileText size={15} className="mr-1.5 inline" />{busy === 'pdf' ? 'Preparing...' : 'PDF'}</Button>
          <Button size="sm" disabled={Boolean(busy)} onClick={() => save('xlsx')}><FileSpreadsheet size={15} className="mr-1.5 inline" />{busy === 'xlsx' ? 'Preparing...' : 'Excel'}</Button>
          <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => save('csv')}><Download size={15} className="mr-1.5 inline" />{busy === 'csv' ? 'Preparing...' : 'CSV'}</Button>
        </div>
      </Card>
      <Card>
        {report.needsStartup && !filters.startup ? <Empty>Choose a startup to see this report.</Empty> : (
          <Async state={state}>
            {(r) => (r.rows.length === 0 ? <Empty>No records for these filters.</Empty> : (
              <div className="overflow-x-auto">
                {r.headerNote && <p className="mb-3 text-sm text-ink-soft">{r.headerNote}</p>}
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-line text-left text-xs text-ink-soft">{r.columns.map((c) => <th key={c.key} className={`py-2 pr-4 font-medium ${['money', 'number', 'percent'].includes(c.type) ? 'text-right' : ''}`}>{c.label}</th>)}</tr></thead>
                  <tbody className="divide-y divide-line">
                    {r.rows.slice(0, 200).map((row, i) => <tr key={i}>{r.columns.map((c) => <td key={c.key} className={`py-2.5 pr-4 text-ink ${['money', 'number', 'percent'].includes(c.type) ? 'text-right tabular-nums' : ''}`}>{cell(row[c.key], c.type) || '-'}</td>)}</tr>)}
                  </tbody>
                </table>
                {r.rows.length > 200 && <p className="mt-3 text-xs text-ink-soft">Showing the first 200 of {r.rows.length} rows. The download has all of them.</p>}
                {r.summary?.map((s) => <p key={s.label} className="mt-3 text-sm font-semibold text-ink">{s.label}: {typeof s.value === 'number' ? s.value.toLocaleString('en-IN') : s.value}</p>)}
              </div>
            ))}
          </Async>
        )}
      </Card>
    </div>
  )
}

/* --------------------------- Custom report templates --------------------------- */
export function CustomReports() {
  const catalog = useCatalog()
  const templates = useApi(() => get(`${CRM_BASE}/report-templates`, { limit: 100 }).then((r) => r.data))
  const { can } = useCrm()
  const toast = useToast()
  const [base, setBase] = useState('')
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  const [using, setUsing] = useState(null)

  const preview = useApi(() => (base ? get(`${CRM_BASE}/reports/${base}`, { format: 'json' }).then((r) => r.data).catch(() => null) : Promise.resolve(null)), [base])
  const columns = preview.data?.columns ?? []

  const startDraft = () => setDraft({ name: '', agency: '', title: '', headerNote: '', footerNote: '', columns: columns.map((c) => c.key) })
  const save = async () => {
    setError('')
    if (!draft.name.trim()) return setError('Give the template a name')
    if (!draft.columns.length) return setError('Choose at least one column')
    try {
      await post(`${CRM_BASE}/report-templates`, { name: draft.name, agency: draft.agency, title: draft.title, headerNote: draft.headerNote, footerNote: draft.footerNote, columns: draft.columns, baseReport: base })
      toast('Template saved')
      setDraft(null)
      templates.reload()
    } catch (err) {
      setError(errorMessage(err))
    }
  }
  const remove = async (t) => {
    if (!window.confirm(`Delete the template "${t.name}"?`)) return
    await del(`${CRM_BASE}/report-templates/${t._id}`)
    templates.reload()
  }

  return (
    <div>
      <PageHeader title="Custom Reports" subtitle="Save a report in the format a particular department or funding agency expects: choose the columns, set the title and add header and footer notes. Then run and export it any time." />
      <Async state={catalog}>
        {(list) => (
          <div className="grid gap-6">
            <Card title="Saved templates">
              <Async state={templates}>
                {(ts) => (ts.length === 0 ? <Empty>No templates yet. Create one below.</Empty> : (
                  <ul className="divide-y divide-line">
                    {ts.map((t) => (
                      <li key={t._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div><p className="font-medium text-ink">{t.name}{t.agency && <span className="font-normal text-ink-soft"> · {t.agency}</span>}</p><p className="text-sm text-ink-soft">{list.find((r) => r.id === t.baseReport)?.title ?? t.baseReport} · {t.columns.length || 'all'} columns</p></div>
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => setUsing(t)}>Run</Button>
                          {can('reports') && <Button size="sm" variant="ghost" onClick={() => remove(t)}>Delete</Button>}
                        </div>
                      </li>
                    ))}
                  </ul>
                ))}
              </Async>
            </Card>
            {using && <Runner key={using._id} report={{ ...list.find((r) => r.id === using.baseReport), title: using.name }} templateId={using._id} lockTitle={using.name} />}
            {can('reports') && (
              <Card title="Create a template">
                <div className="grid gap-4">
                  <Field label="Start from report" htmlFor="base"><Select id="base" value={base} options={any('Choose a report', list.filter((r) => !r.needsStartup).map((r) => ({ id: r.id, label: r.title })))} onChange={(e) => { setBase(e.target.value); setDraft(null) }} /></Field>
                  {base && columns.length > 0 && !draft && <Button className="w-fit" onClick={startDraft}>Design the template</Button>}
                  {draft && (
                    <div className="grid gap-4">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Template name" htmlFor="tn" required><TextInput id="tn" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
                        <Field label="Department or funding agency" htmlFor="ta" optional><TextInput id="ta" value={draft.agency} onChange={(e) => setDraft({ ...draft, agency: e.target.value })} /></Field>
                        <div className="sm:col-span-2"><Field label="Report title" htmlFor="tt" optional hint="Replaces the standard title"><TextInput id="tt" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></Field></div>
                      </div>
                      <Field label="Columns (in the order you select them)"><MultiToggle label="Columns" options={columns.map((c) => ({ id: c.key, label: c.label }))} value={draft.columns} onChange={(v) => setDraft({ ...draft, columns: v })} /></Field>
                      <Field label="Header note" htmlFor="th" optional><Textarea id="th" rows={2} value={draft.headerNote} onChange={(e) => setDraft({ ...draft, headerNote: e.target.value })} /></Field>
                      <Field label="Footer note" htmlFor="tf" optional><Textarea id="tf" rows={2} value={draft.footerNote} onChange={(e) => setDraft({ ...draft, footerNote: e.target.value })} /></Field>
                      <div className="flex items-center gap-3"><Button onClick={save}>Save template</Button><Button variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>{error && <ErrorText>{error}</ErrorText>}</div>
                    </div>
                  )}
                </div>
              </Card>
            )}
          </div>
        )}
      </Async>
    </div>
  )
}
