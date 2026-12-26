/*
 * The one path of the primary tier's subject map (ADR 0009, #904): at most
 * five constellations of a subject -- two learned, the one being learned, two
 * to come -- in the order the next step goes through the subject
 * (`inStepOrder`, #859): what a constellation needs before it, else by the numbers.
 *
 * What is being learned is the subject's next step (`nextStepOf`, #908), not a
 * second opinion. The other places:
 *
 *   learned  the two fully lit constellations nearest before it; where fewer
 *            stand before it, the nearest after it.
 *   next     two that are not fully lit, the lowest school year first: up to
 *            the student's own year they are all alike, then one year more at
 *            a time. Alike: one with a gap (`constellationFold.ts`) first and
 *            one presumed mastered last, then those after the one being
 *            learned, then those before it. A constellation or a student
 *            without a year counts as the student's own year.
 *
 * With everything lit it is the last five. Pure: nothing here locks anything
 * (ADR 0004); all the others are on the whole map, one press away.
 */
import { inStepOrder, membersOf, nextStepOf, subjectRegionProgress, type RegionProgress } from '@/features/starmap/constellation/regions'
import { foldConstellation, type ConstellationBand } from '@/features/starmap/fold/constellationFold'
import type { StarMap } from '@/features/starmap/model/starMap'

export const JUNIOR_PATH = { learned: 2, next: 2, all: 5 } as const

export type JuniorRole = 'learned' | 'current' | 'next'

export type JuniorStop = {
  regionId: string
  role: JuniorRole
  /** Questions of it were answered wrong, or a star quiz of it lost, and not made good since (`gapEvidence`). */
  gap: boolean
}

export type JuniorPath = {
  stops: JuniorStop[]
  /** Learned ones not shown: the path comes from somewhere. */
  before: boolean
  /** Others still to learn: the path goes on. */
  after: boolean
}

type Candidate = { id: string; index: number; done: boolean; band: ConstellationBand; wentWrong: boolean; yearsAhead: number }

/**
 * `keep`: a constellation that must be on the path, for its lighting moment to
 * play there. One that would not be takes the place furthest from the current.
 */
export function juniorPath(map: Pick<StarMap, 'stars' | 'nebulae' | 'subject'>, subjectId: string, studentYear: number | null, keep: string | null = null): JuniorPath {
  const all = inStepOrder(subjectRegionProgress(map, subjectId))
    .filter((progress: RegionProgress) => progress.total > 0)
    .map(({ region, state }, index): Candidate => {
      const { mainYear, band, gaps } = foldConstellation(region.regionId, membersOf(map, region), studentYear)
      return { id: region.regionId, index, done: state === 'done', band, wentWrong: gaps.some(({ evidence }) => evidence.some((one) => one !== 'unlit_prerequisite')), yearsAhead: mainYear === null || studentYear === null ? 0 : Math.max(0, Math.ceil(mainYear - studentYear)) }
    })
  const currentId = nextStepOf(map, subjectId)?.region?.regionId ?? null
  const current = all.find(({ id }) => id === currentId) ?? null
  const at = current?.index ?? all.length
  const byOrder = (a: Candidate, b: Candidate) => a.index - b.index

  const done = all.filter((one) => one.done)
  const earlier = done.filter(({ index }) => index < at).reverse()
  const later = done.filter(({ index }) => index > at)
  const kept = (list: Candidate[], most: number) => {
    const taken = list.slice(0, most)
    const wanted = list.find(({ id }) => id === keep)
    return (wanted && !taken.includes(wanted) ? [...taken.slice(0, most - 1), wanted] : taken).sort(byOrder)
  }
  const learned = kept([...earlier, ...later], current ? JUNIOR_PATH.learned : JUNIOR_PATH.all)

  const likely = ({ band }: Candidate) => (band === 'gap' ? 0 : band === 'folded' ? 2 : 1)
  const open = all
    .filter((one) => !one.done && one !== current)
    .sort((a, b) => a.yearsAhead - b.yearsAhead || likely(a) - likely(b) || Number(a.index < at) - Number(b.index < at) || byOrder(a, b))
  const next = kept(open, JUNIOR_PATH.next)

  const stop = (role: JuniorRole) => (one: Candidate): JuniorStop => ({ regionId: one.id, role, gap: one.wentWrong })
  return {
    stops: [...learned.map(stop('learned')), ...(current ? [stop('current')(current)] : []), ...next.map(stop('next'))],
    before: done.length > learned.length,
    after: open.length > next.length,
  }
}
