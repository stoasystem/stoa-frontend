/*
 * A new student's first steps on the home (`/`, the solar system), the same
 * entry as everyone's:
 *
 *   1. the language (#627, `useLanguageFirst`), for an account that never
 *      stored one;
 *   2. "About you" (#591, `useAboutYou`): the year group, this term's
 *      subjects and, with two or more, which one to start with;
 *   3. the galaxy: the planets fade in, Murmi says what they are, and the
 *      planet to start with (`startSubjectOf`) calls with the start beacon.
 *      Over once a planet is chosen (or "Continue learning") or Murmi is sent
 *      away; once per account (`shownOnce`, `galaxyReveal`).
 *   8. back here after the first star lit: the sun's count grows once, and a
 *      line by "Continue learning" says where to pick up. Gone on a click or
 *      after 8 s; once per account (`galaxyBrighter`), only for an account
 *      that was shown step 3.
 *
 * The cards keep their own memory, as on the map before: the server's profile
 * (a language stored, a year group saved) and this tab's "Later". The planets
 * wait behind a card; for a newcomer they also wait while the profile is
 * read, so they never show and then hide again.
 *
 * A star map reached before the cards were done sent the student here
 * (`firstRunGate.ts`): once they are, the student goes back to that address.
 */
import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { firstRunFrom } from '@/features/starmap/onboarding/firstRunGate'
import { isNewcomer } from '@/features/starmap/onboarding/firstLanding'
import { markShown, shownBefore } from '@/features/starmap/onboarding/shownOnce'
import { useAboutYou, type AboutYou } from '@/features/starmap/onboarding/useAboutYou'
import { useLanguageFirst, type LanguageFirst } from '@/features/starmap/onboarding/useLanguageFirst'
import type { StarMap } from '@/features/starmap/model/starMap'
import { useStarMapSource } from '@/features/starmap/starMapSource'
import { useAuthStore } from '@/store/authStore'

/** How long the line by "Continue learning" stays, ms. */
export const BRIGHTER_MS = 8000

export type HomeFirstRun = {
  /** The card up, centred on the home, the planets waiting behind it. */
  card: 'language' | 'aboutYou' | null
  language: LanguageFirst
  aboutYou: AboutYou
  /** `veiled`: the planets wait; `reveal`: they fade in now (they waited); null: drawn as always. */
  stage: 'veiled' | 'reveal' | null
  /** Step 3 is up: Murmi's bubble, and the start planet's beacon. */
  revealing: boolean
  /** Step 3 is over: a planet chosen, "Continue learning", or Murmi sent away. */
  finishReveal: () => void
  /** Step 8 is up: the sun's count grows, and the line by "Continue learning". */
  brighter: boolean
  dismissBrighter: () => void
}

export function useHomeFirstRun(map: Pick<StarMap, 'stars'>, ownerId: string): HomeFirstRun {
  const student = useAuthStore((state) => state.user?.role === 'student')
  const { provisional = false } = useStarMapSource()
  const navigate = useNavigate()
  const location = useLocation()
  const language = useLanguageFirst(student, ownerId)
  const aboutYou = useAboutYou(student, ownerId)

  const card = language.open ? 'language' : !language.hold && aboutYou.grades ? 'aboutYou' : null
  const holding = language.hold || aboutYou.hold
  // A sky drawn from this browser's cache (#757) decides nothing: who is new waits for the server's.
  const newcomer = !provisional && isNewcomer(map)
  const veiled = card !== null || (holding && newcomer)
  const [waited, setWaited] = useState(false)
  if (veiled && !waited) setWaited(true)

  // Sent here from a map before the cards were done: back there once they are.
  const back = firstRunFrom(location.state)
  const settled = !holding && card === null
  useEffect(() => {
    if (back && settled) void navigate(back, { replace: true })
  }, [back, settled, navigate])

  const [revealSeen, setRevealSeen] = useState(() => shownBefore('galaxyReveal', ownerId))
  const revealing = student && settled && !back && newcomer && !revealSeen
  const finishReveal = useCallback(() => {
    markShown('galaxyReveal', ownerId)
    setRevealSeen(true)
  }, [ownerId])

  // Step 8: decided once, on the first sky the server confirms, so it is not taken back mid-way.
  const [brighterDecided, setBrighterDecided] = useState<boolean | null>(null)
  const lit = map.stars.some((star) => star.state === 'lit')
  if (brighterDecided === null && student && settled && !provisional && map.stars.length > 0) {
    setBrighterDecided(lit && shownBefore('galaxyReveal', ownerId) && !shownBefore('galaxyBrighter', ownerId))
  }
  const [brighterGone, setBrighterGone] = useState(false)
  const brighter = brighterDecided === true && !brighterGone
  useEffect(() => {
    if (!brighter) return
    markShown('galaxyBrighter', ownerId)
    const timer = window.setTimeout(() => setBrighterGone(true), BRIGHTER_MS)
    return () => window.clearTimeout(timer)
  }, [brighter, ownerId])
  const dismissBrighter = useCallback(() => setBrighterGone(true), [])

  return {
    card,
    language,
    aboutYou,
    stage: veiled ? 'veiled' : waited ? 'reveal' : null,
    revealing,
    finishReveal,
    brighter,
    dismissBrighter,
  }
}
