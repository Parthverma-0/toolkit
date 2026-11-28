import { useState } from 'react'
import { Card, Empty } from '../../components/dashboard/Card.jsx'
import { Button, Drawer, PageHeader, StatusPill, useToast } from '../../components/dashboard/ui.jsx'
import Async from '../../components/dashboard/Async.jsx'
import { ErrorText, Field, Textarea, TextInput } from '../../components/ui/Field.jsx'
import useApi from '../../hooks/useApi.js'
import { del, errorMessage, get, patch, post } from '../../api/client.js'
import { formatINR, humanize } from '../../utils/format.js'

const EMPTY = { title: '', description: '', videos: [], price: '' }

// A series bundles 2-10 of the mentor's own published videos at one price (max Rs 5,000)
export default function MentorSeries() {
  const series = useApi(() => get('/series/mine').then((r) => r.data))
  const videos = useApi(() => get('/videos/mine', { limit: 100 }).then((r) => r.data))
  return (
    <Async state={series}>
      {(list) => <SeriesView list={list} videos={videos.data ?? []} reload={series.reload} />}
    </Async>
  )
}

function SeriesView({ list, videos, reload }) {
  const toast = useToast()
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const published = videos.filter((v) => v.status === 'published')
  const locked = Boolean(draft?._id && draft.purchased)

  const open = (s) => {
    setError('')
    setConfirmDelete(false)
    setDraft(s ? { ...s, videos: s.videos.map((v) => v._id), price: s.price } : { ...EMPTY })
  }

  const toggle = (id) => setDraft((d) => {
    if (d.videos.includes(id)) return { ...d, videos: d.videos.filter((x) => x !== id) }
    return d.videos.length >= 10 ? d : { ...d, videos: [...d.videos, id] }
  })

  const save = async (status) => {
    if (!draft.title.trim()) return setError('Add a title')
    if (draft.videos.length < 2) return setError('Choose at least 2 videos')
    const price = Number(draft.price)
    if (!Number.isInteger(price) || price < 499 || price > 5000) return setError('Set a price between Rs 499 and Rs 5,000')
    setSaving(true)
    setError('')
    const body = { title: draft.title.trim(), description: draft.description?.trim() || undefined, price, status, ...(locked ? {} : { videos: draft.videos }) }
    try {
      if (draft._id) await patch(`/series/${draft._id}`, body)
      else await post('/series', body)
      setDraft(null)
      toast(status === 'published' ? 'Series published' : 'Saved as draft')
      reload()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    try {
      await del(`/series/${draft._id}`)
      setDraft(null)
      toast('Series deleted')
      reload()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const sum = published.filter((v) => draft?.videos.includes(v._id)).reduce((t, v) => t + (v.price || 0), 0)

  return (
    <div>
      <PageHeader title="Series" subtitle="Sell 2 to 10 of your videos as one bundle, up to Rs 5,000. You keep 80% of every sale."
        action={<Button onClick={() => open(null)} disabled={published.length < 2}>New series</Button>} />
      {published.length < 2 && (
        <p className="mb-5 text-sm text-ink-soft">Publish at least two videos to create a series.</p>
      )}
      <Card>
        {list.length === 0 ? <Empty>You have not created a series yet.</Empty> : (
          <ul className="divide-y divide-line">
            {list.map((s) => (
              <li key={s._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium text-ink">{s.title}</p>
                  <p className="text-xs text-ink-soft">{s.videoCount} videos · {formatINR(s.price)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill status={s.status === 'published' ? 'open' : s.status === 'archived' ? 'closed' : 'draft'} label={humanize(s.status)} />
                  <Button size="sm" variant="ghost" onClick={() => open(s)}>Edit</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Drawer open={Boolean(draft)} title={draft?._id ? 'Edit series' : 'New series'} onClose={() => !saving && setDraft(null)}
        footer={(
          <>
            {error && <ErrorText>{error}</ErrorText>}
            {draft?._id && (confirmDelete
              ? <Button variant="danger" disabled={saving} onClick={remove}>Confirm delete</Button>
              : <Button variant="danger" disabled={saving} onClick={() => setConfirmDelete(true)}>Delete</Button>)}
            <Button variant="ghost" className="mr-auto" disabled={saving} onClick={() => save('draft')}>Save draft</Button>
            {draft?.status === 'published'
              ? <Button variant="secondary" disabled={saving} onClick={() => save('archived')}>Archive</Button>
              : null}
            <Button disabled={saving} onClick={() => save('published')}>{saving ? 'Saving...' : 'Publish'}</Button>
          </>
        )}>
        {draft && (
          <div className="grid gap-5">
            <Field label="Title" htmlFor="st" required><TextInput id="st" maxLength={200} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></Field>
            <Field label="Description" htmlFor="sd" optional><Textarea id="sd" rows={3} maxLength={5000} value={draft.description || ''} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></Field>
            <Field label="Videos" required hint={locked ? 'This series has been bought, so its videos can no longer change.' : `Choose 2 to 10 published videos. Selected: ${draft.videos.length}`}>
              <ul className="grid max-h-64 gap-1.5 overflow-y-auto rounded-lg border border-line p-2">
                {(locked ? videos.filter((v) => draft.videos.includes(v._id)) : published).map((v) => (
                  <li key={v._id}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-brand-soft/50">
                      <input type="checkbox" checked={draft.videos.includes(v._id)} disabled={locked} onChange={() => toggle(v._id)} />
                      <span className="min-w-0 flex-1 truncate text-sm text-ink">{v.title}</span>
                      <span className="text-xs text-ink-soft">{formatINR(v.price)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </Field>
            <Field label="Series price (Rs)" htmlFor="sp" required hint="Minimum Rs 499, maximum Rs 5,000. Startup Toolkit keeps 20%.">
              <TextInput id="sp" type="number" min={499} max={5000} step={1} value={draft.price} placeholder="2999"
                onChange={(e) => setDraft({ ...draft, price: e.target.value === '' ? '' : Number(e.target.value) })} />
            </Field>
            {sum > 0 && <p className="-mt-2 text-sm text-ink-soft">The selected videos cost {formatINR(sum)} separately. You earn {formatINR(Number(draft.price || 0) * 0.8)} per series sale.</p>}
          </div>
        )}
      </Drawer>
    </div>
  )
}
