import { useState } from 'react'
import { Download } from 'lucide-react'
import { Button, useToast } from '../dashboard/ui.jsx'
import { download, errorMessage } from '../../api/client.js'

// Downloads a CSV from /api/admin/activity/export/<kind> with the filters the page is showing.
// `path` can be given instead of `kind` for a one-off such as a single user's detail.
export default function ExportButton({ kind, path, params, label = 'Download CSV', size = 'sm' }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = async () => {
    if (busy) return
    setBusy(true)
    try {
      await download(path ?? `/admin/activity/export/${kind}`, `${kind ?? 'export'}.csv`, params)
      toast('Download started')
    } catch (err) {
      toast(errorMessage(err), 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button size={size} variant="secondary" disabled={busy} onClick={run}>
      <span className="inline-flex items-center gap-2"><Download size={16} aria-hidden="true" /> {busy ? 'Preparing...' : label}</span>
    </Button>
  )
}
