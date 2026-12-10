/*
 * `/me`, the account page (#13 point 4, built in #46): profile, a student's
 * year group (#154) and answer style (#597), language,
 * notification preferences, the password change and deleting the account
 * (#651). A student's, and the
 * profile page for administrators and the organisation roles, who have no
 * other; teachers and parents keep their own (/teacher/profile,
 * /parent/account-operations).
 */
import { Check } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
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
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { planetOrMoon } from '@/features/solarSystem/subjectPlanet'
import { CONSTELLATIONS_SECTION_ID } from '@/features/solarSystem/solarHome'
import { languageNameKeys, useChangeLanguage } from '@/hooks/i18n/useChangeLanguage'
import { useKnowledgeMapQuery } from '@/hooks/practice/useKnowledgeMapQuery'
import { supportedLanguages } from '@/i18n/languages'
import { SkyBackLink } from '@/components/shell/TopBar'
import { AppLayout } from '@/layouts/AppLayout'
import { useAddressContext } from '@/lib/addressForm'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'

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

function PasswordGroup() {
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
        <PasswordChangeFields flow={flow} idPrefix="me-password" />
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


type Sky = NonNullable<ReturnType<typeof useKnowledgeMapQuery>['data']>

/** The topics of a subject whose every star is lit, in their order. */
function collectedTopics(sky: Sky, subjectId: string) {
  return (sky.nebulae ?? [])
    .filter((nebula) => nebula.subjectId === subjectId)
    .sort((a, b) => a.order - b.order)
    .filter((nebula) => {
      const stars = (sky.stars ?? []).filter((star) => star.nebulaId === nebula.topicId)
      return stars.length > 0 && stars.every((star) => star.state === 'lit')
    })
}

/**
 * A student's collection (card 136): each subject a planet with its stars
 * lit, and under it the topics lit through. Read from the sky the map reads.
 */
function ConstellationCollection() {
  const { t } = useTranslation('common')
  const location = useLocation()
  const heading = useRef<HTMLHeadingElement>(null)
  const query = useKnowledgeMapQuery()

  // The home's sun lands here.
  useEffect(() => {
    if (location.hash !== `#${CONSTELLATIONS_SECTION_ID}`) return
    heading.current?.scrollIntoView?.({ block: 'start' })
    heading.current?.focus({ preventScroll: true })
  }, [location.hash])
  const sky = query.data
  const caption = 'm-0 text-[15px] leading-[1.45] text-caption'

  let body: ReactNode
  if (query.isLoading) body = <p className={caption}>{t('me136.loading')}</p>
  else if (!sky) body = query.isError ? <p className={caption}>{t('me136.failed')}</p> : null
  else {
    const all = sky.galaxies ?? []
    const enrolled = all.filter((galaxy) => galaxy.enrolled)
    const galaxies = enrolled.length > 0 ? enrolled : all
    body = (
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {galaxies.map((galaxy) => {
          const topics = collectedTopics(sky, galaxy.subjectId)
          const share = galaxy.total > 0 ? Math.round((galaxy.lit / galaxy.total) * 100) : 0
          return (
            <li
              key={galaxy.subjectId}
              data-me-subject={galaxy.subjectId}
              className="flex flex-col gap-3 rounded-[var(--corner-card)] border border-[color:var(--card-border)] bg-surface p-4 shadow-[var(--shadow-hard)]"
            >
              <div className="flex items-center gap-3">
                <PlanetGlyph body={planetOrMoon(galaxy.subjectId)} size="var(--control-h)" />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="m-0 truncate text-[17px] font-bold text-ink">{galaxy.name}</h3>
                    <span className="shrink-0 text-[13px] text-caption">
                      {t('me136.summary', { lit: galaxy.lit, total: galaxy.total })}
                    </span>
                  </div>
                  <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-fill">
                    <span className="block h-full rounded-full bg-lit" style={{ width: `${share}%` }} />
                  </span>
                </div>
              </div>
              {topics.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <p className="m-0 text-[13px] font-semibold text-caption">{t('me136.collected')}</p>
                  <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                    {topics.map((topic) => (
                      <li
                        key={topic.topicId}
                        data-me-collected={topic.topicId}
                        className="rounded-full border border-[color:var(--lit)] px-3 py-1 text-[14px] font-semibold text-ink"
                      >
                        {topic.name}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p data-me-collected-empty className={caption}>
                  {t('me136.empty')}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <section id={CONSTELLATIONS_SECTION_ID} aria-labelledby="me-collection-heading" data-me-collection className="flex scroll-mt-20 flex-col gap-3">
      <h2 id="me-collection-heading" ref={heading} tabIndex={-1} className="m-0 scroll-mt-20 text-[22px] font-bold leading-[1.25] text-ink">
        {t('me136.heading')}
      </h2>
      {body}
    </section>
  )
}

/** `/me`. */
export function MePage({ titleKey = 'studentRoutes.me.title' }: { titleKey?: string }) {
  const { t } = useTranslation(['common', 'starmap'])
  const user = useAuthStore((state) => state.user)
  // /me is open to students, administrators and the organisation roles (#277).
  const context = useAddressContext()

  if (!user) return null
  const student = user.role === 'student'

  // A student's /me is on the sky with the rest of their side (card 136); the
  // review's remap points the settings' light names at their sky values.
  // Every other role keeps the light page.
  return (
    <AppLayout surface={student ? 'sky' : 'light'}>
      <div
        data-surface={student ? 'sky' : undefined}
        data-review-surface={student || undefined}
        className={cn('mx-auto flex w-full flex-col gap-[18px]', student ? 'max-w-3xl' : 'max-w-[640px]')}
      >
        {student && <SkyBackLink to="/" label={t('starmap:shell136.galaxy')} />}
        {/* 卡 137：学生的标题层级走天空的 t-* 类，其他角色保持原样 */}
        {student ? (
          <h1 className="t-display m-0">{t(titleKey, { context })}</h1>
        ) : (
          <h1 className="m-0 text-ink" style={{ font: 'var(--t-large)', letterSpacing: 'var(--t-large-tracking)' }}>
            {t(titleKey, { context })}
          </h1>
        )}

        <div className="flex items-center gap-3.5 px-5 pb-1">
          <Avatar name={user.name} size={60} />
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className={cn('m-0 truncate', student ? 't-title-2' : 'text-[20px] leading-[1.3] font-semibold text-ink')}>{user.name}</p>
            <p className={cn('m-0 truncate', student ? 't-meta' : 'text-[14px] leading-[1.3] text-caption')}>{t(`roles.${user.role}`)}</p>
          </div>
        </div>

        {student && <ConstellationCollection />}

        {/* Read-only: no endpoint edits a name or an address; an administrator issues the account. */}
        <div className="flex flex-col gap-2">
          <Group title={t('me.profile.heading')}>
            <Row compact title={t('me.profile.name')} trailing={<span className="truncate">{user.name}</span>} />
            <Row compact title={t('me.profile.email')} trailing={<span className="truncate">{user.email}</span>} />
          </Group>
          <p className="m-0 px-4 text-[13px] leading-[1.35] text-caption">{t('me.profile.managed', { context })}</p>
        </div>

        {user.role === 'student' && <GradeGroup />}

        {/* The student's own: administrators and the organisation roles see no answer style (#597). */}
        {user.role === 'student' && <AnswerStyleGroup />}

        <LanguageGroup />

        {user.role === 'student' && <NotificationPreferencesGroup />}

        {/* The student's own switch for voice questions (stoa-backend#722). */}
        {user.role === 'student' && <VoiceQuestionsGroup />}

        <PasswordGroup />

        {/* Last on the page, for every role that has /me (#651). */}
        <DeleteAccountGroup />
      </div>
    </AppLayout>
  )
}
