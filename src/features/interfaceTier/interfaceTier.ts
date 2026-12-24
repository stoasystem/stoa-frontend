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
import { useHasSky } from '@/hooks/practice/useKnowledgeMapQuery'
import { useStudentProfileQuery } from '@/hooks/student/useStudentProfileQuery'
import { gradeCodeOf } from '@/lib/displayLabels'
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
 * The signed-in student's tier, or `reading` while the account or its profile
 * is on its way: a page then draws neither tier (its skeleton), rather than
 * one and then the other. Anyone but a student gets `full` at once, and so
 * does a student whose profile could not be read, which holds nothing up.
 */
export function useInterfaceTier(): InterfaceTier | 'reading' {
  const accountOnItsWay = useAuthStore((state) => state.isAuthenticated && !state.user)
  const student = useHasSky()
  const profile = useStudentProfileQuery({ enabled: student })
  if (accountOnItsWay) return 'reading'
  if (!student) return 'full'
  if (profile.data) return interfaceTierOf(profile.data)
  // Not `isPending`: trying a failed read again would take the page back to its skeleton.
  return profile.isFetched ? 'full' : 'reading'
}
