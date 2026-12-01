import { Loader2 } from 'lucide-react'

// Shown while a page's code downloads; the dashboard shell around it stays on screen
export default function PageLoading() {
  return (
    <div role="status" aria-live="polite" className="grid min-h-[40vh] place-items-center">
      <Loader2 size={24} className="animate-spin text-brand" aria-hidden="true" />
      <span className="sr-only">Loading</span>
    </div>
  )
}
