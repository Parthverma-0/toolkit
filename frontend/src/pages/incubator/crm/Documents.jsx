import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Upload } from 'lucide-react'
import { Card, Empty } from '../../../components/dashboard/Card.jsx'
import { Button, Chips, Drawer, PageHeader, SearchInput, StatusPill, useToast } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import { ErrorText, Field, TextInput } from '../../../components/ui/Field.jsx'
import { CRM_BASE, useCrm } from '../../../components/crm/CrmContext.jsx'
import { FormGrid, initForm, toPayload, validate } from '../../../components/crm/fields.jsx'
import { DOC_GROUPS, DOC_TYPES, opts } from '../../../constants/crm.js'
import useApi from '../../../hooks/useApi.js'
import useDebounced from '../../../hooks/useDebounced.js'
import { del, errorMessage, fileUrl, get, patch, post } from '../../../api/client.js'
import { formatDate, formatDateTime, humanize } from '../../../utils/format.js'

const META = (groups, group) => [
  { key: 'title', label: 'Title', type: 'text', required: true, span: 2 },
  { key: 'group', label: 'Category', type: 'select', required: true, default: group ?? groups[0], options: opts(groups) },
  { key: 'docType', label: 'Document type', type: 'select', options: (f) => opts(DOC_TYPES[f.group] ?? []) },
  { key: 'startup', label: 'Startup', type: 'lookup', lookup: 'startup', showIf: (f) => ['startup', 'institutional'].includes(f.group) || f.startup },
  { key: 'scheme', label: 'Scheme', type: 'lookup', lookup: 'scheme', showIf: (f) => ['scheme', 'startup', 'institutional'].includes(f.group) || f.scheme },
  { key: 'mentor', label: 'Mentor', type: 'lookup', lookup: 'mentor', showIf: (f) => f.group === 'mentor' || f.mentor },
  { key: 'tags', label: 'Tags', type: 'tags' },
  { key: 'expiryDate', label: 'Expiry date', type: 'date', hint: 'You are alerted 60 days before' },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'mandatory', label: 'Mandatory', type: 'checkbox', placeholder: 'Counts as a mandatory document' },
  { key: 'restricted', label: 'Access', type: 'checkbox', placeholder: 'Restricted: only the head and managers can see it' },
]

// Repository (every category except templates and SOPs), Templates, SOP Repository
export default function Documents({ mode = 'repository' }) {
  const { can, lookups } = useCrm()
  const [search] = useSearchParams()
  const groups = mode === 'templates' ? ['template'] : mode === 'sops' ? ['sop'] : DOC_GROUPS.filter((g) => !['template', 'sop'].includes(g))
  const [q, setQ] = useState('')
  const [group, setGroup] = useState('all')
  const [approval, setApproval] = useState('all')
  const [expiring, setExpiring] = useState(false)
  const [open, setOpen] = useState(null)
  const [uploading, setUploading] = useState(false)
  const dq = useDebounced(q)
  const startup = search.get('startup')
  const scheme = search.get('scheme')
  const params = {
    limit: 100, q: dq || undefined, startup: startup || undefined, scheme: scheme || undefined,
    group: group === 'all' ? groups.join(',') : group, approvalStatus: approval === 'all' ? undefined : approval, expiring: expiring || undefined,
  }
  const state = useApi(() => get(`${CRM_BASE}/documents`, params).then((r) => r.data), [JSON.stringify(params)])
  const title = { repository: 'Document Repository', templates: 'Templates', sops: 'SOP Repository' }[mode]
  const linked = (startup && lookups.startups.find((s) => s._id === startup)?.name) || (scheme && lookups.schemes.find((s) => s._id === scheme)?.name)

  return (
    <div>
      <PageHeader title={title} subtitle={{ repository: 'Institutional, scheme, startup, mentor and event documents with versions, approvals, expiry dates and download history.', templates: 'Reusable agreement, letter and report templates.', sops: 'Standard operating procedures for the incubator team.' }[mode]}
        action={can('documents') && <Button onClick={() => setUploading(true)}><Upload size={16} className="mr-2 inline" />Upload</Button>} />
      {linked && <p className="mb-4 text-sm text-ink-soft">Showing documents linked to <strong className="text-ink">{linked}</strong>. <Link to={`/incubator/${mode === 'repository' ? 'documents' : mode}`} className="font-semibold text-brand">Show all</Link></p>}
      <div className="mb-5 grid gap-3">
        <div className="max-w-md"><SearchInput value={q} onChange={setQ} placeholder="Search by name, tag or description" /></div>
        {groups.length > 1 && <Chips value={group} onChange={setGroup} options={[{ id: 'all', label: 'All categories' }, ...opts(groups)]} />}
        <div className="flex flex-wrap items-center gap-3">
          <Chips value={approval} onChange={setApproval} options={[{ id: 'all', label: 'Any approval' }, ...opts(['pending', 'approved', 'rejected'])]} />
          <label className="flex items-center gap-2 text-sm text-ink-soft"><input type="checkbox" checked={expiring} onChange={(e) => setExpiring(e.target.checked)} className="accent-brand" />Expired or expiring soon</label>
        </div>
      </div>
      <Card>
        <Async state={state}>
          {(rows) => (rows.length === 0 ? <Empty>No documents found.</Empty> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line text-left text-xs text-ink-soft"><th className="py-2 pr-4 font-medium">Document</th><th className="py-2 pr-4 font-medium">Category</th><th className="py-2 pr-4 font-medium">Linked to</th><th className="py-2 pr-4 font-medium">Version</th><th className="py-2 pr-4 font-medium">Approval</th><th className="py-2 pr-4 font-medium">Expires</th><th className="py-2 pr-4 font-medium">Uploaded</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {rows.map((d) => (
                    <tr key={d._id} className="cursor-pointer hover:bg-canvas/60" onClick={() => setOpen(d)}>
                      <td className="py-3 pr-4"><span className="font-medium text-ink">{d.title}</span>{d.restricted && <span className="ml-2 text-xs text-amber-700">Restricted</span>}{d.tags?.length > 0 && <span className="block text-xs text-ink-soft">{d.tags.join(', ')}</span>}</td>
                      <td className="py-3 pr-4 text-ink-soft">{humanize(d.group)}{d.docType && ` · ${humanize(d.docType)}`}</td>
                      <td className="py-3 pr-4 text-ink-soft">{[d.startup?.name, d.scheme?.name].filter(Boolean).join(' · ') || '-'}</td>
                      <td className="py-3 pr-4">v{d.versions.length}</td>
                      <td className="py-3 pr-4"><StatusPill status={d.approvalStatus} /></td>
                      <td className={`py-3 pr-4 ${d.expiryDate && new Date(d.expiryDate) < new Date() ? 'text-red-600' : 'text-ink-soft'}`}>{formatDate(d.expiryDate)}</td>
                      <td className="py-3 pr-4 text-ink-soft">{formatDate(d.versions.at(-1)?.uploadedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </Async>
      </Card>
      {uploading && <Upload_ groups={groups} defaults={{ startup, scheme, group: groups[0] }} onClose={() => setUploading(false)} onDone={() => { setUploading(false); state.reload() }} />}
      {open && <Detail doc={open} groups={groups} onClose={() => setOpen(null)} onChanged={() => { state.reload() }} onGone={() => { setOpen(null); state.reload() }} />}
    </div>
  )
}

function FilePicker({ files, setFiles }) {
  const ref = useRef(null)
  return (
    <Field label="Files" htmlFor="docfiles" required hint="PDF or image files, up to 10 per upload and 25 MB each. Export Word and Excel files to PDF first.">
      <input ref={ref} id="docfiles" type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp" onChange={(e) => setFiles([...e.target.files].slice(0, 10))}
        className="block w-full text-sm text-ink-soft file:mr-3 file:rounded-lg file:border file:border-line file:bg-white file:px-3 file:py-2 file:text-sm file:font-semibold file:text-ink" />
      {files.length > 0 && <p className="mt-1 text-sm text-ink-soft">{files.length} file{files.length === 1 ? '' : 's'} chosen</p>}
    </Field>
  )
}

function Upload_({ groups, defaults, onClose, onDone }) {
  const toast = useToast()
  const fields = [...META(groups, defaults.group), { key: 'requiresApproval', label: 'Approval', type: 'checkbox', placeholder: 'Needs approval before it counts', local: true }]
  const [form, setForm] = useState(() => ({ ...initForm(fields, {}), startup: defaults.startup ?? '', scheme: defaults.scheme ?? '' }))
  const [files, setFiles] = useState([])
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const save = async () => {
    const e = validate(fields, form)
    setErrors(e)
    if (Object.keys(e).length) return setError('Fix the highlighted fields to continue.')
    if (!files.length) return setError('Choose at least one file')
    setBusy(true)
    setError('')
    try {
      const body = toPayload(fields, form)
      const fd = new FormData()
      Object.entries({ ...body, requiresApproval: form.requiresApproval }).forEach(([k, v]) => {
        if (v === undefined || v === '') return
        fd.append(k, Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).join(',') : String(v))
      })
      files.forEach((f) => fd.append('files', f))
      await post(`${CRM_BASE}/documents`, fd, { _onProgress: setProgress })
      toast('Uploaded')
      onDone()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
    return undefined
  }
  return (
    <Drawer open width="wide" onClose={onClose} title="Upload a document"
      footer={(<>{error && <div className="mr-auto self-center"><ErrorText>{error}</ErrorText></div>}<Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={busy} onClick={save}>{busy ? `Uploading ${Math.round(progress * 100)}%` : 'Upload'}</Button></>)}>
      <div className="grid gap-6">
        <FilePicker files={files} setFiles={setFiles} />
        <FormGrid fields={fields} form={form} setForm={setForm} errors={errors} />
      </div>
    </Drawer>
  )
}

function Detail({ doc, groups, onClose, onChanged, onGone }) {
  const { can, lookups } = useCrm()
  const toast = useToast()
  const fresh = useApi(() => get(`${CRM_BASE}/documents/${doc._id}`).then((r) => r.data), [doc._id])
  const history = useApi(() => get(`${CRM_BASE}/documents/${doc._id}/history`).then((r) => r.data).catch(() => []), [doc._id])
  const canWrite = can('documents')
  const isManager = ['head', 'manager'].includes(lookups.role)
  const [files, setFiles] = useState([])
  const [note, setNote] = useState('')
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const fields = META(groups, doc.group)
  const reload = () => { fresh.reload(); history.reload(); onChanged() }

  const open = async (index) => {
    try {
      const { data } = await post(`${CRM_BASE}/documents/${doc._id}/download`, { version: index })
      window.open(fileUrl(data.url), '_blank', 'noopener')
      history.reload()
    } catch (err) { toast(errorMessage(err), 'error') }
  }
  const run = async (fn, msg) => {
    setBusy(true)
    setError('')
    try { await fn(); toast(msg); reload() } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }
  const uploadVersion = () => {
    const fd = new FormData()
    files.forEach((f) => fd.append('files', f))
    if (note) fd.append('note', note)
    return run(async () => { await post(`${CRM_BASE}/documents/${doc._id}/versions`, fd); setFiles([]); setNote('') }, 'New version added')
  }
  const saveMeta = () => run(async () => { await patch(`${CRM_BASE}/documents/${doc._id}`, toPayload(fields, form)); setForm(null) }, 'Saved')
  const remove = async () => {
    if (!window.confirm('Delete this document and all its versions?')) return
    try { await del(`${CRM_BASE}/documents/${doc._id}`); toast('Deleted'); onGone() } catch (err) { setError(errorMessage(err)) }
  }

  return (
    <Drawer open width="wide" onClose={onClose} title={doc.title} subtitle={`${humanize(doc.group)}${doc.docType ? ` · ${humanize(doc.docType)}` : ''}`}
      footer={(<>{error && <div className="mr-auto self-center"><ErrorText>{error}</ErrorText></div>}{canWrite && <Button variant="ghost" onClick={remove}>Delete</Button>}<Button variant="ghost" onClick={onClose}>Close</Button></>)}>
      <Async state={fresh}>
        {(d) => (
          <div className="grid gap-7">
            <section className="grid gap-3">
              <div className="flex flex-wrap items-center gap-3"><StatusPill status={d.approvalStatus} />{d.restricted && <span className="text-sm text-amber-700">Restricted access</span>}{d.expiryDate && <span className="text-sm text-ink-soft">Expires {formatDate(d.expiryDate)}</span>}</div>
              {d.description && <p className="text-base text-ink">{d.description}</p>}
              {canWrite && isManager && d.approvalStatus !== 'not_required' && (
                <div className="flex gap-2">
                  <Button size="sm" disabled={busy || d.approvalStatus === 'approved'} onClick={() => run(() => post(`${CRM_BASE}/documents/${d._id}/decision`, { decision: 'approved' }), 'Approved')}>Approve</Button>
                  <Button size="sm" variant="secondary" disabled={busy || d.approvalStatus === 'rejected'} onClick={() => run(() => post(`${CRM_BASE}/documents/${d._id}/decision`, { decision: 'rejected' }), 'Rejected')}>Reject</Button>
                </div>
              )}
            </section>
            <section>
              <h3 className="mb-2 font-display text-lg font-bold text-ink">Versions</h3>
              <ul className="divide-y divide-line text-sm">
                {d.versions.map((v, i) => <li key={v._id} className="flex items-center justify-between gap-3 py-2.5"><span>v{i + 1} · {v.name} <span className="text-ink-soft">· {formatDateTime(v.uploadedAt)}{v.uploadedBy?.name ? ` · ${v.uploadedBy.name}` : ''}{v.note ? ` · ${v.note}` : ''}</span></span><button type="button" className="font-medium text-brand" onClick={() => open(i)}>Open</button></li>)}
              </ul>
              {canWrite && (
                <div className="mt-4 grid gap-3 rounded-lg bg-canvas/60 p-4">
                  <FilePicker files={files} setFiles={setFiles} />
                  <Field label="Version note" htmlFor="vn" optional><TextInput id="vn" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
                  <Button size="sm" className="w-fit" disabled={busy || !files.length} onClick={uploadVersion}>{busy ? 'Uploading...' : 'Upload new version'}</Button>
                </div>
              )}
            </section>
            {canWrite && (
              <section>
                <div className="mb-2 flex items-center justify-between"><h3 className="font-display text-lg font-bold text-ink">Details</h3>{!form && <Button size="sm" variant="secondary" onClick={() => setForm(initForm(fields, d))}>Edit details</Button>}</div>
                {form && <div className="grid gap-4"><FormGrid fields={fields} form={form} setForm={setForm} /><div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button disabled={busy} onClick={saveMeta}>Save</Button></div></div>}
              </section>
            )}
            <section>
              <h3 className="mb-2 font-display text-lg font-bold text-ink">Download history</h3>
              <Async state={history}>{(h) => (h.length === 0 ? <p className="text-sm text-ink-soft">Not downloaded yet.</p> : <ul className="grid gap-1 text-sm text-ink-soft">{h.map((x) => <li key={x._id}>{x.user?.name ?? 'Someone'} · {formatDateTime(x.at)}</li>)}</ul>)}</Async>
            </section>
          </div>
        )}
      </Async>
    </Drawer>
  )
}
