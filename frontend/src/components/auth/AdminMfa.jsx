import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Check, Copy, ShieldCheck } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { post, errorMessage } from '../../api/client.js'
import { ErrorText, Field, TextInput } from '../ui/Field.jsx'

const BTN = 'inline-flex h-11 w-full items-center justify-center rounded-lg bg-brand px-5 text-base font-bold text-white transition hover:bg-brand-dark disabled:opacity-60'
const LINK = 'font-semibold text-brand hover:underline'

// Second step of the admin sign-in: authenticator app code (or, first time, setting the app up).
// props: challenge (from POST /auth/google), setup (true when the admin has not enrolled yet), onDone(session), onCancel()
export default function AdminMfa({ challenge, setup, onDone, onCancel }) {
  const { completeMfa, applySession } = useAuth()
  const [qr, setQr] = useState('')
  const [secret, setSecret] = useState('')
  const [code, setCode] = useState('')
  const [useRecovery, setUseRecovery] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [codes, setCodes] = useState(null) // recovery codes, shown once after setup
  const [pending, setPending] = useState(null)
  const [saved, setSaved] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!setup) return undefined
    let live = true
    post('/auth/mfa/setup', { challenge })
      .then(async (res) => {
        const dataUrl = await QRCode.toDataURL(res.data.otpauthUri, { margin: 1, width: 200 })
        if (live) { setSecret(res.data.secret); setQr(dataUrl) }
      })
      .catch((err) => live && setError(errorMessage(err)))
    return () => { live = false }
  }, [challenge, setup])

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await completeMfa({ challenge, code: useRecovery ? undefined : code, recoveryCode: useRecovery ? code : undefined, hold: setup })
      if (setup) { setCodes(res.recoveryCodes); setPending(res.session) } else onDone(res.session)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (codes) {
    return (
      <div>
        <h2 className="font-display text-2xl font-extrabold text-ink">Save your recovery codes</h2>
        <p className="mt-1.5 text-sm text-ink-soft">If you lose your phone, each of these codes signs you in once. They are shown only now. Store them somewhere safe, like a password manager.</p>
        <ul className="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-line bg-sidebar p-4 font-mono text-sm text-ink">
          {codes.map((c) => <li key={c}>{c}</li>)}
        </ul>
        <button
          type="button"
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
          onClick={() => { navigator.clipboard?.writeText(codes.join('\n')); setCopied(true) }}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copied' : 'Copy all'}
        </button>
        <label className="mt-4 flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" className="mt-1" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> I have saved these codes
        </label>
        <button type="button" className={`${BTN} mt-4`} disabled={!saved} onClick={() => { applySession(pending); onDone(pending) }}>Continue to admin</button>
      </div>
    )
  }

  return (
    <form onSubmit={submit}>
      <span aria-hidden="true" className="mb-4 block h-1 w-12 rounded-full bg-brand" />
      <h2 className="flex items-center gap-2 font-display text-2xl font-extrabold text-ink"><ShieldCheck size={26} className="text-brand" /> {setup ? 'Set up two-step verification' : 'Two-step verification'}</h2>
      {setup ? (
        <div className="mt-3 grid gap-4 text-sm text-ink-soft">
          <p>1. Open an authenticator app (Google Authenticator, Microsoft Authenticator, Authy) and scan this code.</p>
          <div className="flex justify-center rounded-lg border border-line p-3">
            {qr ? <img src={qr} alt="QR code to add Startup Toolkit Admin to your authenticator app" width={200} height={200} /> : <span className="py-16 text-sm">Preparing...</span>}
          </div>
          {secret && <p>Cannot scan? Enter this key instead: <span className="font-mono break-all text-ink">{secret.match(/.{1,4}/g).join(' ')}</span></p>}
          <p>2. Type the 6-digit code the app shows.</p>
        </div>
      ) : (
        <p className="mt-1.5 text-sm text-ink-soft">{useRecovery ? 'Enter one of your recovery codes.' : 'Enter the 6-digit code from your authenticator app.'}</p>
      )}
      <div className="mt-4">
        <Field label={useRecovery ? 'Recovery code' : 'Code'} htmlFor="mfa-code">
          <TextInput
            id="mfa-code" value={code} autoFocus autoComplete="one-time-code" inputMode={useRecovery ? 'text' : 'numeric'}
            maxLength={useRecovery ? 12 : 7} placeholder={useRecovery ? 'xxxxx-xxxxx' : '123456'}
            onChange={(e) => setCode(e.target.value)} error={error}
          />
        </Field>
        <ErrorText>{error}</ErrorText>
      </div>
      <button type="submit" className={`${BTN} mt-5`} disabled={busy || (setup && !qr) || code.trim().length < 6}>{busy ? 'Checking...' : setup ? 'Turn on and sign in' : 'Verify'}</button>
      <div className="mt-4 flex items-center justify-between text-sm">
        {!setup ? <button type="button" className={LINK} onClick={() => { setUseRecovery(!useRecovery); setCode(''); setError('') }}>{useRecovery ? 'Use authenticator app' : 'Use a recovery code'}</button> : <span />}
        <button type="button" className="text-ink-soft hover:underline" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
