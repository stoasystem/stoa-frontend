/*
 * One route of a subject (stoa-frontend#859) with its foundations folded and
 * its far constellations in fog (2026-12-17): which of its constellations are
 * drawn, and what each hangs from. Pure; `ConstellationTree.tsx` draws it.
 *
 * Folded (`constellationFold.ts`): the constellations below the student's
 * year with no evidenced gap go into one "Foundations" glyph by the planet.
 * A constellation whose parent is folded hangs from that glyph. Opened, the
 * route is drawn whole, the folded ones marked as presumed.
 *
 * They stay in the order given, the one they are learnt in; the planets are put
 * on their orbits from it (`orbitLayout.ts`). The horizon chapters come last: each while one of its
 * constellations is drawn, here or, not being folded, on the route it is on.
 */
import type { ConstellationBand } from '@/features/starmap/fold/constellationFold'

/** The Foundations glyph's id where a node hangs from it. */
export const FOUNDATIONS = '@foundations'

export type TreeInput = { id: string; parent: string | null }

export type PlacedNode = {
  id: string
  /** What it hangs from as drawn: a node, the Foundations glyph, or null for the planet. */
  from: string | null
  band: ConstellationBand | 'horizon'
}

export type FoldedTree = {
  nodes: PlacedNode[]
  /** How many constellations the Foundations glyph holds; 0 draws no glyph. */
  folded: number
}

export function foldTree(
  tree: readonly TreeInput[],
  bandOf: (id: string) => ConstellationBand,
  open: boolean,
  horizons: readonly { id: string; zoneIds: readonly string[] }[] = [],
): FoldedTree {
  const byId = new Map(tree.map((node) => [node.id, node]))
  const folded = tree.filter((node) => bandOf(node.id) === 'folded')
  const hide = !open && folded.length > 0
  const shown = hide ? tree.filter((node) => bandOf(node.id) !== 'folded') : [...tree]
  const fromOf = (node: TreeInput): string | null => {
    if (!node.parent || !byId.has(node.parent)) return null
    return hide && bandOf(node.parent) === 'folded' ? FOUNDATIONS : node.parent
  }
  const nodes: PlacedNode[] = shown.map((node) => ({ id: node.id, from: fromOf(node), band: bandOf(node.id) }))
  const drawnIds = new Set(shown.map((node) => node.id))
  for (const { id, zoneIds } of horizons) if (zoneIds.some((zone) => drawnIds.has(zone) || (!byId.has(zone) && bandOf(zone) !== 'folded'))) nodes.push({ id, from: null, band: 'horizon' })
  return { nodes, folded: folded.length }
}
