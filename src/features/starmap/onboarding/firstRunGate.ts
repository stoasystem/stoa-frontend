/*
 * The first cards live on the home (`/`, the solar system): the language
 * (#627) and "About you" (#591, with "which one first"). A student who
 * reaches a star map before they are answered or put off -- a link from a
 * notification, an address typed, a bookmark -- is sent to the home to answer
 * them there, and brought back to that address afterwards (`FirstRunReturn`).
 * The map never asks them itself, so nobody is asked twice.
 *
 * Read from the same places the cards decide on: the server's profile (a
 * language stored, a year group the backend can read) and this tab's own
 * "Later" / failed store (sessionStorage, per account). A profile that cannot
 * be read asks nothing and holds nothing up, as the cards themselves have it.
 */
import { asksAboutYou, aboutYouOffHere } from '@/features/starmap/onboarding/useAboutYou'
import { asksLanguage, languageDoneHere } from '@/features/starmap/onboarding/useLanguageFirst'
import { useStudentProfileQuery } from '@/hooks/student/useStudentProfileQuery'
import type { StudentProfile } from '@/types/student'

/** `reading`: the profile is on its way; `ask`: a card is still to answer; `clear`: nothing to ask. */
export type FirstRunState = 'reading' | 'ask' | 'clear'

/** Router state of the home when a star map sent the student there for the first cards. */
export type FirstRunReturn = { firstRunFrom: string }

/** Where the home goes back to once the cards are done, if a map sent the student there. */
export function firstRunFrom(state: unknown): string | null {
  const from = typeof state === 'object' && state !== null ? (state as Partial<FirstRunReturn>).firstRunFrom : undefined
  // Only an address of this app: never another site (react-router 7.18.3 throws on those, #454).
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : null
}

/** Whether a first card still asks `profile` of `ownerId` in this tab. */
export function firstRunAsks(profile: Pick<StudentProfile, 'preferredAnswerLanguage' | 'grade' | 'choices'>, ownerId: string): boolean {
  return (asksLanguage(profile) && !languageDoneHere(ownerId)) || (asksAboutYou(profile) && !aboutYouOffHere(ownerId))
}

export function useFirstRunGate(student: boolean, ownerId: string): FirstRunState {
  const profile = useStudentProfileQuery({ enabled: student })
  if (!student) return 'clear'
  if (profile.isPending) return 'reading'
  if (!profile.data) return 'clear'
  return firstRunAsks(profile.data, ownerId) ? 'ask' : 'clear'
}
