import { Plus, Trash2 } from 'lucide-react'
import MultiToggle from '../dashboard/MultiToggle.jsx'
import { Field, Select, Textarea, TextInput } from '../ui/Field.jsx'
import { useCrm } from './CrmContext.jsx'
import { humanize } from '../../utils/format.js'

// Config-driven form fields. A field is
//   { key, label, type, options, lookup, required, hint, placeholder, span, showIf, fields, addLabel, min, max, rows }
// type: text | textarea | number | money | date | datetime | select | multiselect | checkbox | tags | lines | lookup | multilookup | rows | url | email | heading
// Keys can be dotted ('address.city'); `rows` holds a repeatable group described by `fields`.

export const getIn = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj)
export const setIn = (obj, path, value) => {
  const [head, ...rest] = path.split('.')
  if (!rest.length) return { ...obj, [head]: value }
  return { ...obj, [head]: setIn(obj?.[head] ?? {}, rest.join('.'), value) }
}

const idOf = (v) => (v && typeof v === 'object' ? v._id : v)
const pad = (n) => String(n).padStart(2, '0')
export const toDateInput = (v) => (v ? new Date(v).toISOString().slice(0, 10) : '')
export const toLocalInput = (v) => {
  if (!v) return ''
  const d = new Date(v)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const fieldDefault = (f) => {
  if (f.default !== undefined) return typeof f.default === 'function' ? f.default() : f.default
  if (['multiselect', 'tags', 'lines', 'multilookup', 'rows'].includes(f.type)) return []
  if (f.type === 'checkbox') return false
  return ''
}

// row (server) -> form values
const readField = (f, row) => {
  const raw = getIn(row ?? {}, f.key)
  if (raw === undefined || raw === null) return fieldDefault(f)
  switch (f.type) {
    case 'date': return toDateInput(raw)
    case 'datetime': return toLocalInput(raw)
    case 'lookup': return idOf(raw) ?? ''
    case 'multilookup': return raw.map(idOf)
    case 'tags': return raw
    case 'lines': return raw
    case 'rows': return raw.map((r) => initForm(f.fields, r, r))
    default: return raw
  }
}

export function initForm(fields, row, keep = {}) {
  let form = row?._id ? { _id: row._id } : {}
  Object.keys(keep).forEach((k) => { if (k === '_id') form._id = keep._id })
  fields.filter((f) => f.type !== 'heading').forEach((f) => { form = setIn(form, f.key, readField(f, row)) })
  return form
}

const numberOrEmpty = (v) => (v === '' || v === null || v === undefined ? '' : Number(v))

// form values -> request body (dotted keys become nested objects)
export function toPayload(fields, form) {
  let body = {}
  fields.filter((f) => f.type !== 'heading' && !f.local).forEach((f) => {
    let v = getIn(form, f.key)
    switch (f.type) {
      case 'number': case 'money': v = numberOrEmpty(v); break
      case 'date': v = v || ''; break
      case 'datetime': v = v ? new Date(v).toISOString() : ''; break
      case 'rows': v = (v ?? []).map((r) => {
        const sub = toPayload(f.fields, r)
        if (r._id) sub._id = r._id
        // empty strings inside rows must not reach ObjectId / number / date casts
        return Object.fromEntries(Object.entries(sub).filter(([, x]) => x !== '' && x !== undefined))
      }).filter((r) => Object.keys(r).length); break
      case 'lines': case 'tags': v = (v ?? []).map((x) => String(x).trim()).filter(Boolean); break
      default: break
    }
    body = setIn(body, f.key, v)
  })
  return body
}

export function validate(fields, form) {
  const errors = {}
  fields.forEach((f) => {
    if (f.type === 'heading') return
    if (f.showIf && !f.showIf(form)) return
    const v = getIn(form, f.key)
    const empty = v === '' || v === undefined || v === null || (Array.isArray(v) && !v.length)
    if (f.required && empty) errors[f.key] = `${f.label} is required`
    if (f.type === 'rows') {
      (v ?? []).forEach((row, i) => {
        const sub = validate(f.fields, row)
        Object.entries(sub).forEach(([k, msg]) => { errors[`${f.key}.${i}.${k}`] = msg })
      })
    }
  })
  return errors
}

const lookupOptions = (lookups, kind) => ({
  startup: lookups.startups.map((s) => ({ id: s._id, label: s.registrationNo ? `${s.name} (${s.registrationNo})` : s.name })),
  scheme: lookups.schemes.map((s) => ({ id: s._id, label: s.abbreviation ? `${s.name} (${s.abbreviation})` : s.name })),
  member: lookups.members.map((m) => ({ id: m._id, label: m.name })),
  space: lookups.spaces.map((s) => ({ id: s._id, label: `${s.name} · ${humanize(s.kind)}` })),
  mentor: lookups.mentors.map((m) => ({ id: m._id, label: m.name })),
}[kind] ?? [])

export const useLookupOptions = (kind) => lookupOptions(useCrm().lookups, kind)

function FieldInput({ f, value, onChange, error, disabled, form }) {
  const { lookups } = useCrm()
  const id = `f-${f.key.replace(/\./g, '-')}`
  const common = { id, disabled, error }
  const options = f.options ?? lookupOptions(lookups, f.lookup)
  const optionList = typeof options === 'function' ? options(form) : options
  switch (f.type) {
    case 'textarea':
      return <Textarea {...common} rows={f.rows ?? 3} value={value} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />
    case 'number': case 'money':
      return <TextInput {...common} type="number" min={f.min ?? 0} max={f.max} step={f.step ?? 'any'} value={value} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />
    case 'date':
      return <TextInput {...common} type="date" value={value} onChange={(e) => onChange(e.target.value)} />
    case 'datetime':
      return <TextInput {...common} type="datetime-local" value={value} onChange={(e) => onChange(e.target.value)} />
    case 'email': case 'url':
      return <TextInput {...common} type={f.type} value={value} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />
    case 'select':
      return <Select {...common} value={value} placeholder={f.required ? (f.placeholder ?? 'Select') : undefined} options={f.required ? optionList : [{ id: '', label: 'Not set' }, ...optionList]} onChange={(e) => onChange(e.target.value)} />
    case 'lookup':
      return (
        <Select {...common} value={value} placeholder={f.required ? 'Select' : undefined} options={f.required ? optionList : [{ id: '', label: 'Not set' }, ...optionList]} onChange={(e) => onChange(e.target.value)} />
      )
    case 'multiselect':
      return <MultiToggle label={f.label} options={optionList} value={value} onChange={onChange} />
    case 'multilookup':
      return <MultiToggle label={f.label} options={optionList} value={value} onChange={onChange} />
    case 'checkbox':
      return (
        <label className="flex cursor-pointer items-center gap-3 text-base text-ink">
          <input id={id} type="checkbox" disabled={disabled} checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-brand" />
          {f.placeholder ?? 'Yes'}
        </label>
      )
    case 'tags':
      return <TextInput {...common} value={(value ?? []).join(', ')} placeholder={f.placeholder ?? 'Separate with commas'} onChange={(e) => onChange(e.target.value.split(',').map((x) => x.trimStart()))} />
    case 'lines':
      return <Textarea {...common} rows={f.rows ?? 3} value={(value ?? []).join('\n')} placeholder={f.placeholder ?? 'One per line'} onChange={(e) => onChange(e.target.value.split('\n'))} />
    case 'rows':
      return <RowsInput f={f} value={value} onChange={onChange} disabled={disabled} />
    default:
      return <TextInput {...common} value={value} maxLength={f.maxLength} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />
  }
}

function RowsInput({ f, value, onChange, disabled }) {
  const rows = value ?? []
  const blank = () => initForm(f.fields, {}, {})
  const update = (i, patch) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  return (
    <div className="grid gap-3">
      {rows.map((row, i) => (
        <div key={row._id ?? i} className="rounded-xl border border-line bg-canvas/50 p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {f.fields.map((sub) => (
              sub.showIf && !sub.showIf(row) ? null : (
                <div key={sub.key} className={sub.span === 2 || ['textarea', 'multiselect', 'rows', 'lines'].includes(sub.type) ? 'sm:col-span-2' : ''}>
                  <Field label={sub.label} htmlFor={`${f.key}-${i}-${sub.key}`} required={sub.required} hint={sub.hint}>
                    <FieldInput f={{ ...sub, key: `${f.key}-${i}-${sub.key}` }} value={getIn(row, sub.key)} disabled={disabled} form={row}
                      onChange={(v) => update(i, setIn(row, sub.key, v))} />
                  </Field>
                </div>
              )
            ))}
          </div>
          {!disabled && (
            <button type="button" onClick={() => onChange(rows.filter((_, j) => j !== i))} className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-red-600 hover:underline">
              <Trash2 size={14} /> Remove
            </button>
          )}
        </div>
      ))}
      {!disabled && (
        <button type="button" onClick={() => onChange([...rows, blank()])} className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-dashed border-brand/50 px-3.5 py-2 text-sm font-semibold text-brand hover:bg-brand-soft">
          <Plus size={15} /> {f.addLabel ?? 'Add'}
        </button>
      )}
    </div>
  )
}

// Renders a list of fields in a two-column grid with section headings
export function FormGrid({ fields, form, setForm, errors = {}, disabled }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {fields.map((f) => {
        if (f.type === 'heading') return <h3 key={f.label} className="mt-2 border-b border-line pb-1.5 font-display text-lg font-bold text-ink sm:col-span-2">{f.label}</h3>
        if (f.showIf && !f.showIf(form)) return null
        const wide = f.span === 2 || ['textarea', 'multiselect', 'multilookup', 'rows', 'lines'].includes(f.type)
        return (
          <div key={f.key} className={wide ? 'sm:col-span-2' : ''}>
            <Field label={f.label} htmlFor={`f-${f.key.replace(/\./g, '-')}`} required={f.required} hint={f.hint} error={errors[f.key]}>
              <FieldInput f={f} form={form} value={getIn(form, f.key)} error={errors[f.key]} disabled={disabled || f.readOnly}
                onChange={(v) => setForm((cur) => setIn(cur, f.key, v))} />
            </Field>
          </div>
        )
      })}
    </div>
  )
}

export { FieldInput }
