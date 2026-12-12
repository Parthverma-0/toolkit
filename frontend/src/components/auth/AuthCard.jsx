import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Wordmark from '../Wordmark.jsx'
import { LegalFooter } from '../../pages/legal/LegalPage.jsx'
import AdminMfa from './AdminMfa.jsx'
import RoleSelector from './RoleSelector.jsx'
import GoogleButton from './GoogleButton.jsx'
import { DEFAULT_ROLE, ROLES, isRole } from '../../constants/roles.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { landingFor } from '../../constants/auth.js'
import { errorMessage, get } from '../../api/client.js'

const COPY = {
  login: {
    title: 'Welcome back',
    subtitle: 'Choose how you sign in to FounderSpace.',
    cta: 'Sign in with Google',
    switchText: "Don't have an account?",
    switchLink: 'Create one',
    switchTo: '/signup',
  },
  signup: {
    title: 'Create your account',
    subtitle: 'Pick your role to get started. One email can only hold one role.',
    cta: 'Sign up with Google',
    switchText: 'Already have an account?',
    switchLink: 'Sign in',
    switchTo: '/login',
  },
}

// Shared card for /login and /signup. The chosen role lives in ?role= so it
// survives switching between the two pages.
export default function AuthCard({ mode }) {
  const copy = COPY[mode]
  const [params, setParams] = useSearchParams()
  // /login?as=admin: platform admins have no role card, they just sign in with Google
  const adminMode = mode === 'login' && params.get('as') === 'admin'
  const role = isRole(params.get('role')) ? params.get('role') : DEFAULT_ROLE
  const selected = ROLES.find((r) => r.id === role)
  const hint = adminMode ? null : mode === 'signup' ? selected.signupHint : selected.loginHint

  const [loading, setLoading] = useState(false)
  const [mfa, setMfa] = useState(null) // admin second step: { challenge, setup }
  const [notice, setNotice] = useState(null) // { text, switchTo? }

  const setRole = (id) => {
    setNotice(null)
    setParams({ role: id }, { replace: true })
  }

  const navigate = useNavigate()
  const { signIn, signInWithPassword } = useAuth()

  // Temporary email/password form for the payment-gateway reviewer; only shown when the backend has it switched on
  const [reviewOn, setReviewOn] = useState(false)
  const [creds, setCreds] = useState({ email: '', password: '' })
  useEffect(() => {
    if (mode !== 'login') return
    get('/auth/options').then((o) => setReviewOn(Boolean(o.reviewLogin))).catch(() => {})
  }, [mode])

  const handlePassword = async (e) => {
    e.preventDefault()
    setLoading(true)
    setNotice(null)
    try {
      const session = await signInWithPassword(creds)
      navigate(landingFor(session), { replace: true })
    } catch (err) {
      setNotice({ text: errorMessage(err) })
    } finally {
      setLoading(false)
    }
  }

  // Google ID token -> POST /api/auth/google with intent. Backend error codes become friendly notices.
  const handleCredential = async (credential) => {
    setLoading(true)
    setNotice(null)
    try {
      const session = await signIn({ credential, intent: mode, role: adminMode ? undefined : role })
      if (session.mfaRequired) return setMfa(session)
      navigate(landingFor(session), { replace: true })
    } catch (err) {
      const code = err?.response?.data?.code
      const text = errorMessage(err)
      if (code === 'ACCOUNT_NOT_FOUND') setNotice({ text, switchTo: '/signup', switchLabel: 'Create an account' })
      else if (code === 'ACCOUNT_EXISTS') setNotice({ text, switchTo: '/login', switchLabel: 'Sign in' })
      else setNotice({ text })
    } finally {
      setLoading(false)
    }
  }

  if (mfa) {
    return (
      <div className="rounded-2xl border border-line bg-white p-6 shadow-[0_12px_32px_-24px_rgba(30,64,175,0.35)] sm:p-8">
        <AdminMfa challenge={mfa.challenge} setup={mfa.setup} onDone={(session) => navigate(landingFor(session), { replace: true })} onCancel={() => setMfa(null)} />
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-line bg-white p-6 shadow-[0_12px_32px_-24px_rgba(30,64,175,0.35)] sm:p-8">
      <div className="mb-6">
        <p className="mb-6 text-center lg:hidden"><Wordmark size="md" /></p>
        <span aria-hidden="true" className="mb-4 block h-1 w-12 rounded-full bg-brand" />
        <h1 className="font-display text-3xl leading-tight font-extrabold tracking-tight text-ink">{adminMode ? 'Admin sign in' : copy.title}</h1>
        <p className="mt-1.5 text-sm text-ink-soft">{adminMode ? 'For FounderSpace platform administrators.' : copy.subtitle}</p>
      </div>

      {!adminMode && (
        <>
          <p className="mb-2.5 text-xs font-semibold tracking-wider text-brand uppercase">
            {mode === 'login' ? 'Sign in as' : 'I am a'}
          </p>
          <RoleSelector value={role} onChange={setRole} />
        </>
      )}

      {hint && (
        <p className="mt-3 rounded-lg border-l-2 border-brand bg-brand-soft/80 px-3 py-2 text-xs leading-relaxed text-ink-soft">
          {hint}
        </p>
      )}

      <div className="mt-6">
        <GoogleButton loading={loading} onCredential={handleCredential} onError={(text) => setNotice({ text })}>
          {copy.cta}
        </GoogleButton>
      </div>

      {reviewOn && mode === 'login' && !adminMode && (
        <form onSubmit={handlePassword} className="mt-5 space-y-2.5 border-t border-line pt-5">
          <p className="text-xs font-semibold tracking-wider text-brand uppercase">Reviewer sign in</p>
          <input type="email" required autoComplete="username" placeholder="Email" value={creds.email}
            onChange={(e) => setCreds({ ...creds, email: e.target.value })}
            className="w-full rounded-lg border border-line px-3 py-2.5 text-sm outline-none focus:border-brand" />
          <input type="password" required autoComplete="current-password" placeholder="Password" value={creds.password}
            onChange={(e) => setCreds({ ...creds, password: e.target.value })}
            className="w-full rounded-lg border border-line px-3 py-2.5 text-sm outline-none focus:border-brand" />
          <button type="submit" disabled={loading}
            className="w-full rounded-lg bg-brand px-3 py-2.5 text-sm font-bold text-white hover:bg-brand-dark disabled:opacity-60">
            {loading ? 'Signing in…' : 'Sign in with email'}
          </button>
        </form>
      )}

      {notice && (
        <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-center text-xs text-red-700">
          {notice.text}
          {notice.switchTo && (
            <>
              {' '}
              <Link to={`${notice.switchTo}?role=${role}`} className="font-semibold underline underline-offset-2">
                {notice.switchLabel}
              </Link>
            </>
          )}
        </p>
      )}

      {mode === 'signup' && (
        <p className="mt-4 text-center text-[11px] leading-relaxed text-ink-soft">
          By continuing you agree to FounderSpace&apos;s <Link to="/terms" className="underline">Terms &amp; Conditions</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>.
        </p>
      )}

      {mode === 'login' && (
        <p className="mt-4 text-center text-xs text-ink-soft">
          {adminMode
            ? <Link to="/login" className="font-semibold text-brand hover:underline">Back to role sign in</Link>
            : <Link to="/login?as=admin" className="font-semibold text-brand hover:underline">Platform admin? Sign in here</Link>}
        </p>
      )}

      <div className="mt-6 border-t border-line pt-5 text-center text-sm text-ink-soft">
        {copy.switchText}{' '}
        <Link
          to={`${copy.switchTo}?role=${role}`}
          className="font-semibold text-brand underline-offset-4 hover:text-brand-dark hover:underline"
        >
          {copy.switchLink}
        </Link>
      </div>
      <LegalFooter className="mt-5" />
    </div>
  )
}
