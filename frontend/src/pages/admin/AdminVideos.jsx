import { useState } from 'react'
import { Badge, Card, Empty } from '../../components/dashboard/Card.jsx'
import { Button, Chips, Detail, Drawer, PageHeader, SearchInput, useToast } from '../../components/dashboard/ui.jsx'
import Async from '../../components/dashboard/Async.jsx'
import VideoPlayer from '../../components/dashboard/VideoPlayer.jsx'
import { ErrorText, Field, Textarea } from '../../components/ui/Field.jsx'
import useApi from '../../hooks/useApi.js'
import useDebounced from '../../hooks/useDebounced.js'
import { errorMessage, get, patch } from '../../api/client.js'
import ExportButton from '../../components/admin/ExportButton.jsx'
import { formatDate, formatDuration, formatINR, humanize } from '../../utils/format.js'

const FILTERS = [{ id: 'pending', label: 'Waiting for approval' }, { id: 'published', label: 'Approved' }, { id: 'rejected', label: 'Rejected' }]
const TONE = { pending: 'warning', published: 'success', rejected: 'danger' }
const LABEL = { pending: 'Waiting', published: 'Approved', rejected: 'Rejected' }

// Videos go live only after an admin has watched and approved them
export default function AdminVideos() {
  const [status, setStatus] = useState('pending')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState(null)
  const search = useDebounced(q)
  const state = useApi(() => get('/admin/videos', { status, q: search || undefined, page, limit: 20 }), [status, search, page])

  return (
    <div>
      <PageHeader title="Videos" subtitle="Watch each video and approve it before founders can see or buy it." />
      <div className="mb-3"><ExportButton kind="videos" params={{ status: status || undefined, q: q || undefined }} label="Download videos (CSV)" /></div>
      <div className="mb-5 grid gap-3 lg:grid-cols-[1fr_auto] lg:items-center">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Search by title or mentor" />
        <Chips options={FILTERS} value={status} onChange={(v) => { setStatus(v); setPage(1) }} />
      </div>
      <Async state={state}>
        {({ data, pagination }) => (
          <Card>
            {data.length === 0 ? <Empty>No videos here.</Empty> : (
              <ul className="divide-y divide-line">
                {data.map((v) => (
                  <li key={v._id}>
                    <button type="button" onClick={() => setOpen(v)} className="flex w-full flex-wrap items-center justify-between gap-3 py-3.5 text-left hover:bg-brand-soft/60">
                      <div className="min-w-0">
                        <p className="font-medium text-ink">{v.title}</p>
                        <p className="text-sm text-ink-soft">{v.mentor?.name} · {humanize(v.category)} · {v.price ? formatINR(v.price) : 'Free'} · {formatDate(v.updatedAt)}</p>
                      </div>
                      <Badge tone={TONE[v.status]}>{LABEL[v.status] || humanize(v.status)}</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {pagination?.totalPages > 1 && (
              <div className="mt-4 flex items-center justify-end gap-3 text-sm text-ink-soft">
                <Button size="sm" variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
                Page {page} of {pagination.totalPages}
                <Button size="sm" variant="secondary" disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
              </div>
            )}
          </Card>
        )}
      </Async>
      {open && <ReviewDrawer video={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); state.reload() }} />}
    </div>
  )
}

function ReviewDrawer({ video, onClose, onDone }) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const decide = async (decision) => {
    if (busy) return
    if (decision === 'reject' && !reason.trim()) return setError('Write a reason so the mentor knows what to fix')
    setBusy(true)
    setError('')
    try {
      await patch(`/admin/videos/${video._id}/review`, { decision, reason: reason.trim() || undefined })
      toast(decision === 'approve' ? 'Video approved and published' : 'Video rejected')
      onDone()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  const canApprove = video.status === 'pending'
  const canReject = ['pending', 'published'].includes(video.status)
  return (
    <Drawer open title={video.title} subtitle={`by ${video.mentor?.name}`} onClose={onClose}
      footer={(
        <>
          {error && <ErrorText>{error}</ErrorText>}
          {canReject && !rejecting && <Button variant="danger" className="mr-auto" disabled={busy} onClick={() => setRejecting(true)}>{video.status === 'published' ? 'Take down' : 'Reject'}</Button>}
          {rejecting && <Button variant="danger" className="mr-auto" disabled={busy} onClick={() => decide('reject')}>{busy ? 'Saving...' : 'Confirm rejection'}</Button>}
          {canApprove && <Button disabled={busy} onClick={() => decide('approve')}>{busy ? 'Saving...' : 'Approve and publish'}</Button>}
        </>
      )}>
      <div className="grid gap-5">
        {video.videoUrl && <VideoPlayer video={video} />}
        <dl className="grid gap-2">
          <Detail label="Status"><Badge tone={TONE[video.status]}>{LABEL[video.status] || humanize(video.status)}</Badge></Detail>
          <Detail label="Mentor">{video.mentor?.name} · {video.mentor?.email}</Detail>
          <Detail label="Category">{humanize(video.category)}</Detail>
          <Detail label="Price">{video.price ? formatINR(video.price) : 'Free'}</Detail>
          <Detail label="Length">{video.durationSeconds ? formatDuration(video.durationSeconds) : ''}</Detail>
          <Detail label="Source">{video.sourceType === 'external' ? video.videoUrl : 'Uploaded file'}</Detail>
          <Detail label="Description">{video.description}</Detail>
          <Detail label="Tags">{(video.tags ?? []).join(', ')}</Detail>
          {video.review?.rejectionReason && <Detail label="Rejection reason">{video.review.rejectionReason}</Detail>}
        </dl>
        {rejecting && (
          <Field label="Reason (sent to the mentor)" htmlFor="vr" required>
            <Textarea id="vr" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        )}
      </div>
    </Drawer>
  )
}
