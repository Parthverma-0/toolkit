import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, Empty, Progress } from '../../../components/dashboard/Card.jsx'
import { Button, Drawer, PageHeader, StatusPill, useToast } from '../../../components/dashboard/ui.jsx'
import Async from '../../../components/dashboard/Async.jsx'
import { ErrorText } from '../../../components/ui/Field.jsx'
import { CRM_BASE, useCrm } from '../../../components/crm/CrmContext.jsx'
import { FormGrid, initForm, toPayload } from '../../../components/crm/fields.jsx'
import { opts } from '../../../constants/crm.js'
import useApi from '../../../hooks/useApi.js'
import { errorMessage, get, patch } from '../../../api/client.js'
import { formatDate } from '../../../utils/format.js'

const STEPS = [
  ['applicationReceived', 'Application received'], ['screening', 'Preliminary screening'], ['evaluation', 'Evaluation'], ['committeeApproval', 'Selection committee approval'],
  ['selected', 'Startup selected'], ['kycDocuments', 'KYC and document collection'], ['agreementGenerated', 'Agreement generation'], ['agreementSigned', 'Agreement signing'],
  ['finalOnboarding', 'Final onboarding'], ['profileActivated', 'Startup profile activation'],
]
const CHECKLIST = [{
  key: 'checklist', label: 'Document checklist', type: 'rows', addLabel: 'Add document',
  fields: [
    { key: 'item', label: 'Document', type: 'text', required: true, span: 2 }, { key: 'required', label: 'Required', type: 'checkbox', placeholder: 'Mandatory' },
    { key: 'status', label: 'Status', type: 'select', required: true, default: 'pending', options: opts(['pending', 'received', 'verified', 'not_applicable']) },
    { key: 'url', label: 'Link to the file', type: 'url', span: 2 }, { key: 'note', label: 'Note', type: 'text', span: 2 },
  ],
}]

// The onboarding workflow and document checklist of every startup that is not yet fully onboarded
export default function Onboarding() {
  const state = useApi(() => get(`${CRM_BASE}/onboarding`).then((r) => r.data))
  const [open, setOpen] = useState(null)
  return (
    <div>
      <PageHeader title="Onboarding" subtitle="From application to an activated startup profile: ten steps and a configurable document checklist per startup." />
      <Card>
        <Async state={state}>
          {(rows) => (rows.length === 0 ? <Empty>Every startup is fully onboarded.</Empty> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line text-left text-xs text-ink-soft"><th className="py-2 pr-4 font-medium">Startup</th><th className="py-2 pr-4 font-medium">Status</th><th className="w-48 py-2 pr-4 font-medium">Workflow</th><th className="py-2 pr-4 font-medium">Next step</th><th className="py-2 pr-4 font-medium">Documents</th><th className="py-2 pr-4 font-medium">Agreement</th><th /></tr></thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => (
                    <tr key={r._id} className="cursor-pointer hover:bg-canvas/60" onClick={() => setOpen(r)}>
                      <td className="py-3 pr-4"><span className="font-medium text-ink">{r.name}</span><span className="block text-xs text-ink-soft">{r.registrationNo ?? 'No number yet'}</span></td>
                      <td className="py-3 pr-4"><StatusPill status={r.status} /></td>
                      <td className="py-3 pr-4"><Progress value={r.stepsDone} total={r.stepsTotal} /><span className="text-xs text-ink-soft">{r.stepsDone} of {r.stepsTotal}</span></td>
                      <td className="py-3 pr-4 text-ink-soft">{r.nextStep ?? 'Complete'}</td>
                      <td className="py-3 pr-4">{r.documentsReceived} of {r.documentsTotal}{r.requiredMissing > 0 && <span className="ml-2 text-xs text-red-600">{r.requiredMissing} required missing</span>}</td>
                      <td className="py-3 pr-4">{r.agreement === 'none' ? <span className="text-ink-soft">None</span> : <StatusPill status={r.agreement} />}</td>
                      <td className="py-3 text-right"><span className="text-sm font-medium text-brand">Open</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </Async>
      </Card>
      {open && <Board row={open} onClose={() => { setOpen(null); state.reload() }} />}
    </div>
  )
}

function Board({ row, onClose }) {
  const { can, reload: reloadCrm } = useCrm()
  const toast = useToast()
  const detail = useApi(() => get(`${CRM_BASE}/portfolio/${row._id}`).then((r) => r.data), [row._id])
  const canWrite = can('startups')
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const toggle = async (key, on) => {
    try {
      await patch(`${CRM_BASE}/portfolio/${row._id}`, { onboardingSteps: { [key]: on } })
      detail.reload()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }
  const saveChecklist = async () => {
    setBusy(true)
    setError('')
    try {
      await patch(`${CRM_BASE}/portfolio/${row._id}`, toPayload(CHECKLIST, form))
      toast('Checklist saved')
      setForm(null)
      detail.reload()
      reloadCrm()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Drawer open width="wide" onClose={onClose} title={row.name} subtitle={`${row.registrationNo ?? 'No registration number yet'} · onboarding`}
      footer={<Link to={`/incubator/startups/${row._id}`} className="text-sm font-semibold text-brand hover:text-brand-dark">Open startup profile</Link>}>
      <Async state={detail}>
        {(d) => (
          <div className="grid gap-8">
            <section>
              <h3 className="mb-3 font-display text-lg font-bold text-ink">Workflow</h3>
              <ol className="grid gap-2">
                {STEPS.map(([key, label], i) => {
                  const done = d.onboardingSteps.find((s) => s.key === key)?.doneAt
                  return (
                    <li key={key} className="flex items-center gap-3">
                      <input id={`step-${key}`} type="checkbox" checked={Boolean(done)} disabled={!canWrite} onChange={(e) => toggle(key, e.target.checked)} className="size-4 accent-brand" />
                      <label htmlFor={`step-${key}`} className={done ? 'text-ink' : 'text-ink-soft'}>{i + 1}. {label}</label>
                      {done && <span className="text-sm text-ink-soft">{formatDate(done)}</span>}
                    </li>
                  )
                })}
              </ol>
              <p className="mt-3 text-sm text-ink-soft">Agreement steps also tick themselves when an agreement is recorded as signed under <Link to="/incubator/agreements" className="text-brand">Agreements</Link>.</p>
            </section>
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-ink">Document checklist</h3>
                {canWrite && !form && <Button size="sm" variant="secondary" onClick={() => setForm(initForm(CHECKLIST, d.record))}>Edit checklist</Button>}
              </div>
              {form ? (
                <div className="grid gap-4">
                  <FormGrid fields={CHECKLIST} form={form} setForm={setForm} />
                  <div className="flex items-center justify-end gap-3">{error && <ErrorText>{error}</ErrorText>}<Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button disabled={busy} onClick={saveChecklist}>{busy ? 'Saving...' : 'Save checklist'}</Button></div>
                </div>
              ) : (
                <ul className="divide-y divide-line text-sm">
                  {d.record.checklist.map((c) => (
                    <li key={c._id} className="flex items-center justify-between gap-3 py-2">
                      <span className="text-ink">{c.item}{c.required && <span className="text-brand"> *</span>}</span><StatusPill status={c.status} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </Async>
    </Drawer>
  )
}
