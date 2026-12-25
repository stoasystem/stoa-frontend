/*
 * The rules a planet's ground keeps (stoa-frontend#859), checked over all
 * constellations in one language: `planetSurface859.<language>.test.ts` each
 * run it, so that the four run side by side.
 */
import { describe, expect, it } from 'vitest'
import { canvasOf, CONSTELLATIONS_859, placesOf } from '@/dev/surfaceData'
import type { Box, Point, SurfaceGeometry } from '@/features/starmap/surface/geometry/types'
import { cliffOf, surfaceGeometry } from '@/features/starmap/surface/surfaceGeometry'
import { surfacePlanetOf } from '@/features/starmap/surface/themes'
import type { SupportedLanguage } from '@/i18n/languages'

const CANVASES = [[1440, 900], [1280, 800], [1024, 768], [390, 844], [360, 640]] as const

const overlap = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
const grown = (box: Box, by: number): Box => ({ left: box.left - by, right: box.right + by, top: box.top - by, bottom: box.bottom + by })
const holds = (box: Box, [x, y]: Point) => x > box.left && x < box.right && y > box.top && y < box.bottom

/** The outlines of a drawn shore: the points its curves pass through. */
function loopsOf(path: string): Point[][] {
  return path
    .split('M')
    .filter(Boolean)
    .map((loop) => [...loop.matchAll(/Q[-\d.]+ [-\d.]+ ([-\d.]+) ([-\d.]+)/g)].map((m): Point => [Number(m[1]), Number(m[2])]))
}

function insideLoop([x, y]: Point, loop: readonly Point[]): boolean {
  let inside = false
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i, i += 1) {
    const [a, b] = [loop[i], loop[j]]
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside
  }
  return inside
}

/** Points every few px, so that nothing slips between two of a line's own. */
function dense(points: readonly Point[], step = 5): Point[] {
  return points.slice(1).flatMap((b, i) => {
    const a = points[i]
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    return Array.from({ length: n }, (_, k): Point => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  })
}

/** Everything wrong with one ground, in words. */
export function faultsOf(ground: SurfaceGeometry, input: Parameters<typeof surfaceGeometry>[0]): string[] {
  const { sites, legs, lands, height } = ground
  const phone = input.layout === 'phone'
  const faults: string[] = []
  const road = phone ? 6 : 7
  const free: Box = { left: 0, right: input.width - input.reserved.right, top: input.reserved.top, bottom: height - input.reserved.bottom }
  const within = (box: Box) => box.left >= free.left && box.right <= free.right && box.top >= free.top && box.bottom <= free.bottom

  sites.forEach((site, i) => {
    for (const part of ['landform', 'label', 'murmi'] as const) if (!within(site[part])) faults.push(`${i} ${part} leaves the canvas ${JSON.stringify(site[part])}`)
    const { left, right, top, bottom } = { left: Math.min(site.landform.left, site.label.left), right: Math.max(site.landform.right, site.label.right), top: site.landform.top, bottom: site.label.bottom }
    if (right - left < 44 || bottom - top < 44) faults.push(`${i} is too small to press`)
    sites.slice(i + 1).forEach((other, k) => {
      const j = i + 1 + k
      if (overlap(grown(site.label, 2), other.label)) faults.push(`names ${i} and ${j} touch`)
      if (overlap(site.label, other.landform) || overlap(other.label, site.landform)) faults.push(`a name lies on a place: ${i}, ${j}`)
      if (overlap(site.landform, other.landform)) faults.push(`places ${i} and ${j} touch`)
      if (overlap(site.murmi, other.label) || overlap(other.murmi, site.label) || overlap(site.murmi, other.landform) || overlap(other.murmi, site.landform)) faults.push(`Murmi stands on something: ${i}, ${j}`)
    })
  })

  for (const leg of legs) {
    const line = dense(leg.points)
    sites.forEach((site, i) => {
      if (line.some((p) => holds(grown(site.label, road - 1), p))) faults.push(`the way into ${leg.to} crosses the name of ${i}`)
      // A leg starts and ends under its own two places.
      if (i !== leg.to && i !== leg.to - 1 && line.some((p) => holds(grown(site.landform, road - 1), p))) faults.push(`the way into ${leg.to} crosses place ${i}`)
    })
    if (line.some(([x, y]) => x < road || x > free.right - road || y < free.top || y > free.bottom)) faults.push(`the way into ${leg.to} leaves the canvas`)
  }
  for (const { x, y, scale } of ground.vehicles) {
    const craft: Box = { left: x - 24 * scale, right: x + 24 * scale, top: y - 28 * scale, bottom: y + 12 * scale }
    if (sites.some((site) => overlap(craft, site.landform) || overlap(craft, site.label))) faults.push(`a vehicle at ${Math.round(x)}, ${Math.round(y)} lies on a place`)
  }

  // Each shore's points in the next one's cliff would be two lands touching.
  const shores = lands.map((land) => loopsOf(land.shore))
  const least = cliffOf(ground.grain) + 1
  shores.forEach((loops, i) => {
    if (loops.length !== 1) faults.push(`land ${i} is in ${loops.length} pieces`)
    for (const [x, y] of loops.flat()) {
      if (y > free.bottom || (!phone && (x < 0 || x > free.right))) {
        faults.push(`land ${i} leaves the canvas at ${Math.round(x)}, ${Math.round(y)}`)
        break
      }
    }
    shores.slice(i + 1).forEach((others, k) => {
      const points = others.flat()
      if (loops.flat().some(([x, y]) => points.some(([u, v]) => Math.hypot(x - u, y - v) < least))) faults.push(`lands ${i} and ${i + 1 + k} touch`)
    })
  })
  legs.forEach((leg) => {
    if (leg.kind === 'land' && !leg.points.every((p) => shores[sites[leg.to].land].some((loop) => insideLoop(p, loop)))) faults.push(`the road into ${leg.to} runs off its land`)
  })
  return faults
}

export function scanSurfaces(lang: SupportedLanguage) {
  describe(`every constellation's ground, in ${lang}`, () => {
    it.each(CANVASES)('is clear and in one piece at %i × %i', (width, height) => {
      const wrong: Record<string, string[]> = {}
      for (const constellation of CONSTELLATIONS_859) {
        const input = { ...canvasOf(width, height), places: placesOf(constellation, lang), planet: surfacePlanetOf(constellation.subjectId) }
        const ground = surfaceGeometry(input)
        const faults = faultsOf(ground, input)
        // A wide canvas shows the whole planet; only a small one may scroll a little.
        if (width > 1100 && ground.height > height) faults.push('scrolls')
        if (faults.length > 0) wrong[constellation.id] = faults
      }
      expect(wrong).toEqual({})
    })
  })
}
