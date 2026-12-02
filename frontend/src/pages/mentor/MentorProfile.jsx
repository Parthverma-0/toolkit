import { useState } from 'react'
import { Badge, Card } from '../../components/dashboard/Card.jsx'
import AvailabilityEditor from '../../components/dashboard/AvailabilityEditor.jsx'
import MultiToggle from '../../components/dashboard/MultiToggle.jsx'
import OfferingsEditor from '../../components/dashboard/OfferingsEditor.jsx'
import { Button, Detail, Drawer, PageHeader, useToast } from '../../components/dashboard/ui.jsx'
import { Field, Textarea, TextInput } from '../../components/ui/Field.jsx'
import Async from '../../components/dashboard/Async.jsx'
import Avatar from '../../components/dashboard/Avatar.jsx'
import { SECTORS, normalizePhone } from '../../constants/startup.js'
import { VIDEO_CATEGORIES, WEEKDAYS } from '../../constants/enums.js'
import { useAuth } from '../../context/AuthContext.jsx'
import useApi from '../../hooks/useApi.js'
import { errorMessage, get, put, toFormData } from '../../api/client.js'
import { humanize } from '../../utils/format.js'

const EXPERTISE = VIDEO_CATEGORIES.filter((c) => c !== 'other').map((c) => ({ id: c, label: humanize(c) }))

const BLANK = { phone: '', designation: '', organization: '', yearsOfExperience: '', bio: '', expertise: [], sectors: [], linkedin: '', website: '', availability: [], offerings: [] }
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : null)
const Link = ({ href }) => (safeUrl(href) ? <a href={safeUrl(href)} target="_blank" rel="noreferrer" className="text-brand hover:underline">{href}</a> : href)

export default function MentorProfile() {
  const state = useApi(() => get('/mentors/me/profile').then((r) => ({ ...BLANK, ...(r.data ?? {}) })))
  return <Async state={state}>{(profile) => <ProfileView profile={profile} setProfile={state.setData} />}</Async>
}

function ProfileView({ profile, setProfile }) {
  const toast = useToast()
  const { user } = useAuth()
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const availability = profile.availability ?? []
  const slots = [...availability].sort((a, b) => WEEKDAYS.indexOf(a.day) - WEEKDAYS.indexOf(b.day))

  // PUT /api/mentors/me/profile replaces only the fields sent
  const persist = async (body, message) => {
    const { data } = await put('/mentors/me/profile', body)
    setProfile({ ...BLANK, ...data })
    toast(message)
  }

  const pickPhoto = (file) => {
    if (!file) return
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return setError('Use a JPG, PNG or WebP photo')
    if (file.size > 5 * 1024 * 1024) return setError('The photo must be under 5 MB')
    setError('')
    setDraft((d) => ({ ...d, photoFile: file, photoPreview: URL.createObjectURL(file) }))
  }

  const save = async () => {
    if (!draft.photoFile && !profile.photo) return setError('A profile photo is required. Founders choose mentors by it.')
    if (!normalizePhone(draft.phone || '')) return setError('Enter a valid 10-digit mobile number')
    if (!draft.designation.trim() || !draft.organization.trim()) return setError('Designation and organisation are required')
    if (!draft.expertise.length) return setError('Pick at least one area of expertise')
    if (!/^https?:\/\/([\w-]+\.)*linkedin\.com\/\S+/i.test((draft.linkedin || '').trim())) return setError('Enter your LinkedIn profile link, e.g. https://linkedin.com/in/your-name')
    setSaving(true)
    try {
      const fields = {
        phone: normalizePhone(draft.phone),
        designation: draft.designation.trim(), organization: draft.organization.trim(),
        yearsOfExperience: draft.yearsOfExperience === '' ? undefined : Number(draft.yearsOfExperience),
        bio: draft.bio.trim(), expertise: draft.expertise, sectors: draft.sectors,
        linkedin: draft.linkedin?.trim() || '', website: draft.website?.trim() || '',
      }
      if (draft.photoFile) {
        const fd = toFormData({ ...fields, photo: draft.photoFile })
        fd.set('website', fields.website) // toFormData skips blanks; an emptied website must still be saved
        await persist(fd, 'Profile updated')
      } else {
        await persist(fields, 'Profile updated')
      }
      setDraft(null)
      setError('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }
  // Saved straight away; OfferingsEditor shows the message if this throws
  const changeOfferings = async (next) => {
    try {
      await persist({ offerings: next.map(({ _id, ...o }) => (_id ? { _id, ...o } : o)) }, 'Session types saved')
    } catch (err) {
      throw new Error(errorMessage(err))
    }
  }
  const changeAvailability = async (next) => {
    try {
      await persist({ availability: next }, 'Availability saved')
    } catch (err) {
      toast(errorMessage(err), 'error')
    }
  }

  return (
    <div>
      <PageHeader title="Profile" subtitle="This is what founders see when they browse mentors."
        action={<Button onClick={() => { setDraft({ ...profile, phone: (profile.phone ?? '').replace(/^\+91/, ''), yearsOfExperience: profile.yearsOfExperience ?? '', bio: profile.bio ?? '', linkedin: profile.linkedin ?? '', website: profile.website ?? '' }); setError('') }}>Edit profile</Button>} />

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <Card>
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-4">
              <Avatar src={profile.photo} name={user?.name} size={88} />
              <div>
              <p className="text-xl font-semibold text-ink">{user?.name}</p>
              <p className="text-sm text-ink-soft">{[profile.designation, profile.organization].filter(Boolean).join(', ')}{profile.yearsOfExperience !== '' && profile.yearsOfExperience != null && ` · ${profile.yearsOfExperience} years`}</p>
              {!profile.phone && <p className="mt-1 text-sm font-medium text-red-600">A mobile number is required. Add it in Edit profile.</p>}
              {!profile.photo && <p className="mt-1 text-sm font-medium text-red-600">A profile photo is required. Add one in Edit profile.</p>}
              </div>
            </div>
            <Badge tone={profile.isVerified ? 'success' : 'warning'}>{profile.isVerified ? 'Verified mentor' : 'Verification pending'}</Badge>
          </div>
          <p className="text-sm text-ink">{profile.bio}</p>
          <div className="mt-5 flex flex-wrap gap-1.5">{(profile.expertise ?? []).map((e) => <Badge key={e} tone="brand">{humanize(e)}</Badge>)}</div>
          <dl className="mt-6 grid gap-2 border-t border-line pt-5">
            <Detail label="Sectors">{(profile.sectors ?? []).map((s) => SECTORS.find((x) => x.id === s)?.label).join(', ')}</Detail>
            <Detail label="LinkedIn"><Link href={profile.linkedin} /></Detail>
            <Detail label="Website"><Link href={profile.website} /></Detail>
          </dl>
        </Card>

        <div className="grid content-start gap-6">
          <Card title="Weekly availability">
            <p className="mb-4 text-sm text-ink-soft">Founders can only request sessions inside these slots.</p>
            <AvailabilityEditor value={availability} onChange={changeAvailability} />
            {slots.length === 0 && <p className="mt-3 text-xs text-amber-700">With no slots, founders cannot find or book you.</p>}
          </Card>
        </div>

        <Card title="Session types and prices" className="lg:col-span-2">
          <p className="mb-4 text-sm text-ink-soft">Each type is a topic you mentor on, for a set time and a set price. Founders book one of these. Paid sessions are paid by the founder after you confirm; the platform keeps a share of the fee.</p>
          <OfferingsEditor value={profile.offerings ?? []} onChange={changeOfferings} />
          {(profile.offerings ?? []).length === 0 && <p className="mt-3 text-xs text-amber-700">With no session types, founders cannot find or book you.</p>}
          {!profile.isVerified && <p className="mt-3 text-xs text-amber-700">Founders can see you only after the FounderSpace team approves your profile. You will get a notification and an email.</p>}
        </Card>
      </div>

      <Drawer open={Boolean(draft)} title="Edit profile" onClose={() => setDraft(null)}
        footer={<><Button variant="ghost" onClick={() => setDraft(null)}>Cancel</Button><Button onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save changes'}</Button></>}>
        {draft && (
          <div className="grid gap-5">
            <Field label="Profile photo" htmlFor="pph" required hint="A clear photo of your face. JPG, PNG or WebP, up to 5 MB.">
              <div className="flex items-center gap-4">
                <Avatar src={draft.photoPreview || profile.photo} name={user?.name} size={80} />
                <input id="pph" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => pickPhoto(e.target.files?.[0])}
                  className="min-w-0 text-sm text-ink file:mr-3 file:rounded-lg file:border file:border-line file:bg-white file:px-3 file:py-2 file:text-sm file:font-semibold file:text-ink hover:file:border-glow" />
              </div>
            </Field>
            <Field label="Full name" htmlFor="pn" hint="From your Google account"><TextInput id="pn" value={user?.name ?? ''} readOnly className="bg-sidebar" /></Field>
            <Field label="Mobile number" htmlFor="pphone" required error={undefined} hint="Only the FounderSpace team sees this.">
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-base text-ink-soft">+91</span>
                    <TextInput id="pphone" type="tel" inputMode="numeric" autoComplete="tel-national" value={draft.phone} placeholder="98765 43210"
                      error={undefined} className="pl-12!" onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
                  </div>
                </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Designation" htmlFor="pd" required><TextInput id="pd" value={draft.designation} onChange={(e) => setDraft({ ...draft, designation: e.target.value })} /></Field>
              <Field label="Organisation" htmlFor="po" required><TextInput id="po" value={draft.organization} onChange={(e) => setDraft({ ...draft, organization: e.target.value })} /></Field>
            </div>
            <Field label="Years of experience" htmlFor="py" required><TextInput id="py" type="number" min={0} value={draft.yearsOfExperience} onChange={(e) => setDraft({ ...draft, yearsOfExperience: e.target.value })} /></Field>
            <Field label="Bio" htmlFor="pb" required hint={`${draft.bio.length} / 2000`}><Textarea id="pb" rows={4} maxLength={2000} value={draft.bio} onChange={(e) => setDraft({ ...draft, bio: e.target.value })} /></Field>
            <Field label="Expertise" required><MultiToggle label="Expertise" options={EXPERTISE} value={draft.expertise} onChange={(expertise) => setDraft({ ...draft, expertise })} /></Field>
            <Field label="Sectors" optional><MultiToggle label="Sectors" options={SECTORS} value={draft.sectors} onChange={(sectors) => setDraft({ ...draft, sectors })} /></Field>
            <Field label="LinkedIn" htmlFor="pl" required><TextInput id="pl" value={draft.linkedin} onChange={(e) => setDraft({ ...draft, linkedin: e.target.value })} /></Field>
            <Field label="Website" htmlFor="pw" optional><TextInput id="pw" value={draft.website} onChange={(e) => setDraft({ ...draft, website: e.target.value })} /></Field>
            {error && <p className="text-xs text-red-600">{error}</p>}
          </div>
        )}
      </Drawer>
    </div>
  )
}
