/**
 * What the avatar menu offers each role (#13 point 4, #46).
 *
 * Fixed items for everybody: Profile, Language, Help, Sign out; teachers and
 * parents also get Change password, which nobody else needs because their
 * profile page already holds it. A role's extra items sit between Help and Sign out: the student's
 * "Assignments" (#400) and the parent's "Billing and payments". Every link
 * must be a route the manifest registers, and an entry whose route is not
 * registered is left out: billing is withdrawn (card 007), so the parent's
 * extra stays hidden until its routes come back. An account under a forced
 * password change gets no page but Help (AccountMenu, #412).
 */
import { matchPath } from 'react-router-dom'
import { CHANGE_PASSWORD_PATH, pageRoutes, type AppNavArea } from '@/app/router/routeManifest'

export const HELP_PATH = '/support'

/*
 * Profile per role. The student's is /me. A teacher has /teacher/profile; a
 * parent's account page is the account-operations page. Administrators and
 * the organisation roles have no profile page of their own, so theirs is /me
 * too (#46), which the manifest opens to them.
 */
const PROFILE_PATHS: Record<AppNavArea, string | null> = {
  student: '/me',
  teacher: '/teacher/profile',
  parent: '/parent/account-operations',
  admin: '/me',
  organization: '/me',
}

/*
 * The Profile item's label. A parent's account page is "Account and family"
 * in its header, its breadcrumb, its document title and the dashboard row, so
 * the menu calls it that too, with the page's own title key (#790). Everyone
 * else's is "Profile".
 */
const PROFILE_LABEL_KEYS: Record<AppNavArea, string> = {
  student: 'navigation.profile',
  teacher: 'navigation.profile',
  parent: 'routes.parentAccountOperations.title',
  admin: 'navigation.profile',
  organization: 'navigation.profile',
}

/*
 * Whoever has /me changes the password there (#13 point 2, #46), in the
 * profile the menu already opens, so the menu has no separate item for them:
 * it would be the Profile item twice. Teachers and parents keep
 * /settings/password, which their profile pages do not hold. /settings/password
 * still sends a student to /me#password, except under a forced change, which
 * only ever happens there.
 */
const PASSWORD_PATHS: Record<AppNavArea, string | null> = {
  student: null,
  teacher: CHANGE_PASSWORD_PATH,
  parent: CHANGE_PASSWORD_PATH,
  admin: null,
  organization: null,
}

export type AccountMenuExtra = { key: string; labelKey: string; to: string }

/*
 * Assignments: the work a teacher or administrator set the student. The
 * backend sends no notification for it, so without this item nothing led
 * there (#400).
 *
 * Billing and payments: one item, opening /billing. /billing/payment-settings
 * is not a second item and not a submenu: the billing page links to it (its
 * "Manage billing" button), so the menu keeps its one extra row (decided in
 * #46). Neither route may carry a `nav` entry in the manifest.
 */
const EXTRAS: Record<AppNavArea, readonly AccountMenuExtra[]> = {
  student: [{ key: 'assignments', labelKey: 'accountMenu.assignments', to: '/assignments' }],
  teacher: [],
  parent: [{ key: 'billing', labelKey: 'accountMenu.billing', to: '/billing' }],
  admin: [],
  organization: [],
}

/** A link's path without its `#section`, which the router never sees. */
export function pathOf(to: string): string {
  const hash = to.indexOf('#')
  return hash === -1 ? to : to.slice(0, hash)
}

/** Whether the router answers `path` with a page of its own (not the catch-all). */
export function isRegisteredPage(path: string): boolean {
  const pathname = pathOf(path)
  return pageRoutes.some((route) => route.path !== '*' && matchPath({ path: route.path, end: true }, pathname) !== null)
}

export type AccountMenuTargets = {
  profile: string | null
  /** The common-namespace key the Profile item shows. */
  profileLabelKey: string
  password: string | null
  help: string
  extras: readonly AccountMenuExtra[]
}

export function accountMenuFor(
  area: AppNavArea,
  isRegistered: (path: string) => boolean = isRegisteredPage,
): AccountMenuTargets {
  const profile = PROFILE_PATHS[area]
  return {
    profile: profile && isRegistered(profile) ? profile : null,
    profileLabelKey: PROFILE_LABEL_KEYS[area],
    password: PASSWORD_PATHS[area],
    help: HELP_PATH,
    extras: EXTRAS[area].filter((extra) => isRegistered(extra.to)),
  }
}
