import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { LOGIN_PATH } from '@/app/router/routeManifest'
import { PageSkeleton } from '@/components/common/PageSkeleton'
import { useAuthStore } from '@/store/authStore'

/**
 * What the router shows while a page's code is on the wire.
 *
 * The sign-in page is drawn on the night sky, and so is the placeholder
 * index.html shows before the application draws (#985): its wait is on the
 * sky too, with the dot the sky shows while it reads, rather than the light
 * skeleton between two dark screens. That is `/login`, and `/` for a tab with
 * no session, which shows the sign-in page there. A tab with a session waits
 * at `/` for its account on AccountLoadStatus, which is on the sky for a
 * student. Every other page waits on the light skeleton, as before.
 */
export function RouteFallback() {
  const { t } = useTranslation('common')
  const { pathname } = useLocation()
  const signedOut = useAuthStore((state) => !state.accessToken)
  const signingIn = pathname === LOGIN_PATH || (pathname === '/' && signedOut)

  if (!signingIn) return <PageSkeleton rows={4} />
  return (
    <div data-surface="sky" className="flex min-h-dvh items-center justify-center bg-sky">
      <div role="status" aria-label={t('a11y.loadingPage')}>
        <span aria-hidden="true" className="block size-3 rounded-full bg-[color:var(--on-sky-text-caption)] opacity-60 motion-safe:animate-pulse" />
        <span className="sr-only">{t('status.loading')}</span>
      </div>
    </div>
  )
}
