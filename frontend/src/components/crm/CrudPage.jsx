import { useMemo, useState } from 'react'
import { Card, Empty } from '../dashboard/Card.jsx'
import { Button, Chips, Drawer, PageHeader, SearchInput, useToast } from '../dashboard/ui.jsx'
import Async from '../dashboard/Async.jsx'
import { ErrorText } from '../ui/Field.jsx'
import { CRM_BASE, useCrm } from './CrmContext.jsx'
import { FormGrid, initForm, toPayload, validate } from './fields.jsx'
import useApi from '../../hooks/useApi.js'
import useDebounced from '../../hooks/useDebounced.js'
import { del, errorMessage, fieldErrors, get, patch, post } from '../../api/client.js'

// A whole list + create/edit page from a config. See fields.jsx for the field format.
//   columns:  [{ key, label, render?(row), align?, className? }]
//   filters:  [{ key, label, options: [{ id, label }] }]        (each becomes a row of chips; query param = key)
//   header:   (data, extra, reload) => node shown above the table (stats cards)
//   drawerExtra: (row, { reload, close }) => node shown under the form when editing
//   readOnlyRow: (row) => boolean       rows that can only be viewed
export default function CrudPage({
  title, subtitle, endpoint, module, params, columns, fields, filters = [], search = true, newLabel = 'Add', initial, empty = 'Nothing here yet.',
  header, drawerExtra, readOnlyRow, canDelete = true, wide = false, actions, onSaved, noCreate = false, rowActions, beforeSubmit, drawerTitle,
}) {
  const crm = useCrm()
  const toast = useToast()
  const canWrite = crm.can(module, 'write')
  const [filter, setFilter] = useState({})
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const dq = useDebounced(q)
  const queryKey = JSON.stringify([endpoint, params, filter, dq, page])
  const state = useApi(() => get(`${CRM_BASE}${endpoint}`, {
    limit: 25, page, q: dq || undefined, ...params, ...Object.fromEntries(Object.entries(filter).filter(([, v]) => v && v !== 'all')),
  }).then((r) => ({ rows: r.data, pagination: r.pagination, extra: r.extra })), [queryKey])

  const [draft, setDraft] = useState(null) // { row, form }
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const allFields = useMemo(() => fields, [fields])

  const open = (row) => {
    setError('')
    setErrors({})
    setDraft({ row, form: initForm(allFields, row ?? initial?.() ?? {}) })
  }
  const close = () => setDraft(null)
  const locked = draft?.row && (!canWrite || readOnlyRow?.(draft.row))

  const save = async () => {
    const e = validate(allFields, draft.form)
    setErrors(e)
    if (Object.keys(e).length) return setError('Fix the highlighted fields to continue.')
    setBusy(true)
    setError('')
    try {
      const body = beforeSubmit ? beforeSubmit(toPayload(allFields, draft.form), draft.form) : toPayload(allFields, draft.form)
      const res = await (draft.row?._id ? patch(`${CRM_BASE}${endpoint}/${draft.row._id}`, body) : post(`${CRM_BASE}${endpoint}`, body))
      toast(draft.row?._id ? 'Saved' : 'Added')
      close()
      state.reload()
      crm.reload()
      onSaved?.(res.data)
    } catch (err) {
      setError(errorMessage(err))
      setErrors(fieldErrors(err))
    } finally {
      setBusy(false)
    }
    return undefined
  }

  const remove = async () => {
    if (!window.confirm('Delete this record? This cannot be undone.')) return
    setBusy(true)
    try {
      await del(`${CRM_BASE}${endpoint}/${draft.row._id}`)
      toast('Deleted')
      close()
      state.reload()
      crm.reload()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PageHeader title={title} subtitle={subtitle}
        action={(
          <div className="flex flex-wrap gap-2">
            {actions}
            {canWrite && !noCreate && <Button onClick={() => open(null)}>{newLabel}</Button>}
          </div>
        )} />

      {state.data && header?.(state.data.rows, state.data.extra, state.reload)}

      {(search || filters.length > 0) && (
        <div className="mb-5 grid gap-3">
          {search && <div className="max-w-md"><SearchInput value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Search" /></div>}
          {filters.map((f) => (
            <div key={f.key} className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-ink-soft">{f.label}</span>
              <Chips options={[{ id: 'all', label: 'All' }, ...f.options]} value={filter[f.key] ?? 'all'} onChange={(v) => { setFilter((cur) => ({ ...cur, [f.key]: v })); setPage(1) }} />
            </div>
          ))}
        </div>
      )}

      <Card>
        <Async state={state}>
          {({ rows, pagination }) => (rows.length === 0 ? <Empty>{q || Object.keys(filter).length ? 'Nothing matches these filters.' : empty}</Empty> : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-ink-soft">
                      {columns.map((c) => <th key={c.key} className={`py-2 pr-4 font-medium ${c.align === 'right' ? 'text-right' : ''}`}>{c.label}</th>)}
                      <th className="py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((row) => (
                      <tr key={row._id} className="cursor-pointer hover:bg-canvas/60" onClick={() => open(row)}>
                        {columns.map((c) => (
                          <td key={c.key} className={`py-3 pr-4 align-top text-ink ${c.align === 'right' ? 'text-right tabular-nums' : ''} ${c.className ?? ''}`}>
                            {c.render ? c.render(row) : (row[c.key] ?? '-')}
                          </td>
                        ))}
                        <td className="py-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          {rowActions?.(row, state.reload)}
                          <button type="button" onClick={() => open(row)} className="ml-3 text-sm font-medium text-brand hover:text-brand-dark">
                            {canWrite && !readOnlyRow?.(row) ? 'Edit' : 'View'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {pagination?.totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between text-sm text-ink-soft">
                  <span>{pagination.total} records · page {pagination.page} of {pagination.totalPages}</span>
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

      <Drawer open={Boolean(draft)} width={wide ? 'wide' : 'normal'} onClose={close}
        title={draftTitle(draft, drawerTitle, newLabel, locked)}
        footer={draft && (
          <>
            {error && <div className="mr-auto self-center"><ErrorText>{error}</ErrorText></div>}
            {draft.row?._id && canWrite && canDelete && !locked && <Button variant="ghost" disabled={busy} onClick={remove}>Delete</Button>}
            <Button variant="ghost" onClick={close}>{locked ? 'Close' : 'Cancel'}</Button>
            {!locked && <Button disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Save'}</Button>}
          </>
        )}>
        {draft && (
          <div className="grid gap-8">
            {locked && readOnlyRow?.(draft.row) && <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">This record is closed and read-only.</p>}
            <FormGrid fields={allFields} form={draft.form} errors={errors} disabled={locked}
              setForm={(fn) => setDraft((d) => ({ ...d, form: typeof fn === 'function' ? fn(d.form) : fn }))} />
            {draft.row?._id && drawerExtra?.(draft.row, { reload: () => { state.reload(); crm.reload() }, close, canWrite: canWrite && !locked })}
          </div>
        )}
      </Drawer>
    </div>
  )
}

function draftTitle(draft, custom, newLabel, locked) {
  if (!draft) return ''
  if (custom) return custom(draft.row)
  if (!draft.row) return newLabel
  return locked ? 'Details' : 'Edit'
}
