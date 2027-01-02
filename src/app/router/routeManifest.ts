/**
 * The route manifest: the one place a route is defined.
 *
 * Every page the app serves, the guard in front of it, the navigation entry
 * that leads to it, its translation key and its metadata live here, and
 * nowhere else. `AppRoutes` builds the router and its guards from
 * `pageRoutes` and `legacyRedirects`; `@/lib/navigation` builds every role's
 * navigation from the `nav` entries; `getDefaultRouteForRole` reads
 * `roleHomePaths`. Decided in stoasystem/stoa-frontend#13 (point 8) and built
 * in #45.
 *
 * A guard here only decides what the browser shows. The backend's own
 * authorisation stays the authority on every request.
 */
import { lazyPage, type LazyPage } from '@/app/router/lazyPage'
import type { OnDemandNamespace } from '@/i18n/namespaces'
import type { UserRole } from '@/types/user'

// ---------------------------------------------------------------------------
// Shape
// ---------------------------------------------------------------------------

/** Who may open a route. Generated into ProtectedRoute / RoleRoute. */
export type RouteAccess =
  | { kind: 'public' }
  /** Any signed-in account, whatever its role. */
  | { kind: 'signedIn' }
  /** A signed-in account holding one of these roles. */
  | { kind: 'roles'; roles: readonly UserRole[] }

/** Whose navigation an entry appears in. Organisation roles share one. */
export type AppNavArea = 'student' | 'parent' | 'teacher' | 'admin' | 'organization'

export type AppNavIcon =
  | 'analytics'
  | 'billing'
  | 'chat'
  | 'curriculum'
  | 'dashboard'
  | 'history'
  | 'moderation'
  | 'profile'
  | 'practice'
  | 'questionBank'
  | 'reports'
  | 'requests'
  | 'settings'
  | 'students'
  | 'support'
  | 'teachers'

export type RouteStatus = 'core' | 'demo' | 'placeholder'

export type RouteNav = {
  area: AppNavArea
  /** English fallback, shown when `labelKey` is missing or untranslated. */
  label: string
  /** Key in the `common` namespace; `navigation.short.*` is tried on a phone. */
  labelKey?: string
  priority: 'primary' | 'secondary'
  icon: AppNavIcon
  /** Offered in the phone's bottom bar (first five per area). */
  mobile?: boolean
  description?: string
  /**
   * The other pages of this entry's section (#52): the entry stays lit on
   * them and beneath them, e.g. Users on /admin/account-operations. Each must
   * be a registered page open to the same roles.
   */
  covers?: readonly string[]
  /**
   * Pages opened from this entry's page with `?from=<this>` light it, though
   * their address is another entry's (#411): a child's weekly report opened
   * from Reports lives under Overview's /parent.
   */
  from?: string
}

export type RouteMeta = {
  module: string
  status: RouteStatus
  purpose: string
}

export type PageRoute = {
  /** A react-router path pattern. */
  path: string
  access: RouteAccess
  page: LazyPage
  /** Passed to the page as props. */
  props?: Record<string, unknown>
  /** Key in the `common` namespace naming the page; passed to it as `titleKey`. */
  titleKey?: string
  /** Rendered only where demo surfaces are switched on. */
  demoSurface?: boolean
  /**
   * The page names itself once its data is in (`usePageName`, #994): its tab
   * and its arrival say that name, the `titleKey` only until then or if it has none.
   */
  namedByPage?: boolean
  /**
   * The copy the page reads that loads on demand (#414). While the account
   * is read it loads with the page's code, so the page does not then wait
   * for it behind the page skeleton (#456).
   */
  copy?: readonly OnDemandNamespace[]
  /**
   * Shown instead of refusing a visitor the guard would turn away. Only `/`
   * uses it: it is the student's star map, and the sign-in page (or the way to
   * one's own home) for everybody else.
   */
  refusedPage?: LazyPage
  /**
   * The refused page's name, in the `common` namespace, for the visitor it
   * shows the sign-in page to (#448). A signed-in visitor is only sent on to
   * their own home, which names itself.
   */
  refusedTitleKey?: string
  nav?: readonly RouteNav[]
  /**
   * The page is drawn on the night sky, so the router waits for its code on
   * the sky too, as index.html's placeholder does (#985, RouteFallback.tsx):
   * `always` for everyone, `forStudents` for a student or a visitor with no
   * session, the light skeleton for everyone else. A route for students only
   * is on the sky without saying so.
   */
  sky?: 'always' | 'forStudents'
  meta: RouteMeta
}

export type LegacyRedirectInput = {
  params: Readonly<Record<string, string | undefined>>
  search: URLSearchParams
  /** The old address as it arrived, still percent-encoded. */
  pathname?: string
  /**
   * The signed-in account's role; undefined when nobody is signed in. Behind
   * a `roles` guard it is always one of those roles: RoleRoute waits for the
   * account before the redirect runs.
   */
  role?: UserRole
}

export type LegacyRedirect = {
  /** The old path pattern; `/*` covers everything beneath it. */
  from: string
  to: string | ((input: LegacyRedirectInput) => string)
  /** The guard the old route sat behind, so the refusals stay as they were. */
  access: RouteAccess
  /**
   * Only these roles are redirected; everyone else keeps the page registered
   * at the same path. Without it, `from` must not also be a page.
   */
  onlyFor?: readonly UserRole[]
  /** Carry the query string (minus what `to` consumed) and location state. */
  carryContext?: boolean
  /** Query parameters `to` has already moved into the path. */
  consumes?: readonly string[]
  /** Where the redirect was decided. */
  decision: string
}

// ---------------------------------------------------------------------------
// Constants other modules need
// ---------------------------------------------------------------------------

/** The one screen an account under a forced password change can still use. */
export const CHANGE_PASSWORD_PATH = '/settings/password'

/** The anchor on /me that holds the password change, and /me opened there. */
export const PASSWORD_SECTION_ID = 'password'
export const ME_PASSWORD_PATH = `/me#${PASSWORD_SECTION_ID}`

/** Where a guard sends a role a route is not for (RoleRoute, and a role with no home). */
export const FORBIDDEN_PATH = '/forbidden'

/** The sign-in, and the page that says one is needed. */
export const LOGIN_PATH = '/login'
export const UNAUTHORIZED_PATH = '/unauthorized'

export const ASK_PATH = '/ask'

/** The page a QR in Ask opens on the phone; the code follows its `#` (#514). */
export const PHONE_UPLOAD_PATH = '/upload'

export const roleHomePaths: Record<AppNavArea, string> = {
  student: '/',
  parent: '/parent',
  teacher: '/teacher',
  admin: '/admin',
  organization: '/organization',
}

export function navAreaForRole(role: UserRole): AppNavArea {
  if (role === 'organization_admin' || role === 'school_teacher' || role === 'school_viewer') {
    return 'organization'
  }
  return role
}

const PUBLIC: RouteAccess = { kind: 'public' }
const SIGNED_IN: RouteAccess = { kind: 'signedIn' }
const only = (...roles: UserRole[]): RouteAccess => ({ kind: 'roles', roles })

const STUDENT = only('student')
const PARENT = only('parent')
const TEACHER = only('teacher')
const CLASSROOM = only('student', 'teacher')
const ADMIN = only('admin')
const ORGANIZATION = only('admin', 'organization_admin', 'school_teacher', 'school_viewer')
const ME_ACCESS = only('student', 'admin', 'organization_admin', 'school_teacher', 'school_viewer')
/*
 * Every role, as a role list rather than SIGNED_IN, so that RoleRoute waits
 * for the account after a refresh before a role-dependent redirect decides.
 * The record makes a new role a type error here until it is listed.
 */
const EVERY_ROLE = only(
  ...(Object.keys({
    student: true,
    parent: true,
    teacher: true,
    admin: true,
    organization_admin: true,
    school_teacher: true,
    school_viewer: true,
  } satisfies Record<UserRole, true>) as UserRole[]),
)

// The administrators' copy: the admin pages, the learning operations and the
// learning profile read it.
const ADMIN_COPY = ['admin'] as const

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

const EntryPage = lazyPage('EntryPage', () => import('@/pages/entry/EntryPage'))
const RegisterPage = lazyPage('RegisterPage', () => import('@/pages/auth/RegisterPage'))
const TeacherActivatePage = lazyPage('TeacherActivatePage', () => import('@/pages/auth/TeacherActivatePage'))
const ActivateAccountPage = lazyPage('ActivateAccountPage', () => import('@/pages/auth/ActivateAccountPage'))
const ChangePasswordPage = lazyPage('ChangePasswordPage', () => import('@/pages/auth/ChangePasswordPage'))
const PrivacyPage = lazyPage('PrivacyPage', () => import('@/pages/legal/PrivacyPage'))
const TermsPage = lazyPage('TermsPage', () => import('@/pages/legal/TermsPage'))
const OnboardingPage = lazyPage('OnboardingPage', () => import('@/pages/onboarding/OnboardingPage'))
const SupportPage = lazyPage('SupportPage', () => import('@/pages/support/SupportPage'))
const UnauthorizedPage = lazyPage('UnauthorizedPage', () => import('@/pages/error/UnauthorizedPage'))
const ForbiddenPage = lazyPage('ForbiddenPage', () => import('@/pages/error/ForbiddenPage'))
const NotFoundPage = lazyPage('NotFoundPage', () => import('@/pages/not-found/NotFoundPage'))
const PhoneUploadPage = lazyPage('PhoneUploadPage', () => import('@/pages/upload/PhoneUploadPage'))
const UnsubscribePage = lazyPage('UnsubscribePage', () => import('@/pages/notifications/UnsubscribePage'))

// Student: the planet redesign (#13), whose map is a star map since #72.
const MapHomePage = lazyPage('MapHomePage', () => import('@/pages/map/MapPages'))
// One page for a subject, a nebula and a star: moving between them keeps the map mounted (#134).
const MapPage = lazyPage('MapPage', () => import('@/pages/map/MapPages'))
const ChapterPage = lazyPage('ChapterPage', () => import('@/pages/chapter/ChapterPages'))
const LessonStagePage = lazyPage('LessonStagePage', () => import('@/pages/chapter/ChapterPages'))
const StarQuizPage = lazyPage('StarQuizPage', () => import('@/pages/chapter/ChapterPages'))
const AskPage = lazyPage('AskPage', () => import('@/pages/ask/AskPage'))
const MePage = lazyPage('MePage', () => import('@/pages/me/MePage'))
const MeAlbumPage = lazyPage('MeAlbumPage', () => import('@/pages/me/MeAlbumPage'))
const StudentAssignmentsPage = lazyPage('StudentAssignmentsPage', () => import('@/pages/learning/StudentAssignmentsPage'))
const ReviewPage = lazyPage('ReviewPage', () => import('@/pages/review/ReviewPage'))

const ParentDashboardPage = lazyPage('ParentDashboardPage', () => import('@/pages/parent/ParentDashboardPage'))
const ParentAccountOperationsPage = lazyPage('ParentAccountOperationsPage', () => import('@/pages/parent/ParentAccountOperationsPage'))
const ParentReportsPage = lazyPage('ParentReportsPage', () => import('@/pages/parent/ParentReportsPage'))
const ChildSummaryPage = lazyPage('ChildSummaryPage', () => import('@/pages/parent/ChildSummaryPage'))
const ChildTopicsPage = lazyPage('ChildTopicsPage', () => import('@/pages/parent/ChildTopicsPage'))
const ChildSettingsPage = lazyPage('ChildSettingsPage', () => import('@/pages/parent/ChildSettingsPage'))
const ParentChildProgressPage = lazyPage('ParentChildProgressPage', () => import('@/pages/parent/ParentChildProgressPage'))
const ChildReportPage = lazyPage('ChildReportPage', () => import('@/pages/parent/ChildReportPage'))
const ChildLearningHistoryPage = lazyPage('ChildLearningHistoryPage', () => import('@/pages/parent/ChildLearningHistoryPage'))

const LearningOperationsDashboardPage = lazyPage('LearningOperationsDashboardPage', () => import('@/pages/learning/LearningOperationsDashboardPage'))
const LearningAutomationConsolePage = lazyPage('LearningAutomationConsolePage', () => import('@/pages/learning/LearningAutomationConsolePage'))
const StudentLearningProfilePage = lazyPage('StudentLearningProfilePage', () => import('@/pages/learning/StudentLearningProfilePage'))
const OrganizationHomePage = lazyPage('OrganizationHomePage', () => import('@/pages/organization/OrganizationHomePage'))

const TeacherAssignPracticePage = lazyPage('TeacherAssignPracticePage', () => import('@/pages/teacher/TeacherAssignPracticePage'))
const TeacherDashboardPage = lazyPage('TeacherDashboardPage', () => import('@/pages/teacher/TeacherDashboardPage'))
const TeacherAvailabilityPage = lazyPage('TeacherAvailabilityPage', () => import('@/pages/teacher/TeacherAvailabilityPage'))
const TeacherProfilePage = lazyPage('TeacherProfilePage', () => import('@/pages/teacher/TeacherProfilePage'))
const ClassroomPage = lazyPage('ClassroomPage', () => import('@/pages/classroom/ClassroomPage'))
const DemoClassroomPage = lazyPage('DemoClassroomPage', () => import('@/pages/classroom/DemoClassroomPage'))
const TeacherHelpRequestDetailPage = lazyPage('TeacherHelpRequestDetailPage', () => import('@/pages/teacher/TeacherHelpRequestDetailPage'))

const AdminDashboardPage = lazyPage('AdminDashboardPage', () => import('@/pages/admin/Dashboard'))
const AdminAccountsPage = lazyPage('AdminAccountsPage', () => import('@/pages/admin/AdminAccountsPage'))
const AdminModerationPage = lazyPage('AdminModerationPage', () => import('@/pages/admin/AdminModerationPage'))
const AdminCurriculumPage = lazyPage('AdminCurriculumPage', () => import('@/pages/admin/AdminCurriculumPage'))
const AdminTeacherApplicationsPage = lazyPage('AdminTeacherApplicationsPage', () => import('@/pages/admin/AdminTeacherApplicationsPage'))
const AdminAccountOperationsPage = lazyPage('AdminAccountOperationsPage', () => import('@/pages/admin/AdminAccountOperationsPage'))
const AdminUsagePeriodPage = lazyPage('AdminUsagePeriodPage', () => import('@/pages/admin/AdminUsagePeriodPage'))
const AdminEndingUsagePeriodsPage = lazyPage('AdminEndingUsagePeriodsPage', () => import('@/pages/admin/AdminEndingUsagePeriodsPage'))
const AdminSystemHealthPage = lazyPage('AdminSystemHealthPage', () => import('@/pages/admin/AdminSystemHealthPage'))
const AdminSystemFeaturePage = lazyPage('AdminSystemFeaturePage', () => import('@/pages/admin/AdminSystemFeaturePage'))
const AdminAnalyticsPage = lazyPage('AdminAnalyticsPage', () => import('@/pages/admin/AdminAnalyticsPage'))

/* Card 007: payments and billing are frozen.
 *
 * STOA is assignment-only, so nothing is sold and no page may show a price, a
 * plan to buy or a billing entry. The page files under `src/pages/billing/`
 * and the admin billing pages are deliberately kept -- only their manifest
 * entries are withdrawn here, so the pages are unreachable rather than
 * deleted. The backend answers every paid route with 410 `billing_frozen`.
 *
 * To unfreeze: restore the loaders and entries below, and flip
 * `BILLING_AND_SUBSCRIPTION_ENABLED` in `stoa-backend/src/stoa/routers/billing.py`.
 *
const AdminSubscriptionRequestsPage = lazyPage('AdminSubscriptionRequestsPage', () => import('@/pages/admin/AdminSubscriptionRequestsPage'))
const AdminBillingCheckoutPage = lazyPage('AdminBillingCheckoutPage', () => import('@/pages/admin/AdminBillingCheckoutPage'))
const BillingPage = lazyPage('BillingPage', () => import('@/pages/billing/BillingPage'))
const CheckoutResultPage = lazyPage('CheckoutResultPage', () => import('@/pages/billing/CheckoutResultPage'))
const PaymentSettingsPage = lazyPage('PaymentSettingsPage', () => import('@/pages/billing/PaymentSettingsPage'))
const VirtualCheckoutPage = lazyPage('VirtualCheckoutPage', () => import('@/pages/billing/VirtualCheckoutPage'))

  // No `nav`: a parent reaches billing from the avatar menu, between Help and Sign out (#13, #46).
  { path: '/billing', access: SIGNED_IN, page: BillingPage, meta: { module: 'Billing', status: 'core', purpose: 'Plan and billing state.' } },
  { path: '/billing/payment-settings', access: SIGNED_IN, page: PaymentSettingsPage, meta: { module: 'Billing', status: 'core', purpose: 'Payment method and billing contact.' } },
  { path: '/billing/checkout/result', access: SIGNED_IN, page: CheckoutResultPage, meta: { module: 'Billing', status: 'demo', purpose: 'Checkout result.' } },
  { path: '/billing/checkout/demo', access: SIGNED_IN, page: VirtualCheckoutPage, meta: { module: 'Billing', status: 'demo', purpose: 'Virtual checkout demo.' } },
  // The admin source list's fifth item (#13 point 6, #52), between Moderation and System; add its
  // `navigation.admin.billing` key to the four `common` bundles when it comes back, and declare
  // AdminOperationsPlaceholderPage again (its last other use, /admin/system, became a page in card 134).
  { path: '/admin/subscriptions', access: ADMIN, page: AdminSubscriptionRequestsPage, nav: [{ area: 'admin', label: 'Subscriptions and billing', labelKey: 'navigation.admin.billing', priority: 'primary', icon: 'billing', covers: ['/admin/billing-interest', '/admin/billing/checkout-recovery'] }], meta: { module: 'Admin', status: 'core', purpose: 'Manual subscription request queue.' } },
  { path: '/admin/billing-interest', access: ADMIN, page: AdminOperationsPlaceholderPage, copy: ADMIN_COPY, props: { title: 'Billing interest' }, meta: { module: 'Admin', status: 'placeholder', purpose: 'Future billing interest admin placeholder.' } },
  { path: '/admin/billing/checkout-recovery', access: ADMIN, page: AdminBillingCheckoutPage, meta: { module: 'Admin', status: 'core', purpose: 'Checkout recovery.' } },
 */

/* Card 020 is closed: the online classroom was deleted on 2026-10-09, pages,
 * service and mock data included. Card 020 had only withdrawn its routes; the
 * product documents, the backend and the infrastructure all turned out to carry
 * no classroom at all, so there was nothing left to bring back. Old student
 * `/classroom*` links still redirect to `/` (#13). The code is in git history.
 * The virtual classroom of #696 is new, and backed by stoa-backend#467: one
 * help request's whiteboard and voice, at `/classroom/:conversationId`; and
 * beside it the demo classroom of #787 at `/classroom/demo`, which has no
 * backend on purpose and says so on screen.
 */

/** The demo classroom (#787). Open it with `state: { from: location }` so leaving comes back. */
export const DEMO_CLASSROOM_PATH = '/classroom/demo'

export const pageRoutes: readonly PageRoute[] = [
  // ---- public ------------------------------------------------------------
  {
    path: '/',
    access: STUDENT,
    // The sign-in page for a visitor with no session.
    sky: 'forStudents',
    page: MapHomePage,
    refusedPage: EntryPage,
    refusedTitleKey: 'routes.login.title',
    titleKey: 'studentRoutes.home.title',
    meta: { module: 'Star map', status: 'demo', purpose: 'Student: the default subject star map. Everyone else: sign-in, or the way to their own home.' },
  },
  { path: LOGIN_PATH, access: PUBLIC, sky: 'always', page: EntryPage, titleKey: 'routes.login.title', meta: { module: 'Auth', status: 'core', purpose: 'User sign-in.' } },
  { path: '/register', access: PUBLIC, sky: 'always', page: RegisterPage, titleKey: 'routes.register.title', meta: { module: 'Auth', status: 'core', purpose: 'Accounts are issued by an administrator; this page explains how to ask for one.' } },
  { path: '/teacher-activate', access: PUBLIC, sky: 'always', page: TeacherActivatePage, titleKey: 'routes.teacherActivate.title', meta: { module: 'Auth', status: 'core', purpose: 'Teacher invitation claim and account activation.' } },
  { path: '/activate', access: PUBLIC, sky: 'always', page: ActivateAccountPage, titleKey: 'routes.activate.title', meta: { module: 'Auth', status: 'core', purpose: 'Role-neutral invitation claim and account activation.' } },
  { path: '/privacy', access: PUBLIC, page: PrivacyPage, titleKey: 'routes.privacy.title', meta: { module: 'Legal', status: 'core', purpose: 'Privacy notice.' } },
  { path: '/terms', access: PUBLIC, page: TermsPage, titleKey: 'routes.terms.title', meta: { module: 'Legal', status: 'core', purpose: 'Terms of use.' } },
  { path: '/onboarding', access: PUBLIC, page: OnboardingPage, titleKey: 'routes.onboarding.title', meta: { module: 'Onboarding', status: 'demo', purpose: 'Role onboarding guide.' } },
  // No `nav`: every role reaches Help from the avatar menu (#13 point 4, #46).
  { path: '/support', access: PUBLIC, page: SupportPage, titleKey: 'routes.support.title', meta: { module: 'Support', status: 'core', purpose: 'Support request entry.' } },
  // Public: the phone a QR in Ask opens is not signed in; the code after the `#` is the credential (#514).
  { path: PHONE_UPLOAD_PATH, access: PUBLIC, page: PhoneUploadPage, titleKey: 'routes.phoneUpload.title', meta: { module: 'Uploads', status: 'core', purpose: 'A phone sends one photo into Ask on the computer, by the QR shown there.' } },
  // The link at the foot of a notification email (#621): the token in its query is the credential.
  { path: '/unsubscribe', access: PUBLIC, page: UnsubscribePage, titleKey: 'routes.unsubscribe.title', meta: { module: 'Notifications', status: 'core', purpose: 'Stops one kind of notification email from its link, with an undo; no sign-in.' } },
  { path: UNAUTHORIZED_PATH, access: PUBLIC, sky: 'always', page: UnauthorizedPage, titleKey: 'routes.unauthorized.title', meta: { module: 'Errors', status: 'core', purpose: 'Sign-in required.' } },
  { path: FORBIDDEN_PATH, access: PUBLIC, sky: 'forStudents', page: ForbiddenPage, titleKey: 'routes.forbidden.title', meta: { module: 'Errors', status: 'core', purpose: 'Where a guard sends a role the route is not for.' } },
  // The catch-all is a page a visitor really lands on, so it is named like one.
  { path: '*', access: PUBLIC, sky: 'forStudents', page: NotFoundPage, titleKey: 'routes.notFound.title', meta: { module: 'Errors', status: 'core', purpose: 'Anything no entry matches.' } },

  // ---- any signed-in account ---------------------------------------------
  {
    path: CHANGE_PASSWORD_PATH,
    access: SIGNED_IN,
    page: ChangePasswordPage,
    titleKey: 'routes.changePassword.title',
    meta: { module: 'Auth', status: 'core', purpose: 'Self-service password change for teachers and parents, and the forced change for every role. Students are sent to /me (see legacyRedirects), except under a forced change.' },
  },

  // ---- student -----------------------------------------------------------
  // No student route carries a `nav` entry: the student's bar holds only the
  // logo, the bell and the avatar (#13 point 5). The star map is the navigation;
  // /me is reached from the avatar menu, /ask from the composer.
  // The star map's three layers (#72 point 8); fixture data until #48.
  { path: '/map/:subjectId', access: STUDENT, page: MapPage, titleKey: 'studentRoutes.map.title', meta: { module: 'Star map', status: 'demo', purpose: 'A subject star map.' } },
  { path: '/map/:subjectId/:topicId', access: STUDENT, page: MapPage, titleKey: 'studentRoutes.nebula.title', meta: { module: 'Star map', status: 'demo', purpose: 'A planet (topic) of a star map.' } },
  { path: '/map/:subjectId/:topicId/:unitId', access: STUDENT, page: MapPage, titleKey: 'studentRoutes.unit.title', namedByPage: true, meta: { module: 'Star map', status: 'demo', purpose: 'A star (unit, knowledge point) of a planet.' } },
  // A star cluster's learning route (#747, ADR 0007), laid over the map: the same page, so the map under it keeps its view.
  { path: '/map/:subjectId/cluster/:clusterId', access: STUDENT, page: MapPage, titleKey: 'studentRoutes.cluster.title', namedByPage: true, meta: { module: 'Star map', status: 'core', purpose: 'The map of one planet, its islands in learning order; ?star= opens it on that star.' } },
  { path: '/chapter/:unitId', access: STUDENT, page: ChapterPage, titleKey: 'studentRoutes.chapter.title', meta: { module: 'Chapter', status: 'core', purpose: 'The chapter of a knowledge point: its lessons in order, with progress.' } },
  { path: '/chapter/:unitId/:lessonId', access: STUDENT, page: LessonStagePage, titleKey: 'studentRoutes.lesson.title', namedByPage: true, meta: { module: 'Chapter', status: 'core', purpose: 'The practice stage of a lesson, with Ask beside it.' } },
  { path: '/star-quiz/:unitId', access: STUDENT, page: StarQuizPage, titleKey: 'studentRoutes.starQuiz.title', meta: { module: 'Chapter', status: 'core', purpose: 'The star quiz: a whole knowledge point tested in one paper, to light it without its lessons.' } },
  {
    path: ASK_PATH,
    access: STUDENT,
    page: AskPage,
    titleKey: 'studentRoutes.ask.title',
    meta: { module: 'Ask', status: 'placeholder', purpose: 'Ask: the star map with a side panel on a desktop, a full-screen sheet on a phone.' },
  },
  { path: '/ask/:conversationId', access: STUDENT, page: AskPage, titleKey: 'studentRoutes.ask.title', meta: { module: 'Ask', status: 'placeholder', purpose: 'One Ask conversation.' } },
  {
    // Also the profile page of administrators and the organisation roles,
    // who have no other (#46); teachers and parents keep their own.
    path: '/me',
    access: ME_ACCESS,
    page: MePage,
    titleKey: 'studentRoutes.me.title',
    meta: { module: 'Account', status: 'core', purpose: 'Account page: profile, language, notification preferences, password change.' },
  },
  // The constellation collection, split off /me in card 138; /me#sternbilder redirects here.
  { path: '/me/album', access: STUDENT, page: MeAlbumPage, titleKey: 'studentRoutes.album.title', meta: { module: 'Learning', status: 'core', purpose: 'Planet collection: every planet of every subject and how far each is lit.' } },
  // Out of the bar's navigation (#13 point 3): the avatar menu leads here, as
  // the bell would, but the backend sends no assignment notification (#400).
  { path: '/assignments', access: STUDENT, page: StudentAssignmentsPage, titleKey: 'routes.assignments.title', meta: { module: 'Learning', status: 'core', purpose: 'Teacher-assigned work, reached from the avatar menu; each opens its chapter.' } },
  // One knowledge point's due questions, opened from its star (#48).
  { path: '/review/:unitId', access: STUDENT, page: ReviewPage, titleKey: 'routes.review.title', meta: { module: 'Learning', status: 'core', purpose: "One knowledge point's review session." } },

  // ---- parent ------------------------------------------------------------
  {
    path: '/parent',
    access: PARENT,
    page: ParentDashboardPage,
    nav: [{ area: 'parent', label: 'Overview', labelKey: 'navigation.overview', priority: 'primary', icon: 'dashboard', mobile: true, description: 'Child learning summary and parent next steps.' }],
    meta: { module: 'Parent', status: 'core', purpose: 'Parent overview and child list.' },
  },
  { path: '/parent/account-operations', access: PARENT, page: ParentAccountOperationsPage, titleKey: 'routes.parentAccountOperations.title', meta: { module: 'Parent', status: 'core', purpose: 'Parent account operations.' } },
  {
    path: '/parent/reports',
    access: PARENT,
    page: ParentReportsPage,
    nav: [{ area: 'parent', label: 'Reports', labelKey: 'navigation.reports', priority: 'primary', icon: 'reports', mobile: true, from: 'reports', description: 'Open weekly and monthly child reports.' }],
    meta: { module: 'Parent', status: 'core', purpose: 'Parent report hub for weekly and monthly child reports.' },
  },
  { path: '/parent/children/:childId', access: PARENT, page: ChildSummaryPage, titleKey: 'routes.childSummary.title', meta: { module: 'Parent', status: 'core', purpose: 'Child summary detail.' } },
  { path: '/parent/children/:childId/topics', access: PARENT, page: ChildTopicsPage, titleKey: 'routes.childTopics.title', meta: { module: 'Parent', status: 'core', purpose: 'Weak topics, subjects and right answers by star.' } },
  { path: '/parent/children/:childId/settings', access: PARENT, page: ChildSettingsPage, titleKey: 'routes.childSettings.title', meta: { module: 'Parent', status: 'core', purpose: 'What a parent decides for the child: asking by voice.' } },
  { path: '/parent/children/:childId/progress', access: PARENT, page: ParentChildProgressPage, titleKey: 'routes.childProgress.title', meta: { module: 'Parent', status: 'core', purpose: 'Child progress.' } },
  { path: '/parent/children/:childId/report', access: PARENT, page: ChildReportPage, titleKey: 'routes.childReport.title', meta: { module: 'Parent', status: 'core', purpose: 'Weekly child report.' } },
  { path: '/parent/children/:childId/history', access: PARENT, page: ChildLearningHistoryPage, titleKey: 'routes.childHistory.title', meta: { module: 'Parent', status: 'core', purpose: 'Child learning history.' } },

  // ---- organisation (and admin) ------------------------------------------
  // The organisation roles' home (roleHomePaths), so their logo never ends on
  // a 404 (#52): the two organisation pages as rows. No `nav`: the bar offers
  // these roles nothing beside the logo.
  {
    path: '/organization',
    access: ORGANIZATION,
    page: OrganizationHomePage,
    // The page already names itself under `organizationHome`; no second phrase for the same name.
    titleKey: 'organizationHome.title',
    meta: { module: 'Organization', status: 'core', purpose: 'Organisation home: learning operations and learning automation.' },
  },
  { path: '/organization/learning-operations', access: ORGANIZATION, page: LearningOperationsDashboardPage, copy: ADMIN_COPY, titleKey: 'routes.learningOperations.title', meta: { module: 'Learning Operations', status: 'core', purpose: 'Organisation learning operations.' } },
  { path: '/organization/students/:studentId/learning-profile', access: ORGANIZATION, page: StudentLearningProfilePage, copy: ADMIN_COPY, demoSurface: true, titleKey: 'routes.learningProfile.title', meta: { module: 'Learning Intelligence', status: 'demo', purpose: 'Organisation-scoped learning profile.' } },
  { path: '/organization/learning-automation', access: ORGANIZATION, page: LearningAutomationConsolePage, titleKey: 'routes.learningAutomation.title', meta: { module: 'Learning Operations', status: 'core', purpose: 'Organisation learning automation.' } },
  { path: '/students/:studentId/learning-profile', access: ORGANIZATION, page: StudentLearningProfilePage, copy: ADMIN_COPY, demoSurface: true, titleKey: 'routes.learningProfile.title', meta: { module: 'Learning Intelligence', status: 'demo', purpose: 'Advanced learning profile direct route.' } },

  // ---- teacher -----------------------------------------------------------
  {
    path: '/teacher',
    access: TEACHER,
    page: TeacherDashboardPage,
    nav: [{ area: 'teacher', label: 'Requests', labelKey: 'navigation.requests', priority: 'primary', icon: 'requests', mobile: true, description: 'Teacher help requests queue.' }],
    meta: { module: 'Teacher', status: 'core', purpose: 'Teacher request queue.' },
  },
  {
    path: '/teacher/availability',
    access: TEACHER,
    page: TeacherAvailabilityPage,
    nav: [{ area: 'teacher', label: 'Availability', labelKey: 'navigation.availability', priority: 'primary', icon: 'settings', mobile: true, description: 'Teacher availability and subjects.' }],
    meta: { module: 'Teacher', status: 'core', purpose: 'Teacher availability.' },
  },
  // Recommending practice to a student the teacher helped (#703): its own page,
  // not the admin and organisation console. No `nav`: a help request links to
  // it with its student (`teacherPracticePathFor`); it lights Requests.
  { path: '/teacher/learning-automation', access: TEACHER, page: TeacherAssignPracticePage, titleKey: 'routes.teacherPractice.title', meta: { module: 'Teacher', status: 'core', purpose: 'Recommend and assign practice to a student the teacher helped.' } },
  // No `nav`: the profile is the avatar menu's Profile (#13 point 6, #46).
  { path: '/teacher/profile', access: TEACHER, page: TeacherProfilePage, titleKey: 'routes.teacherProfile.title', meta: { module: 'Teacher', status: 'core', purpose: 'Teacher profile, contact, verification, and payout settlement details.' } },
  // The demo classroom (#787): no teacher, no backend, for the student's guided
  // tour. A static segment, so the router takes it over `:conversationId` below;
  // open to the same roles as that one, so a link a teacher may follow there
  // (loginNextPath) also opens here, where it shows the same demo.
  { path: DEMO_CLASSROOM_PATH, access: CLASSROOM, page: DemoClassroomPage, titleKey: 'routes.classroomDemo.title', meta: { module: 'Classroom', status: 'demo', purpose: 'A practice classroom with a scripted demo teacher and a whiteboard in the tab; asks the backend for nothing.' } },
  // Student and teacher alike (#696): the student of the conversation, or the teacher who holds its request.
  { path: '/classroom/:conversationId', access: CLASSROOM, page: ClassroomPage, titleKey: 'routes.classroom.title', meta: { module: 'Classroom', status: 'core', purpose: 'The virtual classroom of one help request: whiteboard, voice and the conversation beside it.' } },
  { path: '/teacher/requests/:requestId', access: TEACHER, page: TeacherHelpRequestDetailPage, titleKey: 'routes.helpRequest.title', meta: { module: 'Teacher', status: 'core', purpose: 'Teacher request detail and status update.' } },

  // ---- admin -------------------------------------------------------------
  // The source list (#13 point 6, #52) follows the order of these entries:
  // Users (with account operations), Teacher applications, Curriculum,
  // Moderation, Subscriptions and billing (frozen, card 007: its entry is in
  // the comment above and comes back with its routes), System (the operations
  // overview, with system status, learning operations and learning automation).
  {
    path: '/admin/users',
    access: ADMIN,
    page: AdminAccountsPage,
    copy: ADMIN_COPY,
    nav: [{ area: 'admin', label: 'Users', labelKey: 'navigation.admin.users', priority: 'primary', icon: 'students', covers: ['/admin/account-operations', '/admin/usage-periods'], description: 'Invite, assign, reset, suspend and archive accounts.' }],
    meta: { module: 'Admin', status: 'core', purpose: 'Account console: invite, assign, reset password, suspend and archive.' },
  },
  {
    path: '/admin/teacher-applications',
    access: ADMIN,
    page: AdminTeacherApplicationsPage,
    copy: ADMIN_COPY,
    nav: [{ area: 'admin', label: 'Teacher applications', labelKey: 'navigation.admin.teacherApplications', priority: 'primary', icon: 'teachers', description: 'Review teacher applications and send activation invitations.' }],
    meta: { module: 'Admin', status: 'core', purpose: 'Teacher application review and invitation.' },
  },
  {
    path: '/admin/curriculum',
    access: ADMIN,
    page: AdminCurriculumPage,
    copy: ADMIN_COPY,
    nav: [{ area: 'admin', label: 'Curriculum', labelKey: 'navigation.admin.curriculum', priority: 'primary', icon: 'curriculum', description: 'Curriculum authoring, review, migration, and evidence console.' }],
    meta: { module: 'Admin', status: 'core', purpose: 'Curriculum editor, review, migration, and evidence console.' },
  },
  {
    path: '/admin/moderation',
    access: ADMIN,
    page: AdminModerationPage,
    copy: ADMIN_COPY,
    nav: [{ area: 'admin', label: 'Moderation', labelKey: 'navigation.admin.moderation', priority: 'primary', icon: 'moderation', mobile: true, description: 'Reported learning content and internal moderation actions.' }],
    meta: { module: 'Admin', status: 'core', purpose: 'Reported learning content and moderation.' },
  },
  {
    // The administrator's home (roleHomePaths) and the System item.
    path: '/admin',
    access: ADMIN,
    page: AdminDashboardPage,
    copy: ADMIN_COPY,
    nav: [{ area: 'admin', label: 'System', labelKey: 'navigation.admin.system', priority: 'primary', icon: 'settings', mobile: true, covers: ['/admin/learning-operations', '/admin/learning-automation'], description: 'Operations overview, learning operations and learning automation.' }],
    meta: { module: 'Admin', status: 'core', purpose: 'Admin operations overview.' },
  },
  { path: '/admin/learning-operations', access: ADMIN, page: LearningOperationsDashboardPage, copy: ADMIN_COPY, titleKey: 'routes.learningOperations.title', meta: { module: 'Admin', status: 'core', purpose: 'Platform learning operations.' } },
  { path: '/admin/learning-automation', access: ADMIN, page: LearningAutomationConsolePage, titleKey: 'routes.learningAutomation.title', meta: { module: 'Admin', status: 'core', purpose: 'Platform learning automation.' } },
  { path: '/admin/account-operations', access: ADMIN, page: AdminAccountOperationsPage, copy: ADMIN_COPY, titleKey: 'routes.accountOperations.title', meta: { module: 'Admin', status: 'core', purpose: 'Account operations queue.' } },
  // #614: one account's usage period, and the accounts whose period ends soon or just ended.
  { path: '/admin/users/:userId/usage-period', access: ADMIN, page: AdminUsagePeriodPage, copy: ADMIN_COPY, titleKey: 'routes.usagePeriod.title', meta: { module: 'Admin', status: 'core', purpose: 'Usage period of one account: extend, change the end date, records.' } },
  { path: '/admin/usage-periods', access: ADMIN, page: AdminEndingUsagePeriodsPage, copy: ADMIN_COPY, titleKey: 'routes.endingUsagePeriods.title', meta: { module: 'Admin', status: 'core', purpose: 'Usage periods ending within two weeks or ended in the last thirty days.' } },
  // Card 134: per-feature health, alarms and deploys; each feature opens its own page.
  {
    path: '/admin/system',
    access: ADMIN,
    page: AdminSystemHealthPage,
    copy: ADMIN_COPY,
    titleKey: 'routes.systemStatus.title',
    // Its own item: behind System it was one click further than anyone looked.
    nav: [{ area: 'admin', label: 'System health', labelKey: 'navigation.admin.systemHealth', priority: 'primary', icon: 'dashboard', description: 'Per-feature status, alarms and deploys.' }],
    meta: { module: 'Admin', status: 'core', purpose: 'System health: per-feature status, alarms, deploys.' },
  },
  { path: '/admin/system/:feature', access: ADMIN, page: AdminSystemFeaturePage, copy: ADMIN_COPY, titleKey: 'routes.systemStatus.title', meta: { module: 'Admin', status: 'core', purpose: 'One feature: series, routes, errors, probes, alarms, usage.' } },
  {
    path: '/admin/analytics',
    access: ADMIN,
    page: AdminAnalyticsPage,
    copy: ADMIN_COPY,
    nav: [{ area: 'admin', label: 'Usage analytics', labelKey: 'navigation.admin.analytics', priority: 'primary', icon: 'analytics', description: 'Active users, feature use, onboarding funnel and retention.' }],
    meta: { module: 'Admin', status: 'core', purpose: 'Usage statistics: active users, feature use, onboarding funnel and retention.' },
  },
]

// ---------------------------------------------------------------------------
// Legacy redirects (#13 point 2): no old student link ends on a 404.
// ---------------------------------------------------------------------------

/*
 * What a conversation id looks like: the backend issues UUIDs; letters,
 * digits, `-` and `_` cover those and anything shorter a test uses. Anything
 * else -- `.`, `..` (which a router resolves to the parent, so `/ask/..` would
 * land on `/`), a slash, an escape -- is treated as no id at all.
 */
const CONVERSATION_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/

/** `/ask`, or `/ask/<id>` when the old link named a conversation. */
export function askPathFor(conversationId: unknown): string {
  // Anything but a string (a number, an object from a malformed payload) is no id.
  const id = typeof conversationId === 'string' ? conversationId.trim() : ''
  return CONVERSATION_ID.test(id) ? `${ASK_PATH}/${id}` : ASK_PATH
}

/**
 * The moderation queue with one case open (#411): `/admin/moderation?case=<id>`,
 * which AdminModerationPage reads, or the queue alone when there is no id. A
 * case id (`mod-<hex>`) has a conversation id's shape.
 */
export function moderationPathFor(caseId: unknown): string {
  const id = typeof caseId === 'string' ? caseId.trim() : ''
  return CONVERSATION_ID.test(id) ? `/admin/moderation?case=${encodeURIComponent(id)}` : '/admin/moderation'
}

/**
 * One account's usage period, `/admin/users/<id>/usage-period` (#614), or the
 * users list when there is no id. An account id has a conversation id's shape.
 */
export function usagePeriodPathFor(userId: unknown): string {
  const id = typeof userId === 'string' ? userId.trim() : ''
  return CONVERSATION_ID.test(id) ? `/admin/users/${id}/usage-period` : '/admin/users'
}

/**
 * A teacher's help request, `/teacher/requests/<id>`, or their request queue
 * when there is no id. The dispatch email links the same address
 * (stoa-backend#141).
 */
export function teacherRequestPathFor(requestId: unknown): string {
  const id = typeof requestId === 'string' ? requestId.trim() : ''
  return CONVERSATION_ID.test(id) ? `/teacher/requests/${id}` : '/teacher'
}

/**
 * The virtual classroom of a conversation's help request (#696),
 * `/classroom/<conversationId>`; a teacher's also names the request they hold,
 * `?request=<requestId>`, which their seat is asked for by. Home when the
 * conversation id is not one; the request is left out when it is not one.
 */
export function classroomPathFor(conversationId: unknown, requestId?: unknown): string {
  const id = typeof conversationId === 'string' ? conversationId.trim() : ''
  if (!CONVERSATION_ID.test(id)) return '/'
  const request = typeof requestId === 'string' ? requestId.trim() : ''
  return CONVERSATION_ID.test(request) ? `/classroom/${id}?request=${encodeURIComponent(request)}` : `/classroom/${id}`
}

/*
 * How an old `/chat` link names a conversation. Today's ChatPage keeps the
 * open conversation in component state only and never writes it to the URL,
 * so no link the app produced carries one. These are the two forms an
 * outside link (a notification, a bookmark, an email) could use; both land
 * on `/ask/:conversationId`, and every other query parameter and the
 * location state (the practice / upload hand-off) ride along.
 */
const CONVERSATION_QUERY = 'conversationId'
const toAsk = ({ params, search }: LegacyRedirectInput) =>
  askPathFor(params.conversationId ?? search.get(CONVERSATION_QUERY))

/**
 * A role's home (roleHomePaths); `/forbidden` for a role the manifest has no
 * home for. Always a path: from react-router 7.18.3 a link or a navigation to
 * undefined throws (#454).
 */
export function homePathFor(role: UserRole): string {
  const area = navAreaForRole(role)
  // Own properties only: `constructor` or `toString` is not a role with a home.
  return Object.prototype.hasOwnProperty.call(roleHomePaths, area) ? roleHomePaths[area] : FORBIDDEN_PATH
}

/*
 * `/assistant` (#104): Ask is the students' only, so a student lands there,
 * as from `/chat`, and every other role at its own home instead of on
 * `/forbidden`.
 */
const toAskOrHome = (input: LegacyRedirectInput) =>
  input.role === undefined || input.role === 'student' ? toAsk(input) : homePathFor(input.role)

/*
 * `/planet/...` became `/map/...` when the planet became a star map (#72
 * point 8). The same segments carry over, read from the address as it
 * arrived (still percent-encoded) and decoded exactly once. A segment that
 * is not a plain id after that one decoding -- `.`, `..`, anything with a
 * `/`, `\` or `%` in it (a double-encoded `%252e%252e` decodes to `%2e%2e`) --
 * or more segments than a star's address has, lands on the home map.
 */
const MAP_SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,127}$/

export function mapPathForLegacyPlanet(pathname: string | undefined): string {
  // Case-insensitive, as React Router matches `/planet/*`: `/Planet/math` lands here too.
  const match = /^\/planet(\/.*)?$/i.exec(pathname ?? '')
  if (!match) return '/'
  const raw = (match[1] ?? '').split('/').filter((segment) => segment !== '')
  if (raw.length === 0 || raw.length > 3) return '/'
  const decoded: string[] = []
  for (const segment of raw) {
    let value: string
    try {
      value = decodeURIComponent(segment)
    } catch {
      return '/'
    }
    if (!MAP_SEGMENT.test(value)) return '/'
    decoded.push(value)
  }
  return `/map/${decoded.map(encodeURIComponent).join('/')}`
}

const toMap = ({ pathname }: LegacyRedirectInput) => mapPathForLegacyPlanet(pathname)

/*
 * The teacher area answered on LEGACY_TEACHER_HOME until #69 renamed the word
 * out of the app. Those addresses went out in activation emails and sit in
 * bookmarks, so each one forwards to its page under the teacher's home
 * instead of ending on a 404. Only the shapes that existed carry their tail
 * over; every other old address lands on the home, so no made-up tail reaches
 * the router. The classroom tails are absent because the online classroom was
 * deleted on 2026-10-09.
 */
const LEGACY_TEACHER_HOME = '/tutor'

const LEGACY_TEACHER_TAILS: readonly RegExp[] = [
  /^\/(availability|profile|learning-automation)$/,
  /^\/requests\/[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/,
]

export function teacherPathForLegacyAddress(pathname: string | undefined): string {
  const home = roleHomePaths.teacher
  // Case-insensitive, as React Router matches the pattern itself.
  const match = new RegExp(`^${LEGACY_TEACHER_HOME}(/.*)?$`, 'i').exec(pathname ?? '')
  if (!match) return home
  const tail = (match[1] ?? '').replace(/\/+$/, '')
  if (tail === '') return home
  return LEGACY_TEACHER_TAILS.some((shape) => shape.test(tail)) ? `${home}${tail}` : home
}

const toTeacher = ({ pathname }: LegacyRedirectInput) => teacherPathForLegacyAddress(pathname)

/*
 * The weekly report email links `/parent/children/<id>/reports/<week>`
 * (stoa-backend `_parent_portal_link`), an address no page ever answered; the
 * report page names the week in its query. The emails already sent keep their
 * link, so it forwards. The week is its Monday, `YYYY-MM-DD`.
 */
const REPORT_WEEK = /^\d{4}-\d{2}-\d{2}$/

/** A day the calendar has: `2026-02-31` has the shape, but no report. */
function isCalendarDay(value: string): boolean {
  if (!REPORT_WEEK.test(value)) return false
  const day = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value)
}

/**
 * A child's weekly report, `/parent/children/<id>/report?week=<Monday>`; the
 * latest one when the week is not a day, and the parent's home when there is
 * no id. A child's id has a conversation id's shape.
 */
export function childReportPathFor(childId: unknown, week?: unknown): string {
  const id = typeof childId === 'string' ? childId.trim() : ''
  if (!CONVERSATION_ID.test(id)) return roleHomePaths.parent
  const day = typeof week === 'string' ? week.trim() : ''
  const report = `/parent/children/${encodeURIComponent(id)}/report`
  return isCalendarDay(day) ? `${report}?week=${encodeURIComponent(day)}` : report
}

const toChildReport = ({ params }: LegacyRedirectInput) => childReportPathFor(params.childId, params.week)

export const legacyRedirects: readonly LegacyRedirect[] = [
  { from: '/planet/*', to: toMap, access: STUDENT, carryContext: true, decision: '#72 §8' },
  { from: `${LEGACY_TEACHER_HOME}/*`, to: toTeacher, access: TEACHER, carryContext: true, decision: '#69 §1' },
  { from: '/parent/children/:childId/reports/:week', to: toChildReport, access: PARENT, decision: '#790' },
  { from: '/learn/*', to: '/', access: STUDENT, decision: '#13 §2' },
  { from: '/dashboard', to: '/', access: STUDENT, decision: '#13 §2' },
  { from: '/practice/*', to: '/', access: STUDENT, decision: '#13 §2' },
  { from: '/question-bank/*', to: '/', access: STUDENT, decision: '#13 §2' },
  { from: '/classroom/*', to: '/', access: STUDENT, decision: '#13 §2' },
  // Learning history is gone (#13 §3); it used to forward to /learn/progress.
  { from: '/learning-history', to: '/', access: STUDENT, decision: '#13 §3' },
  { from: '/chat', to: toAsk, access: STUDENT, carryContext: true, consumes: [CONVERSATION_QUERY], decision: '#13 §2' },
  // The id is taken from the path; a `conversationId` in the query is dropped,
  // so Ask never sees two ids (it reads only the path's).
  { from: '/chat/:conversationId', to: toAsk, access: STUDENT, carryContext: true, consumes: [CONVERSATION_QUERY], decision: '#13 §2' },
  // Open to every role, and signed-out visitors sign in first and come back
  // here (#104): a public prototype page from July 2026 until it forwarded to
  // /chat, so outside links to it may still exist.
  { from: '/assistant', to: toAskOrHome, access: EVERY_ROLE, carryContext: true, consumes: [CONVERSATION_QUERY], decision: '#104' },
  { from: '/profile', to: '/me', access: STUDENT, decision: '#13 §2' },
  // Students change their password on /me (#46), in its password section
  // (#412); everyone else keeps the page here, and so does any account under
  // a forced change (RoleScopedRedirect).
  { from: CHANGE_PASSWORD_PATH, to: ME_PASSWORD_PATH, access: SIGNED_IN, onlyFor: ['student'], decision: '#13 §2' },
]
