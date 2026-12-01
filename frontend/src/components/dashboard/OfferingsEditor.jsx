import { useState } from 'react'
import { Button } from './ui.jsx'
import { ErrorText, Field, Select, Textarea, TextInput } from '../ui/Field.jsx'
import { formatINR } from '../../utils/format.js'

export const DURATIONS = [15, 30, 45, 60, 90, 120, 180]
export const priceLabel = (p) => (p > 0 ? formatINR(p) : 'Free')
export const durationLabel = (m) => (m % 60 === 0 ? `${m / 60} hr` : `${m} min`)

const BLANK = { topic: '', description: '', durationMinutes: '60', price: '' }

// "I charge <price> for <topic> for <duration>". value = [{ _id?, topic, description, durationMinutes, price }]
export default function OfferingsEditor({ value, onChange, max = 15 }) {
  const [draft, setDraft] = useState(null) // { index: number | null, ...fields }
  const [error, setError] = useState('')

  const start = (index) => {
    setError('')
    setDraft(index == null ? { ...BLANK, index: null } : {
      ...value[index], index, price: String(value[index].price), durationMinutes: String(value[index].durationMinutes), description: value[index].description ?? '',
    })
  }

  const save = async () => {
    const topic = draft.topic.trim()
    const price = draft.price === '' ? NaN : Number(draft.price)
    if (topic.length < 3) return setError('Give the topic a name (at least 3 characters)')
    if (!Number.isFinite(price) || price < 0) return setError('Enter a price. Use 0 for a free session.')
    if (price > 0 && price < 50) return setError('A paid session must cost at least Rs 50')
    if (price > 50000) return setError('The maximum price is Rs 50,000')
    const clash = value.some((o, i) => i !== draft.index && o.topic.toLowerCase() === topic.toLowerCase() && o.durationMinutes === Number(draft.durationMinutes))
    if (clash) return setError('You already have this topic with the same duration')
    const item = { ...(draft.index != null && value[draft.index]), topic, description: draft.description.trim(), durationMinutes: Number(draft.durationMinutes), price, active: true }
    const next = draft.index == null ? [...value, item] : value.map((o, i) => (i === draft.index ? item : o))
    try {
      await onChange(next)
      setDraft(null)
    } catch (err) {
      setError(err?.message || 'Could not save')
    }
  }

  const remove = (index) => onChange(value.filter((_, i) => i !== index))

  return (
    <div>
      {value.length > 0 ? (
        <ul className="mb-4 divide-y divide-line rounded-lg border border-line">
          {value.map((o, i) => (
            <li key={o._id || `${o.topic}${o.durationMinutes}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="text-base font-medium text-ink">{o.topic}</p>
                <p className="text-sm text-ink-soft">{durationLabel(o.durationMinutes)} · <span className="font-semibold text-ink">{priceLabel(o.price)}</span>{o.description ? ` · ${o.description}` : ''}</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => start(i)}>Edit</Button>
                <Button size="sm" variant="ghost" onClick={() => remove(i)}>Remove</Button>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="mb-4 text-sm text-ink-soft">No session types yet. Add the topics you mentor on, with a price and a time for each.</p>}

      {draft ? (
        <div className="grid gap-4 rounded-lg border border-line bg-canvas/40 p-4">
          <Field label="Topic" htmlFor="ot" required>
            <TextInput id="ot" value={draft.topic} maxLength={120} placeholder="Pitch deck review" onChange={(e) => setDraft({ ...draft, topic: e.target.value })} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Time" htmlFor="od" required>
              <Select id="od" value={draft.durationMinutes} onChange={(e) => setDraft({ ...draft, durationMinutes: e.target.value })}
                options={DURATIONS.map((m) => ({ id: String(m), label: durationLabel(m) }))} />
            </Field>
            <Field label="Price (Rs)" htmlFor="op" required hint="0 = free">
              <TextInput id="op" type="number" min={0} max={50000} value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
            </Field>
          </div>
          <Field label="What founders get" htmlFor="oc" optional>
            <Textarea id="oc" rows={2} maxLength={500} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          </Field>
          <ErrorText>{error}</ErrorText>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
            <Button onClick={save}>{draft.index == null ? 'Add session type' : 'Save'}</Button>
          </div>
        </div>
      ) : (
        <Button variant="secondary" disabled={value.length >= max} onClick={() => start(null)}>Add a session type</Button>
      )}
    </div>
  )
}
