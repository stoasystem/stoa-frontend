import { type FormEvent, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ActivationSignIn, useSignedInAccount } from '@/components/auth/ActivationSignIn'
import { ActivationDeadLink, ActivationDone, isDeadLink } from '@/components/auth/ActivationStates'
import { SkyEntryButton, SkyField, SkyFieldAlert, SkyNotice } from '@/components/auth/SkyEntryParts'
import { skyLinkClass } from '@/components/auth/skyFields'
import { Button } from '@/components/base/Button'
import {
  useClaimTeacherInvitationMutation,
  useConsumeTeacherInvitationMutation,
} from '@/hooks/teacher/useTeacherApplication'
import { SkyEntrySplit } from '@/layouts/SkyEntryLayout'
import { isCompliantPassword } from '@/lib/validation'
import { toUserFacingError } from '@/lib/userFacingText'
import { useSignOut } from '@/hooks/auth/useSignOut'
import { ApiError } from '@/services/api/httpClient'
import { useAuthStore } from '@/store/authStore'

type ActivationField = 'password' | 'confirm'

export function TeacherActivatePage() {
  const { t } = useTranslation(['auth', 'common', 'errors'])
  const [searchParams] = useSearchParams()
  const token = (searchParams.get('token') || '').trim()
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const userEmail = useAuthStore((state) => state.user?.email)
  const location = useLocation()
  const signedIn = useSignedInAccount()
  const { signOut, isSigningOut } = useSignOut()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [formError, setFormError] = useState<{ message: string; field?: ActivationField } | null>(null)
  const claimMutation = useClaimTeacherInvitationMutation()
  const consumeMutation = useConsumeTeacherInvitationMutation()

  const succeeded = claimMutation.isSuccess || consumeMutation.isSuccess
  const activation = claimMutation.data ?? consumeMutation.data
  // Finishing while signed in activates the invitation for the address that
  // sign-in verified, so that address is the teacher account's (#626).
  const activatedEmail = activation?.email ?? (consumeMutation.isSuccess ? userEmail : undefined)
  const pending = claimMutation.isPending || consumeMutation.isPending
  const requestError = claimMutation.error || consumeMutation.error
  const requestCode = requestError instanceof ApiError ? requestError.code : undefined
  const resumeRequired = requestCode === 'activation_resume_required'
  // A code with a sentence of its own reads that. Any other code, and a refusal
  // with none, reads the generic sentence, or the server's English one for an
  // English reader; the code itself never reaches the screen (#265, #367).
  const requestFallback = requestError ? toUserFacingError(requestError, t('auth:activate.failed')) : null
  const requestErrorText = requestCode
    ? t(`auth:activate.errors.${requestCode}`, { defaultValue: requestFallback })
    : requestFallback
  // A rejected password is the one refusal about a field; the others are
  // about the invitation as a whole.
  const invalidField = formError ? formError.field : requestCode === 'password_rejected' ? 'password' : undefined

  const errorText = formError?.message || requestErrorText || undefined
  /** The error, if it is about this field; it then stands under it. */
  const errorOf = (field: ActivationField) => (invalidField === field ? errorText : undefined)
  // A refused claim says the link is dead for anyone. A refused finish may be
  // about the account signed in, so its two buttons stay.
  const deadClaim = claimMutation.error instanceof ApiError && isDeadLink(claimMutation.error.code)

  function handleClaim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // One claim at a time: the invitation is single use (#791).
    if (pending) return
    if (!isCompliantPassword(password) || password.length < 12) {
      setFormError({ message: t('errors:teacherPasswordRequirements'), field: 'password' })
      return
    }
    if (password !== confirmPassword) {
      setFormError({ message: t('auth:activate.passwordMismatch'), field: 'confirm' })
      return
    }
    setFormError(null)
    claimMutation.mutate({ token, password })
  }

  function handleConsume() {
    if (pending) return
    setFormError(null)
    consumeMutation.mutate(token)
  }

  const eyebrow = t('auth:activate.eyebrow')

  if (succeeded) {
    return (
      <SkyEntrySplit eyebrow={eyebrow} title={t('auth:activate.successTitle')} focusTitle>
        <ActivationDone>{t('auth:activate.success')}</ActivationDone>
        <ActivationSignIn
          activated={{ userId: activation?.userId, email: activatedEmail }}
          signInLabel={t('auth:activate.signIn')}
        />
      </SkyEntrySplit>
    )
  }

  if (!token || deadClaim) {
    return (
      <SkyEntrySplit eyebrow={eyebrow} title={t(token ? 'auth:activate.deadLinkTitle' : 'auth:activate.title')}>
        <ActivationDeadLink afterSubmit={Boolean(token)}>
          {token ? errorText : t('auth:activate.missingToken')}
        </ActivationDeadLink>
      </SkyEntrySplit>
    )
  }

  const generalError = errorText && !invalidField
    ? <SkyFieldAlert id="teacher-activate-error">{errorText}</SkyFieldAlert>
    : null

  return (
    <SkyEntrySplit eyebrow={eyebrow} title={t('auth:activate.title')}>
      <p className="mt-3 mb-0 text-[17px] leading-[1.45] text-[color:var(--on-sky-text-body)]">
        {t('auth:activate.body')}
      </p>

      {isAuthenticated ? (
        <>
          {/* Finishing works only for the address the invitation was sent
              to, so the page says which account it would finish for, and
              lets someone on another account sign out and claim the
              invitation with a password instead, on this same link (#626). */}
          <SkyNotice>
            {signedIn.name
              ? t('auth:activationHandoff.beforeFinish', { current: signedIn.name })
              : t('auth:activationHandoff.beforeFinishUnnamed')}
          </SkyNotice>
          <div className="mt-8 space-y-3">
            {generalError}
            <SkyEntryButton type="button" disabled={pending || isSigningOut} onClick={handleConsume}>
              {pending ? t('common:actions.creatingAccount') : t('auth:activate.finish')}
            </SkyEntryButton>
            <Button
              type="button"
              variant="onSkyPlain"
              fullWidth
              className="h-auto min-h-11 whitespace-normal text-center leading-snug"
              disabled={pending || isSigningOut}
              onClick={() => void signOut({ to: `${location.pathname}${location.search}` })}
            >
              {signedIn.name
                ? t('auth:activationHandoff.signOutFirst', { current: signedIn.name })
                : t('auth:activationHandoff.signOutFirstUnnamed')}
            </Button>
          </div>
        </>
      ) : (
        <form
          className="mt-7 space-y-5"
          // The browser's own prompts follow its language, not the one
          // chosen here, and stopped the submit before the page's own
          // checks ran; those answer instead (#451). `required` stays on
          // the fields for assistive technology.
          noValidate
          onSubmit={handleClaim}
        >
          <SkyField
            id="teacher-password"
            label={t('auth:register.password')}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            error={errorOf('password')}
            hint={t('errors:teacherPasswordRequirements')}
          />
          <SkyField
            id="teacher-password-confirm"
            label={t('auth:activate.confirmPassword')}
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
            error={errorOf('confirm')}
          />
          {generalError}
          <div className="pt-2">
            <SkyEntryButton type="submit" disabled={pending}>
              {pending ? t('common:actions.creatingAccount') : t('auth:activate.submit')}
            </SkyEntryButton>
          </div>
        </form>
      )}

      {resumeRequired && (
        <p className="mt-4 mb-0 text-[15px]">
          {/* The token is encoded for its own query, then the whole path once
              more as `next`: unencoded, a token with `#` or `&` ended there
              once the sign-in decoded `next` (#409). A token of URL-safe
              characters, as invitations carry, reads exactly as before. */}
          <Link
            className={`${skyLinkClass} inline-flex min-h-11 items-center`}
            to={`/login?next=${encodeURIComponent(`/teacher-activate?token=${encodeURIComponent(token)}`)}`}
          >
            {t('auth:activate.resumeSignIn')}
          </Link>
        </p>
      )}
    </SkyEntrySplit>
  )
}
