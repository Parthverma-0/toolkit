import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Badge, Card, Empty } from '../../components/dashboard/Card.jsx'
import { Button, Chips, PageHeader, SearchInput, useToast } from '../../components/dashboard/ui.jsx'
import Async from '../../components/dashboard/Async.jsx'
import Avatar from '../../components/dashboard/Avatar.jsx'
import { durationLabel, priceLabel } from '../../components/dashboard/OfferingsEditor.jsx'
import useApi from '../../hooks/useApi.js'
import useDebounced from '../../hooks/useDebounced.js'
import { errorMessage, get, patch } from '../../api/client.js'
import ExportButton from '../../components/admin/ExportButton.jsx'
import { formatDate, humanize } from '../../utils/format.js'

const FILTERS = [{ id: 'false', label: 'Waiting for approval' }, { id: 'true', label: 'Approved' }, { id: '', label: 'All' }]
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : null)

// Mentors must be approved before founders can see or book them
export default function AdminMentors() {
  const toast = useToast()
  const [verified, setVerified] = useState('false')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const search = useDebounced(q)
  const state = useApi(() => get('/admin/mentors', { verified: verified || undefined, q: search || undefined, page, limit: 20 }), [verified, search, page])

  const [working, setWorking] = useState(null) // id being updated: its button is disabled so it can't be clicked twice
  const decide = async (m, isVerified) => {
    if (working) return
    setWorking(m._id)
    try {
      await patch(`/admin/mentors/${m._id}/verify`, { isVerified })
      toast(isVerified ? `${m.user?.name} approved and notified` : 'Approval removed')
      state.reload()
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setWorking(null)
    }
  }

  return (
    <div>
      <PageHeader title="Mentors" subtitle="Approve mentor profiles. Founders only see approved mentors who have session types and availability." />
      <div className="mb-3"><ExportButton kind="mentors" params={{ verified: verified || undefined, q: q || undefined }} label="Download mentors (CSV)" /></div>
      <div className="mb-5 grid gap-3 lg:grid-cols-[1fr_auto] lg:items-center">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1) }} placeholder="Search by name or email" />
        <Chips options={FILTERS} value={verified} onChange={(v) => { setVerified(v); setPage(1) }} />
      </div>
      <Async state={state}>
        {({ data, pagination }) => (
          <Card>
            {data.length === 0 ? <Empty>No mentors here.</Empty> : (
              <ul className="divide-y divide-line">
                {data.map((m) => (
                  <li key={m._id} className="flex flex-wrap items-start justify-between gap-4 py-4">
                    <div className="flex min-w-0 gap-4">
                    <Avatar src={m.photo} name={m.user?.name} size={64} />
                    <div className="min-w-0">
                      <p className="text-base font-semibold text-ink">{m.user?.name} <Badge tone={m.isVerified ? 'success' : 'warning'}>{m.isVerified ? 'Approved' : 'Pending'}</Badge>
                        {m.user?.status === 'suspended' && <Badge tone="danger">Suspended</Badge>}</p>
                      <p className="text-sm text-ink-soft">{m.user?.email} · {[m.designation, m.organization].filter(Boolean).join(', ') || 'No designation'}{m.yearsOfExperience != null && ` · ${m.yearsOfExperience} yrs`} · joined {formatDate(m.createdAt)}</p>
                      {safeUrl(m.linkedin) && (
                        <a href={safeUrl(m.linkedin)} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
                          LinkedIn <ExternalLink size={14} aria-hidden="true" />
                        </a>
                      )}
                      <p className="mt-1 text-sm text-ink-soft">Expertise: {(m.expertise ?? []).map(humanize).join(', ') || 'none'}</p>
                      <p className="text-sm text-ink-soft">
                        Session types: {(m.offerings ?? []).length ? m.offerings.map((o) => `${o.topic} (${durationLabel(o.durationMinutes)}, ${priceLabel(o.price)})`).join('; ') : 'none yet'}
                      </p>
                      <p className="text-sm text-ink-soft">Availability: {(m.availability ?? []).length ? `${m.availability.length} weekly slots` : 'none yet'}</p>
                    </div>
                    </div>
                    {m.isVerified
                      ? <Button size="sm" variant="secondary" disabled={working === m._id} onClick={() => { if (window.confirm(`Remove approval for ${m.user?.name}? They will be hidden from founders.`)) decide(m, false) }}>Remove approval</Button>
                      : <Button size="sm" disabled={working === m._id} onClick={() => decide(m, true)}>{working === m._id ? 'Approving...' : 'Approve'}</Button>}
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
    </div>
  )
}
