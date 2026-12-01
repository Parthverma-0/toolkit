import { useState } from 'react'
import { Card, Empty, Stat } from '../../components/dashboard/Card.jsx'
import { Button, Drawer, PageHeader, useToast } from '../../components/dashboard/ui.jsx'
import Async from '../../components/dashboard/Async.jsx'
import { ErrorText, Field, TextInput } from '../../components/ui/Field.jsx'
import useApi from '../../hooks/useApi.js'
import { errorMessage, get, post } from '../../api/client.js'
import { formatDate, formatINR } from '../../utils/format.js'

const money = (n) => formatINR(Math.round((n || 0) * 100) / 100)

// What came in (tool reports, video sales), what Startup Toolkit kept, and what is owed to mentors.
// Mentors are paid by bank / UPI outside the app; recording the transfer here clears their balance.
export default function AdminPayments() {
  const state = useApi(() => get('/admin/payments/overview').then((r) => r.data))
  const payouts = useApi(() => get('/admin/payments/payouts').then((r) => r.data))
  return (
    <Async state={state}>
      {(d) => <Overview data={d} payouts={payouts.data ?? []} reload={() => { state.reload(); payouts.reload() }} />}
    </Async>
  )
}

function Overview({ data, payouts, reload }) {
  const toast = useToast()
  const { totals, mentors, refundsDue = [] } = data
  const [paying, setPaying] = useState(null)
  const [form, setForm] = useState({ amount: '', reference: '', note: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const open = (m) => { setPaying(m); setError(''); setForm({ amount: String(m.balance), reference: '', note: '' }) }

  const save = async () => {
    const amount = Number(form.amount)
    if (!(amount >= 1)) return setError('Enter the amount you transferred')
    setSaving(true)
    setError('')
    try {
      await post('/admin/payments/payouts', {
        mentor: paying.mentor, amount, reference: form.reference.trim() || undefined, note: form.note.trim() || undefined,
      })
      setPaying(null)
      toast('Payout recorded')
      reload()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const refunded = async (id) => {
    try {
      await post(`/admin/payments/sessions/${id}/refunded`, {})
      toast('Marked as refunded')
      reload()
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }

  const details = (p = {}) => [p.accountHolder, p.upiId && `UPI ${p.upiId}`, p.bankName, p.accountNumber && `A/c ${p.accountNumber}`, p.ifsc].filter(Boolean)

  return (
    <div>
      <PageHeader title="Payments" subtitle="Tool report payments, video, event and mentoring sales, platform fees and mentor payouts." />
      <div className="mb-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
        <Card><Stat value={money(totals.toolRevenue)} label={`Tool reports (${totals.toolReports})`} /></Card>
        <Card><Stat value={money(totals.videoSales)} label="Video sales" /></Card>
        <Card><Stat value={money(totals.platformFee)} label="Platform fee kept (video)" /></Card>
        <Card><Stat value={money(totals.owedToMentors)} label="Owed to mentors" /></Card>
      </div>

      {refundsDue.length > 0 && (
        <Card title="Refunds due" className="mb-6">
          <p className="mb-3 text-sm text-ink-soft">Paid mentoring sessions that were cancelled. Refund the startup in the Razorpay dashboard, then mark it here; the mentor's earning is reversed.</p>
          <ul className="divide-y divide-line">
            {refundsDue.map((r) => (
              <li key={r._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">{r.topic} · {money(r.price)}</p>
                  <p className="text-xs text-ink-soft">{r.startup?.name} with {r.mentor?.name} · {formatDate(r.scheduledAt)}{r.payment?.razorpayPaymentId ? ` · ${r.payment.razorpayPaymentId}` : ''}</p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => refunded(r._id)}>Mark refunded</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Mentor balances">
        {mentors.length === 0 ? <Empty>No video has been sold yet.</Empty> : (
          <ul className="divide-y divide-line">
            {mentors.map((m) => (
              <li key={m.mentor} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">{m.name || m.email}</p>
                  <p className="text-xs text-ink-soft">{m.sales} sales · earned {money(m.earned)} · paid {money(m.paidOut)}</p>
                  <p className="mt-0.5 text-xs text-ink-soft">{details(m.payoutDetails).join(' · ') || 'No payout details added yet'}</p>
                </div>
                <div className="flex items-center gap-3">
                  <p className="text-base font-bold text-ink">{money(m.balance)}</p>
                  <Button size="sm" variant="secondary" disabled={m.balance < 1} onClick={() => open(m)}>Record payout</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Payout history" className="mt-6">
        {payouts.length === 0 ? <Empty>No payouts recorded yet.</Empty> : (
          <ul className="divide-y divide-line">
            {payouts.map((p) => (
              <li key={p._id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium text-ink">{p.mentor?.name || p.mentor?.email}</p>
                  <p className="text-xs text-ink-soft">{[formatDate(p.paidAt), p.reference && `Ref ${p.reference}`, p.note].filter(Boolean).join(' · ')}</p>
                </div>
                <p className="text-sm font-semibold text-ink">{money(p.amount)}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Drawer open={Boolean(paying)} title="Record payout" onClose={() => !saving && setPaying(null)}
        footer={(
          <>
            {error && <ErrorText>{error}</ErrorText>}
            <Button variant="ghost" className="mr-auto" disabled={saving} onClick={() => setPaying(null)}>Cancel</Button>
            <Button disabled={saving} onClick={save}>{saving ? 'Saving...' : 'Save payout'}</Button>
          </>
        )}>
        {paying && (
          <div className="grid gap-5">
            <p className="text-sm text-ink-soft">
              Transfer the money to {paying.name || paying.email} first ({details(paying.payoutDetails).join(' · ') || 'no details on file'}), then record it here. Balance: {money(paying.balance)}.
            </p>
            <Field label="Amount transferred (Rs)" htmlFor="pa" required><TextInput id="pa" type="number" min={1} max={paying.balance} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
            <Field label="Bank reference / UTR" htmlFor="pr" optional><TextInput id="pr" maxLength={100} value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></Field>
            <Field label="Note" htmlFor="pn" optional><TextInput id="pn" maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
          </div>
        )}
      </Drawer>
    </div>
  )
}
