import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { LifeBuoy, MessageCircle, Send, UserRound, X } from 'lucide-react'
import ContactForm from './ContactForm.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { STARTERS, faqById, matchFaqs } from '../../constants/support.js'

// One history per signed-in account (and one for signed-out visitors), never shared between users
const storeKey = (user) => `toolkit-help-chat:${user?.id ?? 'guest'}`
const readStore = (key) => {
  try { return JSON.parse(sessionStorage.getItem(key)) || null } catch { return null }
}
const writeStore = (key, value) => {
  try { sessionStorage.setItem(key, JSON.stringify(value)) } catch { /* storage unavailable: chat still works */ }
}

const GREETING = 'Hi, I am the Startup Toolkit help assistant. Ask me anything about using Startup Toolkit, or pick a question below.'

// Floating help chat (bottom right of every page). Answers come from the help articles, so it is instant
// and free; anything it cannot answer can be sent to the team from inside the chat.
export default function ChatWidget() {
  const { user } = useAuth()
  if (user?.role === 'admin') return null // admins use the admin panel, not the help chat
  return <ChatPanel key={user?.id ?? 'guest'} user={user} />
}

function ChatPanel({ user }) {
  const key = storeKey(user)
  const audience = user?.role && user.role !== 'admin' ? user.role : 'all'
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState(() => readStore(key)?.messages || [{ from: 'bot', text: GREETING }])
  const [showForm, setShowForm] = useState(false)
  const [draft, setDraft] = useState('')
  const [lastQuestion, setLastQuestion] = useState('')
  const endRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => { writeStore(key, { messages: messages.slice(-40) }) }, [key, messages])
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [messages, showForm, open])
  useEffect(() => { if (open) inputRef.current?.focus() }, [open])
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const push = (...items) => setMessages((m) => [...m, ...items])

  const answerFaq = (faq) => push({ from: 'bot', text: faq.a, title: faq.q })

  const ask = (text) => {
    const question = text.trim()
    if (!question) return
    setLastQuestion(question)
    setShowForm(false)
    const found = matchFaqs(question, audience)
    if (!found.length) {
      push({ from: 'user', text: question }, {
        from: 'bot',
        text: 'I could not find an answer to that. You can rephrase it, browse the help centre, or send it to our team.',
        actions: true,
      })
    } else {
      push({ from: 'user', text: question }, { from: 'bot', text: found[0].a, title: found[0].q, more: found.slice(1).map((f) => f.id), actions: true })
    }
  }

  const pickStarter = (id) => {
    const faq = faqById(id)
    if (!faq) return
    if (id === 'contact') {
      push({ from: 'user', text: 'Talk to a person' })
      setShowForm(true)
      return
    }
    setLastQuestion(faq.q)
    setShowForm(false)
    push({ from: 'user', text: faq.q })
    answerFaq(faq)
  }

  const reset = () => {
    setMessages([{ from: 'bot', text: GREETING }])
    setShowForm(false)
    setLastQuestion('')
  }

  const submit = (e) => {
    e.preventDefault()
    ask(draft)
    setDraft('')
  }

  const starters = (STARTERS[audience] || STARTERS.all).map(faqById).filter(Boolean)

  return (
    <div className="fixed right-4 bottom-4 z-50 print:hidden sm:right-6 sm:bottom-6">
      {open && (
        <section
          role="dialog"
          aria-label="Help chat"
          className="fixed inset-x-3 bottom-[84px] flex max-h-[calc(100dvh-110px)] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_24px_60px_-20px_rgba(11,18,32,0.45)] sm:inset-x-auto sm:right-6 sm:bottom-[92px] sm:h-[560px] sm:w-[380px]"
        >
          <header className="flex items-center gap-3 bg-brand px-4 py-3.5 text-white">
            <span className="grid size-9 place-items-center rounded-full bg-white/15"><LifeBuoy size={20} aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <p className="font-display font-bold leading-tight">Startup Toolkit Help</p>
              <p className="text-xs text-white/80">Instant answers, or reach our team</p>
            </div>
            <button type="button" onClick={reset} className="rounded-md px-2 py-1 text-xs text-white/85 hover:bg-white/15">New chat</button>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close help chat" className="grid size-8 place-items-center rounded-md hover:bg-white/15">
              <X size={20} aria-hidden="true" />
            </button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto bg-canvas/40 px-4 py-4" role="log" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={m.from === 'user' ? 'flex justify-end' : 'flex'}>
                <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed ${m.from === 'user'
                  ? 'rounded-br-md bg-brand text-white'
                  : 'rounded-bl-md border border-line bg-white text-ink'}`}>
                  {m.title && <p className="mb-1 font-semibold">{m.title}</p>}
                  <p>{m.text}</p>
                  {m.more?.length > 0 && (
                    <div className="mt-2.5 border-t border-line pt-2">
                      <p className="mb-1 text-xs text-ink-soft">Related</p>
                      {m.more.map((id) => (
                        <button key={id} type="button" onClick={() => { push({ from: 'user', text: faqById(id).q }); answerFaq(faqById(id)) }}
                          className="block w-full py-0.5 text-left text-sm text-brand hover:underline">{faqById(id).q}</button>
                      ))}
                    </div>
                  )}
                  {m.actions && i === messages.length - 1 && !showForm && (
                    <div className="mt-2.5 flex flex-wrap gap-2 border-t border-line pt-2.5">
                      <button type="button" onClick={() => setShowForm(true)} className="inline-flex items-center gap-1.5 rounded-full border border-brand px-3 py-1 text-sm font-medium text-brand hover:bg-brand-soft">
                        <UserRound size={14} aria-hidden="true" /> Talk to a person
                      </button>
                      <Link to="/support" onClick={() => setOpen(false)} className="rounded-full border border-line px-3 py-1 text-sm text-ink-soft hover:border-glow hover:text-brand">Help centre</Link>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {messages.length === 1 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {starters.map((f) => (
                  <button key={f.id} type="button" onClick={() => pickStarter(f.id)}
                    className="rounded-full border border-brand/40 bg-white px-3 py-1.5 text-left text-sm text-brand transition hover:bg-brand-soft">
                    {f.id === 'contact' ? 'Talk to a person' : f.q}
                  </button>
                ))}
              </div>
            )}

            {showForm && (
              <div className="rounded-2xl border border-line bg-white p-3.5">
                <p className="mb-3 text-sm font-semibold text-ink">Send this to our team</p>
                <ContactForm compact source="chat" initialMessage={lastQuestion} onDone={() => push({ from: 'bot', text: 'Done, your message is with our team. We will reply by email.' })} />
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={submit} className="flex items-center gap-2 border-t border-line bg-white p-3">
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Type your question"
              aria-label="Type your question"
              maxLength={300}
              className="min-w-0 flex-1 rounded-full border border-[#d5dae3] px-4 py-2.5 text-[15px] focus:border-brand focus:ring-4 focus:ring-brand/15 focus:outline-none"
            />
            <button type="submit" disabled={!draft.trim()} aria-label="Send" className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-white transition hover:bg-brand-dark disabled:opacity-40">
              <Send size={18} aria-hidden="true" />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? 'Close help chat' : 'Open help chat'}
        aria-expanded={open}
        className="grid size-14 place-items-center rounded-full bg-brand text-white shadow-[0_14px_30px_-10px_rgba(37,99,235,0.85)] transition hover:scale-105 hover:bg-brand-dark focus-visible:ring-4 focus-visible:ring-brand/30 focus-visible:outline-none"
      >
        {open ? <X size={26} aria-hidden="true" /> : <MessageCircle size={26} aria-hidden="true" />}
      </button>
    </div>
  )
}
