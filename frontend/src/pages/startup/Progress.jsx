import { useState } from 'react'
import { Card, Empty } from '../../components/dashboard/Card.jsx'
import { Button, Drawer, PageHeader, StatusPill, useToast } from '../../components/dashboard/ui.jsx'
import Async from '../../components/dashboard/Async.jsx'
import { ErrorText } from '../../components/ui/Field.jsx'
import { FormGrid, initForm, toPayload, validate } from '../../components/crm/fields.jsx'
import { PERIOD_FIELDS, PROGRESS_FIELDS } from '../../constants/progressFields.js'
import useApi from '../../hooks/useApi.js'
import { errorMessage, fieldErrors, get, put } from '../../api/client.js'
import { formatDate } from '../../utils/format.js'

const FIELDS = [...PERIOD_FIELDS, ...PROGRESS_FIELDS]

// A startup in an incubator sends it a monthly or quarterly progress report
export default function Progress() {
  const state = useApi(() => get('/startups/me/progress').then((r) => ({ list: r.data, incubator: r.incubator?.name })))
  const [editing, setEditing] = useState(null)
  return (
    <div>
      <PageHeader title="Progress reports" subtitle="Share your numbers with your incubator every month or quarter. They review them, may ask for a correction, and use the approved figures to track your progress."
        action={state.data && <Button onClick={() => setEditing({})}>New report</Button>} />
      <Async state={state}>
        {({ list, incubator }) => (
          <Card title={incubator ? `Reports to ${incubator}` : 'Reports'}>
            {list.length === 0 ? <Empty>You have not sent a report yet. Start one with "New report".</Empty> : (
              <ul className="divide-y divide-line">
                {list.map((r) => (
                  <li key={r._id} className="py-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div><p className="font-display text-lg font-bold text-ink">{r.periodKey}</p><p className="text-sm text-ink-soft">{r.submittedAt ? `Sent ${formatDate(r.submittedAt)}` : 'Not sent yet'}</p></div>
                      <div className="flex items-center gap-3">
                        <StatusPill status={r.status} />
                        {['draft', 'correction_requested'].includes(r.status) && <Button size="sm" variant="secondary" onClick={() => setEditing(r)}>{r.status === 'draft' ? 'Continue' : 'Correct and resend'}</Button>}
                      </div>
                    </div>
                    {r.correctionNote && <p className="mt-2 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-800">Your incubator asked for a correction: {r.correctionNote}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </Async>
      {editing && <Editor report={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); state.reload() }} />}
    </div>
  )
}

function Editor({ report, onClose, onSaved }) {
  const toast = useToast()
  const existing = Boolean(report._id)
  const [form, setForm] = useState(() => initForm(FIELDS, report))
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async (submit) => {
    const e = validate(PERIOD_FIELDS, form)
    setErrors(e)
    if (Object.keys(e).length) return setError('Choose the reporting period.')
    setBusy(true)
    setError('')
    try {
      await put('/startups/me/progress', { ...toPayload(FIELDS, form), submit })
      toast(submit ? 'Report sent to your incubator' : 'Draft saved')
      onSaved()
    } catch (err) {
      setError(errorMessage(err))
      setErrors(fieldErrors(err))
    } finally {
      setBusy(false)
    }
    return undefined
  }
  const fields = existing ? FIELDS.map((f) => (['periodType', 'year', 'month', 'quarter'].includes(f.key) ? { ...f, readOnly: true } : f)) : FIELDS
  return (
    <Drawer open width="wide" onClose={onClose} title={existing ? `Report for ${report.periodKey}` : 'New progress report'} subtitle="Fill in what applies to you. Leave the rest empty."
      footer={(<>{error && <div className="mr-auto self-center"><ErrorText>{error}</ErrorText></div>}<Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="secondary" disabled={busy} onClick={() => send(false)}>Save draft</Button><Button disabled={busy} onClick={() => send(true)}>{busy ? 'Sending...' : 'Send to incubator'}</Button></>)}>
      <FormGrid fields={fields} form={form} setForm={setForm} errors={errors} />
    </Drawer>
  )
}
