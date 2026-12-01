import { ExternalLink } from 'lucide-react'

// Only real web links are clickable; anything else (for example "javascript:...") is shown as plain text
export const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : null)

// "LinkedIn ↗" link used for mentors and investors alike
export default function LinkedInLink({ href, label = 'LinkedIn', className = '' }) {
  const url = safeUrl(href)
  if (!href) return null
  if (!url) return <span className="text-sm text-ink-soft">{href}</span>
  return (
    <a href={url} target="_blank" rel="noreferrer noopener" className={`inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline ${className}`}>
      {label} <ExternalLink size={14} aria-hidden="true" />
    </a>
  )
}
