import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { asksAboutYou } from '@/features/starmap/onboarding/useAboutYou'
import { asksLanguage } from '@/features/starmap/onboarding/useLanguageFirst'
import { useStarMapSource } from '@/features/starmap/starMapSource'
import { DEFAULT_SUBJECT_ID, DEMO_STAR_COUNT, fixtureSizeFrom, useStarMap } from '@/features/starmap/useStarMap'
import { homeKind, type HomeKind } from '@/features/solarSystem/solarHome'
import { useStudentProfileQuery } from '@/hooks/student/useStudentProfileQuery'
import { useAuthStore } from '@/store/authStore'

/** Which home `/` shows, decided once per visit so a sky read again never swaps the page under the student. */
export function useSolarHome(): HomeKind {
  const [search] = useSearchParams()
  const student = useAuthStore((state) => state.user?.role === 'student')
  const map = useStarMap(DEFAULT_SUBJECT_ID, fixtureSizeFrom(search, DEMO_STAR_COUNT))
  const { status = 'success' } = useStarMapSource()
  const profile = useStudentProfileQuery({ enabled: student })
  const asks = profile.data ? asksLanguage(profile.data) || asksAboutYou(profile.data) : false
  const kind = homeKind({ student, status, map, profile: { status: profile.status, asks } })
  const [decided, setDecided] = useState<HomeKind | null>(null)
  if (decided === null && kind !== 'pending') setDecided(kind)
  if (decided) return decided
  // While only the profile is on its way the sky decides: the home is drawn at once,
  // its heading there for focus (#406), and gives way only if the profile asks.
  if (kind === 'pending' && profile.status === 'pending') return homeKind({ student, status, map, profile: { status: 'success', asks: false } })
  return kind
}
