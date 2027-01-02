import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { EmailVerificationPanel } from '@/components/auth/EmailVerificationPanel'
import { SkyFieldAlert } from '@/components/auth/SkyEntryParts'
import { skyInputClass, skyInvalidInputClass, skyLabelClass, skyLinkClass } from '@/components/auth/skyFields'
import { Button } from '@/components/base/Button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { AddressContext } from '@/lib/addressForm'
import { cn } from '@/lib/utils'
import { useLoginMutation } from '@/hooks/auth/useLoginMutation'
import { markLoginSubmitted } from '@/lib/loginTiming'
import { toUserFacingError } from '@/lib/userFacingText'
import { loginErrors } from '@/lib/validation'
import { ApiError } from '@/services/api/httpClient'
import { isEmailVerificationRequiredError } from '@/services/auth/authApi'

/*
 * The sign-in form. It is drawn for the sky (#53): LoginPage is a
 * `data-surface="sky"` surface, and the classes here read the sky tokens,
 * which exist only inside one. What it does -- validation, the request, the
 * verification hand-off, the errors -- is unchanged from before the redesign.
 * `context` is how the page addresses the reader (#241); only its own lines
 * that speak to them follow it.
 */
export function LoginForm({
  initialEmail = '',
  context,
}: { initialEmail?: string; context?: AddressContext } = {}) {
  const { t } = useTranslation(['auth', 'common', 'errors'])
  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const loginMutation = useLoginMutation({ context })
  const passwordField = useRef<HTMLInputElement>(null)
  const verificationBlocked = loginMutation.isError && isEmailVerificationRequiredError(loginMutation.error)

  return (
    <form
      className="space-y-5"
      // The browser's own required-field prompts follow its language, not the
      // one chosen here, so the form's own checks answer instead. `required`
      // stays on the fields for assistive technology.
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (loginMutation.isPending) return
        const found = loginErrors({ email, password }, t, context)
        if (found.email || found.password) {
          setErrors(found)
          return
        }
        setErrors({})
        markLoginSubmitted()
        loginMutation.mutate({ email, password })
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="email" className={skyLabelClass}>{t('auth:register.email')}</Label>
        <Input
          id="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          required
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? 'login-email-error' : undefined}
          className={cn(skyInputClass, errors.email && skyInvalidInputClass)}
        />
        {errors.email && <SkyFieldAlert id="login-email-error">{errors.email}</SkyFieldAlert>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="password" className={skyLabelClass}>{t('auth:register.password')}</Label>
        <Input
          ref={passwordField}
          id="password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          required
          aria-invalid={Boolean(errors.password)}
          aria-describedby={errors.password ? 'login-password-error' : undefined}
          className={cn(skyInputClass, errors.password && skyInvalidInputClass)}
        />
        {errors.password && <SkyFieldAlert id="login-password-error">{errors.password}</SkyFieldAlert>}
        {/* There is no self-service recovery any more: a forgotten password is
            reset by an administrator. Signed in, a password is changed under
            /settings/password. */}
        <p className="pt-1 text-[12px] leading-[1.35] text-[color:var(--on-sky-text-caption)]">
          {t('auth:login.forgotPassword', { context })}
        </p>
      </div>
      {verificationBlocked && (
        <EmailVerificationPanel
          email={email}
          source="login"
          surface="sky"
          // The address is confirmed: back to the form, with the email and
          // password still in it, ready to sign in again (#791).
          onSignIn={() => {
            loginMutation.reset()
            passwordField.current?.focus()
          }}
        />
      )}
      {loginMutation.isError && !verificationBlocked && (
        <SkyFieldAlert>
          {/* The server's sentence for a wrong password is English; the code
              beside it has its own line in the reader's language (#249). */}
          {isInvalidCredentials(loginMutation.error)
            ? t('auth:login.invalidCredentials', { context })
            : toUserFacingError(loginMutation.error, t('auth:login.failed'))}
        </SkyFieldAlert>
      )}
      <Button
        type="submit"
        variant="onSky"
        size="large"
        fullWidth
        disabled={loginMutation.isPending}
        aria-busy={loginMutation.isPending}
      >
        {loginMutation.isPending ? t('common:actions.signingIn') : t('common:actions.signIn')}
      </Button>
      {/* The wait to a usable page is seconds long; say so rather than
          leaving a disabled button as the only sign of progress. */}
      <p className="-mt-2 min-h-5 text-center text-[12px] leading-[1.35] text-[color:var(--on-sky-text-caption)]" role="status" aria-live="polite">
        {loginMutation.isPending ? t('auth:login.signingInStatus', { context }) : ''}
      </p>
      <p className="text-[15px] leading-[1.35] text-[color:var(--on-sky-text-body)]">
        {t('auth:login.needAccount')}{' '}
        {/* A link inside a sentence is white and underlined, so it never
            rests on colour alone (WCAG 1.4.1). */}
        <Link
          className={skyLinkClass}
          to="/register"
        >
          {t('auth:login.howToGetAccount', { context })}
        </Link>
      </p>
    </form>
  )
}

function isInvalidCredentials(error: unknown) {
  return error instanceof ApiError && error.code === 'invalid_credentials'
}
