import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import AuthLayout from './layouts/AuthLayout.jsx'
import DashboardLayout from './layouts/DashboardLayout.jsx'
const Login = lazy(() => import('./pages/auth/Login.jsx'))
const Signup = lazy(() => import('./pages/auth/Signup.jsx'))
const IncubatorOnboarding = lazy(() => import('./pages/onboarding/IncubatorOnboarding.jsx'))
const MentorOnboarding = lazy(() => import('./pages/onboarding/MentorOnboarding.jsx'))
const StartupHome = lazy(() => import('./pages/startup/StartupHome.jsx'))
const Profile = lazy(() => import('./pages/startup/Profile.jsx'))
const Incubation = lazy(() => import('./pages/startup/Incubation.jsx'))
const Tools = lazy(() => import('./pages/startup/Tools.jsx'))
const ToolRun = lazy(() => import('./pages/startup/ToolRun.jsx'))
const ToolReport = lazy(() => import('./pages/startup/ToolReport.jsx'))
const Mentoring = lazy(() => import('./pages/startup/Mentoring.jsx'))
const Videos = lazy(() => import('./pages/startup/Videos.jsx'))
const SeriesDetail = lazy(() => import('./pages/startup/Videos.jsx').then((m) => ({ default: m.SeriesDetail })))
const VideoDetail = lazy(() => import('./pages/startup/Videos.jsx').then((m) => ({ default: m.VideoDetail })))
const Investors = lazy(() => import('./pages/startup/Investors.jsx'))
const Grants = lazy(() => import('./pages/startup/Grants.jsx'))
const Events = lazy(() => import('./pages/startup/Events.jsx'))
const Cohorts = lazy(() => import('./pages/incubator/Cohorts.jsx'))
const CohortDetail = lazy(() => import('./pages/incubator/Cohorts.jsx').then((m) => ({ default: m.CohortDetail })))
const Startups = lazy(() => import('./pages/incubator/Startups.jsx'))
const StartupDetail = lazy(() => import('./pages/incubator/Startups.jsx').then((m) => ({ default: m.StartupDetail })))
const CrmDashboard = lazy(() => import('./pages/incubator/crm/Dashboard.jsx'))
const CrmCalendar = lazy(() => import('./pages/incubator/crm/Calendar.jsx'))
const CrmNotifications = lazy(() => import('./pages/incubator/crm/Notifications.jsx'))
const Portfolio = lazy(() => import('./pages/incubator/crm/Portfolio.jsx'))
const PortfolioDetail = lazy(() => import('./pages/incubator/crm/PortfolioDetail.jsx'))
const CrmOnboarding = lazy(() => import('./pages/incubator/crm/Onboarding.jsx'))
const Agreements = lazy(() => import('./pages/incubator/crm/Agreements.jsx'))
const CrmProgress = lazy(() => import('./pages/incubator/crm/Progress.jsx'))
const CrmReviews = lazy(() => import('./pages/incubator/crm/Reviews.jsx'))
const Schemes = lazy(() => import('./pages/incubator/crm/Schemes.jsx'))
const SchemeWorkspace = lazy(() => import('./pages/incubator/crm/SchemeWorkspace.jsx'))
const Beneficiaries = lazy(() => import('./pages/incubator/crm/SchemeViews.jsx').then((m) => ({ default: m.Beneficiaries })))
const Milestones = lazy(() => import('./pages/incubator/crm/SchemeViews.jsx').then((m) => ({ default: m.Milestones })))
const Mentors = lazy(() => import('./pages/incubator/crm/Network.jsx').then((m) => ({ default: m.Mentors })))
const MentoringSessions = lazy(() => import('./pages/incubator/crm/Network.jsx').then((m) => ({ default: m.MentoringSessions })))
const Partners = lazy(() => import('./pages/incubator/crm/Network.jsx').then((m) => ({ default: m.Partners })))
const Assets = lazy(() => import('./pages/incubator/crm/Infrastructure.jsx').then((m) => ({ default: m.Assets })))
const Bookings = lazy(() => import('./pages/incubator/crm/Infrastructure.jsx').then((m) => ({ default: m.Bookings })))
const Seats = lazy(() => import('./pages/incubator/crm/Infrastructure.jsx').then((m) => ({ default: m.Seats })))
const Spaces = lazy(() => import('./pages/incubator/crm/Infrastructure.jsx').then((m) => ({ default: m.Spaces })))
const Activities = lazy(() => import('./pages/incubator/crm/Activities.jsx'))
const Budget = lazy(() => import('./pages/incubator/crm/Finance.jsx').then((m) => ({ default: m.Budget })))
const FinanceReports = lazy(() => import('./pages/incubator/crm/Finance.jsx').then((m) => ({ default: m.FinanceReports })))
const GrantsReceived = lazy(() => import('./pages/incubator/crm/Finance.jsx').then((m) => ({ default: m.GrantsReceived })))
const StartupFunding = lazy(() => import('./pages/incubator/crm/Finance.jsx').then((m) => ({ default: m.StartupFunding })))
const Documents = lazy(() => import('./pages/incubator/crm/Documents.jsx'))
const Communications = lazy(() => import('./pages/incubator/crm/Operations.jsx').then((m) => ({ default: m.Communications })))
const Compliance = lazy(() => import('./pages/incubator/crm/Operations.jsx').then((m) => ({ default: m.Compliance })))
const Tasks = lazy(() => import('./pages/incubator/crm/Operations.jsx').then((m) => ({ default: m.Tasks })))
const CrmReports = lazy(() => import('./pages/incubator/crm/Reports.jsx'))
const CustomReports = lazy(() => import('./pages/incubator/crm/Reports.jsx').then((m) => ({ default: m.CustomReports })))
const CrmSettings = lazy(() => import('./pages/incubator/crm/Settings.jsx'))
import { CrmProvider } from './components/crm/CrmContext.jsx'
const StartupProgress = lazy(() => import('./pages/startup/Progress.jsx'))
const Funding = lazy(() => import('./pages/incubator/Funding.jsx'))
const Achievements = lazy(() => import('./pages/incubator/Achievements.jsx'))
const Campaigns = lazy(() => import('./pages/incubator/Campaigns.jsx'))
const IncubatorEvents = lazy(() => import('./pages/incubator/IncubatorEvents.jsx'))
const Reports = lazy(() => import('./pages/incubator/Reports.jsx'))
const Team = lazy(() => import('./pages/incubator/Team.jsx'))
const MentorHome = lazy(() => import('./pages/mentor/MentorHome.jsx'))
const MentorSessions = lazy(() => import('./pages/mentor/MentorSessions.jsx'))
const MentorVideos = lazy(() => import('./pages/mentor/MentorVideos.jsx'))
const MentorSeries = lazy(() => import('./pages/mentor/MentorSeries.jsx'))
const MentorEarnings = lazy(() => import('./pages/mentor/MentorEarnings.jsx'))
const MentorEvents = lazy(() => import('./pages/mentor/MentorEvents.jsx'))
const MentorProfile = lazy(() => import('./pages/mentor/MentorProfile.jsx'))
const InvestorOnboarding = lazy(() => import('./pages/onboarding/InvestorOnboarding.jsx'))
const InvestorHome = lazy(() => import('./pages/investor/InvestorHome.jsx'))
const Discover = lazy(() => import('./pages/investor/Discover.jsx'))
const Shortlist = lazy(() => import('./pages/investor/Shortlist.jsx'))
const Connections = lazy(() => import('./pages/investor/Connections.jsx'))
const Messages = lazy(() => import('./pages/investor/Messages.jsx'))
const Notifications = lazy(() => import('./pages/investor/Notifications.jsx'))
const InvestorProfile = lazy(() => import('./pages/investor/InvestorProfile.jsx'))
const InvestorSettings = lazy(() => import('./pages/investor/Settings.jsx'))
const AdminInvestors = lazy(() => import('./pages/admin/AdminInvestors.jsx'))
const AdminSupport = lazy(() => import('./pages/admin/AdminSupport.jsx'))
const AdminPayments = lazy(() => import('./pages/admin/AdminPayments.jsx'))
const AdminActivity = lazy(() => import('./pages/admin/AdminActivity.jsx'))
const Support = lazy(() => import('./pages/support/Support.jsx'))
const Terms = lazy(() => import('./pages/legal/Terms.jsx'))
const Privacy = lazy(() => import('./pages/legal/Privacy.jsx'))
const Refund = lazy(() => import('./pages/legal/Refund.jsx'))
const Contact = lazy(() => import('./pages/legal/Contact.jsx'))
import ChatWidget from './components/support/ChatWidget.jsx'
const AdminHome = lazy(() => import('./pages/admin/AdminHome.jsx'))
const AdminMentors = lazy(() => import('./pages/admin/AdminMentors.jsx'))
const AdminVideos = lazy(() => import('./pages/admin/AdminVideos.jsx'))
const AdminGrants = lazy(() => import('./pages/admin/AdminGrants.jsx'))
const AdminEvents = lazy(() => import('./pages/admin/AdminEvents.jsx'))
const AdminCoupons = lazy(() => import('./pages/admin/AdminCoupons.jsx'))
import { ADMIN_NAV, INCUBATOR_NAV, INVESTOR_NAV, MENTOR_NAV, STARTUP_NAV } from './constants/nav.js'
import { InvestorProvider } from './components/investor/InvestorContext.jsx'
import { INCUBATOR_ENABLED } from './constants/features.js'
import PageLoading from './components/PageLoading.jsx'
import RequireAuth, { GuestOnly } from './components/RequireAuth.jsx'
import { StartupProfileProvider } from './components/startup/StartupProfile.jsx'

export default function App() {
  return (
    <>
    <Suspense fallback={<PageLoading />}>
    <Routes>
      <Route path="/support" element={<Support />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/refund-policy" element={<Refund />} />
      <Route path="/contact" element={<Contact />} />
      <Route element={<GuestOnly><AuthLayout /></GuestOnly>}>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
      </Route>
      {/* Startups skip onboarding: the profile is asked for in a popup when they first use a tool */}
      <Route path="/onboarding/startup" element={<Navigate to="/startup" replace />} />
      {INCUBATOR_ENABLED && <Route path="/onboarding/incubator" element={<RequireAuth role="incubator" onboarding><IncubatorOnboarding /></RequireAuth>} />}
      <Route path="/onboarding/investor" element={<RequireAuth role="investor" onboarding><InvestorOnboarding /></RequireAuth>} />
      <Route path="/onboarding/mentor" element={<RequireAuth role="mentor" onboarding><MentorOnboarding /></RequireAuth>} />


      <Route path="/startup" element={<RequireAuth role="startup"><StartupProfileProvider><DashboardLayout nav={STARTUP_NAV} roleLabel="Startup" /></StartupProfileProvider></RequireAuth>}>
        <Route index element={<StartupHome />} />
        <Route path="incubation" element={<Incubation />} />
        <Route path="tools" element={<Tools />} />
        <Route path="tools/:type" element={<ToolRun />} />
        <Route path="tools/:type/reports/:id" element={<ToolReport />} />
        <Route path="mentoring" element={<Mentoring />} />
        <Route path="videos" element={<Videos />} />
        <Route path="videos/:id" element={<VideoDetail />} />
        <Route path="series/:id" element={<SeriesDetail />} />
        <Route path="investors" element={<Investors />} />
        <Route path="grants" element={<Grants />} />
        <Route path="events" element={<Events />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<Profile />} />
        <Route path="progress" element={<StartupProgress />} />
        <Route path="*" element={<Navigate to="/startup" replace />} />
      </Route>

      {INCUBATOR_ENABLED && <Route path="/incubator" element={<RequireAuth role="incubator"><CrmProvider><DashboardLayout nav={INCUBATOR_NAV} roleLabel="Incubator" orgUrl="/incubators/me" /></CrmProvider></RequireAuth>}>
        <Route index element={<CrmDashboard />} />
        <Route path="calendar" element={<CrmCalendar />} />
        <Route path="notifications" element={<CrmNotifications />} />

        <Route path="startups" element={<Portfolio />} />
        <Route path="startups/:id" element={<PortfolioDetail />} />
        <Route path="alumni" element={<Portfolio group="alumni" />} />
        <Route path="cohorts" element={<Cohorts />} />
        <Route path="cohorts/:id" element={<CohortDetail />} />
        <Route path="onboarding" element={<CrmOnboarding />} />
        <Route path="agreements" element={<Agreements />} />
        <Route path="progress" element={<CrmProgress />} />
        <Route path="reviews" element={<CrmReviews />} />
        <Route path="achievements" element={<Achievements />} />
        <Route path="enrolled" element={<Startups />} />
        <Route path="enrolled/:id" element={<StartupDetail />} />

        <Route path="schemes" element={<Schemes view="active" />} />
        <Route path="schemes/:id" element={<SchemeWorkspace />} />
        <Route path="scheme-applications" element={<Schemes view="pipeline" />} />
        <Route path="completed-schemes" element={<Schemes view="archive" />} />
        <Route path="milestones" element={<Milestones />} />
        <Route path="beneficiaries" element={<Beneficiaries />} />

        <Route path="mentors" element={<Mentors />} />
        <Route path="investors" element={<Partners group="investors" />} />
        <Route path="industry-partners" element={<Partners group="industry" />} />
        <Route path="institutional-partners" element={<Partners group="institutional" />} />

        <Route path="spaces" element={<Spaces group="seats" />} />
        <Route path="seats" element={<Seats />} />
        <Route path="rooms" element={<Bookings group="rooms" />} />
        <Route path="rooms/manage" element={<Spaces group="rooms" />} />
        <Route path="labs" element={<Bookings group="labs" />} />
        <Route path="labs/manage" element={<Spaces group="labs" />} />
        <Route path="assets" element={<Assets />} />

        <Route path="events" element={<Activities group="all" />} />
        <Route path="workshops" element={<Activities group="workshops" />} />
        <Route path="accelerators" element={<Activities group="accelerators" />} />
        <Route path="edp" element={<Activities group="edp" />} />
        <Route path="mentoring-sessions" element={<MentoringSessions />} />
        <Route path="event-registrations" element={<IncubatorEvents />} />

        <Route path="grants-received" element={<GrantsReceived />} />
        <Route path="disbursements" element={<StartupFunding kind="grants" />} />
        <Route path="startup-funding" element={<StartupFunding />} />
        <Route path="budget" element={<Budget />} />
        <Route path="finance-reports" element={<FinanceReports />} />
        <Route path="funding" element={<Funding />} />

        <Route path="documents" element={<Documents />} />
        <Route path="compliance" element={<Compliance />} />
        <Route path="templates" element={<Documents mode="templates" />} />
        <Route path="sops" element={<Documents mode="sops" />} />

        <Route path="team" element={<Team />} />
        <Route path="tasks" element={<Tasks kind="task" />} />
        <Route path="approvals" element={<Tasks kind="approval" />} />
        <Route path="communication" element={<Communications />} />
        <Route path="campaigns" element={<Campaigns />} />

        <Route path="reports" element={<Reports />} />
        <Route path="reports/institutional" element={<CrmReports group="institutional" />} />
        <Route path="reports/scheme" element={<CrmReports group="scheme" />} />
        <Route path="reports/startup" element={<CrmReports group="startup" />} />
        <Route path="reports/custom" element={<CustomReports />} />

        <Route path="settings" element={<Navigate to="/incubator/settings/organisation" replace />} />
        <Route path="settings/organisation" element={<CrmSettings section="organisation" />} />
        <Route path="settings/users" element={<CrmSettings section="users" />} />
        <Route path="settings/roles" element={<CrmSettings section="roles" />} />
        <Route path="settings/fields" element={<CrmSettings section="fields" />} />
        <Route path="settings/system" element={<CrmSettings section="system" />} />
        <Route path="*" element={<Navigate to="/incubator" replace />} />
      </Route>}

      <Route path="/mentor" element={<RequireAuth role="mentor"><DashboardLayout nav={MENTOR_NAV} roleLabel="Mentor" /></RequireAuth>}>
        <Route index element={<MentorHome />} />
        <Route path="sessions" element={<MentorSessions />} />
        <Route path="videos" element={<MentorVideos />} />
        <Route path="series" element={<MentorSeries />} />
        <Route path="earnings" element={<MentorEarnings />} />
        <Route path="events" element={<MentorEvents />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<MentorProfile />} />
        <Route path="tools" element={<Tools />} />
        <Route path="tools/:type" element={<ToolRun />} />
        <Route path="tools/:type/reports/:id" element={<ToolReport />} />
        <Route path="*" element={<Navigate to="/mentor" replace />} />
      </Route>

      <Route path="/investor" element={<RequireAuth role="investor"><InvestorProvider><DashboardLayout nav={INVESTOR_NAV} roleLabel="Investor" /></InvestorProvider></RequireAuth>}>
        <Route index element={<InvestorHome />} />
        <Route path="discover" element={<Discover />} />
        <Route path="shortlist" element={<Shortlist />} />
        <Route path="connections" element={<Connections />} />
        <Route path="messages" element={<Messages />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<InvestorProfile />} />
        <Route path="settings" element={<InvestorSettings />} />
        <Route path="*" element={<Navigate to="/investor" replace />} />
      </Route>

      <Route path="/admin" element={<RequireAuth role="admin"><DashboardLayout nav={ADMIN_NAV} roleLabel="Admin" /></RequireAuth>}>
        <Route index element={<AdminHome />} />
        <Route path="investors" element={<AdminInvestors />} />
        <Route path="mentors" element={<AdminMentors />} />
        <Route path="videos" element={<AdminVideos />} />
        <Route path="grants" element={<AdminGrants />} />
        <Route path="events" element={<AdminEvents />} />
        <Route path="coupons" element={<AdminCoupons />} />
        <Route path="activity" element={<AdminActivity />} />
        <Route path="payments" element={<AdminPayments />} />
        <Route path="support" element={<AdminSupport />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
    </Suspense>
    <ChatWidget />
    </>
  )
}
