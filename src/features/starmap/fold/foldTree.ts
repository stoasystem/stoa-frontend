/*
 * The subject's constellation tree (card 140) with its foundations folded
 * and its far constellations in fog (2026-12-17): which nodes are drawn,
 * where, and what each hangs from. Pure; `ConstellationTree.tsx` draws it.
 *
 * Folded (`constellationFold.ts`): the constellations below the student's
 * year with no evidenced gap go into one "Foundations" glyph by the planet.
 * A constellation whose parent is folded hangs from that glyph. Opened, the
 * tree is drawn whole, the folded ones marked as presumed.
 *
 * Placed (2026-12-22, the user: tidier, and every constellation named): a
 * tidy tree of what is drawn, so folding leaves no holes. `y` is how many
 * branches it sits from the start; `x` is its place across, a slot of its own
 * for each leaf and a parent in the middle of its children, so nothing shares
 * a line with a leaf's name and no two branches cross. `row` is its line when
 * the tree is written as an outline (phones).
 *
 * The horizon chapters sit in a column of their own past the furthest
 * constellation, each across from the middle of the constellations it builds
 * on, at least a slot apart, in the fog.
 */
import type { ConstellationBand } from '@/features/starmap/fold/constellationFold'

/** The Foundations glyph's id where a node hangs from it. */
export const FOUNDATIONS = '@foundations'

export type TreeInput = { id: string; parent: string | null }

/** Slots left free between two families that hang from the start. */
export const FAMILY_GAP = 0.5

export type PlacedNode = {
  id: string
  x: number
  y: number
  /** Its line in the outline, from 0. */
  row: number
  /** What it hangs from as drawn: a node, the Foundations glyph, or null for the planet. */
  from: string | null
  band: ConstellationBand | 'horizon'
}

export type FoldedTree = {
  nodes: PlacedNode[]
  /** How many constellations the Foundations glyph holds; 0 draws no glyph. */
  folded: number
  /** The furthest `y` drawn. */
  tallest: number
  /** The first and last `x` drawn. */
  span: readonly [number, number]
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
  const drawnIds = new Set(shown.map((node) => node.id))
  const kids = new Map<string | null, TreeInput[]>()
  for (const node of shown) {
    const parent = node.parent && drawnIds.has(node.parent) ? node.parent : null
    kids.set(parent, [...(kids.get(parent) ?? []), node])
  }
  const nodes: PlacedNode[] = []
  let slot = 0
  const place = (node: TreeInput, y: number): number => {
    const placed: PlacedNode = { id: node.id, x: 0, y, row: nodes.length, from: fromOf(node), band: bandOf(node.id) }
    nodes.push(placed)
    const across = (kids.get(node.id) ?? []).map((kid) => place(kid, y + 1))
    placed.x = across.length > 0 ? (across[0] + across[across.length - 1]) / 2 : slot++
    return placed.x
  }
  let family = false
  for (const root of kids.get(null) ?? []) {
    const grows = kids.has(root.id)
    if (nodes.length > 0 && (grows || family)) slot += FAMILY_GAP
    family = grows
    place(root, 0)
  }
  const at = new Map(nodes.map((node) => [node.id, node]))
  const beyond = Math.max(0, ...nodes.map((node) => node.y)) + 1
  const placedHorizons = horizons
    .map((horizon) => {
      const zones = horizon.zoneIds.map((id) => at.get(id)).filter((node): node is PlacedNode => node !== undefined)
      return zones.length > 0 ? { id: horizon.id, x: zones.reduce((sum, node) => sum + node.x, 0) / zones.length } : null
    })
    .filter((horizon): horizon is { id: string; x: number } => horizon !== null)
    .sort((a, b) => a.x - b.x)
  for (let i = 1; i < placedHorizons.length; i += 1) placedHorizons[i].x = Math.max(placedHorizons[i].x, placedHorizons[i - 1].x + 1)
  for (const horizon of placedHorizons) nodes.push({ id: horizon.id, x: horizon.x, y: beyond, row: nodes.length, from: null, band: 'horizon' })
  const across = nodes.map((node) => node.x)
  return {
    nodes,
    folded: folded.length,
    tallest: Math.max(0, ...nodes.map((node) => node.y)),
    span: nodes.length > 0 ? [Math.min(...across), Math.max(...across)] : [0, 0],
  }
}
