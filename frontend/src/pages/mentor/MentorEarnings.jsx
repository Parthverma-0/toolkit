import { useState } from 'react'
import { Card, Empty, Stat } from '../../components/dashboard/Card.jsx'
import { Button, PageHeader, useToast } from '../../components/dashboard/ui.jsx'
import Async from '../../components/dashboard/Async.jsx'
import { Field, TextInput } from '../../components/ui/Field.jsx'
import useApi from '../../hooks/useApi.js'
import { errorMessage, fieldErrors, get, put } from '../../api/client.js'
import { formatDate, formatINR } from '../../utils/format.js'

export default function MentorEarnings() {
  const state = useApi(() => get('/earnings').then((r) => r.data))
  return <Async state={state}>{(d) => <EarningsView data={d} reload={state.reload} />}</Async>
}

const money = (n) => formatINR(Math.round((n || 0) * 100) / 100)

function EarningsView({ data, reload }) {
  const { summary, sales, payouts, payoutDetails } = data
  return (
    <div>
      <PageHeader title="Earnings" subtitle="Your video and event ticket sales. Startup Toolkit keeps 20% on videos and 10% on event tickets, and pays you the rest." />
      <div className="mb-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
        <Card><Stat value={summary.sales} label="Sales" /></Card>
        <Card><Stat value={money(summary.earned)} label="Your earnings (80%)" /></Card>
        <Card><Stat value={money(summary.paidOut)} label="Paid to you" /></Card>
        <Card><Stat value={money(summary.balance)} label="Balance to be paid" /></Card>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_380px]">
        <div className="grid gap-6">
          <Card title="Recent sales">
            {sales.length === 0 ? <Empty>No sales yet. Publish videos and share them with startups.</Empty> : (
              <ul className="divide-y divide-line">
                {sales.map((s) => (
                  <li key={s._id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="text-sm font-medium text-ink">{s.title || 'Video'}{s.kind === 'series' && ' (series)'}</p>
                      <p className="text-xs text-ink-soft">{formatDate(s.createdAt)} · sold for {money(s.amount)}, fee {money(s.platformFee)}</p>
                    </div>
                    <p className="text-sm font-semibold text-ink">+{money(s.mentorEarning)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Payouts received">
            {payouts.length === 0 ? <Empty>No payouts yet. Startup Toolkit transfers your balance to the account below.</Empty> : (
              <ul className="divide-y divide-line">
                {payouts.map((p) => (
                  <li key={p._id} className="flex items-center justify-between gap-2 py-3">
                    <div>
                      <p className="text-sm font-medium text-ink">{formatDate(p.paidAt)}</p>
                      <p className="text-xs text-ink-soft">{[p.reference && `Ref ${p.reference}`, p.note].filter(Boolean).join(' · ')}</p>
                    </div>
                    <p className="text-sm font-semibold text-ink">{money(p.amount)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <PayoutDetails initial={payoutDetails} onSaved={reload} />
      </div>
    </div>
  )
}

function PayoutDetails({ initial, onSaved }) {
  const toast = useToast()
  const [v, setV] = useState({ accountHolder: '', upiId: '', bankName: '', accountNumber: '', ifsc: '', ...initial })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const set = (k) => (e) => { setV({ ...v, [k]: e.target.value }); setErrors({ ...errors, [k]: undefined }) }

  const save = async () => {
    setSaving(true)
    try {
      await put('/earnings/payout-details', v)
      toast('Payout details saved')
      onSaved()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast(errorMessage(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title="Where to send your money">
      <div className="grid gap-4">
        <Field label="Account holder name" htmlFor="pd-name" optional error={errors.accountHolder}><TextInput id="pd-name" value={v.accountHolder} onChange={set('accountHolder')} /></Field>
        <Field label="UPI id" htmlFor="pd-upi" optional error={errors.upiId} hint="Easiest way to get paid, e.g. name@okbank"><TextInput id="pd-upi" value={v.upiId} onChange={set('upiId')} /></Field>
        <p className="text-center text-xs text-ink-soft">or bank account</p>
        <Field label="Bank name" htmlFor="pd-bank" optional error={errors.bankName}><TextInput id="pd-bank" value={v.bankName} onChange={set('bankName')} /></Field>
        <Field label="Account number" htmlFor="pd-acc" optional error={errors.accountNumber}><TextInput id="pd-acc" inputMode="numeric" value={v.accountNumber} onChange={set('accountNumber')} /></Field>
        <Field label="IFSC" htmlFor="pd-ifsc" optional error={errors.ifsc}><TextInput id="pd-ifsc" value={v.ifsc} onChange={set('ifsc')} /></Field>
        <div><Button disabled={saving} onClick={save}>{saving ? 'Saving...' : 'Save details'}</Button></div>
      </div>
    </Card>
  )
}
