import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleCheck, Loader2 } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { SkyEntryButton, SkyNotice } from '@/components/auth/SkyEntryParts'
import { skyLinkClass } from '@/components/auth/skyFields'
import { Button } from '@/components/base/Button'
import { ICON } from '@/components/base/sizes'
import { SkyEntrySplit } from '@/layouts/SkyEntryLayout'
import { getPostLoginPath } from '@/lib/authRoutes'
import { ApiError } from '@/services/api/httpClient'
import { resubscribeToEmail, unsubscribeFromEmail } from '@/services/notifications/notificationApi'
import { notificationQueryKeys } from '@/services/notifications/notificationQueryKeys'
import { useAuthStore } from '@/store/authStore'
import type { EmailSubscription, EmailSubscriptionKind } from '@/types/notification'

const KNOWN_KINDS: ReadonlySet<string> = new Set<EmailSubscriptionKind>([
  'weekly_report',
  'dispatch_reminder',
  'notification_digest',
])

type Action = 'unsubscribe' | 'resubscribe'
type Problem = 'invalid' | 'failed'

/*
 * Every refusal of the link is the one `email_unsubscribe_link_invalid`
 * (400): altered, for someone else, for another kind, signed by a key no
 * longer held, or an account deleted since. A token too long for the route is
 * the framework's 422. Neither is helped by trying again, and the page says
 * them as one, as the backend does. Anything else -- no connection, a 5xx --
 * may pass, and is said apart, with a way to try again.
 */
function problemOf(error: unknown): Problem {
  if (error instanceof ApiError && (error.code === 'email_unsubscribe_link_invalid' || error.status === 400 || error.status === 422)) {
    return 'invalid'
  }
  return 'failed'
}

/**
 * `/unsubscribe?token=…`, the link at the foot of a notification email (#621,
 * stoa-backend#363). Public: the token is the credential, and opening the
 * link is the request, so the page unsubscribes at once and offers to undo
 * it with the same token. It never needs a sign-in, and a tab signed in as
 * someone else sends no session (`isPublicAuthPath`).
 *
 * The token stays in the address: it can only switch one kind of email for
 * one person, and a reload then repeats what the link asked for.
 */
export function UnsubscribePage() {
  const { t } = useTranslation('common')
  const [params] = useSearchParams()
  const token = params.get('token')?.trim() ?? ''

  const queryClient = useQueryClient()
  const user = useAuthStore((state) => (state.isAuthenticated ? state.user : null))
  const [result, setResult] = useState<EmailSubscription | null>(null)
  const [pending, setPending] = useState<Action | null>(null)
  const [problem, setProblem] = useState<Problem | null>(token ? null : 'invalid')

  const run = useCallback(
    async (action: Action) => {
      setPending(action)
      setProblem(null)
      try {
        const answer = action === 'unsubscribe' ? await unsubscribeFromEmail(token) : await resubscribeToEmail(token)
        setResult(answer)
        // A signed-in tab's settings switch reads this again, not its cached copy.
        void queryClient.invalidateQueries({ queryKey: notificationQueryKeys.preferences() })
      } catch (error) {
        setProblem(problemOf(error))
      } finally {
        setPending(null)
      }
    },
    [queryClient, token],
  )

  // Once per page: StrictMode's second run of the effect keeps the ref.
  const started = useRef(false)
  useEffect(() => {
    if (!token || started.current) return
    started.current = true
    void run('unsubscribe')
  }, [run, token])

  const kindKey = result && KNOWN_KINDS.has(result.kind) ? result.kind : 'other'
  // What the button does next: undo the state the page shows, or, before any
  // answer, the unsubscribe that failed.
  const next: Action = result && !result.subscribed ? 'resubscribe' : 'unsubscribe'
  const label = !result ? t('emailUnsubscribe.retry') : next === 'resubscribe' ? t('emailUnsubscribe.undo') : t('emailUnsubscribe.again')
  // While a press is out, the button says what is happening (#791).
  const pendingLabel = pending === 'resubscribe' ? t('emailUnsubscribe.undoing') : t('emailUnsubscribe.working')

  const button = {
    disabled: pending !== null,
    'aria-busy': pending !== null || undefined,
    onClick: () => void run(next),
    children: (
      <>
        {pending && (
          <Loader2 aria-hidden="true" size={ICON.rowLeading} strokeWidth={ICON.stroke} className="animate-spin motion-reduce:animate-none" />
        )}
        {pending ? pendingLabel : label}
      </>
    ),
  }

  return (
    <SkyEntrySplit title={t('emailUnsubscribe.title')}>
      {/* One live region, always there, so the outcome is read out: first the
        * wait, then what the link did, then what Undo did. */}
      <div
        role="status"
        aria-busy={pending !== null}
        className="text-[17px] leading-[1.45] text-[color:var(--on-sky-text-body)]"
        data-email-subscription={result ? (result.subscribed ? 'subscribed' : 'unsubscribed') : undefined}
      >
        {pending && !result && <p className="mt-3 mb-0">{t('emailUnsubscribe.working')}</p>}
        {result && (
          <>
            <p className="mt-5 mb-0 flex items-start gap-2.5 font-semibold text-[color:var(--on-sky-text)]">
              <CircleCheck aria-hidden="true" size={22} strokeWidth={1.8} className="mt-px shrink-0 text-[color:var(--lit)]" />
              <span>{t(result.subscribed ? 'emailUnsubscribe.resubscribed.title' : 'emailUnsubscribe.unsubscribed.title')}</span>
            </p>
            <p className="mt-2 mb-0">
              {result.subscribed
                ? t('emailUnsubscribe.resubscribed.body')
                : t(`emailUnsubscribe.unsubscribed.kinds.${kindKey}`)}
            </p>
          </>
        )}
      </div>

      {problem && (
        <SkyNotice role="alert">
          {t(problem === 'invalid' ? 'emailUnsubscribe.invalid' : 'emailUnsubscribe.failed')}
        </SkyNotice>
      )}

      {/* No button for a refused link: nothing it could do would help. Trying
        * again is the page's one filled button; undoing what the link did is a
        * quieter, outlined one. */}
      {problem !== 'invalid' && (result || problem === 'failed') && (
        <div className="mt-7">
          {result ? (
            <Button
              {...button}
              variant="onSkyText"
              size="large"
              fullWidth
              className="border border-[color:var(--on-sky-field-rule)]"
            />
          ) : (
            <SkyEntryButton {...button} />
          )}
        </div>
      )}

      {/* The other email settings are in the app: a way there, signed in or
        * not (#791). */}
      <p className="mt-5 mb-0 text-[15px] leading-[1.45]">
        <Link
          to={user ? getPostLoginPath(user, { search: '' }) : '/login'}
          data-unsubscribe-app-link
          className={`${skyLinkClass} inline-flex min-h-11 items-center`}
        >
          {user ? t('emailUnsubscribe.openApp') : t('emailUnsubscribe.signIn')}
        </Link>
      </p>
    </SkyEntrySplit>
  )
}
