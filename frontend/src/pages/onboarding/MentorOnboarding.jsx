import { useEffect, useMemo, useRef, useState } from 'react'
import OnboardingFrame, { ReviewBlock, StepHeading, StepNav, SuccessPanel } from '../../components/onboarding/OnboardingFrame.jsx'
import MultiToggle from '../../components/dashboard/MultiToggle.jsx'
import { Detail } from '../../components/dashboard/ui.jsx'
import { ErrorText, Field, Textarea, TextInput } from '../../components/ui/Field.jsx'
import { SECTORS, normalizePhone } from '../../constants/startup.js'
import { VIDEO_CATEGORIES, WEEKDAYS } from '../../constants/enums.js'
import { useAuth } from '../../context/AuthContext.jsx'
import Avatar from '../../components/dashboard/Avatar.jsx'
import { errorMessage, fieldErrors, put, toFormData } from '../../api/client.js'
import { humanize } from '../../utils/format.js'
import AvailabilityEditor from '../../components/dashboard/AvailabilityEditor.jsx'

const STEPS = [
  { title: 'Professional details', description: 'Your role and background' },
  { title: 'Expertise & availability', description: 'What you help with, and when' },
  { title: 'Review', description: 'Check everything and submit' },
]
const EXPERTISE = VIDEO_CATEGORIES.filter((c) => c !== 'other').map((c) => ({ id: c, label: humanize(c) }))
const EMPTY = { photo: null, name: '', phone: '', designation: '', organization: '', yearsOfExperience: '', bio: '', linkedin: '', website: '', expertise: [], sectors: [], availability: [] }

function validate(step, f) {
  const e = {}
  if (step === 0) {
    if (!f.photo) e.photo = 'Add a profile photo. Founders choose mentors by it.'
    if (!f.name.trim()) e.name = 'Enter your name'
    if (!f.phone.trim()) e.phone = 'Enter your mobile number'
    else if (!normalizePhone(f.phone)) e.phone = 'Enter a valid 10-digit mobile number'
    if (!f.designation.trim()) e.designation = 'Enter your designation'
    if (!f.organization.trim()) e.organization = 'Enter your organisation'
    if (f.yearsOfExperience === '' || +f.yearsOfExperience < 0) e.yearsOfExperience = 'Enter years of experience'
    if (f.bio.trim().length < 40) e.bio = 'Write at least 40 characters so founders know how you can help'
    if (!f.linkedin.trim()) e.linkedin = 'Enter your LinkedIn profile link'
    else if (!/^https?:\/\/([\w-]+\.)*linkedin\.com\/\S+/i.test(f.linkedin.trim())) e.linkedin = 'Enter a LinkedIn link, e.g. https://linkedin.com/in/your-name'
  }
  if (step === 1) {
    if (!f.expertise.length) e.expertise = 'Pick at least one area'
    if (!f.availability.length) e.availability = 'Add at least one weekly slot'
  }
  return e
}

export default function MentorOnboarding() {
  const { user } = useAuth()
  const [step, setStep] = useState(0)
  const [form, setForm] = useState(() => ({ ...EMPTY, name: user?.name ?? '' }))
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [errors, setErrors] = useState({})
  const [done, setDone] = useState(false)
  const topRef = useRef(null)

  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setErrors((e) => { const n = { ...e }; Object.keys(patch).forEach((k) => delete n[k]); return n })
  }
  const photoPreview = useMemo(() => (form.photo ? URL.createObjectURL(form.photo) : ''), [form.photo])
  useEffect(() => () => { if (photoPreview) URL.revokeObjectURL(photoPreview) }, [photoPreview])
  const pickPhoto = (file) => {
    if (!file) return
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return setErrors((e) => ({ ...e, photo: 'Use a JPG, PNG or WebP photo' }))
    if (file.size > 5 * 1024 * 1024) return setErrors((e) => ({ ...e, photo: 'The photo must be under 5 MB' }))
    set({ photo: file })
  }
  const goTo = (i) => { setStep(i); setErrors({}); topRef.current?.scrollIntoView({ behavior: 'smooth' }) }
  // PUT /api/mentors/me/profile (name comes from the Google account)
  const submit = async () => {
    setSubmitting(true)
    setSubmitError('')
    try {
      await put('/mentors/me/profile', toFormData({
        photo: form.photo,
        phone: normalizePhone(form.phone),
        designation: form.designation.trim(),
        organization: form.organization.trim(),
        yearsOfExperience: Number(form.yearsOfExperience),
        bio: form.bio.trim(),
        linkedin: form.linkedin.trim(),
        website: form.website.trim() || undefined,
        expertise: form.expertise,
        sectors: form.sectors,
        availability: form.availability,
      }))
      setDone(true)
    } catch (err) {
      setSubmitError(errorMessage(err))
      const fe = fieldErrors(err)
      if (Object.keys(fe).length) setErrors(fe)
    } finally {
      setSubmitting(false)
    }
  }

  const next = () => {
    if (step === STEPS.length - 1) return submit()
    const e = validate(step, form)
    setErrors(e)
    if (!Object.keys(e).length) goTo(step + 1)
  }

  return (
    <div ref={topRef}>
      <OnboardingFrame role="mentor"
        title="Set up your mentor profile" roleLabel="Mentor"
        intro="Founders browse this profile to request 1:1 sessions. You can edit it any time."
        steps={STEPS} current={done ? STEPS.length : step} onSelect={goTo}
      >
        {done ? (
          <SuccessPanel title="Your mentor profile is live" to="/mentor" cta="Go to dashboard">
            Founders can now request sessions with you. You will get an email for every new session request.
          </SuccessPanel>
        ) : (
          <>
            <StepHeading title={STEPS[step].title}>
                {step === 0 && 'This is the first thing founders read about you.'}
                {step === 1 && 'Founders filter mentors by these areas and only see your open slots.'}
                {step === 2 && 'Make sure everything is correct before submitting.'}
            </StepHeading>

            {step === 0 && (
              <div className="grid gap-6">
                <Field label="Profile photo" htmlFor="mphoto" required error={errors.photo} hint="A clear photo of your face. JPG, PNG or WebP, up to 5 MB.">
                  <div className="flex items-center gap-4">
                    <Avatar src={photoPreview} name={form.name} size={88} />
                    <input id="mphoto" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => pickPhoto(e.target.files?.[0])}
                      className="min-w-0 text-sm text-ink file:mr-3 file:rounded-lg file:border file:border-line file:bg-white file:px-3 file:py-2 file:text-sm file:font-semibold file:text-ink hover:file:border-glow" />
                  </div>
                </Field>
                <div className="grid gap-6 sm:grid-cols-2">
                  <Field label="Full name" htmlFor="mname" required hint="From your Google account">
                    <TextInput id="mname" value={form.name} readOnly className="bg-sidebar" />
                  </Field>
                  <Field label="Mobile number" htmlFor="mphone" required error={errors.phone} hint="Only the FounderSpace team sees this.">
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-base text-ink-soft">+91</span>
                    <TextInput id="mphone" type="tel" inputMode="numeric" autoComplete="tel-national" value={form.phone} placeholder="98765 43210"
                      error={errors.phone} className="pl-12!" onChange={(e) => set({ phone: e.target.value })} />
                  </div>
                </Field>
                  <Field label="Designation" htmlFor="mdes" required error={errors.designation}>
                    <TextInput id="mdes" value={form.designation} error={errors.designation} placeholder="Partner" onChange={(e) => set({ designation: e.target.value })} />
                  </Field>
                  <Field label="Organisation" htmlFor="morg" required error={errors.organization}>
                    <TextInput id="morg" value={form.organization} error={errors.organization} onChange={(e) => set({ organization: e.target.value })} />
                  </Field>
                  <Field label="Years of experience" htmlFor="myrs" required error={errors.yearsOfExperience}>
                    <TextInput id="myrs" type="number" min={0} value={form.yearsOfExperience} error={errors.yearsOfExperience} onChange={(e) => set({ yearsOfExperience: e.target.value })} />
                  </Field>
                </div>
                <Field label="Bio" htmlFor="mbio" required error={errors.bio} hint={`${form.bio.length} / 2000`}>
                  <Textarea id="mbio" rows={4} maxLength={2000} value={form.bio} error={errors.bio} onChange={(e) => set({ bio: e.target.value })}
                    placeholder="What have you built or backed, and what do founders usually come to you for?" />
                </Field>
                <div className="grid gap-6 sm:grid-cols-2">
                  <Field label="LinkedIn" htmlFor="mli" required error={errors.linkedin}>
                    <TextInput id="mli" type="url" value={form.linkedin} error={errors.linkedin} placeholder="https://linkedin.com/in/your-name" onChange={(e) => set({ linkedin: e.target.value })} />
                  </Field>
                  <Field label="Website" htmlFor="mweb" optional>
                    <TextInput id="mweb" value={form.website} onChange={(e) => set({ website: e.target.value })} />
                  </Field>
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="grid gap-7">
                <Field label="Areas of expertise" required error={errors.expertise}>
                  <MultiToggle label="Expertise" options={EXPERTISE} value={form.expertise} onChange={(expertise) => set({ expertise })} />
                </Field>
                <Field label="Sectors you know best" optional>
                  <MultiToggle label="Sectors" options={SECTORS} value={form.sectors} onChange={(sectors) => set({ sectors })} />
                </Field>
                <Field label="Weekly availability" required error={errors.availability}>
                  <AvailabilityEditor value={form.availability} onChange={(availability) => set({ availability })} />
                </Field>
              </div>
            )}

            {step === 2 && (
              <div className="grid gap-5">
                <ReviewBlock title="Professional details" onEdit={() => goTo(0)}>
                  <Detail label="Photo">{photoPreview && <Avatar src={photoPreview} name={form.name} size={56} />}</Detail>
                  <Detail label="Name">{form.name}</Detail>
                  <Detail label="Mobile">{normalizePhone(form.phone)}</Detail>
                  <Detail label="Role">{form.designation}, {form.organization}</Detail>
                  <Detail label="Experience">{form.yearsOfExperience} years</Detail>
                  <Detail label="Bio">{form.bio}</Detail>
                  <Detail label="LinkedIn">{form.linkedin}</Detail>
                </ReviewBlock>
                <ReviewBlock title="Expertise & availability" onEdit={() => goTo(1)}>
                  <Detail label="Expertise">{form.expertise.map(humanize).join(', ')}</Detail>
                  <Detail label="Sectors">{form.sectors.map((s) => SECTORS.find((x) => x.id === s)?.label).join(', ')}</Detail>
                  <Detail label="Availability">
                    {[...form.availability].sort((a, b) => WEEKDAYS.indexOf(a.day) - WEEKDAYS.indexOf(b.day))
                      .map((a) => `${humanize(a.day)} ${a.from}-${a.to}`).join(' · ')}
                  </Detail>
                </ReviewBlock>
              </div>
            )}

            <StepNav step={step} total={STEPS.length} onBack={() => goTo(step - 1)} onNext={next}
              nextLabel={step === STEPS.length - 1 ? (submitting ? 'Publishing...' : 'Publish profile') : undefined}
              disabled={step === STEPS.length - 1 && submitting} />
            {submitError && <div className="text-right"><ErrorText>{submitError}</ErrorText></div>}
            {!submitError && Object.keys(errors).length > 0 && <div className="text-right"><ErrorText>Fix the highlighted fields to continue.</ErrorText></div>}
          </>
        )}
      </OnboardingFrame>
    </div>
  )
}
