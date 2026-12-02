import {
  Activity, Bell, Bookmark, CalendarDays, GraduationCap, Sprout, House, Layers, LayoutGrid, Link2,
  LifeBuoy, MessagesSquare, Ticket, Search, Settings, ShieldCheck, SquarePlay, User, Users, Wallet, HandCoins,
} from 'lucide-react'

// Sidebar navigation per role. Paths are relative to the role's dashboard root.
export const STARTUP_NAV = [
  { to: '/startup', label: 'Home', icon: House, end: true },
  { to: '/startup/incubation', label: 'Incubation', icon: Layers },
  { to: '/startup/progress', label: 'Progress', icon: Activity },
  { to: '/startup/tools', label: 'Tools', icon: LayoutGrid },
  { to: '/startup/mentoring', label: 'Mentoring', icon: GraduationCap },
  { to: '/startup/videos', label: 'Videos', icon: SquarePlay },
  { to: '/startup/investors', label: 'Investors', icon: Users },
  { to: '/startup/grants', label: 'Grants', icon: Sprout },
  { to: '/startup/events', label: 'Events', icon: CalendarDays },
  { to: '/startup/notifications', label: 'Notifications', icon: Bell },
  { to: '/startup/profile', label: 'Profile', icon: User },
  { to: '/support', label: 'Help & Support', icon: LifeBuoy },
]

export { INCUBATOR_NAV } from './crm.js'

export const MENTOR_NAV = [
  { to: '/mentor', label: 'Home', icon: House, end: true },
  { to: '/mentor/sessions', label: 'Sessions', icon: MessagesSquare },
  { to: '/mentor/videos', label: 'Videos', icon: SquarePlay },
  { to: '/mentor/tools', label: 'Tools', icon: LayoutGrid },
  { to: '/mentor/series', label: 'Series', icon: Layers },
  { to: '/mentor/earnings', label: 'Earnings', icon: Wallet },
  { to: '/mentor/events', label: 'Events', icon: CalendarDays },
  { to: '/mentor/notifications', label: 'Notifications', icon: Bell },
  { to: '/mentor/profile', label: 'Profile', icon: User },
  { to: '/support', label: 'Help & Support', icon: LifeBuoy },
]

export const INVESTOR_NAV = [
  { to: '/investor', label: 'Home', icon: House, end: true },
  { to: '/investor/discover', label: 'Discover', icon: Search },
  { to: '/investor/shortlist', label: 'Shortlist', icon: Bookmark },
  { to: '/investor/connections', label: 'Connections', icon: Link2 },
  { to: '/investor/messages', label: 'Messages', icon: MessagesSquare },
  { to: '/investor/notifications', label: 'Notifications', icon: Bell },
  { to: '/investor/profile', label: 'Profile', icon: User },
  { to: '/investor/settings', label: 'Settings', icon: Settings },
  { to: '/support', label: 'Help & Support', icon: LifeBuoy },
]

export const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: House, end: true },
  { heading: 'People' },
  { to: '/admin/activity', label: 'Users & activity', icon: Activity },
  { to: '/admin/mentors', label: 'Mentors', icon: GraduationCap },
  { to: '/admin/videos', label: 'Videos', icon: SquarePlay },
  { to: '/admin/investors', label: 'Investors', icon: ShieldCheck },
  { to: '/admin/events', label: 'Events', icon: CalendarDays },
  { heading: 'Money and help' },
  { to: '/admin/grants', label: 'Grants', icon: HandCoins },
  { to: '/admin/payments', label: 'Payments', icon: Wallet },
  { to: '/admin/coupons', label: 'Coupons', icon: Ticket },
  { to: '/admin/support', label: 'Support', icon: LifeBuoy },
]
