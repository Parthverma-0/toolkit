import { createContext, useCallback, useContext, useMemo } from 'react'
import { LoadError, Loading } from '../dashboard/Async.jsx'
import useApi from '../../hooks/useApi.js'
import { get } from '../../api/client.js'

// Everything the pickers and permission checks across the incubator area need, loaded once:
// startups, schemes, team members, spaces, mentors, custom fields and the signed-in member's access.
export const CRM_BASE = '/incubators/me/crm'
// eslint-disable-next-line react-refresh/only-export-components
export const CrmContext = createContext(null)

// null outside the incubator area
// eslint-disable-next-line react-refresh/only-export-components
export const useCrm = () => useContext(CrmContext)

const RANK = { none: 0, read: 1, write: 2 }

export function CrmProvider({ children }) {
  const state = useApi(() => get(`${CRM_BASE}/lookups`).then((r) => r.data))
  const lookups = state.data
  const level = useCallback((module) => (module ? (lookups?.permissions?.[module] ?? 'write') : 'write'), [lookups])
  const value = useMemo(() => ({
    lookups: lookups ?? { startups: [], schemes: [], members: [], spaces: [], mentors: [], customFields: [], permissions: {} },
    reload: state.reload,
    level,
    can: (module, need = 'write') => RANK[level(module)] >= RANK[need],
    isHead: lookups?.role === 'head',
  }), [lookups, state.reload, level])

  if (state.error && state.data === undefined) return <div className="p-8"><LoadError message={state.error} onRetry={state.reload} /></div>
  if (state.data === undefined) return <Loading />
  return <CrmContext.Provider value={value}>{children}</CrmContext.Provider>
}
