import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { get, onSessionExpired, post } from '../api/client.js'
import { clearApiCache } from '../hooks/useApi.js'


const AuthContext = createContext(null)

// The help chat keeps its history per account in sessionStorage; forget all of it when a session ends
const clearChatHistory = () => {
  clearApiCache()
  try {
    Object.keys(sessionStorage).filter((k) => k.startsWith('toolkit-help-chat')).forEach((k) => sessionStorage.removeItem(k))
  } catch { /* storage unavailable */ }
}

// Session lives in httpOnly cookies; this keeps the current user in memory.
// status: 'loading' (checking cookies) | 'ready'
export function AuthProvider({ children }) {
  const [session, setSession] = useState({ user: null, needsOnboarding: false })
  const [status, setStatus] = useState('loading')

  const refreshMe = useCallback(async () => {
    try {
      const res = await get('/auth/me')
      const next = { user: res.user, needsOnboarding: res.needsOnboarding }
      setSession(next)
      return next
    } catch {
      setSession({ user: null, needsOnboarding: false })
      return null
    } finally {
      setStatus('ready')
    }
  }, [])

  useEffect(() => { refreshMe() }, [refreshMe])
  useEffect(() => onSessionExpired(() => { clearChatHistory(); setSession({ user: null, needsOnboarding: false }) }), [])

  // credential = Google ID token. intent: 'login' | 'signup'. Throws API errors (with .response.data.code).
  const signIn = useCallback(async ({ credential, intent, role }) => {
    const res = await post('/auth/google', { credential, intent, role })
    if (res.requiresRole) return { requiresRole: true }
    if (res.mfaRequired) return { mfaRequired: true, setup: res.mfaSetup, challenge: res.challenge }
    clearApiCache()
    const next = { user: res.user, needsOnboarding: res.needsOnboarding }
    setSession(next)
    return next
  }, [])

  // Temporary email + password sign-in (payment-gateway review account only; backend must have it switched on)
  const signInWithPassword = useCallback(async ({ email, password }) => {
    const res = await post('/auth/review-login', { email, password })
    clearApiCache()
    const next = { user: res.user, needsOnboarding: res.needsOnboarding }
    setSession(next)
    return next
  }, [])

  // Admin second step. hold = true keeps the session unset until the recovery codes have been saved (applySession).
  const completeMfa = useCallback(async ({ challenge, code, recoveryCode, hold }) => {
    const res = await post('/auth/mfa/verify', { challenge, code, recoveryCode })
    clearApiCache()
    const next = { user: res.user, needsOnboarding: false }
    if (!hold) setSession(next)
    return { session: next, recoveryCodes: res.recoveryCodes }
  }, [])
  const applySession = useCallback((next) => setSession(next), [])

  const signOut = useCallback(async () => {
    try { await post('/auth/logout') } catch { /* cookies are cleared server-side when reachable */ }
    clearChatHistory()
    setSession({ user: null, needsOnboarding: false })
  }, [])

  // Patch the in-memory user after profile changes (e.g. phone verified)
  const updateUser = useCallback((user) => setSession((s) => ({ ...s, user: { ...s.user, ...user } })), [])

  const value = useMemo(() => ({
    ...session, status, signIn, signInWithPassword, completeMfa, applySession, signOut, refreshMe, updateUser,
  }), [session, status, signIn, signOut, refreshMe, updateUser])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)
