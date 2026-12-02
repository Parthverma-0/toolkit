import { useState } from 'react'
import { Tag, X } from 'lucide-react'
import { errorMessage, post } from '../../api/client.js'
import { formatINR } from '../../utils/format.js'

// "Have a coupon?" box shown next to a pay button. It checks the code with the server and tells the buyer what they
// save; the real discount is applied again on the server when the order is created.
// `purpose` = tool_report | video | series | event | session, `amount` = the list price when it is known.
// `value` is the applied code ('' for none) and `onChange(code)` stores it in the parent, which sends it as couponCode.
export default function CouponBox({ purpose, amount, value, onChange, disabled = false }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [applied, setApplied] = useState(null)

  const apply = async () => {
    if (!text.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const { data } = await post('/payments/coupons/validate', { code: text.trim(), purpose, amount: amount || undefined })
      setApplied(data)
      onChange(data.code)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  const remove = () => { setApplied(null); setText(''); setError(''); onChange('') }

  if (value && applied) {
    const saving = applied.discount != null
      ? `You save ${formatINR(applied.discount)}${applied.final != null ? `, pay ${formatINR(applied.final)}` : ''}`
      : applied.discountType === 'percent' ? `${applied.value}% off at checkout` : `${formatINR(applied.value)} off at checkout`
    return (
      <p className="inline-flex flex-wrap items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
        <Tag size={16} aria-hidden="true" />
        <span><strong>{applied.code}</strong> applied. {saving}.</span>
        <button type="button" onClick={remove} disabled={disabled} aria-label="Remove coupon" className="rounded p-0.5 hover:bg-emerald-100"><X size={16} /></button>
      </p>
    )
  }

  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"><Tag size={15} aria-hidden="true" /> Have a coupon?</button>
  }

  return (
    <div>
      <div className="flex max-w-sm gap-2">
        <input
          value={text} onChange={(e) => { setText(e.target.value.toUpperCase()); setError('') }} placeholder="Coupon code" aria-label="Coupon code" maxLength={30}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply() } }}
          className="min-w-0 flex-1 rounded-lg border border-[#d5dae3] bg-white px-3 py-2 text-sm tracking-wide text-ink outline-none focus:border-brand"
        />
        <button type="button" onClick={apply} disabled={busy || !text.trim()}
          className="rounded-lg border-[1.5px] border-brand bg-white px-4 py-2 text-sm font-bold text-brand transition hover:bg-brand-soft disabled:opacity-60">
          {busy ? 'Checking...' : 'Apply'}
        </button>
      </div>
      {error && <p role="alert" className="mt-1.5 text-sm text-red-600">{error}</p>}
    </div>
  )
}
