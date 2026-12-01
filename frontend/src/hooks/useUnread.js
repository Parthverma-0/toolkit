import { useEffect, useState } from 'react'
import { get } from '../api/client.js'

// Number of unread in-app notifications, refreshed every 30 seconds while the tab is visible
export default function useUnread(enabled = true) {
  const [unread, setUnread] = useState(0)
  useEffect(() => {
    if (!enabled) return undefined
    let alive = true
    const load = () => {
      if (document.hidden) return
      get('/network/notifications', { limit: 1 }).then((r) => { if (alive) setUnread(r.unread || 0) }).catch(() => {})
    }
    load()
    const timer = setInterval(load, 30000)
    document.addEventListener('visibilitychange', load)
    return () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', load) }
  }, [enabled])
  return unread
}
