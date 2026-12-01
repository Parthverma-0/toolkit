import { useEffect, useRef } from 'react'

// Calls `fn` every `ms` while the tab is visible, and once when the tab comes back into view
export default function usePolling(fn, ms = 30000) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    const tick = () => { if (!document.hidden) ref.current() }
    const timer = setInterval(tick, ms)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick) }
  }, [ms])
}
