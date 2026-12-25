/*
 * A field sampled on a grid, and the outlines where it crosses a level
 * (marching squares). The land is such a field: below zero inside, about the
 * distance to the shore outside.
 */
import { softLoop } from '@/features/starmap/surface/geometry/curve'
import type { Point } from '@/features/starmap/surface/geometry/types'

export type Grid = { x0: number; y0: number; cell: number; cols: number; rows: number; values: Float32Array }

/** Outside the grid everything is far out at sea. */
const FAR = 60
/** Every how many crossings a point is kept: fewer points, rounder lines. */
const KEEP = 3

export function gridFor(width: number, height: number, cell: number): Omit<Grid, 'values'> {
  // Past the edges, so that a shore that leaves the canvas closes out of sight.
  return { x0: -70, y0: 0, cell, cols: Math.ceil((width + 140) / cell) + 1, rows: Math.ceil((height + 40) / cell) + 1 }
}

/** The field at a point: read off the nearest sample, near enough for placing things. */
export function sample(grid: Grid, x: number, y: number): number {
  const i = Math.round((x - grid.x0) / grid.cell)
  const j = Math.round((y - grid.y0) / grid.cell)
  return i < 0 || j < 0 || i >= grid.cols || j >= grid.rows ? FAR : grid.values[j * grid.cols + i]
}

/** The closed outlines of where the field is below `level`, holes left out. */
export function outlines(grid: Grid, level: number): Point[][] {
  const { x0, y0, cell, cols, rows, values } = grid
  const at = (i: number, j: number) => (i === 0 || j === 0 || i === cols - 1 || j === rows - 1 ? FAR : values[j * cols + i] - level)
  // Each crossing has a number: horizontal edges first, then vertical ones. `next` leads round the outline.
  const vertical = cols * rows
  const next = new Map<number, number>()
  const point = (edge: number): Point => {
    const down = edge >= vertical
    const index = down ? edge - vertical : edge
    const i = index % cols
    const j = (index - i) / cols
    const a = at(i, j)
    const b = down ? at(i, j + 1) : at(i + 1, j)
    const t = a / (a - b)
    return down ? [x0 + i * cell, y0 + (j + t) * cell] : [x0 + (i + t) * cell, y0 + j * cell]
  }
  // Every cell of every piece of land passes here once per level: read straight
  // from the samples, and only the two new corners of each. The rim counts as sea.
  for (let j = 0; j < rows - 1; j += 1) {
    const upper = j === 0 ? -1 : j * cols
    const lower = j === rows - 2 ? -1 : (j + 1) * cols
    let corners = 0
    for (let i = 0; i < cols - 1; i += 1) {
      const inner = i < cols - 2
      corners = ((corners & 4) << 1) | ((corners & 2) >> 1) | (inner && upper >= 0 && values[upper + i + 1] < level ? 4 : 0) | (inner && lower >= 0 && values[lower + i + 1] < level ? 2 : 0)
      if (corners === 0 || corners === 15) continue
      const top = j * cols + i
      const bottom = top + cols
      const left = vertical + top
      const right = left + 1
      // Land always on the same hand, so every segment starts where another one ends.
      switch (corners) {
        case 1: next.set(bottom, left); break
        case 2: next.set(right, bottom); break
        case 3: next.set(right, left); break
        case 4: next.set(top, right); break
        case 5: next.set(top, left); next.set(bottom, right); break
        case 6: next.set(top, bottom); break
        case 7: next.set(top, left); break
        case 8: next.set(left, top); break
        case 9: next.set(bottom, top); break
        case 10: next.set(left, bottom); next.set(right, top); break
        case 11: next.set(right, top); break
        case 12: next.set(left, right); break
        case 13: next.set(bottom, right); break
        case 14: next.set(left, bottom); break
      }
    }
  }
  const loops: Point[][] = []
  while (next.size > 0) {
    let edge = next.keys().next().value as number
    const loop: Point[] = []
    for (;;) {
      const to = next.get(edge)
      if (to === undefined) break
      next.delete(edge)
      loop.push(point(edge))
      edge = to
    }
    if (loop.length < 12) continue
    let area = 0
    loop.forEach((p, k) => {
      const q = loop[(k + 1) % loop.length]
      area += p[0] * q[1] - q[0] * p[1]
    })
    // Walking with the land on this hand, a hole turns the other way.
    if (area < 0) loops.push(loop.filter((_, k) => k % KEEP === 0))
  }
  return loops
}

export const outlinePath = (grid: Grid, level: number): string => outlines(grid, level).map(softLoop).join('')
