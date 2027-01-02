import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button } from '@/components/base/Button'
import { Murmi, type MurmiMood } from '@/components/brand/Murmi'
import { AppLayout } from '@/layouts/AppLayout'
import { SkyEntryLayout } from '@/layouts/SkyEntryLayout'
import { cn } from '@/lib/utils'
import { OrbitScene } from '@/pages/error/OrbitScene'
import { useAuthStore } from '@/store/authStore'

export type RouteErrorKind = 'notFound' | 'forbidden' | 'unauthorized'

const MOOD: Record<RouteErrorKind, MurmiMood> = { notFound: 'watching', forbidden: 'thinking', unauthorized: 'waving' }

/*
 * An address that leads nowhere, is not for this role, or needs a sign-in
 * (#980). Signed in, the reader stays inside the app shell (#411): a student
 * on the sky, everyone else on the light ground, where administrators get no
 * Murmi (#981). Signed out, it is the sign-in page's frame.
 */
export function RouteErrorPage({ kind }: { kind: RouteErrorKind }) {
  const role = useAuthStore((state) => (state.isAuthenticated ? state.user?.role : undefined))

  // "Sign in first" is said to somebody signed out, whatever this tab still holds.
  if (!role || kind === 'unauthorized') {
    return (
      <SkyEntryLayout>
        <main className="flex flex-1 flex-col px-4">
          <SkyError kind={kind} />
        </main>
      </SkyEntryLayout>
    )
  }

  if (role === 'student') {
    return (
      <AppLayout surface="sky">
        {/* The height under the bar, less the shell's own padding. */}
        <div className="flex min-h-[calc(100dvh-150px)] flex-col">
          <SkyError kind={kind} />
        </div>
      </AppLayout>
    )
  }

  const staff = role === 'admin' || role === 'organization_admin'
  return (
    <AppLayout>
      <div className="mx-auto flex min-h-[calc(100dvh-220px)] w-full max-w-[640px] flex-col items-center justify-center gap-6 text-center">
        {!staff && <Murmi mood={MOOD[kind]} size={120} />}
        <ErrorText kind={kind} sky={false} />
      </div>
    </AppLayout>
  )
}

function SkyError({ kind }: { kind: RouteErrorKind }) {
  return (
    <div className="mx-auto grid w-full max-w-[1024px] flex-1 content-start gap-8 pt-6 pb-10 md:grid-cols-[minmax(0,400px)_minmax(0,1fr)] md:content-center md:items-center md:gap-16 md:py-9">
      <ErrorText kind={kind} sky />
      <OrbitScene kind={kind} className="order-first mx-auto w-[min(260px,68vw,38dvh)] md:order-none md:w-[min(440px,100%)]" />
    </div>
  )
}

function ErrorText({ kind, sky }: { kind: RouteErrorKind; sky: boolean }) {
  const { t } = useTranslation('common')
  return (
    <div>
      <h1
        className={cn('m-0 hyphens-auto break-words', sky ? 'text-[color:var(--on-sky-text)]' : 'text-ink')}
        style={{ font: 'var(--t-large)', letterSpacing: 'var(--t-large-tracking)' }}
      >
        {t(`errorPages.${kind}.title`)}
      </h1>
      <p
        className={cn(
          'mt-3 mb-0 max-w-[42ch] text-balance text-[17px] leading-[1.45]',
          sky ? 'text-[color:var(--on-sky-text-body)]' : 'mx-auto text-caption',
        )}
      >
        {t(`errorPages.${kind}.body`)}
      </p>
      <Button
        asChild
        variant={sky ? 'onSky' : 'filled'}
        size={sky ? 'large' : 'regular'}
        lift={sky ? true : 'edge'}
        className={cn('mt-7', !sky && 'min-h-11')}
      >
        <Link to={kind === 'unauthorized' ? '/login' : '/'}>{t(`errorPages.${kind}.action`)}</Link>
      </Button>
    </div>
  )
}
