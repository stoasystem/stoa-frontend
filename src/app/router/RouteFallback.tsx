import { useTranslation } from 'react-i18next'
import { matchRoutes, useLocation } from 'react-router-dom'
import { pageRoutes, type PageRoute } from '@/app/router/routeManifest'
import { PageSkeleton } from '@/components/common/PageSkeleton'
import { readTabAccount } from '@/lib/tabAccount'
import { normalizeUserRole, useAuthStore } from '@/store/authStore'

const routes = pageRoutes.map((page) => ({ path: page.path, page }))

function forStudentsOnly(access: PageRoute['access']): boolean {
  return access.kind === 'roles' && access.roles.every((role: string) => role === 'student')
}

/** Whether the page at this address is drawn on the sky for this reader (PageRoute.sky). */
function onSky(route: PageRoute | undefined, role: string | undefined, signedOut: boolean): boolean {
  if (!route) return false
  const sky = route.sky ?? (forStudentsOnly(route.access) ? 'forStudents' : undefined)
  if (sky === 'always') return true
  // A role this app does not know, or nobody remembered, is a student, as for the account itself.
  return sky === 'forStudents' && (signedOut || normalizeUserRole(role) === 'student')
}

/**
 * What the router shows while a page's code is on the wire.
 *
 * A page drawn on the night sky waits on the sky, with the dot the sky shows
 * while it reads, like the placeholder index.html shows before the
 * application draws (#985): nobody sees a light skeleton between two dark
 * screens. The route says which pages those are (`sky` in routeManifest.ts).
 * Whose the page is goes by the signed-in account, or while that is read by
 * the role the tab remembers. The pages of teachers, parents and
 * administrators wait on the light skeleton.
 */
export function RouteFallback() {
  const { t } = useTranslation('common')
  const { pathname } = useLocation()
  const signedOut = useAuthStore((state) => !state.accessToken)
  const role = useAuthStore((state) => state.user?.role) ?? (signedOut ? undefined : readTabAccount()?.role)
  const matches = matchRoutes(routes, pathname) ?? []

  if (!onSky(matches[matches.length - 1]?.route.page, role, signedOut)) return <PageSkeleton rows={4} />
  return (
    <div data-surface="sky" className="flex min-h-dvh items-center justify-center bg-sky">
      <div role="status" aria-label={t('a11y.loadingPage')}>
        <span aria-hidden="true" className="block size-3 rounded-full bg-[color:var(--on-sky-text-caption)] opacity-60 motion-safe:animate-pulse" />
        <span className="sr-only">{t('status.loading')}</span>
      </div>
    </div>
  )
}
