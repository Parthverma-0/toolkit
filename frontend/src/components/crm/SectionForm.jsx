import { useState } from 'react'
import { Card } from '../dashboard/Card.jsx'
import { Button, useToast } from '../dashboard/ui.jsx'
import { ErrorText } from '../ui/Field.jsx'
import { CRM_BASE, useCrm } from './CrmContext.jsx'
import { FormGrid, initForm, toPayload, validate } from './fields.jsx'
import { errorMessage, fieldErrors, patch } from '../../api/client.js'

// Edits part of one record and saves it with PATCH `${CRM_BASE}${endpoint}`.
//   transform(payload, form) can adjust the request body before it is sent.
export default function SectionForm({ title, endpoint, url, row, fields, module, readOnly, onSaved, transform, action }) {
  const { can, reload } = useCrm()
  const toast = useToast()
  const canWrite = can(module, 'write') && !readOnly
  const [form, setForm] = useState(() => initForm(fields, row))
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    const e = validate(fields, form)
    setErrors(e)
    if (Object.keys(e).length) return setError('Fix the highlighted fields to continue.')
    setBusy(true)
    setError('')
    try {
      const payload = toPayload(fields, form)
      const res = await patch(url ?? `${CRM_BASE}${endpoint}`, transform ? transform(payload, form) : payload)
      toast('Saved')
      reload()
      onSaved?.(res.data)
    } catch (err) {
      setError(errorMessage(err))
      setErrors(fieldErrors(err))
    } finally {
      setBusy(false)
    }
    return undefined
  }

  return (
    <Card title={title} action={action}>
      <FormGrid fields={fields} form={form} setForm={setForm} errors={errors} disabled={!canWrite} />
      {canWrite && (
        <div className="mt-6 flex items-center justify-end gap-3">
          {error && <ErrorText>{error}</ErrorText>}
          <Button disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Save changes'}</Button>
        </div>
      )}
    </Card>
  )
}
