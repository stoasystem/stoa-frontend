import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base/Button'
import { LoginForm } from '@/components/auth/LoginForm'
import { SkyEntryLayout } from '@/layouts/SkyEntryLayout'
import { addressContext } from '@/lib/addressForm'
import { LoginNebula } from '@/pages/login/LoginNebula'
import { prewarmBackend } from '@/services/api/backendPrewarm'
import type { SignOutReason, TabAccount } from '@/lib/tabAccount'

/*
 * The sign-in page (#53): candidate 04, "the night observatory", redrawn with
 * the canvas tokens. The whole page is a sky surface (#13 §7, #18), so the
 * sky tokens exist everywhere inside it: #0A1020 ground, white text at the
 * canvas's four strengths, the white button, a star-gold focus ring, nothing
 * burgundy (the logo is drawn white) and nothing red. Its bar, footer and sky are
 * SkyEntryLayout, shared with the other pages before sign-in (#980).
 *
 * Desktop: the form flush left, a small nebula on the right where the
 * candidate drew its orbit diagram (#72: the star map replaced the planet),
 * with the caption under a hairline. Phone: the form first, the nebula
 * small beside the caption below it.
 *
 * Signing in itself is LoginForm's, unchanged; this page only places it.
 * A tab whose session ended says whose it was and has the form ready for that
 * account, with a way out to another (#217). A tab that last showed somebody
 * else than the account the browser is signed in as now says who that is and
 * offers to continue as them, or to sign in as someone else (#320). An
 * account just activated arrives with its address already in the form (#626).
 *
 * As it opens, the page wakes the backend, so a cold start happens while the
 * visitor types rather than after Sign in (#601, backendPrewarm).
 */

export type LoginMode =
  /** `email` opens the form on an address, as after an activation (#626); `justActivated` greets that account as new (#980). */
  | { kind: 'signIn'; email?: string; justActivated?: boolean }
  | {
      kind: 'switched'
      /** Who the browser is signed in as now. */
      account: TabAccount
      /** Who this tab last showed. */
      previous: TabAccount
      onContinue: () => void
      onSignInOther: () => void
    }
  | {
      kind: 'reauth'
      reason: Exclude<SignOutReason, 'signed-out'>
      account: TabAccount
      onSignInOther: () => void
    }

export function LoginPage({ mode = { kind: 'signIn' } }: { mode?: LoginMode } = {}) {
  const heading =
    mode.kind === 'switched'
      ? { eyebrow: 'auth:switched.eyebrow', title: 'auth:switched.title', subtitle: 'auth:switched.subtitle' }
      : mode.kind === 'reauth'
        ? {
            eyebrow: 'auth:reauth.eyebrow',
            title: mode.reason === 'expired' ? 'auth:reauth.expiredTitle' : 'auth:reauth.elsewhereTitle',
            subtitle: 'auth:reauth.subtitle',
          }
        : mode.justActivated
          ? { eyebrow: 'auth:login.eyebrow', title: 'auth:activate.loginTitle', subtitle: 'auth:activate.loginSubtitle' }
          : { eyebrow: 'auth:login.eyebrow', title: 'auth:login.title', subtitle: 'auth:login.subtitle' }
  const name = mode.kind !== 'signIn' ? (mode.account.name ?? mode.account.email) : undefined
  const previous = mode.kind === 'switched' ? (mode.previous.name ?? mode.previous.email) : undefined
  // A page that knows whose sign-in it is speaks to staff formally (#241).
  const context = mode.kind === 'reauth' ? addressContext(mode.account.role) : undefined
  const { t } = useTranslation(['auth', 'common'])
  useEffect(() => {
    prewarmBackend()
  }, [])

  return (
    <SkyEntryLayout>
      <main className="mx-auto grid w-full max-w-[1120px] flex-1 content-start gap-10 px-4 pt-4 pb-10 md:grid-cols-[minmax(0,360px)_minmax(0,1fr)] md:content-center md:items-center md:gap-[clamp(48px,8vw,120px)] md:px-12 md:py-9">
        <section aria-labelledby="login-title" className="w-full max-w-[420px] md:max-w-none">
          <p className="m-0 text-[13px] leading-[1.3] font-medium tracking-[0.4px] text-[color:var(--on-sky-text-caption)] uppercase">
            {t(heading.eyebrow)}
          </p>
          <h1
            id="login-title"
            className="mt-3 mb-0 text-[color:var(--on-sky-text)]"
            style={{ font: 'var(--t-large)', letterSpacing: 'var(--t-large-tracking)' }}
          >
            {t(heading.title, { name })}
          </h1>
          <p className="mt-3 mb-0 text-[17px] leading-[1.45] text-[color:var(--on-sky-text-body)]">
            {t(heading.subtitle, { context, previous })}
          </p>
          <div className="mt-8">
            {mode.kind === 'switched' ? (
              <div className="space-y-3">
                <Button type="button" variant="onSky" fullWidth onClick={mode.onContinue}>
                  {t('auth:switched.continue', { name })}
                </Button>
                <Button type="button" variant="onSkyPlain" fullWidth onClick={mode.onSignInOther}>
                  {t('auth:login.signInOther')}
                </Button>
              </div>
            ) : mode.kind === 'reauth' ? (
              <div className="space-y-3">
                <LoginForm initialEmail={mode.account.email} context={context} />
                <Button type="button" variant="onSkyPlain" fullWidth onClick={mode.onSignInOther}>
                  {t('auth:login.signInOther')}
                </Button>
              </div>
            ) : (
              // The greeting of a new account is formal, as its activation page was.
              <LoginForm initialEmail={mode.email} context={mode.justActivated ? 'formal' : undefined} />
            )}
          </div>
        </section>

        {/* On a phone the nebula opens the page, above the heading, as the sky
          * does beside the form on a desktop; under the form it decorated
          * nothing (#185 review). The caption would stand against the heading
          * there, so it is the desktop's only. */}
        <div className="order-first -mb-4 flex justify-center md:order-none md:mb-0 md:max-w-none md:flex-col md:items-stretch md:gap-0">
          <LoginNebula className="w-[min(220px,60vw)] shrink-0 md:mx-auto md:w-[min(360px,100%)]" />
          <p
            className="m-0 hidden border-[color:var(--sky-glass-border)] text-[17px] md:block leading-[1.3] font-semibold tracking-[-0.2px] text-[color:var(--on-sky-text-body)] md:mt-8 md:border-t md:pt-6 md:text-[22px] md:leading-[1.25] md:tracking-[-0.3px]"
          >
            {t('auth:login.skyCaption')}
          </p>
        </div>
      </main>
    </SkyEntryLayout>
  )
}
