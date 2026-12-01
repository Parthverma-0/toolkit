import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage } from '../api/client.js'

// Stale-while-revalidate cache shared by every page. Opening a page you have seen before shows its last data at
// once and refreshes it quietly in the background; the first visit shows the loader as before.
const MAX_ENTRIES = 300
const cache = new Map() // key -> data
const inflight = new Map() // key -> promise (two components asking for the same thing share one request)

// Called when the signed-in user changes, so nobody ever sees another account's data
export const clearApiCache = () => {
  cache.clear()
  inflight.clear()
}

const remember = (key, data) => {
  if (!key) return
  cache.delete(key) // re-insert so the oldest entry is the least recently used
  cache.set(key, data)
  if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value)
}

// A key per call site and parameters: the loader's source plus the deps it depends on.
// Pass options.key to share or pin one explicitly, or options.cache = false for data that must always be fresh.
const keyFor = (load, deps, options) => {
  if (options.cache === false) return null
  if (options.key) return options.key
  try { return `${load.toString()}|${JSON.stringify(deps)}` } catch { return null }
}

// Loads data on mount (and when `deps` change).
// `load` returns a promise of the value to store, e.g. () => get('/startups/me').then((r) => r.data)
// Returns { data, setData, loading, error, reload }. `loading` is true during background refreshes too;
// pages show a spinner only while `data` is still undefined.
export default function useApi(load, deps = [], options = {}) {
  const key = keyFor(load, deps, options)
  const [data, setDataState] = useState(() => (key ? cache.get(key) : undefined))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const loadRef = useRef(load)
  loadRef.current = load
  const keyRef = useRef(key)
  keyRef.current = key
  const seq = useRef(0)

  const setData = useCallback((value) => {
    setDataState((prev) => {
      const next = typeof value === 'function' ? value(prev) : value
      remember(keyRef.current, next)
      return next
    })
  }, [])

  const run = useCallback(async (force) => {
    const id = ++seq.current
    const runKey = keyRef.current
    setLoading(true)
    setError('')
    try {
      let promise = !force && runKey ? inflight.get(runKey) : undefined
      if (!promise) {
        promise = Promise.resolve(loadRef.current())
        if (runKey) {
          inflight.set(runKey, promise)
          const clear = () => { if (inflight.get(runKey) === promise) inflight.delete(runKey) }
          promise.then(clear, clear)
        }
      }
      const value = await promise
      remember(runKey, value)
      if (id === seq.current) setDataState(value)
    } catch (err) {
      if (id === seq.current) setError(errorMessage(err))
    } finally {
      if (id === seq.current) setLoading(false)
    }
  }, [])

  // Explicit reloads (after a save, polling) always hit the server
  const reload = useCallback(() => run(true), [run])

  useEffect(() => {
    // Parameters changed: show what we already know for them, otherwise keep the previous data while loading
    if (key && cache.has(key)) setDataState(cache.get(key))
    run(false)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { data, setData, loading, error, reload }
}
