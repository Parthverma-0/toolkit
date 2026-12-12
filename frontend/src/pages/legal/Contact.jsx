import { Mail, MapPin, Phone, Clock } from 'lucide-react'
import LegalPage from './LegalPage.jsx'
import { BUSINESS as B } from '../../constants/business.js'

const ROWS = [
  { icon: Mail, label: 'Email', value: B.email, href: `mailto:${B.email}` },
  { icon: Phone, label: 'Phone', value: B.phone, href: `tel:${B.phone.replace(/\s/g, '')}` },
  { icon: MapPin, label: 'Registered address', value: `${B.legalName}, ${B.address}` },
  { icon: Clock, label: 'Support hours', value: B.hours },
]

export default function Contact() {
  return (
    <LegalPage title="Contact Us" intro={`Questions about ${B.brand}, a payment or your account? Reach us any of these ways. We reply within 2 working days.`}>
      <ul className="mt-8 space-y-4">
        {ROWS.map(({ icon: Icon, label, value, href }) => (
          <li key={label} className="flex items-start gap-4 rounded-xl border border-line p-5">
            <Icon size={22} aria-hidden="true" className="mt-0.5 shrink-0 text-brand" />
            <div>
              <p className="text-sm font-semibold text-ink-soft">{label}</p>
              {href ? <a href={href} className="text-lg font-semibold text-ink hover:text-brand">{value}</a> : <p className="text-lg font-semibold text-ink">{value}</p>}
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-base text-ink-soft">Signed-in users can also raise a ticket from the Support page.</p>
    </LegalPage>
  )
}
