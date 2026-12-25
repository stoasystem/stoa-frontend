import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/base/Button'
import { TextField } from '@/components/base/TextField'
import { ROW } from '@/components/base/sizes'
import { useSignOut } from '@/hooks/auth/useSignOut'
import { useAddressContext } from '@/lib/addressForm'
import { deleteAccount } from '@/services/auth/authApi'
import { type CurrentUser, useAuthStore } from '@/store/authStore'

/** Typed the same as `word`, ignoring case and the spaces around it. */
export function confirmsDeletion(typed: string, word: string): boolean {
  const expected = word.trim().toLowerCase()
  return expected !== '' && typed.trim().toLowerCase() === expected
}

/*
 * The account deletes itself (#651): `DELETE /auth/me` (stoa-backend
 * `delete_me`), which takes nothing but the verified token and answers 202
 * with a receipt; the deletion itself runs on the backend afterwards, and only
 * then is the address free again. Every role has it, at the bottom of its own
 * account page: /me, /teacher/profile and /parent/account-operations.
 *
 * Nothing is sent until the reader has typed their own email address (any
 * case), or the fixed word where the account shows none. Accepted, the device
 * is signed out as by the account menu, but without the logout call: the
 * account it would name is being deleted. The way to the sign-in page carries
 * the "accepted" toast. A failure says only that it did not work: the backend's
 * reason is not the reader's to act on.
 */
export function DeleteAccountGroup({ collapsible = false }: { collapsible?: boolean }) {
  const user = useAuthStore((state) => state.user)
  // Nobody signed in has no account to delete.
  return user ? <DeleteAccountForm user={user} collapsible={collapsible} /> : null
}

function DeleteAccountForm({ user, collapsible }: { user: CurrentUser; collapsible: boolean }) {
  const { t } = useTranslation('common')
  const context = useAddressContext()
  const { signOut } = useSignOut()
  const [typed, setTyped] = useState('')
  // 卡 138：学生的 /me 上先只给一个链接，点了才展开确认输入。
  const [open, setOpen] = useState(!collapsible)

  const remove = useMutation({
    mutationFn: deleteAccount,
    onSuccess: () => {
      toast.success(t('me.deleteAccount.accepted', { context }))
      void signOut({ endedOnServer: true })
    },
  })

  const word = user.email.trim() || t('me.deleteAccount.fallbackWord')
  const confirmed = confirmsDeletion(typed, word)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!confirmed || remove.isPending || remove.isSuccess) return
    remove.mutate()
  }

  return (
    <section aria-labelledby="me-delete-account-heading" className="flex flex-col">
      <h2
        id="me-delete-account-heading"
        className="m-0 text-caption uppercase"
        style={{ font: 'var(--t-section)', letterSpacing: 'var(--t-section-tracking)', padding: '0 16px 8px' }}
      >
        {t('me.deleteAccount.heading')}
      </h2>
      <div
        className="flex flex-col gap-4 border border-[color:var(--card-border)] bg-surface"
        style={{ borderRadius: ROW.groupRadius, padding: ROW.paddingX }}
      >
        {/* A teacher has no learning history: their replies stay with the students (stoa-backend `data_catalog`). */}
        <p className="m-0 text-[15px] leading-[1.45] text-ink">
          {user.role === 'teacher'
            ? t('me.deleteAccount.consequencesTeacher', { context })
            : user.role === 'parent'
              ? t('me.deleteAccount.consequencesParent', { context })
              : t('me.deleteAccount.consequences', { context })}
        </p>
        {user.role === 'parent' && (
          <p className="m-0 text-[15px] leading-[1.45] text-ink">{t('me.deleteAccount.parentLinks', { context })}</p>
        )}
        {collapsible && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls="me-delete-account-form"
            onClick={() => setOpen((was) => !was)}
            className="cursor-pointer self-start font-semibold text-red underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            style={{ minHeight: ROW.settings, font: 'var(--t-subhead)', fontWeight: 600 }}
            data-delete-account-open
          >
            {t('me.deleteAccount.open')}
          </button>
        )}
        <form id="me-delete-account-form" hidden={!open} className={open ? 'grid max-w-md gap-4' : 'hidden'} onSubmit={submit} noValidate>
          <TextField
            id="me-delete-account-confirm"
            label={t('me.deleteAccount.confirmLabel', { context, word })}
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value)
              if (remove.isError) remove.reset()
            }}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            disabled={remove.isPending || remove.isSuccess}
          />
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" variant="gray" className="text-red" disabled={!confirmed || remove.isPending || remove.isSuccess}>
              {remove.isPending ? t('me.deleteAccount.deleting') : t('me.deleteAccount.submit')}
            </Button>
            {/* Always mounted, only its text changes: a live region added with its words is not announced (#410). */}
            <p className="m-0 text-[13px] leading-[1.35] text-caption" role="status">
              {remove.isSuccess ? t('me.deleteAccount.accepted', { context }) : null}
            </p>
          </div>
          {remove.isError && (
            <p className="m-0 text-[13px] leading-[1.35] text-red" role="alert">
              {t('me.deleteAccount.failed', { context })}
            </p>
          )}
        </form>
      </div>
    </section>
  )
}
