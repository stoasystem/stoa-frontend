import { ErrorBoundary } from 'react-error-boundary'
import { useEffect, useRef, type ErrorInfo, type ReactNode, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { isLoadFailure } from '@/app/chunkReload'
import { retryFailedPageLoads } from '@/app/router/lazyPage'
import { holdsUnsentWork } from '@/app/unsentWork'
import { takeFocusIfLost } from '@/app/router/RouteArrival'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useAddressContext } from '@/lib/addressForm'
import { AppLayout } from '@/layouts/AppLayout'
import { reportFrontendError } from '@/services/monitoring'

/*
 * "Try again" renders the failed part afresh, and a page whose module failed
 * to load loads it again (#272) -- outside a build only: in a build, such a
 * page is offered "Reload page" alone (#447). "Reload page" is there for
 * whatever a fresh render cannot fix.
 */
function Recovery({ onRetry, onSky = false }: { onRetry: () => void; onSky?: boolean }) {
  const { t } = useTranslation('common')
  return (
    <div className="mt-4 flex flex-wrap justify-center gap-2">
      <Button variant={onSky ? 'onSky' : 'default'} onClick={onRetry}>
        {t('actions.tryAgain')}
      </Button>
      <Button variant={onSky ? 'onSkyPlain' : 'plain'} onClick={() => window.location.reload()}>
        {t('errorBoundary.reload')}
      </Button>
    </div>
  )
}

function ErrorFallback({ resetErrorBoundary }: { resetErrorBoundary: () => void }) {
  const { t } = useTranslation('common')
  // Staff and parents read "Sie" / "vous" here too (#277).
  const context = useAddressContext()

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-6 text-foreground">
      <div role="alert" className="max-w-md text-center">
        <h1 className="text-xl font-semibold">{t('errorBoundary.title')}</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {t('errorBoundary.body', { context })}
        </p>
        <Recovery onRetry={resetErrorBoundary} />
      </div>
    </div>
  )
}

// Both boundaries report as the one source the monitoring endpoint knows; the
// report carries the route, which tells a page's failure apart.
function handleError(error: unknown, info: ErrorInfo) {
  const normalizedError = error instanceof Error ? error : new Error('Unknown application error')

  void reportFrontendError(normalizedError, {
    componentStack: info.componentStack,
    source: 'app-error-boundary',
  })
}

export function AppErrorBoundary({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary
      FallbackComponent={ErrorFallback}
      onError={handleError}
      onReset={retryFailedPageLoads}
    >
      {children}
    </ErrorBoundary>
  )
}

/*
 * The page's part of the screen, when the page failed. It stands in the app
 * shell, so the top bar, the navigation and the account menu still work and
 * the reader can go somewhere else.
 *
 * A page whose module or stylesheet failed to load is offered a reload only.
 * "Try again" loaded it again in the same document, which can never work:
 * Chromium keeps a failed import for the document, and Vite never asks again
 * for a stylesheet that failed, so the page came back unstyled (#447).
 */
function PageErrorFallback({ error, resetErrorBoundary }: { error: unknown; resetErrorBoundary: () => void }) {
  return (
    <AppLayout>
      <PageErrorContent error={error} resetErrorBoundary={resetErrorBoundary} />
    </AppLayout>
  )
}

/** What the page's error says and offers, wherever it stands: on the sky, in the sky's colours. */
function PageErrorContent({
  error,
  resetErrorBoundary,
  headingRef,
  onSky = false,
}: {
  error: unknown
  resetErrorBoundary: () => void
  headingRef?: Ref<HTMLHeadingElement>
  onSky?: boolean
}) {
  const { t } = useTranslation('common')
  const loadFailure = isLoadFailure(error)

  return (
    <div role="alert" className="mx-auto max-w-md px-6 py-16 text-center">
      <h1 ref={headingRef} className={cn('text-xl font-semibold', onSky && 'text-[color:var(--on-sky-text)]')}>
        {t('errorBoundary.pageTitle')}
      </h1>
      <p className={cn('mt-2 text-sm leading-6', onSky ? 'text-[color:var(--on-sky-text-body)]' : 'text-caption')}>
        {t(loadFailure ? 'errorBoundary.pageLoadBody' : 'errorBoundary.pageBody')}
      </p>
      {/* What a reload would cost (#1007): the tab held back its own reload for it. */}
      {loadFailure && holdsUnsentWork() && (
        <p className={cn('mt-2 text-sm leading-6', onSky ? 'text-[color:var(--on-sky-text-body)]' : 'text-caption')}>
          {t('errorBoundary.pageLoadUnsent')}
        </p>
      )}
      {loadFailure ? (
        <div className="mt-4 flex justify-center">
          <Button variant={onSky ? 'onSky' : 'default'} onClick={() => window.location.reload()}>
            {t('errorBoundary.reload')}
          </Button>
        </div>
      ) : (
        <Recovery onRetry={resetErrorBoundary} onSky={onSky} />
      )}
    </div>
  )
}

/** The page's error in place of part of a page: it takes focus if the reader's was lost with that part. */
function PartErrorFallback({
  error,
  resetErrorBoundary,
  onSky,
}: {
  error: unknown
  resetErrorBoundary: () => void
  onSky: boolean
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (heading.current) takeFocusIfLost(heading.current)
  }, [])
  return <PageErrorContent error={error} resetErrorBoundary={resetErrorBoundary} headingRef={heading} onSky={onSky} />
}

/**
 * The page's error for one part of a page, with the rest of the page left as
 * it is (#1007): the star map in its planet screen, so Ask beside it keeps
 * what the student typed and the photos they added. It says and offers what
 * the page's error does, and starts over when the reader goes to another
 * address, as that one does.
 */
export function PartErrorBoundary({ children, onSky = false }: { children: ReactNode; onSky?: boolean }) {
  const { pathname } = useLocation()

  return (
    <ErrorBoundary
      fallbackRender={(props) => <PartErrorFallback {...props} onSky={onSky} />}
      onError={handleError}
      onReset={retryFailedPageLoads}
      resetKeys={[pathname]}
    >
      {children}
    </ErrorBoundary>
  )
}

/**
 * One page's error boundary (#272). Before this, the only boundary sat above
 * the router, so one page failing to render replaced the whole application.
 *
 * It sits inside the route guards, so a guard's redirect is never caught
 * here, and it starts over when the reader goes to another address. A page
 * whose module failed loads afresh next time either way: when this boundary
 * stays and its address changes, or when it is left for a route built
 * differently, which replaces it.
 */
export function PageErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  useEffect(() => retryFailedPageLoads, [])

  return (
    <ErrorBoundary
      FallbackComponent={PageErrorFallback}
      onError={handleError}
      onReset={retryFailedPageLoads}
      resetKeys={[pathname]}
    >
      {children}
    </ErrorBoundary>
  )
}
