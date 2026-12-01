import { Navigate, Route, Routes } from 'react-router-dom'
import AuthLayout from './layouts/AuthLayout.jsx'
import DashboardLayout from './layouts/DashboardLayout.jsx'
import Login from './pages/auth/Login.jsx'
import Signup from './pages/auth/Signup.jsx'
import IncubatorOnboarding from './pages/onboarding/IncubatorOnboarding.jsx'
import MentorOnboarding from './pages/onboarding/MentorOnboarding.jsx'
import StartupHome from './pages/startup/StartupHome.jsx'
import Profile from './pages/startup/Profile.jsx'
import Incubation from './pages/startup/Incubation.jsx'
import Tools from './pages/startup/Tools.jsx'
import ToolRun from './pages/startup/ToolRun.jsx'
import ToolReport from './pages/startup/ToolReport.jsx'
import Mentoring from './pages/startup/Mentoring.jsx'
import Videos, { SeriesDetail, VideoDetail } from './pages/startup/Videos.jsx'
import Investors from './pages/startup/Investors.jsx'
import Grants from './pages/startup/Grants.jsx'
import Events from './pages/startup/Events.jsx'
import Cohorts, { CohortDetail } from './pages/incubator/Cohorts.jsx'
import Startups, { StartupDetail } from './pages/incubator/Startups.jsx'
import CrmDashboard from './pages/incubator/crm/Dashboard.jsx'
import CrmCalendar from './pages/incubator/crm/Calendar.jsx'
import CrmNotifications from './pages/incubator/crm/Notifications.jsx'
import Portfolio from './pages/incubator/crm/Portfolio.jsx'
import PortfolioDetail from './pages/incubator/crm/PortfolioDetail.jsx'
import CrmOnboarding from './pages/incubator/crm/Onboarding.jsx'
import Agreements from './pages/incubator/crm/Agreements.jsx'
import CrmProgress from './pages/incubator/crm/Progress.jsx'
import CrmReviews from './pages/incubator/crm/Reviews.jsx'
import Schemes from './pages/incubator/crm/Schemes.jsx'
import SchemeWorkspace from './pages/incubator/crm/SchemeWorkspace.jsx'
import { Beneficiaries, Milestones } from './pages/incubator/crm/SchemeViews.jsx'
import { Mentors, MentoringSessions, Partners } from './pages/incubator/crm/Network.jsx'
import { Assets, Bookings, Seats, Spaces } from './pages/incubator/crm/Infrastructure.jsx'
import Activities from './pages/incubator/crm/Activities.jsx'
import { Budget, FinanceReports, GrantsReceived, StartupFunding } from './pages/incubator/crm/Finance.jsx'
import Documents from './pages/incubator/crm/Documents.jsx'
import { Communications, Compliance, Tasks } from './pages/incubator/crm/Operations.jsx'
import CrmReports, { CustomReports } from './pages/incubator/crm/Reports.jsx'
import CrmSettings from './pages/incubator/crm/Settings.jsx'
import { CrmProvider } from './components/crm/CrmContext.jsx'
import StartupProgress from './pages/startup/Progress.jsx'
import Funding from './pages/incubator/Funding.jsx'
import Achievements from './pages/incubator/Achievements.jsx'
import Campaigns from './pages/incubator/Campaigns.jsx'
import IncubatorEvents from './pages/incubator/IncubatorEvents.jsx'
import Reports from './pages/incubator/Reports.jsx'
import Team from './pages/incubator/Team.jsx'
import MentorHome from './pages/mentor/MentorHome.jsx'
import MentorSessions from './pages/mentor/MentorSessions.jsx'
import MentorVideos from './pages/mentor/MentorVideos.jsx'
import MentorSeries from './pages/mentor/MentorSeries.jsx'
import MentorEarnings from './pages/mentor/MentorEarnings.jsx'
import MentorEvents from './pages/mentor/MentorEvents.jsx'
import MentorProfile from './pages/mentor/MentorProfile.jsx'
import InvestorOnboarding from './pages/onboarding/InvestorOnboarding.jsx'
import InvestorHome from './pages/investor/InvestorHome.jsx'
import Discover from './pages/investor/Discover.jsx'
import Shortlist from './pages/investor/Shortlist.jsx'
import Connections from './pages/investor/Connections.jsx'
import Messages from './pages/investor/Messages.jsx'
import Notifications from './pages/investor/Notifications.jsx'
import InvestorProfile from './pages/investor/InvestorProfile.jsx'
import InvestorSettings from './pages/investor/Settings.jsx'
import AdminInvestors from './pages/admin/AdminInvestors.jsx'
import AdminSupport from './pages/admin/AdminSupport.jsx'
import AdminPayments from './pages/admin/AdminPayments.jsx'
import AdminActivity from './pages/admin/AdminActivity.jsx'
import Support from './pages/support/Support.jsx'
import ChatWidget from './components/support/ChatWidget.jsx'
import AdminHome from './pages/admin/AdminHome.jsx'
import AdminMentors from './pages/admin/AdminMentors.jsx'
import AdminVideos from './pages/admin/AdminVideos.jsx'
import { ADMIN_NAV, INCUBATOR_NAV, INVESTOR_NAV, MENTOR_NAV, STARTUP_NAV } from './constants/nav.js'
import { InvestorProvider } from './components/investor/InvestorContext.jsx'
import { INCUBATOR_ENABLED } from './constants/features.js'
import RequireAuth, { GuestOnly } from './components/RequireAuth.jsx'
import { StartupProfileProvider } from './components/startup/StartupProfile.jsx'

export default function App() {
  return (
    <>
    <Routes>
      <Route path="/support" element={<Support />} />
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
        <Route path="activity" element={<AdminActivity />} />
        <Route path="payments" element={<AdminPayments />} />
        <Route path="support" element={<AdminSupport />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
    <ChatWidget />
    </>
  )
}
