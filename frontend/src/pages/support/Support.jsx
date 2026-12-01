import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ChevronDown, LifeBuoy, Mail, Search, SquarePlay } from 'lucide-react'
import Wordmark from '../../components/Wordmark.jsx'
import ContactForm from '../../components/support/ContactForm.jsx'
import Async from '../../components/dashboard/Async.jsx'
import { Badge } from '../../components/dashboard/Card.jsx'
import useApi from '../../hooks/useApi.js'
import { get } from '../../api/client.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { HOME } from '../../constants/auth.js'
import { AUDIENCES, FAQS, TICKET_CATEGORIES } from '../../constants/support.js'
import { formatDate } from '../../utils/format.js'


function Faq({ faq, open, onToggle }) {
  return (
    <li className="rounded-xl border border-line bg-white">
      <h3>
        <button type="button" onClick={onToggle} aria-expanded={open}
          className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-[17px] font-semibold text-ink">
          {faq.q}
          <ChevronDown size={20} aria-hidden="true" className={`shrink-0 text-ink-soft transition ${open ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      {open && <p className="px-5 pb-5 text-base leading-relaxed text-ink-soft">{faq.a}</p>}
    </li>
  )
}

function Videos({ audience }) {
  const state = useApi(() => get('/support/videos', audience === 'all' ? undefined : { audience }).then((r) => r.items), [audience])
  return (
    <Async state={state}>
      {(items) => (items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-5 py-8 text-center text-ink-soft">Tutorial videos are coming soon.</p>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((v) => (
            <li key={v._id} className="overflow-hidden rounded-2xl border border-line bg-white">
              <iframe src={v.embedUrl} title={v.title} loading="lazy" className="aspect-video w-full bg-ink"
                allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
              <div className="p-4">
                <h3 className="font-display font-bold text-ink">{v.title}</h3>
                {v.description && <p className="mt-1 text-sm text-ink-soft">{v.description}</p>}
              </div>
            </li>
          ))}
        </ul>
      ))}
    </Async>
  )
}

function MyTickets() {
  const state = useApi(() => get('/support/tickets/mine').then((r) => r.items), [])
  if (!state.data?.length) return null
  return (
    <section className="mt-14">
      <h2 className="mb-4 font-display text-2xl font-extrabold tracking-tight text-ink">Your messages</h2>
      <ul className="divide-y divide-line rounded-xl border border-line bg-white">
        {state.data.map((t) => (
          <li key={t._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <div className="min-w-0">
              <p className="truncate font-medium text-ink">{t.subject || t.message}</p>
              <p className="text-sm text-ink-soft">{formatDate(t.createdAt)}</p>
              {t.replies.map((r, i) => (
                <p key={i} className="mt-2 rounded-lg bg-brand-soft/60 p-3 text-sm whitespace-pre-wrap text-ink"><span className="mb-0.5 block text-xs text-ink-soft">Our reply, {formatDate(r.at)}</span>{r.body}</p>
              ))}
            </div>
            <Badge tone={t.replied ? 'success' : 'neutral'}>{t.replied ? 'Replied' : 'Not replied'}</Badge>
          </li>
        ))}
      </ul>
    </section>
  )
}

// Public help centre: search the help articles, watch tutorials and write to the team.
export default function Support() {
  const { user } = useAuth()
  const [audience, setAudience] = useState(user?.role && user.role !== 'admin' ? user.role : 'all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return FAQS.filter((f) => (audience === 'all' || f.audience === 'all' || f.audience === audience)
      && (!q || `${f.q} ${f.a} ${f.keywords.join(' ')}`.toLowerCase().includes(q)))
  }, [audience, query])

  const grouped = TICKET_CATEGORIES.map((c) => ({ ...c, items: list.filter((f) => f.topic === c.id) })).filter((g) => g.items.length)

  return (
    <div className="min-h-screen bg-page">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Wordmark size="sm" />
          <Link to={user ? HOME[user.role] || '/login' : '/login'} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-brand">
            <ArrowLeft size={16} aria-hidden="true" /> {user ? 'Back to dashboard' : 'Sign in'}
          </Link>
        </div>
      </header>

      <section className="bg-canvas">
        <div className="mx-auto max-w-3xl px-4 py-14 text-center sm:px-6">
          <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-white text-brand shadow-sm"><LifeBuoy size={28} aria-hidden="true" /></span>
          <h1 className="font-display text-4xl font-extrabold tracking-[-0.03em] text-ink sm:text-5xl">How can we help?</h1>
          <p className="mt-3 text-lg text-ink-soft">Search the help centre, watch a tutorial, or write to our team.</p>
          <div className="relative mx-auto mt-8 max-w-xl">
            <Search size={20} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-soft" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search for an answer" aria-label="Search the help centre"
              className="w-full rounded-full border border-[#d5dae3] bg-white py-3.5 pr-5 pl-12 text-base shadow-sm focus:border-brand focus:ring-4 focus:ring-brand/15 focus:outline-none" />
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-2" role="group" aria-label="Show help for">
            {AUDIENCES.map((a) => (
              <button key={a.id} type="button" onClick={() => setAudience(a.id)} aria-pressed={audience === a.id}
                className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${audience === a.id ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink-soft hover:border-glow hover:text-brand'}`}>
                {a.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <section aria-labelledby="faq-h">
          <h2 id="faq-h" className="mb-6 font-display text-2xl font-extrabold tracking-tight text-ink">Frequently asked questions</h2>
          {grouped.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line px-5 py-10 text-center text-ink-soft">
              Nothing matches "{query}". Try fewer words, or <a href="#contact" className="font-semibold text-brand underline">write to us</a>.
            </div>
          ) : grouped.map((g) => (
            <div key={g.id} className="mb-8">
              <h3 className="mb-3 text-sm font-semibold tracking-wider text-ink-soft uppercase">{g.label}</h3>
              <ul className="space-y-3">
                {g.items.map((f) => <Faq key={f.id} faq={f} open={openId === f.id} onToggle={() => setOpenId(openId === f.id ? null : f.id)} />)}
              </ul>
            </div>
          ))}
        </section>

        <section className="mt-14" aria-labelledby="vid-h">
          <h2 id="vid-h" className="mb-6 flex items-center gap-2.5 font-display text-2xl font-extrabold tracking-tight text-ink">
            <SquarePlay size={26} className="text-brand" aria-hidden="true" /> Video tutorials
          </h2>
          <Videos audience={audience} />
        </section>

        <section id="contact" className="mt-14 grid gap-8 lg:grid-cols-[1fr_1.6fr]" aria-labelledby="contact-h">
          <div>
            <h2 id="contact-h" className="font-display text-2xl font-extrabold tracking-tight text-ink">Still need help?</h2>
            <p className="mt-2 text-ink-soft">Send us a message and the Startup Toolkit team will reply by email, usually within one to two working days.</p>
            <p className="mt-5 flex items-center gap-2 text-sm text-ink-soft"><Mail size={16} aria-hidden="true" /> You can also use the chat button at the bottom right of any page.</p>
          </div>
          <div className="rounded-2xl border border-line bg-white p-6">
            <ContactForm />
          </div>
        </section>

        {user && <MyTickets />}
      </main>
    </div>
  )
}
