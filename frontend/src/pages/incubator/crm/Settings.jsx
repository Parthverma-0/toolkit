import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card } from '../../../components/dashboard/Card.jsx'
import { Button, PageHeader, StatusPill, useToast } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import { ErrorText, Field, Select, TextInput } from '../../../components/ui/Field.jsx'
import SectionForm from '../../../components/crm/SectionForm.jsx'
import { CRM_BASE, useCrm } from '../../../components/crm/CrmContext.jsx'
import { FormGrid, initForm, toPayload } from '../../../components/crm/fields.jsx'
import { INCUBATOR_TYPES } from '../../../constants/enums.js'
import { SECTORS } from '../../../constants/startup.js'
import { HEALTH_LABEL, ROLE_LABEL, opts } from '../../../constants/crm.js'
import useApi from '../../../hooks/useApi.js'
import { errorMessage, get, patch } from '../../../api/client.js'

const useSettings = () => useApi(() => get(`${CRM_BASE}/settings`).then((r) => r.data))
const send = (body) => patch(`${CRM_BASE}/settings`, body)
const LEVELS = [{ id: 'none', label: 'No access' }, { id: 'read', label: 'View only' }, { id: 'write', label: 'View and edit' }]

const ORG = [
  { key: 'name', label: 'Incubator name', type: 'text', required: true },
  { key: 'type', label: 'Type', type: 'select', required: true, options: opts(INCUBATOR_TYPES) },
  { key: 'hostInstitution', label: 'Host institution', type: 'text' },
  { key: 'establishedYear', label: 'Established in', type: 'number', min: 1900, max: 2100 },
  { key: 'email', label: 'Official email', type: 'email', required: true },
  { key: 'phone', label: 'Phone', type: 'text', required: true },
  { key: 'website', label: 'Website', type: 'url' },
  { key: 'address.line1', label: 'Address', type: 'text', span: 2 },
  { key: 'address.city', label: 'City', type: 'text' },
  { key: 'address.state', label: 'State', type: 'text' },
  { key: 'address.pincode', label: 'PIN code', type: 'text' },
  { key: 'sectorsFocused', label: 'Sectors you focus on', type: 'multiselect', options: SECTORS },
  { key: 'about', label: 'About', type: 'textarea', rows: 5 },
]

export default function Settings({ section }) {
  switch (section) {
    case 'organisation': return <Organisation />
    case 'users': return <Users />
    case 'roles': return <Roles />
    case 'fields': return <CustomFields />
    default: return <System />
  }
}

function Organisation() {
  const state = useApi(() => get('/incubators/me').then((r) => r.data))
  return (
    <div>
      <PageHeader title="Organisation Profile" subtitle="How your incubator appears to startups browsing programmes." />
      <Async state={state}>{(inc) => <SectionForm title="Profile" fields={ORG} row={inc} module="settings" url="/incubators/me" onSaved={state.reload} />}</Async>
    </div>
  )
}

function Users() {
  const state = useSettings()
  const { isHead, reload } = useCrm()
  const toast = useToast()
  const change = async (m, role) => {
    try {
      await patch(`${CRM_BASE}/settings/members/${m._id}`, { role })
      toast('Role updated')
      state.reload()
      reload()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }
  return (
    <div>
      <PageHeader title="User Management" subtitle="Everyone with a seat, and the role that decides what they can see and change."
        action={<Link to="/incubator/team" className="inline-flex items-center rounded-xl bg-brand px-5 py-2.5 text-base font-semibold text-white hover:bg-brand-dark">Invite or remove members</Link>} />
      <Card>
        <Async state={state}>
          {(s) => (
            <table className="w-full text-sm">
              <thead><tr className="border-b border-line text-left text-xs text-ink-soft"><th className="py-2 pr-4 font-medium">Name</th><th className="py-2 pr-4 font-medium">Email</th><th className="py-2 pr-4 font-medium">Status</th><th className="py-2 font-medium">Role</th></tr></thead>
              <tbody className="divide-y divide-line">
                {s.members.map((m) => (
                  <tr key={m._id}>
                    <td className="py-3 pr-4 font-medium text-ink">{m.name}</td><td className="py-3 pr-4 text-ink-soft">{m.email}</td><td className="py-3 pr-4"><StatusPill status={m.status} /></td>
                    <td className="w-56 py-3">{m.incubatorRole === 'head' || !isHead ? ROLE_LABEL[m.incubatorRole] : <Select aria-label={`Role of ${m.name}`} value={m.incubatorRole} options={s.roles.filter((r) => r !== 'head').map((r) => ({ id: r, label: ROLE_LABEL[r] }))} onChange={(e) => change(m, e.target.value)} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Async>
      </Card>
    </div>
  )
}

function Roles() {
  const state = useSettings()
  const { isHead, reload } = useCrm()
  const toast = useToast()
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  return (
    <div>
      <PageHeader title="Roles & Permissions" subtitle="What each role can see and change in every section. The head always has full access. Only the head can change this." />
      <Async state={state}>
        {(s) => {
          const matrix = draft ?? s.permissions
          const roles = s.roles.filter((r) => r !== 'head')
          const set = (role, mod, level) => setDraft({ ...matrix, [role]: { ...matrix[role], [mod]: level } })
          const apply = async () => {
            setError('')
            try { await send({ permissions: draft }); toast('Permissions saved'); setDraft(null); state.reload(); reload() } catch (err) { setError(errorMessage(err)) }
          }
          return (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-line text-left text-xs text-ink-soft"><th className="py-2 pr-4 font-medium">Section</th>{roles.map((r) => <th key={r} className="py-2 pr-4 font-medium">{ROLE_LABEL[r]}</th>)}</tr></thead>
                  <tbody className="divide-y divide-line">
                    {s.modules.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 pr-4 font-medium text-ink">{m.label}</td>
                        {roles.map((r) => <td key={r} className="py-2 pr-4"><Select aria-label={`${ROLE_LABEL[r]} access to ${m.label}`} disabled={!isHead} value={matrix[r][m.id]} options={LEVELS} onChange={(e) => set(r, m.id, e.target.value)} /></td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {isHead && draft && <div className="mt-5 flex items-center justify-end gap-3">{error && <ErrorText>{error}</ErrorText>}<Button variant="ghost" onClick={() => setDraft(null)}>Discard</Button><Button onClick={apply}>Save permissions</Button></div>}
            </Card>
          )
        }}
      </Async>
    </div>
  )
}

const FIELD_ROWS = [{
  key: 'customFields', label: 'Custom fields', type: 'rows', addLabel: 'Add a field',
  fields: [
    { key: 'label', label: 'Field name', type: 'text', required: true }, { key: 'type', label: 'Type', type: 'select', required: true, default: 'text', options: opts(['text', 'number', 'date', 'select']) },
    { key: 'options', label: 'Choices', type: 'tags', showIf: (f) => f.type === 'select', hint: 'Separate with commas', span: 2 },
  ],
}]
const CHECKLIST_ROWS = [{
  key: 'checklist', label: 'Document checklist', type: 'rows', addLabel: 'Add a document',
  fields: [{ key: 'item', label: 'Document', type: 'text', required: true, span: 2 }, { key: 'required', label: 'Required', type: 'checkbox', placeholder: 'Mandatory for every startup' }],
}]

function SettingsForm({ title, hint, fields, row }) {
  const { reload } = useCrm()
  const toast = useToast()
  const [form, setForm] = useState(() => initForm(fields, row))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const apply = async () => {
    setBusy(true)
    setError('')
    try { await send(toPayload(fields, form)); toast('Saved'); reload() } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }
  return (
    <Card title={title}>
      {hint && <p className="mb-4 text-sm text-ink-soft">{hint}</p>}
      <FormGrid fields={fields} form={form} setForm={setForm} />
      <div className="mt-5 flex items-center justify-end gap-3">{error && <ErrorText>{error}</ErrorText>}<Button disabled={busy} onClick={apply}>{busy ? 'Saving...' : 'Save'}</Button></div>
    </Card>
  )
}

function CustomFields() {
  const state = useSettings()
  return (
    <div>
      <PageHeader title="Custom Fields" subtitle="Extra fields on every startup profile, and the document checklist new startups start with." />
      <Async state={state}>
        {(s) => (
          <div className="grid gap-6">
            <SettingsForm title="Startup profile fields" hint="They appear under Profile and classification on every startup. Existing values are kept if you rename a field." fields={FIELD_ROWS} row={{ customFields: s.customFields }} />
            <SettingsForm title="Onboarding document checklist" hint="Applies to startups added from now on. Existing startups keep their own checklist." fields={CHECKLIST_ROWS} row={{ checklist: s.checklist }} />
          </div>
        )}
      </Async>
    </div>
  )
}

function System() {
  const state = useSettings()
  const { reload } = useCrm()
  const toast = useToast()
  const [error, setError] = useState('')
  return (
    <div>
      <PageHeader title="System Settings" subtitle="Startup health score weights, registration numbers and alert emails." />
      <Async state={state}>
        {(s) => <SystemForm s={s} error={error} onSave={async (body) => {
          setError('')
          try { await send(body); toast('Saved'); state.reload(); reload() } catch (err) { setError(errorMessage(err)) }
        }} />}
      </Async>
    </div>
  )
}

function SystemForm({ s, onSave, error }) {
  const [weights, setWeights] = useState(s.healthWeights)
  const [prefix, setPrefix] = useState(s.registrationPrefix)
  const [emailAlerts, setEmailAlerts] = useState(s.emailAlerts)
  const total = Object.values(weights).reduce((t, v) => t + (Number(v) || 0), 0)
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Startup health score">
        <p className="mb-4 text-sm text-ink-soft">How much each parameter counts towards the 0-100 score. The weights must add up to 100. The score only uses approved progress reports and is never an automatic funding decision.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {Object.keys(HEALTH_LABEL).map((k) => (
            <Field key={k} label={HEALTH_LABEL[k]} htmlFor={`w-${k}`}><TextInput id={`w-${k}`} type="number" min={0} max={100} value={weights[k]} onChange={(e) => setWeights({ ...weights, [k]: e.target.value })} /></Field>
          ))}
        </div>
        <p className={`mt-3 text-sm ${Math.round(total) === 100 ? 'text-emerald-700' : 'text-red-600'}`}>Total: {total}%</p>
        <div className="mt-4 flex items-center justify-end gap-3">{error && <ErrorText>{error}</ErrorText>}<Button disabled={Math.round(total) !== 100} onClick={() => onSave({ healthWeights: weights })}>Save weights</Button></div>
      </Card>
      <div className="grid h-fit gap-6">
        <Card title="Registration numbers">
          <p className="mb-4 text-sm text-ink-soft">Each startup gets a unique number such as <strong className="text-ink">{prefix || 'IC'}-{new Date().getFullYear()}-0001</strong> when it moves beyond Lead. Numbers are never reused.</p>
          <Field label="Prefix" htmlFor="prefix" hint="Up to 6 letters or digits"><TextInput id="prefix" maxLength={6} value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase())} /></Field>
          <div className="mt-4 flex justify-end"><Button onClick={() => onSave({ registrationPrefix: prefix })}>Save prefix</Button></div>
        </Card>
        <Card title="Notifications">
          <label className="flex cursor-pointer items-start gap-3 text-base text-ink"><input type="checkbox" checked={emailAlerts} onChange={(e) => setEmailAlerts(e.target.checked)} className="mt-1 size-4 accent-brand" />Email the incubator head a weekly digest of urgent items (agreement expiry, reporting deadlines, overdue tasks).</label>
          <div className="mt-4 flex justify-end"><Button onClick={() => onSave({ emailAlerts })}>Save</Button></div>
          <p className="mt-4 text-sm text-ink-soft">In-app alerts are always on. WhatsApp, SMS and calendar integrations are planned for later.</p>
        </Card>
      </div>
    </div>
  )
}
