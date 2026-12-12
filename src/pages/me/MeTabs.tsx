/*
 * 卡 138：学生「我的」两页共用的头部。头像、名字、角色 · 年级，
 * 旁边是「星座收藏 · 个人资料」的分段切换，两个链接，当前页带 aria-current。
 */
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router-dom'
import { Avatar } from '@/components/base/Avatar'
import { readableChoice } from '@/components/base/ChoiceSelect'
import { CONSTELLATIONS_PATH } from '@/features/solarSystem/solarHome'
import { useStudentProfileQuery } from '@/hooks/student/useStudentProfileQuery'
import { useAddressContext } from '@/lib/addressForm'
import type { CurrentUser } from '@/store/authStore'
import '@/pages/me/me.css'

export const ALBUM_PATH = CONSTELLATIONS_PATH
export const PROFILE_PATH = '/me'

function useGradeLabel(): string | null {
  const profile = useStudentProfileQuery()
  const choices = profile.data?.choices?.grade ?? []
  const code = readableChoice(choices, profile.data?.grade)
  return choices.find((choice) => choice.code === code)?.label ?? null
}

export function MeTabs() {
  const { t } = useTranslation(['common', 'starmap'])
  const context = useAddressContext()
  return (
    <nav aria-label={t('common:studentRoutes.me.title', { context })} className="me-tabs" data-me-tabs>
      <NavLink to={ALBUM_PATH} end className="me-tab t-label">
        {t('starmap:collection137.title')}
      </NavLink>
      <NavLink to={PROFILE_PATH} end className="me-tab t-label">
        {t('common:me.profile.heading')}
      </NavLink>
    </nav>
  )
}

export function MeHeader({ user }: { user: CurrentUser }) {
  const { t } = useTranslation('common')
  const grade = useGradeLabel()
  return (
    <div className="me-head" data-me-head>
      <div className="flex min-w-0 items-center gap-[var(--space-12)]">
        <Avatar name={user.name} size={60} />
        <div className="flex min-w-0 flex-col gap-[var(--space-4)]">
          <p className="t-title-2 m-0 truncate">{user.name}</p>
          <p className="t-meta m-0 truncate" data-me-role>
            {[t(`roles.${user.role}`), grade].filter(Boolean).join(' · ')}
          </p>
        </div>
      </div>
      <MeTabs />
    </div>
  )
}
