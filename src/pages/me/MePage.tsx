/*
 * `/me`, the account page (#13 point 4, built in #46): profile, a student's
 * year group (#154) and answer style (#597), language,
 * notification preferences, the password change and deleting the account
 * (#651). A student's, and the
 * profile page for administrators and the organisation roles, who have no
 * other; teachers and parents keep their own (/teacher/profile,
 * /parent/account-operations).
 * 卡 138：学生的收藏册搬到 /me/album，两页顶部用分段切换互通；其他角色没有收藏册。
 */
import { Check } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useLocation } from 'react-router-dom'
import { PASSWORD_SECTION_ID } from '@/app/router/routeManifest'
import { Avatar } from '@/components/base/Avatar'
import { Button } from '@/components/base/Button'
import { Group, Row } from '@/components/base/Group'
import { ICON, ROW } from '@/components/base/sizes'
import { AnswerStyleGroup } from '@/features/account/AnswerStyleGroup'
import { DeleteAccountGroup } from '@/features/account/DeleteAccountGroup'
import { GradeGroup } from '@/features/account/GradeGroup'
import { NotificationPreferencesGroup } from '@/features/account/NotificationPreferencesGroup'
import { VoiceQuestionsGroup } from '@/features/account/VoiceQuestionsGroup'
import { PasswordChangeFields, passwordChangeStatusKey } from '@/features/account/PasswordChangeFields'
import { usePasswordChange } from '@/features/account/usePasswordChange'
import { CONSTELLATIONS_SECTION_ID } from '@/features/solarSystem/solarHome'
import { languageNameKeys, useChangeLanguage } from '@/hooks/i18n/useChangeLanguage'
import { supportedLanguages } from '@/i18n/languages'
import { SkyBackLink } from '@/components/shell/TopBar'
import { AppLayout } from '@/layouts/AppLayout'
import { useAddressContext } from '@/lib/addressForm'
import { cn } from '@/lib/utils'
import { ALBUM_PATH, MeHeader } from '@/pages/me/MeTabs'
import { type CurrentUser, useAuthStore } from '@/store/authStore'

function LanguageGroup() {
  const { t } = useTranslation('common')
  const { current, changeLanguage } = useChangeLanguage()

  return (
    <Group title={<span id="me-language-heading">{t('me.language.heading')}</span>}>
      <div
        role="radiogroup"
        aria-labelledby="me-language-heading"
        className="flex flex-col [&>*+*]:border-t [&>*+*]:border-hairline"
      >
        {supportedLanguages.map((code) => (
          <label
            key={code}
            lang={code}
            className="flex cursor-pointer items-center hover:bg-ground [&:has(input:focus-visible)]:outline-2 [&:has(input:focus-visible)]:-outline-offset-2 [&:has(input:focus-visible)]:outline-ring"
            style={{ minHeight: ROW.settings, paddingInline: ROW.paddingX, gap: ROW.gap }}
          >
            <input
              type="radio"
              name="me-language"
              value={code}
              checked={current === code}
              onChange={() => changeLanguage(code)}
              className="sr-only"
            />
            <span className="flex-1 text-[15px] leading-[1.35] font-medium text-ink">{t(languageNameKeys[code])}</span>
            {current === code && (
              <Check aria-hidden="true" size={ICON.rowLeading} strokeWidth={ICON.stroke} className="shrink-0 text-accent" />
            )}
          </label>
        ))}
      </div>
    </Group>
  )
}

/** `student`: the sky /me, whose filled buttons are gold (#990); the light /me keeps the accent. */
function PasswordGroup({ student }: { student: boolean }) {
  const { t } = useTranslation(['auth', 'common'])
  const location = useLocation()
  const heading = useRef<HTMLHeadingElement>(null)
  // Its text turns to "Password updated" once the change is through.
  const flow = usePasswordChange({ outcomeRef: heading })

  // The account menu's "Change password" lands here.
  useEffect(() => {
    if (location.hash !== `#${PASSWORD_SECTION_ID}`) return
    heading.current?.scrollIntoView?.({ block: 'start' })
    heading.current?.focus({ preventScroll: true })
  }, [location.hash])

  return (
    <section id={PASSWORD_SECTION_ID} aria-labelledby="me-password-heading" className="flex scroll-mt-20 flex-col">
      <h2
        id="me-password-heading"
        ref={heading}
        tabIndex={-1}
        className="m-0 text-caption uppercase"
        style={{ font: 'var(--t-section)', letterSpacing: 'var(--t-section-tracking)', padding: '0 16px 8px' }}
      >
        {flow.step === 'done' ? t('auth:changePassword.successTitle') : t('common:me.password.heading')}
      </h2>
      <div
        className="flex flex-col gap-4 border border-[color:var(--card-border)] bg-surface"
        style={{ borderRadius: ROW.groupRadius, padding: ROW.paddingX }}
      >
        <p className="m-0 text-[15px] leading-[1.45] text-caption" role="status">
          {t(passwordChangeStatusKey(flow), { email: flow.maskedRecipient, context: flow.context })}
        </p>
        <PasswordChangeFields flow={flow} idPrefix="me-password" primary={student ? 'onSky' : 'filled'} />
        {flow.step === 'done' && (
          <div>
            <Button variant="plain" onClick={flow.reset}>
              {t('common:me.password.again')}
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}

function ProfileGroup({ student }: { student: boolean }) {
  const { t } = useTranslation('common')
  const user = useAuthStore((state) => state.user)
  const context = useAddressContext()
  if (!user) return null
  // Read-only: no endpoint edits a name or an address; an administrator issues the account.
  return (
    <div className={cn('flex flex-col gap-2', student && 'pb-3')}>
      <Group title={t('me.profile.heading')}>
        <Row
          compact
          shrinkTrailing
          title={t('me.profile.name')}
          trailing={<span className="truncate" title={user.name}>{user.name}</span>}
        />
        <Row
          compact
          shrinkTrailing
          title={t('me.profile.email')}
          trailing={<span className="truncate" title={user.email}>{user.email}</span>}
        />
      </Group>
      <p className="m-0 px-4 text-[13px] leading-[1.35] text-caption">{t('me.profile.managed', { context })}</p>
    </div>
  )
}

/** 卡 138：学生的 /me，头部带分段切换，设置按画板排成卡片网格。 */
function StudentMe({ user, title }: { user: CurrentUser; title: string }) {
  const { t } = useTranslation('starmap')
  return (
    <AppLayout surface="sky">
      <div data-surface="sky" data-review-surface className="me-page mx-auto flex w-full flex-col gap-[var(--space-20)]">
        <SkyBackLink to="/" label={t('shell136.galaxy')} />
        <h1 className="sr-only">{title}</h1>
        <MeHeader user={user} />
        <div className="me-cards" data-me-cards>
          <div className="me-col">
            <div className="me-card">
              <ProfileGroup student />
            </div>
            <div className="me-card">
              <GradeGroup />
            </div>
            <div className="me-card">
              <AnswerStyleGroup />
            </div>
          </div>
          <div className="me-col">
            <div className="me-card">
              <LanguageGroup />
            </div>
            <div className="me-card">
              <NotificationPreferencesGroup />
            </div>
            {/* The student's own switch for voice questions (stoa-backend#722). */}
            <div className="me-card">
              <VoiceQuestionsGroup />
            </div>
          </div>
          <div className="me-col">
            <div className="me-card">
              <PasswordGroup student />
            </div>
            <div className="me-card" data-danger>
              <DeleteAccountGroup collapsible />
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  )
}

/** `/me`. */
export function MePage({ titleKey = 'studentRoutes.me.title' }: { titleKey?: string }) {
  const { t } = useTranslation('common')
  const user = useAuthStore((state) => state.user)
  const location = useLocation()
  // /me is open to students, administrators and the organisation roles (#277).
  const context = useAddressContext()

  if (!user) return null
  const student = user.role === 'student'
  // 卡 138：收藏册搬到 /me/album，旧链接与书签 /me#sternbilder 跟过去。
  if (student && location.hash === `#${CONSTELLATIONS_SECTION_ID}`) return <Navigate to={ALBUM_PATH} replace />
  if (student) return <StudentMe user={user} title={t(titleKey, { context })} />

  // Every other role keeps the light page, without the collection.
  return (
    <AppLayout surface="light">
      <div className="mx-auto flex w-full max-w-[640px] flex-col gap-[18px]">
        <h1 className="m-0 text-ink" style={{ font: 'var(--t-large)', letterSpacing: 'var(--t-large-tracking)' }}>
          {t(titleKey, { context })}
        </h1>

        <div className="flex items-center gap-3.5 px-5 pb-1">
          <Avatar name={user.name} size={60} />
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="m-0 truncate text-[20px] leading-[1.3] font-semibold text-ink">{user.name}</p>
            <p className="m-0 truncate text-[14px] leading-[1.3] text-caption">{t(`roles.${user.role}`)}</p>
          </div>
        </div>

        <ProfileGroup student={false} />

        <LanguageGroup />

        <PasswordGroup student={false} />

        {/* Last on the page, for every role that has /me (#651). */}
        <DeleteAccountGroup />
      </div>
    </AppLayout>
  )
}
