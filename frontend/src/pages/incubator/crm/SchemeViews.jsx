import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, Empty, Progress } from '../../../components/dashboard/Card.jsx'
import { Button, Drawer, PageHeader, StatusPill, useToast } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import { ErrorText } from '../../../components/ui/Field.jsx'
import { CRM_BASE, useCrm } from '../../../components/crm/CrmContext.jsx'
import { FormGrid, initForm } from '../../../components/crm/fields.jsx'
import { SCHEME_RUNNING } from '../../../constants/crm.js'
import useApi from '../../../hooks/useApi.js'
import { errorMessage, get, patch } from '../../../api/client.js'
import { formatDate, formatINRShort } from '../../../utils/format.js'

const loadSchemes = () => get(`${CRM_BASE}/schemes`, { limit: 200 }).then((r) => r.data)

// Milestones of every running programme in one place; edit them in the scheme workspace
export function Milestones() {
  const state = useApi(loadSchemes)
  return (
    <div>
      <PageHeader title="Programme Milestones" subtitle="Targets against achievements for every programme under execution. Figures are configured per scheme in its workspace." />
      <Async state={state}>
        {(schemes) => {
          const running = schemes.filter((s) => SCHEME_RUNNING.includes(s.status) && s.milestones.length)
          return running.length === 0 ? <Card><Empty>No running programme has milestones yet. Add them under Execution in a scheme's workspace.</Empty></Card> : (
            <div className="grid gap-6">
              {running.map((s) => (
                <Card key={s._id} title={s.name} to={`/incubator/schemes/${s._id}`} linkLabel="Open workspace">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b border-line text-left text-xs text-ink-soft"><th className="py-2 pr-4 font-medium">Milestone</th><th className="py-2 pr-4 text-right font-medium">Target</th><th className="py-2 pr-4 text-right font-medium">Achievement</th><th className="w-40 py-2 pr-4 font-medium">Progress</th><th className="py-2 pr-4 font-medium">Due</th><th className="py-2 font-medium">Status</th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {s.milestones.map((m) => {
                        const f = (v) => (m.unit === 'inr' ? formatINRShort(v) : (v ?? '-'))
                        return <tr key={m._id}><td className="py-2.5 pr-4 text-ink">{m.title}</td><td className="py-2.5 pr-4 text-right tabular-nums">{f(m.target)}</td><td className="py-2.5 pr-4 text-right tabular-nums">{f(m.achieved)}</td><td className="py-2.5 pr-4"><Progress value={m.achieved} total={m.target} /></td><td className="py-2.5 pr-4 text-ink-soft">{formatDate(m.dueDate)}</td><td className="py-2.5"><StatusPill status={m.status} /></td></tr>
                      })}
                    </tbody>
                  </table>
                </Card>
              ))}
            </div>
          )
        }}
      </Async>
    </div>
  )
}

const ADD = [
  { key: 'scheme', label: 'Scheme', type: 'select', required: true, lookup: 'scheme', options: () => [] },
  { key: 'startup', label: 'Startup', type: 'lookup', lookup: 'startup', required: true },
  { key: 'since', label: 'Beneficiary since', type: 'date', default: () => new Date().toISOString().slice(0, 10) },
  { key: 'grantAmount', label: 'Grant amount (INR)', type: 'money' },
  { key: 'notes', label: 'Notes', type: 'text', span: 2 },
]

// Which startups benefit from which scheme
export function Beneficiaries() {
  const state = useApi(loadSchemes)
  const { can, lookups } = useCrm()
  const toast = useToast()
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const open = state.data?.filter((s) => !['completed', 'closed', 'rejected', 'withdrawn'].includes(s.status)) ?? []
  const fields = ADD.map((f) => (f.key === 'scheme' ? { ...f, options: open.map((s) => ({ id: s._id, label: s.name })) } : f))

  const save = async () => {
    if (!form.scheme || !form.startup) return setError('Choose the scheme and the startup')
    const scheme = state.data.find((s) => s._id === form.scheme)
    if (scheme.beneficiaries.some((b) => (b.startup?._id ?? b.startup) === form.startup)) return setError('This startup is already a beneficiary of that scheme')
    setBusy(true)
    setError('')
    try {
      const existing = scheme.beneficiaries.map((b) => ({ _id: b._id, startup: b.startup?._id ?? b.startup, since: b.since, grantAmount: b.grantAmount, notes: b.notes }))
      await patch(`${CRM_BASE}/schemes/${scheme._id}`, { beneficiaries: [...existing, { startup: form.startup, since: form.since || undefined, grantAmount: form.grantAmount === '' ? undefined : Number(form.grantAmount), notes: form.notes || undefined }] })
      toast('Beneficiary added')
      setForm(null)
      state.reload()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
    return undefined
  }

  return (
    <div>
      <PageHeader title="Beneficiary Management" subtitle="Startups supported under each scheme, with the grant each received."
        action={can('schemes') && <Button onClick={() => { setForm(initForm(fields, {})); setError('') }}>Add beneficiary</Button>} />
      <Async state={state}>
        {(schemes) => {
          const withBeneficiaries = schemes.filter((s) => s.beneficiaries.length)
          return withBeneficiaries.length === 0 ? <Card><Empty>No beneficiaries linked yet.</Empty></Card> : (
            <div className="grid gap-6">
              {withBeneficiaries.map((s) => (
                <Card key={s._id} title={`${s.name} (${s.beneficiaries.length}${s.startupsToSupport ? ` of ${s.startupsToSupport}` : ''})`} to={`/incubator/schemes/${s._id}`} linkLabel="Manage in workspace">
                  <ul className="divide-y divide-line text-sm">
                    {s.beneficiaries.map((b) => (
                      <li key={b._id} className="flex items-center justify-between gap-4 py-2.5">
                        <span><Link to={`/incubator/startups/${b.startup?._id}`} className="font-medium text-ink hover:text-brand">{b.startup?.name}</Link> <span className="text-ink-soft">{b.startup?.registrationNo} · since {formatDate(b.since)}</span></span>
                        <span className="tabular-nums">{b.grantAmount ? formatINRShort(b.grantAmount) : '-'}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
            </div>
          )
        }}
      </Async>
      <Drawer open={Boolean(form)} onClose={() => setForm(null)} title="Add beneficiary"
        footer={(<>{error && <div className="mr-auto self-center"><ErrorText>{error}</ErrorText></div>}<Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Add'}</Button></>)}>
        {form && <FormGrid fields={fields} form={form} setForm={setForm} />}
      </Drawer>
      {lookups.startups.length === 0 && null}
    </div>
  )
}
