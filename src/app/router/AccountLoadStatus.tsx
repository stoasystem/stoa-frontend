import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { routeToPreload } from '@/app/router/preloadWhileAccountLoads'
import { Button } from '@/components/ui/button'
import { useAccountRead } from '@/hooks/auth/accountRead'
import { useSignOut } from '@/hooks/auth/useSignOut'
import { addressContext } from '@/lib/addressForm'
import { readTabAccount } from '@/lib/tabAccount'
import { cn } from '@/lib/utils'
import { normalizeUserRole } from '@/store/authStore'

/**
 * Whether the page this address waits for is one of the student's, on the sky.
 * As the preload has it, a tab that remembers nobody is a student's. The
 * classroom, which a teacher shares, is light.
 */
function useWaitsForSky(): boolean {
  const { pathname } = useLocation()
  const role = readTabAccount()?.role
  const access = routeToPreload(pathname, role)?.access
  return normalizeUserRole(role) === 'student' && access?.kind === 'roles' && !access.roles.includes('teacher')
}

/**
 * What a screen shows while this tab has a session but not yet its account
 * (#250). Loading, also while the session cannot be renewed: that read keeps
 * retrying by itself. Any other failure (a 500, a 403, a malformed answer)
 * is not retried, so it is shown, with a retry and a sign-out; before #250
 * the loading line stayed up for good.
 *
 * Who the tab was is remembered (`readTabAccount`), so staff are addressed
 * formally even though their account could not be read.
 *
 * The student's pages are on the dark sky, so the wait for one is too, rather
 * than a light screen between two dark ones.
 */
export function AccountLoadStatus() {
  const { t } = useTranslation('common')
  const read = useAccountRead()
  const { signOut, isSigningOut } = useSignOut()
  const sky = useWaitsForSky()

  // A read the session could not be renewed for is retried, and stays pending.
  // A read paused offline or in a hidden tab is still under way. Without data
  // a refetch goes back to pending anyway; `fetchStatus` keeps that true if a
  // read ever starts from an error with data (PR #296 audit).
  if (!read.isError || read.fetchStatus !== 'idle') {
    return (
      <div
        role="status"
        data-surface={sky ? 'sky' : undefined}
        className={cn(
          'flex min-h-screen items-center justify-center text-sm',
          sky ? 'bg-sky text-[color:var(--on-sky-text-body)]' : 'bg-ground text-caption',
        )}
      >
        {t('status.loadingAccount')}
      </div>
    )
  }

  return (
    <div
      data-surface={sky ? 'sky' : undefined}
      className={cn('flex min-h-screen items-center justify-center px-4', sky ? 'bg-sky' : 'bg-ground')}
    >
      <div role="alert" className="flex max-w-sm flex-col items-center gap-4 text-center">
        <p className={cn('text-sm', sky ? 'text-on-sky' : 'text-ink')}>
          {t('status.loadFailedAccount', { context: addressContext(readTabAccount()?.role) })}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant={sky ? 'onSky' : 'default'} onClick={() => void read.refetch()}>
            {t('actions.tryAgain')}
          </Button>
          <Button variant={sky ? 'onSkyPlain' : 'plain'} disabled={isSigningOut} onClick={() => void signOut()}>
            {t('actions.logOut')}
          </Button>
        </div>
      </div>
    </div>
  )
}
