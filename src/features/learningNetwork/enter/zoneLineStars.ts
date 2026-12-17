/*
 * The stars of an entered zone as one line (#831, ADR 0008 decision 1).
 *
 * The order is the zone's `unitIds`: the backend's constellation-zone table
 * (stoa-backend#753) lists a zone's stars in the order they are learnt, the
 * same order the constellation layout's region table gave (card 137). The
 * line has no branches: how zones depend on each other is drawn outside, in
 * the network.
 *
 * A listed star the sky does not have (not on this student's map) is left
 * out rather than drawn without a state.
 */
import type { NetworkZone } from '@/features/learningNetwork/layout/networkInput'
import type { KnowledgeMapStar } from '@/types/practice'

export type ZoneLineStar = {
  unitId: string
  name: string
  state: KnowledgeMapStar['state']
  /** 0..1, from the star's own progress. */
  progress: number
  /** The map's recommended next star, if it is on this line. */
  recommended: boolean
}

export type ZoneLineSummary = { stars: ZoneLineStar[]; lit: number }

type SkyStar = Pick<KnowledgeMapStar, 'unitId' | 'name' | 'state' | 'progress' | 'recommendation'>

export function zoneLine(zone: Pick<NetworkZone, 'unitIds'>, stars: readonly SkyStar[]): ZoneLineSummary {
  const byId = new Map(stars.map((star) => [star.unitId, star]))
  const seen = new Set<string>()
  const line: ZoneLineStar[] = []
  for (const unitId of zone.unitIds) {
    const star = byId.get(unitId)
    if (!star || seen.has(unitId)) continue
    seen.add(unitId)
    line.push({
      unitId,
      name: star.name || unitId,
      state: star.state,
      progress: star.state === 'lit' ? 1 : Math.min(1, Math.max(0, star.progress ?? 0)),
      recommended: star.recommendation !== null && star.recommendation !== undefined,
    })
  }
  return { stars: line, lit: line.filter((star) => star.state === 'lit').length }
}
