import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useStarMapSource } from '@/features/starmap/starMapSource'
import { DEFAULT_SUBJECT_ID, DEMO_STAR_COUNT, fixtureSizeFrom, useStarMap } from '@/features/starmap/useStarMap'
import { homeKind, type HomeKind } from '@/features/solarSystem/solarHome'
import { useAuthStore } from '@/store/authStore'

/**
 * Which home `/` shows, decided once per visit so a sky read again never swaps
 * the page under the student. A read that failed decides nothing: the page says
 * so and offers a retry, and the retry's answer decides. `mapAnswers`: without
 * the solar system the star map is the page, and stays it; otherwise only the
 * solar system decides.
 */
export function useSolarHome(mapAnswers = true): HomeKind {
  const [search] = useSearchParams()
  const student = useAuthStore((state) => state.user?.role === 'student')
  const map = useStarMap(DEFAULT_SUBJECT_ID, fixtureSizeFrom(search, DEMO_STAR_COUNT))
  const { status = 'success' } = useStarMapSource()
  const kind = homeKind({ student, status, map })
  const [decided, setDecided] = useState<HomeKind | null>(null)
  if (decided === null && kind !== 'pending' && status !== 'error' && (mapAnswers || kind === 'galaxy')) setDecided(kind)
  return decided ?? kind
}
