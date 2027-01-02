import { type FormEvent, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ActivationSignIn, ActivationSignedInNotice } from '@/components/auth/ActivationSignIn'
import { ActivationDeadLink, ActivationDone, isDeadLink } from '@/components/auth/ActivationStates'
import { SkyEntryButton, SkyField, SkyFieldAlert } from '@/components/auth/SkyEntryParts'
import { useClaimInvitationMutation } from '@/hooks/admin/useAdminAccounts'
import { SkyEntrySplit } from '@/layouts/SkyEntryLayout'
import { isCompliantPassword } from '@/lib/validation'
import { toUserFacingError } from '@/lib/userFacingText'
import { ApiError } from '@/services/api/httpClient'

type ActivationField = 'password' | 'confirm' | 'dateOfBirth'

// The field a refusal of the claim is about; any other refusal is about the
// invitation as a whole and marks no field.
const REFUSAL_FIELDS: ReadonlyMap<string, ActivationField> = new Map([
  ['password_rejected', 'password'],
  ['date_of_birth_invalid', 'dateOfBirth'],
])

export function ActivateAccountPage() {
  const { t } = useTranslation(['admin', 'auth', 'common', 'errors'])
  const [searchParams] = useSearchParams()
  const token = (searchParams.get('token') || '').trim()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  // Only reaches the server when the invitation did not already carry one; an
  // administrator's record always wins over a self-declared date.
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [formError, setFormError] = useState<{ message: string; field?: ActivationField } | null>(null)
  const claimMutation = useClaimInvitationMutation()
  const dateOfBirthField = useRef<HTMLInputElement>(null)

  const claimCode = claimMutation.error instanceof ApiError ? claimMutation.error.code : undefined
  const refusalField = claimCode ? REFUSAL_FIELDS.get(claimCode) : undefined
  const invalidField = formError ? formError.field : refusalField

  const errorText = formError?.message ?? (claimMutation.error
    ? t(`admin:activation.errors.${claimCode ?? 'unknown'}`, {
        defaultValue: toUserFacingError(claimMutation.error, t('admin:activation.failed')),
      })
    : undefined)
  /** The error, if it is about this field; it then stands under it. */
  const errorOf = (field: ActivationField) => (invalidField === field ? errorText : undefined)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // Enter pressed again while the claim is out would send a second one,
    // which the single-use token then refuses over the first (#791).
    if (claimMutation.isPending) return
    if (!isCompliantPassword(password)) {
      setFormError({ message: t('errors:passwordRequirements'), field: 'password' })
      return
    }
    if (password !== confirmPassword) {
      setFormError({ message: t('admin:activation.passwordMismatch'), field: 'confirm' })
      return
    }
    // A date typed only in part reads as '' and would go as "no date"; only
    // the field's validity tells the two apart (#451).
    if (dateOfBirthField.current?.validity.badInput) {
      setFormError({ message: t('admin:activation.dateOfBirthIncomplete'), field: 'dateOfBirth' })
      return
    }
    setFormError(null)
    claimMutation.mutate({ token, password, dateOfBirth: dateOfBirth.trim() })
  }

  const eyebrow = t('admin:activation.eyebrow')

  if (claimMutation.isSuccess) {
    return (
      <SkyEntrySplit eyebrow={eyebrow} title={t('admin:activation.successTitle')} focusTitle>
        <ActivationDone>{t('admin:activation.success')}</ActivationDone>
        <ActivationSignIn
          activated={{
            userId: claimMutation.data.userId,
            email: claimMutation.data.email,
            label: claimMutation.data.accountNumber,
          }}
          signInLabel={t('admin:activation.signIn')}
        />
      </SkyEntrySplit>
    )
  }

  if (!token || isDeadLink(claimCode)) {
    return (
      <SkyEntrySplit eyebrow={eyebrow} title={t(token ? 'admin:activation.deadLinkTitle' : 'admin:activation.title')}>
        <ActivationDeadLink afterSubmit={Boolean(token)}>
          {token ? errorText : t('admin:activation.missingToken')}
        </ActivationDeadLink>
      </SkyEntrySplit>
    )
  }

  return (
    <SkyEntrySplit eyebrow={eyebrow} title={t('admin:activation.title')}>
      <p className="mt-3 mb-0 text-[17px] leading-[1.45] text-[color:var(--on-sky-text-body)]">
        {t('admin:activation.body')}
      </p>
      {/* The claim does not touch the browser's sign-in; said before it,
          so nobody takes the link for one about the account they are on,
          and after it, with a way to switch (#626). */}
      <ActivationSignedInNotice />
      <form
        className="mt-7 space-y-5"
        // The browser's own prompts follow its language, not the one
        // chosen here, and stopped the submit before the page's own
        // checks ran; those answer instead (#451). `required` stays on
        // the fields for assistive technology.
        noValidate
        onSubmit={submit}
      >
        <SkyField
          id="activation-password"
          label={t('auth:register.password')}
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          error={errorOf('password')}
          hint={t('errors:passwordRequirements')}
        />
        <SkyField
          id="activation-password-confirm"
          label={t('admin:activation.confirmPassword')}
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          required
          error={errorOf('confirm')}
        />
        <SkyField
          ref={dateOfBirthField}
          id="activation-date-of-birth"
          label={t('admin:activation.dateOfBirth')}
          type="date"
          autoComplete="bday"
          value={dateOfBirth}
          onChange={(event) => setDateOfBirth(event.target.value)}
          error={errorOf('dateOfBirth')}
          hint={t('admin:activation.dateOfBirthHint')}
          className="[color-scheme:dark]"
        />
        {errorText && !invalidField && <SkyFieldAlert id="activation-error">{errorText}</SkyFieldAlert>}
        <div className="pt-2">
          <SkyEntryButton type="submit" disabled={claimMutation.isPending}>
            {claimMutation.isPending ? t('common:actions.creatingAccount') : t('admin:activation.submit')}
          </SkyEntryButton>
        </div>
      </form>
    </SkyEntrySplit>
  )
}
