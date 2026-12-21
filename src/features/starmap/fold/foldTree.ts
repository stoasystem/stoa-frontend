/*
 * The subject's constellation tree (card 140) with its foundations folded
 * and its far constellations in fog (2026-12-17): which nodes are drawn,
 * where, and what each hangs from. Pure; `ConstellationTree.tsx` draws it.
 *
 * Folded (`constellationFold.ts`): the constellations below the student's
 * year with no evidenced gap go into one "Foundations" glyph by the planet.
 * A constellation whose parent is folded hangs from that glyph. The rows the
 * folded ones left are taken out -- the first row still drawn moves down to
 * the root -- so what is left has the room (spread). Opened, the tree is
 * drawn whole as it was, the folded ones marked as presumed.
 *
 * Fog: drawn where they are, as dim hints (the tree keeps its shape). The
 * horizon chapters sit on a row of their own past the furthest constellation,
 * each across from the middle of the constellations it builds on, at least a
 * column apart, in the fog.
 */
import type { ConstellationBand } from '@/features/starmap/fold/constellationFold'

/** The Foundations glyph's id where a node hangs from it. */
export const FOUNDATIONS = '@foundations'

export type TreeInput = { id: string; parent: string | null; x: number; y: number }

export type PlacedNode = {
  id: string
  x: number
  y: number
  /** What it hangs from as drawn: a node, the Foundations glyph, or null for the planet. */
  from: string | null
  band: ConstellationBand | 'horizon'
}

export type FoldedTree = {
  nodes: PlacedNode[]
  /** How many constellations the Foundations glyph holds; 0 draws no glyph. */
  folded: number
  /** The tallest row drawn, for the row height. */
  tallest: number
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
  const shift = hide && shown.length > 0 ? Math.min(...shown.map((node) => node.y)) : 0
  const fromOf = (node: TreeInput): string | null => {
    if (!node.parent || !byId.has(node.parent)) return null
    return hide && bandOf(node.parent) === 'folded' ? FOUNDATIONS : node.parent
  }
  const nodes: PlacedNode[] = shown.map((node) => ({ id: node.id, x: node.x, y: node.y - shift, from: fromOf(node), band: bandOf(node.id) }))
  const at = new Map(nodes.map((node) => [node.id, node]))
  // Past the furthest constellation, on a row of their own, across from the middle of what they build on, a column apart.
  const beyond = Math.max(0, ...nodes.map((node) => node.y)) + 1
  const placedHorizons = horizons
    .map((horizon) => {
      const zones = horizon.zoneIds.map((id) => at.get(id)).filter((node): node is PlacedNode => node !== undefined)
      return zones.length > 0 ? { id: horizon.id, x: zones.reduce((sum, node) => sum + node.x, 0) / zones.length } : null
    })
    .filter((horizon): horizon is { id: string; x: number } => horizon !== null)
    .sort((a, b) => a.x - b.x)
  for (let i = 1; i < placedHorizons.length; i += 1) placedHorizons[i].x = Math.max(placedHorizons[i].x, placedHorizons[i - 1].x + 1)
  for (const horizon of placedHorizons) nodes.push({ id: horizon.id, x: horizon.x, y: beyond, from: null, band: 'horizon' })
  return { nodes, folded: folded.length, tallest: Math.max(0, ...nodes.map((node) => node.y)) }
}
