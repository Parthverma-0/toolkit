// Help content shared by the support page and the help chat.
// `audience` = who the answer is for ('all' shows to everyone). `keywords` help the chat match free-typed questions.

export const AUDIENCES = [
  { id: 'all', label: 'Everyone' },
  { id: 'startup', label: 'Startups' },
  { id: 'incubator', label: 'Incubators' },
  { id: 'mentor', label: 'Mentors' },
  { id: 'investor', label: 'Investors' },
]

export const TICKET_CATEGORIES = [
  { id: 'account', label: 'Account & sign in' },
  { id: 'profile', label: 'Profile & onboarding' },
  { id: 'tools', label: 'Tools & reports' },
  { id: 'incubation', label: 'Incubation & programmes' },
  { id: 'funding', label: 'Funding, grants & investors' },
  { id: 'technical', label: 'Something is broken' },
  { id: 'other', label: 'Something else' },
]

export const FAQS = [
  // ---- everyone ----
  {
    id: 'signin', audience: 'all', topic: 'account',
    q: 'How do I sign in or create an account?',
    a: 'FounderSpace uses Google sign-in. Choose "Continue with Google" on the login page. When you sign up for the first time you pick your role (startup, incubator, mentor or investor); this cannot be changed later, so choose the one that matches how you will use FounderSpace.',
    keywords: ['login', 'log in', 'sign in', 'signup', 'sign up', 'register', 'google', 'account', 'create'],
  },
  {
    id: 'password', audience: 'all', topic: 'account',
    q: 'Can I sign in with an email and password?',
    a: 'Not at the moment. Sign-in is through your Google account only, so there is no password to forget. If you cannot get into your Google account, recover it with Google first.',
    keywords: ['password', 'forgot', 'reset', 'email', 'otp', 'phone'],
  },
  {
    id: 'role', audience: 'all', topic: 'account',
    q: 'I chose the wrong role when signing up. What now?',
    a: 'A role is fixed once the account is created. Write to us from the "Contact us" form below with the email you signed up with and the role you need, and the team will help.',
    keywords: ['wrong role', 'change role', 'switch role', 'role', 'different role'],
  },
  {
    id: 'logout', audience: 'all', topic: 'account',
    q: 'I keep getting logged out or see "Session expired".',
    a: 'Your session refreshes automatically, but it can end if cookies are blocked or you sign in on another device. Allow cookies for this site, sign in again, and avoid private windows that clear data. If it keeps happening, send us the details below.',
    keywords: ['logged out', 'session', 'expired', 'cookie', 'keeps logging', 'sign out'],
  },
  {
    id: 'notloading', audience: 'all', topic: 'technical',
    q: 'A page is not loading or shows an error.',
    a: 'Refresh the page first. If the message says it cannot reach the server, check your internet connection and try again in a minute. If a specific action fails each time, use the "Contact us" form and tell us the page, what you clicked and the message you saw.',
    keywords: ['error', 'not loading', 'broken', 'bug', 'crash', 'blank', 'stuck', 'failed', 'issue', 'problem'],
  },
  {
    id: 'upload', audience: 'all', topic: 'technical',
    q: 'Which files can I upload?',
    a: 'Documents and receipts are accepted as PDF or images (JPG, PNG). If you have a Word or Excel file, export it to PDF first. Videos can be uploaded as a file or added as a YouTube or Vimeo link.',
    keywords: ['upload', 'file', 'pdf', 'word', 'excel', 'docx', 'xlsx', 'attachment', 'image', 'size'],
  },
  {
    id: 'contact', audience: 'all', topic: 'other',
    q: 'How do I reach the FounderSpace team?',
    a: 'Use the "Contact us" form on the support page, or ask here in the chat and choose "Talk to a person". We reply by email, usually within one to two working days.',
    keywords: ['contact', 'human', 'person', 'agent', 'team', 'talk', 'call', 'phone', 'email us', 'reach'],
  },

  // ---- startups ----
  {
    id: 'su-profile', audience: 'startup', topic: 'profile',
    q: 'Why am I asked to complete my profile?',
    a: 'You can explore the dashboard straight away. The first time you use a tool, apply to something or request a connection, FounderSpace asks for your startup profile so reports and applications carry the right details. It takes a few minutes and you can edit it later under Profile.',
    keywords: ['profile', 'complete', 'popup', 'onboarding', 'details', 'incomplete'],
  },
  {
    id: 'su-tools', audience: 'startup', topic: 'tools',
    q: 'How do the Tools work?',
    a: 'Open Tools, pick one, fill in the form, pay through Razorpay (Rs 199 per tool, Rs 599 for Financial Projections and Pitch Deck Review) and the report is written for you as a formal PDF you can download and share. If a report fails to generate after you have paid, your payment is kept: press the button again to retry without paying twice. Reports are limited per hour, so review your answers before generating.',
    keywords: ['tool', 'report', 'generate', 'pdf', 'ai', 'deepseek', 'pay', 'price', 'razorpay', 'pitch', 'business plan', 'limit'],
  },
  {
    id: 'su-tools-limit', audience: 'startup', topic: 'tools',
    q: 'It says I generated too many reports.',
    a: 'To keep reports reliable there is an hourly limit per account. Wait a little while and try again. Saved reports stay available from the tool page.',
    keywords: ['too many', 'limit', 'rate', 'hour', 'quota', 'wait'],
  },
  {
    id: 'su-mentor', audience: 'startup', topic: 'incubation',
    q: 'How do I book a mentor?',
    a: 'Go to Mentoring, open a mentor\'s profile and choose a free slot. Your upcoming and past sessions are listed on the same page.',
    keywords: ['mentor', 'mentoring', 'session', 'book', 'slot', 'call'],
  },
  {
    id: 'su-incubator', audience: 'startup', topic: 'incubation',
    q: 'How do I join an incubator or programme?',
    a: 'Open Incubation to browse incubators and their cohorts, then apply to a cohort. The incubator reviews your application and updates its status, which you can follow on the same page.',
    keywords: ['incubator', 'incubation', 'cohort', 'apply', 'application', 'join', 'programme', 'program', 'accelerator'],
  },
  {
    id: 'su-progress', audience: 'startup', topic: 'incubation',
    q: 'What is the Progress page for?',
    a: 'If you are in an incubator\'s portfolio, they may ask for monthly or quarterly progress reports. Fill in the figures on the Progress page and submit; the incubator approves or sends it back with comments.',
    keywords: ['progress', 'monthly', 'quarterly', 'report', 'submit', 'metrics', 'mrr', 'revenue'],
  },
  {
    id: 'su-grants', audience: 'startup', topic: 'funding',
    q: 'Where can I find grants and apply?',
    a: 'Open Grants to see schemes you can apply for, with deadlines and eligibility. Complete your profile first, then apply from the grant page and track the status there.',
    keywords: ['grant', 'scheme', 'funding', 'apply', 'subsidy', 'money', 'eligibility', 'deadline'],
  },
  {
    id: 'su-investors', audience: 'startup', topic: 'funding',
    q: 'How do I connect with investors?',
    a: 'Open Investors, filter by stage, sector or ticket size, and send a connection request with a short note. Once the investor accepts you can message each other from the same page.',
    keywords: ['investor', 'investors', 'connect', 'connection', 'funding', 'raise', 'vc', 'angel', 'message'],
  },
  {
    id: 'su-events', audience: 'startup', topic: 'incubation',
    q: 'How do I register for an event?',
    a: 'Open Events, choose an event and press Register. Your registration appears on the event page and you will see it in your list.',
    keywords: ['event', 'events', 'register', 'workshop', 'webinar', 'ticket'],
  },
  {
    id: 'su-videos', audience: 'startup', topic: 'tools',
    q: 'Where are the learning videos?',
    a: 'Open Videos in the sidebar. Mentors publish short lessons on fundraising, go-to-market and more; you can search, filter by category and like the ones you find useful. Step-by-step FounderSpace tutorials are on the support page.',
    keywords: ['video', 'videos', 'learn', 'lesson', 'tutorial', 'course', 'watch', 'youtube'],
  },

  // ---- incubators ----
  {
    id: 'in-onboarding', audience: 'incubator', topic: 'profile',
    q: 'Why must I complete my profile before the dashboard?',
    a: 'Incubators set up their organisation first so reports, agreements and the portfolio carry the right details from day one. Finish the short onboarding once and you land on the dashboard.',
    keywords: ['onboarding', 'profile', 'dashboard', 'complete', 'organisation', 'setup'],
  },
  {
    id: 'in-portfolio', audience: 'incubator', topic: 'incubation',
    q: 'How do I add startups to my portfolio?',
    a: 'Open All Startups and choose Add startup, or use Import to upload many at once from a CSV file. Startups that join your cohorts are added automatically, and each gets a registration number.',
    keywords: ['portfolio', 'add startup', 'import', 'csv', 'bulk', 'startups', 'registration number', 'lead'],
  },
  {
    id: 'in-roles', audience: 'incubator', topic: 'account',
    q: 'How do I add team members and control what they see?',
    a: 'Under Administration open User Management to invite members and give each a role (head, manager, finance, member or viewer). Roles & Permissions lets the head set read or write access for every module.',
    keywords: ['team', 'member', 'user', 'role', 'permission', 'access', 'invite', 'viewer', 'manager'],
  },
  {
    id: 'in-health', audience: 'incubator', topic: 'incubation',
    q: 'How is the startup health score calculated?',
    a: 'Only approved progress reports count. Each parameter has a weight you can change under System Settings; parameters with no data are left out and the rest are rescaled to 100. Risk flags such as overdue reports or low runway appear next to the score.',
    keywords: ['health', 'score', 'risk', 'weights', 'progress', 'rating'],
  },
  {
    id: 'in-agreements', audience: 'incubator', topic: 'incubation',
    q: 'How do agreement expiry alerts work?',
    a: 'Agreements raise alerts 90, 60 and 30 days before they expire, and when they are unsigned or expired. They show in Notifications, and the head also gets a weekly email summary when email is configured.',
    keywords: ['agreement', 'expiry', 'alert', 'renew', 'notification', 'email', 'digest', 'expire'],
  },
  {
    id: 'in-reports', audience: 'incubator', topic: 'tools',
    q: 'How do I export reports for a funding agency?',
    a: 'Open Reports, pick one of the institutional, scheme or startup reports, set the period and export as PDF, Excel or CSV. You can save a layout as a custom report template to reuse each reporting cycle.',
    keywords: ['report', 'export', 'pdf', 'excel', 'csv', 'agency', 'government', 'dst', 'template', 'download'],
  },
  {
    id: 'in-schemes', audience: 'incubator', topic: 'funding',
    q: 'Can I edit a completed scheme?',
    a: 'Completed and closed schemes are read-only so the record stays reliable; only the head can reopen one. They are never deleted and stay in Completed Schemes for audits.',
    keywords: ['scheme', 'completed', 'closed', 'archive', 'read only', 'reopen', 'edit', 'delete'],
  },

  // ---- mentors ----
  {
    id: 'me-verify', audience: 'mentor', topic: 'profile',
    q: 'When will my mentor profile be verified?',
    a: 'After you finish onboarding, the FounderSpace team reviews your profile. You are listed for startups once it is verified. If it takes longer than a few days, write to us from the Contact form.',
    keywords: ['verify', 'verified', 'approval', 'approve', 'profile', 'review', 'listed', 'pending'],
  },
  {
    id: 'me-video', audience: 'mentor', topic: 'tools',
    q: 'How do I share a video with startups?',
    a: 'Open Videos and add a new one. Upload a file or paste a YouTube or Vimeo link, choose a category and publish. Drafts stay private until you publish.',
    keywords: ['video', 'upload', 'youtube', 'vimeo', 'publish', 'draft', 'link', 'share'],
  },
  {
    id: 'me-slots', audience: 'mentor', topic: 'incubation',
    q: 'How do I set my availability for sessions?',
    a: 'Add your weekly slots on your profile (for example Monday 10:00 to 12:00). Startups can only book inside those slots, in Indian Standard Time.',
    keywords: ['availability', 'slots', 'schedule', 'session', 'time', 'timezone', 'booking', 'calendar'],
  },

  // ---- investors ----
  {
    id: 'iv-onboarding', audience: 'investor', topic: 'profile',
    q: 'Why do I need to complete my full profile first?',
    a: 'Founders see your profile before accepting a connection, so FounderSpace asks investors to complete it before opening the dashboard. It takes four short steps and you can edit it later.',
    keywords: ['profile', 'onboarding', 'complete', 'dashboard', 'steps', 'first'],
  },
  {
    id: 'iv-verify', audience: 'investor', topic: 'profile',
    q: 'What does investor verification mean?',
    a: 'The FounderSpace team reviews each investor profile. Verified investors carry a verified mark that helps founders trust the request. If more information is needed, you will see what to add on your profile.',
    keywords: ['verify', 'verified', 'verification', 'badge', 'approval', 'trust'],
  },
  {
    id: 'iv-discover', audience: 'investor', topic: 'funding',
    q: 'How do I find and contact startups?',
    a: 'Use Discover to filter by stage, sector and location, shortlist the ones you like, and send a connection request. Accepted connections can message each other from Messages.',
    keywords: ['discover', 'find', 'startup', 'startups', 'shortlist', 'connect', 'request', 'message', 'contact'],
  },
  {
    id: 'iv-notify', audience: 'investor', topic: 'account',
    q: 'How do I stop certain notifications?',
    a: 'Open Settings and switch off any category (connections, messages, matches, announcements) you do not want.',
    keywords: ['notification', 'notifications', 'settings', 'email', 'mute', 'unsubscribe', 'stop'],
  },
]

const STOP = new Set(['the', 'a', 'an', 'to', 'do', 'i', 'my', 'is', 'are', 'how', 'can', 'what', 'where', 'on', 'in', 'of', 'for', 'and', 'it', 'me', 'we', 'you', 'with', 'this', 'that', 'there', 'be', 'as', 'at', 'or', 'not'])
const words = (s) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w))

// Best matching answers for a typed question, most relevant first (empty when nothing fits).
// Answers written for another role are never offered (signed-out visitors can see everything).
// A single shared word is not enough: the question needs a solid match or we say we don't know.
export function matchFaqs(text, audience = 'all', limit = 3) {
  const query = text.toLowerCase()
  const tokens = words(text)
  if (!tokens.length) return []
  const need = tokens.length === 1 ? 2 : 4 // one exact word, or two words / a phrase
  return FAQS
    .filter((f) => audience === 'all' || f.audience === 'all' || f.audience === audience)
    .map((f) => {
      const hay = words(`${f.q} ${f.keywords.join(' ')}`)
      let score = 0
      tokens.forEach((t) => { if (hay.includes(t)) score += 2; else if (t.length > 3 && hay.some((h) => h.startsWith(t.slice(0, 4)))) score += 1 })
      f.keywords.forEach((k) => { if (k.includes(' ') && query.includes(k)) score += 3 })
      if (f.audience === audience) score *= 1.4
      return { f, score }
    })
    .filter((x) => x.score >= need)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.f)
}

// Starter questions in the chat, per role
export const STARTERS = {
  startup: ['su-tools', 'su-incubator', 'su-grants', 'contact'],
  incubator: ['in-portfolio', 'in-roles', 'in-reports', 'contact'],
  mentor: ['me-verify', 'me-video', 'me-slots', 'contact'],
  investor: ['iv-verify', 'iv-discover', 'iv-notify', 'contact'],
  all: ['signin', 'role', 'notloading', 'contact'],
}
export const faqById = (id) => FAQS.find((f) => f.id === id)
