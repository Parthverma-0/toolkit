import { useState } from 'react'
import { Badge, Card, Empty } from '../../components/dashboard/Card.jsx'
import { Button, Drawer, PageHeader, useToast } from '../../components/dashboard/ui.jsx'
import Async from '../../components/dashboard/Async.jsx'
import MultiToggle from '../../components/dashboard/MultiToggle.jsx'
import { ErrorText, Field, Select, TextInput } from '../../components/ui/Field.jsx'
import useApi from '../../hooks/useApi.js'
import { del, errorMessage, get, patch, post } from '../../api/client.js'
import { formatDate, formatINR } from '../../utils/format.js'

const SERVICES = [
  { id: 'tool_report', label: 'Tool reports' }, { id: 'video', label: 'Videos' }, { id: 'series', label: 'Video series' },
  { id: 'event', label: 'Event tickets' }, { id: 'session', label: 'Mentoring sessions' },
]
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '')
const BLANK = { code: '', description: '', discountType: 'percent', value: '', maxDiscount: '', appliesTo: [], minAmount: '', maxUses: '', perUserLimit: 1, validFrom: '', validUntil: '', active: true }

const describe = (c) => (c.discountType === 'percent' ? `${c.value}% off${c.maxDiscount ? ` (up to ${formatINR(c.maxDiscount)})` : ''}` : `${formatINR(c.value)} off`)
const state = (c) => {
  const now = new Date()
  if (!c.active) return ['Off', 'neutral']
  if (c.validUntil && new Date(c.validUntil) < now) return ['Expired', 'danger']
  if (c.validFrom && new Date(c.validFrom) > now) return ['Scheduled', 'warning']
  if (c.maxUses && c.uses >= c.maxUses) return ['Used up', 'neutral']
  return ['Active', 'success']
}

// Discount coupons for what FounderSpace sells. Buyers type the code before paying; mentors are still paid on the full price.
export default function AdminCoupons() {
  const list = useApi(() => get('/admin/coupons').then((r) => r.data), [], { cache: false })
  const [editing, setEditing] = useState(null) // null | 'new' | coupon
  const done = () => { setEditing(null); list.reload() }

  return (
    <div>
      <PageHeader title="Coupons" subtitle="Create discount codes for tool reports, videos, event tickets and mentoring sessions."
        action={<Button onClick={() => setEditing('new')}>Create coupon</Button>} />
      <Async state={list}>
        {(coupons) => (
          <Card>
            {coupons.length === 0 ? <Empty>No coupons yet. Create the first one.</Empty> : (
              <ul className="divide-y divide-line">
                {coupons.map((c) => {
                  const [label, tone] = state(c)
                  return (
                    <li key={c._id}>
                      <button type="button" onClick={() => setEditing(c)} className="flex w-full flex-wrap items-center justify-between gap-3 py-3.5 text-left hover:bg-brand-soft/60">
                        <div className="min-w-0">
                          <p className="font-mono font-semibold tracking-wide text-ink">{c.code}</p>
                          <p className="text-sm text-ink-soft">
                            {describe(c)} · {c.appliesTo?.length ? c.appliesTo.map((p) => SERVICES.find((s) => s.id === p)?.label).join(', ') : 'Everything'}
                            {c.validUntil ? ` · until ${formatDate(c.validUntil)}` : ''}
                          </p>
                          <p className="text-xs text-ink-soft">Used {c.uses}{c.maxUses ? ` of ${c.maxUses}` : ''} times · {formatINR(c.discountGiven)} given away</p>
                        </div>
                        <Badge tone={tone}>{label}</Badge>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        )}
      </Async>
      {editing && <CouponDrawer coupon={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onDone={done} />}
    </div>
  )
}

function CouponDrawer({ coupon, onClose, onDone }) {
  const toast = useToast()
  const [f, setF] = useState(coupon ? { ...BLANK, ...coupon, description: coupon.description || '', maxDiscount: coupon.maxDiscount ?? '', minAmount: coupon.minAmount || '', maxUses: coupon.maxUses ?? '', validFrom: day(coupon.validFrom), validUntil: day(coupon.validUntil) } : BLANK)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const set = (p) => setF((x) => ({ ...x, ...p }))

  const save = async () => {
    if (busy) return
    if (!coupon && !/^[A-Za-z0-9_-]{3,30}$/.test(f.code.trim())) return setError('The code must be 3-30 letters, numbers, - or _')
    if (!(Number(f.value) >= 1)) return setError('Enter the discount amount')
    if (f.discountType === 'percent' && Number(f.value) > 100) return setError('A percentage cannot be more than 100')
    if (f.validFrom && f.validUntil && f.validUntil <= f.validFrom) return setError('The end date must be after the start date')
    const num = (v) => (v === '' ? undefined : Number(v))
    const body = {
      description: f.description.trim() || undefined, discountType: f.discountType, value: Number(f.value),
      maxDiscount: f.discountType === 'percent' ? num(f.maxDiscount) : undefined, appliesTo: f.appliesTo, minAmount: num(f.minAmount) ?? 0,
      maxUses: num(f.maxUses), perUserLimit: num(f.perUserLimit) || 1, validFrom: f.validFrom || undefined, validUntil: f.validUntil || undefined, active: f.active,
    }
    setBusy(true)
    setError('')
    try {
      if (coupon) await patch(`/admin/coupons/${coupon._id}`, { ...body, maxUses: f.maxUses === '' ? null : body.maxUses })
      else await post('/admin/coupons', { ...body, code: f.code.trim() })
      toast(coupon ? 'Coupon updated' : 'Coupon created')
      onDone()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  const remove = async () => {
    if (busy) return
    setBusy(true)
    try {
      const res = await del(`/admin/coupons/${coupon._id}`)
      toast(res.deactivated ? 'Coupon was used before, so it is switched off instead' : 'Coupon deleted')
      onDone()
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
      setConfirmDelete(false)
    }
  }

  return (
    <Drawer open title={coupon ? `Coupon ${coupon.code}` : 'Create coupon'} onClose={onClose}
      footer={(
        <>
          {error && <ErrorText>{error}</ErrorText>}
          {coupon && !confirmDelete && <Button variant="danger" className="mr-auto" disabled={busy} onClick={() => setConfirmDelete(true)}>Delete</Button>}
          {coupon && confirmDelete && <Button variant="danger" className="mr-auto" disabled={busy} onClick={remove}>Confirm delete</Button>}
          <Button variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={save}>{busy ? 'Saving...' : coupon ? 'Save changes' : 'Create coupon'}</Button>
        </>
      )}>
      <div className="grid gap-5">
        <Field label="Code" htmlFor="cc" required hint={coupon ? 'The code cannot be changed' : 'What buyers type, for example LAUNCH50. Not case sensitive.'}>
          <TextInput id="cc" maxLength={30} value={f.code} readOnly={Boolean(coupon)} className={coupon ? 'bg-sidebar' : ''} onChange={(e) => set({ code: e.target.value.toUpperCase() })} />
        </Field>
        <Field label="Note for yourself" htmlFor="cd" optional><TextInput id="cd" maxLength={200} value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Discount type" htmlFor="cdt"><Select id="cdt" options={[{ id: 'percent', label: 'Percentage' }, { id: 'flat', label: 'Fixed amount (Rs)' }]} value={f.discountType} onChange={(e) => set({ discountType: e.target.value })} /></Field>
          <Field label={f.discountType === 'percent' ? 'Percent off' : 'Rupees off'} htmlFor="cv" required><TextInput id="cv" type="number" min="1" value={f.value} onChange={(e) => set({ value: e.target.value })} /></Field>
        </div>
        {f.discountType === 'percent' && (
          <Field label="Largest discount (Rs)" htmlFor="cmd" optional hint="Caps what one purchase can save"><TextInput id="cmd" type="number" min="1" value={f.maxDiscount} onChange={(e) => set({ maxDiscount: e.target.value })} /></Field>
        )}
        <Field label="Works on" hint="Leave all off to allow it on everything.">
          <MultiToggle label="Works on" options={SERVICES} value={f.appliesTo} onChange={(appliesTo) => set({ appliesTo })} />
        </Field>
        <Field label="Smallest purchase (Rs)" htmlFor="cma" optional><TextInput id="cma" type="number" min="0" value={f.minAmount} onChange={(e) => set({ minAmount: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Total uses allowed" htmlFor="cmu" optional hint="Empty = unlimited"><TextInput id="cmu" type="number" min="1" value={f.maxUses} onChange={(e) => set({ maxUses: e.target.value })} /></Field>
          <Field label="Uses per person" htmlFor="cpu"><TextInput id="cpu" type="number" min="1" value={f.perUserLimit} onChange={(e) => set({ perUserLimit: e.target.value })} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Valid from" htmlFor="cvf" optional><TextInput id="cvf" type="date" value={f.validFrom} onChange={(e) => set({ validFrom: e.target.value })} /></Field>
          <Field label="Valid until" htmlFor="cvu" optional><TextInput id="cvu" type="date" value={f.validUntil} onChange={(e) => set({ validUntil: e.target.value })} /></Field>
        </div>
        <label className="flex items-center gap-2.5 text-sm text-ink">
          <input type="checkbox" checked={f.active} onChange={(e) => set({ active: e.target.checked })} className="size-4 accent-brand" /> Coupon is on
        </label>
        <p className="text-xs text-ink-soft">A buyer always pays at least Rs 1. Mentors are paid on the full price, so FounderSpace carries the discount.</p>
      </div>
    </Drawer>
  )
}
