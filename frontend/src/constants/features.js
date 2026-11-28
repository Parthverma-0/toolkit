// Feature flags. The incubator side is parked ("stale"): all its code stays, it is just not reachable.
// To bring it back set VITE_INCUBATOR=on in frontend/.env (and INCUBATOR_ENABLED=true in backend/.env).
export const INCUBATOR_ENABLED = import.meta.env.VITE_INCUBATOR === 'on'
