/*
 * The seam for the root-fold rule (#832): which root zones stay out of the
 * fold because they are gaps with evidence.
 *
 * The rule lives on its own branch (`foldRoots` in
 * `src/features/learningNetwork/rootFold.ts`, PR #837) and waits on
 * stoa-backend#762 for wrong-answer evidence. Until it lands the page folds
 * every root zone: no zone is a gap. When it lands, this function returns
 * `foldRoots({ zones, stars, studentYear }).outside` and nothing else on the
 * page changes -- the layout already reads `rootGapZoneIds`.
 */
import type { NetworkZone } from '@/features/learningNetwork/layout/networkInput'
import type { KnowledgeMapStar } from '@/types/practice'

export type RootGapInput = {
  zones: readonly NetworkZone[]
  stars: readonly KnowledgeMapStar[]
  studentYear: number | null
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the seam takes what #832 will read.
export function rootGapZoneIds(_input: RootGapInput): string[] {
  return []
}
