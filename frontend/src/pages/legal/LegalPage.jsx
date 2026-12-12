import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import Wordmark from '../../components/Wordmark.jsx'
import { BUSINESS } from '../../constants/business.js'

export const LEGAL_LINKS = [
  { to: '/terms', label: 'Terms & Conditions' },
  { to: '/privacy', label: 'Privacy Policy' },
  { to: '/refund-policy', label: 'Refund & Cancellation' },
  { to: '/contact', label: 'Contact Us' },
]

export function LegalFooter({ className = '' }) {
  return (
    <nav aria-label="Legal" className={`flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-ink-soft ${className}`}>
      {LEGAL_LINKS.map((l) => (
        <Link key={l.to} to={l.to} className="hover:text-brand hover:underline">{l.label}</Link>
      ))}
    </nav>
  )
}

// Public document page: title, a list of numbered sections, footer links.
export default function LegalPage({ title, intro, sections, children }) {
  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-line px-6 py-4">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <Link to="/login"><Wordmark size="md" /></Link>
          <Link to="/login" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
            <ArrowLeft size={16} aria-hidden="true" /> Back to sign in
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-10">
        <span aria-hidden="true" className="mb-4 block h-1 w-12 rounded-full bg-brand" />
        <h1 className="font-display text-4xl font-extrabold tracking-tight text-ink">{title}</h1>
        <p className="mt-2 text-sm text-ink-soft">Last updated: {BUSINESS.updated}</p>
        {intro && <p className="mt-6 text-base leading-relaxed text-ink-soft">{intro}</p>}
        {sections?.map((s, i) => (
          <section key={s.h} className="mt-8">
            <h2 className="text-xl font-bold text-ink">{i + 1}. {s.h}</h2>
            {s.p.map((t) => <p key={t} className="mt-2 text-base leading-relaxed text-ink-soft">{t}</p>)}
            {s.list && (
              <ul className="mt-2 list-disc space-y-1 pl-6 text-base leading-relaxed text-ink-soft">
                {s.list.map((t) => <li key={t}>{t}</li>)}
              </ul>
            )}
          </section>
        ))}
        {children}
      </main>
      <footer className="border-t border-line px-6 py-6"><LegalFooter /></footer>
    </div>
  )
}
