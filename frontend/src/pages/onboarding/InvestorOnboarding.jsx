import { useRef, useState } from 'react'
import OnboardingFrame, { StepHeading, StepNav, SuccessPanel } from '../../components/onboarding/OnboardingFrame.jsx'
import { ErrorText } from '../../components/ui/Field.jsx'
import {
  ALL_SECTIONS, SECTION_COMPONENTS, emptyForm, payloadFromForm, validateSection,
} from '../../components/investor/ProfileForm.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { errorMessage, fieldErrors, put } from '../../api/client.js'

const STEPS = [
  { id: 'basic', title: 'Basic information', description: 'Contact details, kept private until you connect' },
  { id: 'organisation', title: 'Investor details', description: 'Individual or organisation' },
  { id: 'preferences', title: 'Investment preferences', description: 'Sectors, stages and ticket size' },
  { id: 'background', title: 'Background', description: 'Experience and portfolio' },
]
const HINTS = [
  'Your contact details stay private until you connect with a founder.',
  'Tell founders whether you invest on your own or through an organisation.',
  'We use these to recommend startups and to show you to the right founders.',
  'Founders like to know who they would be working with.',
]
const FIELD_STEP = {
  basic: ['fullName', 'phone', 'contactEmail', 'designation', 'linkedin', 'location', 'country'],
  organisation: ['category', 'investorType', 'organisationName', 'organisationWebsite', 'organisationLinkedin', 'yearEstablished', 'headOffice'],
  preferences: ['sectors', 'stages', 'ticketSizes', 'locations', 'customTicket'],
  background: ['bio', 'portfolio', 'professionalBackground'],
}
const stepOf = (field) => ALL_SECTIONS.findIndex((s) => FIELD_STEP[s].includes(field.split('.')[0]))

// Investors must finish their whole profile before they can open the dashboard.
// Verification documents are added afterwards in Settings.
export default function InvestorOnboarding() {
  const { user, updateUser } = useAuth()
  const [step, setStep] = useState(0)
  const [form, setForm] = useState(() => emptyForm(user))
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [done, setDone] = useState(false)
  const topRef = useRef(null)
  const Section = SECTION_COMPONENTS[STEPS[step].id]
  const last = step === STEPS.length - 1

  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setErrors((e) => { const n = { ...e }; Object.keys(patch).forEach((k) => delete n[k]); return n })
  }
  const goTo = (i) => { setStep(i); setErrors({}); topRef.current?.scrollIntoView({ behavior: 'smooth' }) }

  const submit = async () => {
    setSaving(true)
    setSubmitError('')
    try {
      const { data } = await put('/investor-portal/me/profile', payloadFromForm(form))
      updateUser({ name: data.fullName, phone: data.phone })
      setDone(true)
    } catch (err) {
      setSubmitError(errorMessage(err))
      const fe = fieldErrors(err)
      setErrors(fe)
      const first = Object.keys(fe).map(stepOf).filter((i) => i >= 0).sort()[0]
      if (first !== undefined) goTo(first)
    } finally {
      setSaving(false)
    }
  }

  const next = () => {
    const e = validateSection(STEPS[step].id, form)
    setErrors(e)
    if (Object.keys(e).length) return
    if (last) submit()
    else goTo(step + 1)
  }

  return (
    <div ref={topRef}>
      <OnboardingFrame
        role="investor" roleLabel="Investor" title="Set up your investor profile"
        intro="Complete your profile to open your dashboard. Our team verifies new investors before they can connect with founders."
        steps={STEPS} current={done ? STEPS.length : step} onSelect={goTo}
      >
        {done ? (
          <SuccessPanel title="Your profile is submitted" to="/investor" cta="Go to dashboard">
            You can browse and shortlist startups now. Connecting with founders starts once verification is complete.
          </SuccessPanel>
        ) : (
          <>
            <StepHeading title={STEPS[step].title}>{HINTS[step]}</StepHeading>
            <Section form={form} set={set} errors={errors} />
            <StepNav step={step} total={STEPS.length} onBack={() => goTo(step - 1)} onNext={next}
              nextLabel={last ? (saving ? 'Saving...' : 'Submit profile') : undefined} disabled={saving} />
            {submitError && <div className="text-right"><ErrorText>{submitError}</ErrorText></div>}
            {!submitError && Object.keys(errors).length > 0 && <div className="text-right"><ErrorText>Fix the highlighted fields to continue.</ErrorText></div>}
          </>
        )}
      </OnboardingFrame>
    </div>
  )
}
