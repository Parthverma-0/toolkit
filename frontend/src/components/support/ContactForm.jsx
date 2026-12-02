import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { Field, Select, Textarea, TextInput } from '../ui/Field.jsx'
import { errorMessage, fieldErrors, post } from '../../api/client.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { TICKET_CATEGORIES } from '../../constants/support.js'

// Sends a message to the FounderSpace team. Name and email are prefilled for signed-in users.
// `compact` is the narrow variant used inside the chat window.
export default function ContactForm({ compact = false, source = 'support_page', initialMessage = '', onDone }) {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const [form, setForm] = useState({
    name: user?.name || '', email: user?.email || '', category: '', subject: '', message: initialMessage,
  })
  const [errors, setErrors] = useState({})
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    const next = {}
    if (!form.name.trim()) next.name = 'Enter your name'
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = 'Enter a valid email'
    if (!form.category) next.category = 'Choose a topic'
    if (!form.subject.trim()) next.subject = 'Enter a subject'
    if (form.message.trim().length < 5) next.message = 'Tell us a little more'
    setErrors(next)
    if (Object.keys(next).length) return
    setSending(true)
    setError('')
    try {
      await post('/support/tickets', {
        name: form.name.trim(), email: form.email.trim(), category: form.category,
        subject: form.subject.trim(), message: form.message.trim(), source, page: pathname,
      })
      setSent(true)
      onDone?.()
    } catch (err) {
      setErrors(fieldErrors(err))
      setError(errorMessage(err))
    } finally {
      setSending(false)
    }
  }

  if (sent) {
    return (
      <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-6 text-center text-emerald-800">
        <CheckCircle2 className="mx-auto mb-2" size={28} aria-hidden="true" />
        <p className="font-semibold">Message sent</p>
        <p className="mt-1 text-sm">We will reply to {form.email} within one to two working days.</p>
      </div>
    )
  }

  const gap = compact ? 'space-y-3' : 'space-y-5'
  return (
    <form onSubmit={submit} noValidate className={gap}>
      <div className={compact ? 'space-y-3' : 'grid gap-5 sm:grid-cols-2'}>
        <Field label="Your name" htmlFor="sp-name" required error={errors.name}>
          <TextInput id="sp-name" value={form.name} onChange={set('name')} error={errors.name} autoComplete="name" />
        </Field>
        <Field label="Email" htmlFor="sp-email" required error={errors.email}>
          <TextInput id="sp-email" type="email" value={form.email} onChange={set('email')} error={errors.email} autoComplete="email" />
        </Field>
      </div>
      <div className={compact ? 'space-y-3' : 'grid gap-5 sm:grid-cols-2'}>
        <Field label="Topic" htmlFor="sp-cat" required error={errors.category}>
          <Select id="sp-cat" value={form.category} onChange={set('category')} options={TICKET_CATEGORIES} placeholder="Choose a topic" error={errors.category} />
        </Field>
        <Field label="Subject" htmlFor="sp-subject" required error={errors.subject}>
          <TextInput id="sp-subject" value={form.subject} onChange={set('subject')} maxLength={200} error={errors.subject} />
        </Field>
      </div>
      <Field label="How can we help?" htmlFor="sp-msg" required error={errors.message}>
        <Textarea id="sp-msg" rows={compact ? 3 : 6} value={form.message} onChange={set('message')} error={errors.message} maxLength={4000}
          placeholder="Describe what you were trying to do and what happened." />
      </Field>
      {error && !Object.keys(errors).length && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={sending}
        className="w-full rounded-lg bg-brand px-5 py-2.5 text-base font-semibold text-white transition hover:bg-brand-dark disabled:opacity-60 sm:w-auto">
        {sending ? 'Sending...' : 'Send message'}
      </button>
    </form>
  )
}
