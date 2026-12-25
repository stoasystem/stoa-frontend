/*
 * Which of the two interface tiers a student gets (ADR 0009): `simple`
 * (小学档, primary years 1 to 6) or `full` (中学档, the interface as it always
 * was). The one place that decides it: a component asks `useInterfaceTier`
 * and never looks at the year group itself.
 *
 *   1. The profile's `interfaceMode`, when it says `simple` or `full`: the
 *      student's own choice.
 *   2. Otherwise -- `auto`, no such field yet (stoa-backend#803), a value this
 *      version cannot read -- the year group: primary is `simple`; everything
 *      else, and no year group, is `full`.
 */
import { useEffect, useMemo } from 'react'
import { useHasSky } from '@/hooks/practice/useKnowledgeMapQuery'
import { useStudentProfileQuery } from '@/hooks/student/useStudentProfileQuery'
import { gradeCodeOf } from '@/lib/displayLabels'
import { readTier, writeTier } from '@/lib/tierMemory'
import { useAuthStore } from '@/store/authStore'
import type { StudentProfile } from '@/types/student'

export type InterfaceTier = 'simple' | 'full'

/**
 * Whether rule 2 looks at the year group. Off until the simple tier's screens
 * are there: until then only a student's own choice gives `simple`. #900 turns it on.
 */
const TIER_FOLLOWS_GRADE: boolean = false

const PRIMARY_GRADE = /^grade_[1-6]_primary$/

/** The tier `profile` says. `followsGrade` is for the tests of rule 2 while it is off. */
export function interfaceTierOf(
  profile: Pick<StudentProfile, 'grade' | 'interfaceMode'>,
  followsGrade = TIER_FOLLOWS_GRADE,
): InterfaceTier {
  const { interfaceMode, grade } = profile
  if (interfaceMode === 'simple' || interfaceMode === 'full') return interfaceMode
  return followsGrade && PRIMARY_GRADE.test(gradeCodeOf(grade) ?? '') ? 'simple' : 'full'
}

/**
 * The tier to draw: the profile's; until it is read, and if it cannot be, the
 * one this browser last saw the account in. With neither, it is `reading`
 * while the year group has a say (a page draws neither tier, its skeleton,
 * rather than one and then the other), and `full` while it has none: then only
 * a student's own choice gives `simple`, and nobody waits for the profile to
 * see the interface they have always had.
 */
export function tierToDraw(
  { profile, read, remembered }: { profile: Pick<StudentProfile, 'grade' | 'interfaceMode'> | undefined; read: boolean; remembered: InterfaceTier | null },
  followsGrade = TIER_FOLLOWS_GRADE,
): InterfaceTier | 'reading' {
  if (profile) return interfaceTierOf(profile, followsGrade)
  return remembered ?? (read || !followsGrade ? 'full' : 'reading')
}

/** Keeps `profile`'s tier for this account's next visit (`lib/tierMemory.ts`). */
export function rememberTier(accountId: string, profile: Pick<StudentProfile, 'grade' | 'interfaceMode'>): void {
  writeTier(accountId, interfaceTierOf(profile), TIER_FOLLOWS_GRADE)
}

/**
 * The signed-in student's tier (`tierToDraw`), or `reading`. It changes under
 * the student only when the profile says otherwise than this browser remembered
 * (chosen on another device). Anyone but a student gets `full` at once; while
 * the account itself is on its way the answer is `reading`.
 */
export function useInterfaceTier(): InterfaceTier | 'reading' {
  const accountOnItsWay = useAuthStore((state) => state.isAuthenticated && !state.user)
  const student = useHasSky()
  const accountId = useAuthStore((state) => state.user?.id)
  const { data, isFetched } = useStudentProfileQuery({ enabled: student })
  const remembered = useMemo(() => (student && accountId ? readTier(accountId, TIER_FOLLOWS_GRADE) : null), [student, accountId])
  useEffect(() => {
    if (student && accountId && data) rememberTier(accountId, data)
  }, [student, accountId, data])
  if (accountOnItsWay) return 'reading'
  if (!student) return 'full'
  // `isFetched`, not `isPending`: trying a failed read again would take the page back to its skeleton.
  return tierToDraw({ profile: data, read: isFetched, remembered })
}
