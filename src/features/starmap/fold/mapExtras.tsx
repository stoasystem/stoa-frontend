/*
 * What the subject's constellation map reads besides the sky (2026-12-17):
 * the student's school year for the fold and the fog, the lighthouses from
 * the profile (stoa-backend#757), and the horizon chapters from the knowledge
 * map (stoa-backend#763). A context whose default is "nothing known": nothing
 * folds, nothing is fogged by year, no lighthouses. The page provides it
 * (`MapExtrasProvider`, where the app's query client is); a map rendered
 * without it -- the bench, most tests -- looks as it did before.
 */
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { horizonChaptersOf, type HorizonChapter } from '@/features/starmap/lighthouse/horizonChapters'
import { lighthousesOf } from '@/features/starmap/lighthouse/contract'
import { schoolYearOf } from '@/features/starmap/fold/schoolYear'
import { useHasSky, useKnowledgeMapQuery } from '@/hooks/practice/useKnowledgeMapQuery'
import { useStudentProfileQuery } from '@/hooks/student/useStudentProfileQuery'

export type MapExtras = {
  /** The student's HarmoS year; null when the profile says none (or is not read). */
  studentYear: number | null
  /** The lighthouses the profile holds, two at most. */
  lighthouses: readonly string[]
  horizonChapters: readonly HorizonChapter[]
  /**
   * Whether Murmi's lighthouse panel shows: only where a page provides these and the profile carries
   * `lighthouses` at all -- a backend without stoa-backend#757 (and the chat, #756) shows no panel.
   */
  provided: boolean
}

const NONE: MapExtras = { studentYear: null, lighthouses: [], horizonChapters: [], provided: false }

const MapExtrasContext = createContext<MapExtras>(NONE)

export function useMapExtras(): MapExtras {
  return useContext(MapExtrasContext)
}

/** Reads the profile and the sky's horizon chapters, for a student. */
export function MapExtrasProvider({ children }: { children: ReactNode }) {
  const student = useHasSky()
  const profile = useStudentProfileQuery({ enabled: student })
  const sky = useKnowledgeMapQuery()
  const grade = profile.data?.grade
  const stored = profile.data
  const skyData = sky.data
  const value = useMemo<MapExtras>(
    () =>
      student
        ? {
            studentYear: schoolYearOf(grade),
            lighthouses: lighthousesOf(stored),
            horizonChapters: horizonChaptersOf(skyData),
            provided: Array.isArray(stored?.lighthouses),
          }
        : NONE,
    [student, grade, stored, skyData],
  )
  return <MapExtrasContext.Provider value={value}>{children}</MapExtrasContext.Provider>
}

/** A fixed value, for the tests and the bench. */
export const MapExtrasValue = MapExtrasContext.Provider
