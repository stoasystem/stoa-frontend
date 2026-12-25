/*
 * Every constellation as a planet's ground takes it (#859): its places in
 * learning order with their short names and prerequisites, from the real
 * knowledge base the preview carries. For the bench (`surface.html`) and the
 * scans over all constellations in `tests/component/planetSurface*859*`.
 */
import { KNOWLEDGE_BASE } from '@/dev/demo/clusters/knowledgeBase'
import { allRegions } from '@/features/starmap/constellation/regions'
import { REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { SHORT_NAMES } from '@/features/starmap/constellation/shortNames.data'
import type { SurfaceInput, SurfacePlace } from '@/features/starmap/surface/geometry/types'
import type { PlaceProgress } from '@/features/starmap/surface/progress'
import type { SupportedLanguage } from '@/i18n/languages'

export type SurfaceConstellation = { id: string; subjectId: string; units: readonly string[] }

export const CONSTELLATIONS_859: readonly SurfaceConstellation[] = allRegions().map(({ regionId, subjectId, units }) => ({ id: regionId, subjectId, units }))

const stars = new Map(KNOWLEDGE_BASE.map((star) => [star.unitId, star]))
const names = new Map(REGIONS_137.map((region) => [region.regionId, region.names]))

export const constellationName = (id: string, lang: SupportedLanguage) => SHORT_NAMES[id]?.[lang] ?? names.get(id)?.[lang] ?? id

export function placesOf({ units }: SurfaceConstellation, lang: SupportedLanguage): SurfacePlace[] {
  return units.map((id) => {
    const star = stars.get(id)
    if (!star) throw new Error(`${id} is not in the knowledge base`)
    return { id, name: SHORT_NAMES[id]?.[lang] ?? star.titles[lang], needs: star.prerequisites }
  })
}

/** What lies over the ground: header, card beside it (or, on a phone, over the ask bar), ask bar. */
export function canvasOf(width: number, height: number): Pick<SurfaceInput, 'width' | 'height' | 'layout' | 'reserved'> {
  return width < 768
    ? { width, height, layout: 'phone', reserved: { top: 132, right: 0, bottom: 168 } }
    : { width, height, layout: 'wide', reserved: { top: 172, right: 364, bottom: 80 } }
}

/** Examples of progress: how many places are learned, and the lessons done in the one after them. */
export const PROGRESS_EXAMPLES = {
  fresh: () => [0, 0],
  start: () => [1, 2],
  middle: (count: number) => [Math.floor(count / 2), 1],
  done: (count: number) => [count, 0],
} as const satisfies Record<string, (count: number) => readonly [number, number] | number[]>
export type ProgressExample = keyof typeof PROGRESS_EXAMPLES

/** The example's progress by place, and the place the student is at. */
export function progressOf(places: readonly SurfacePlace[], example: ProgressExample): { progress: Record<string, PlaceProgress>; currentId: string | null } {
  const [learned, lessons] = PROGRESS_EXAMPLES[example](places.length)
  const progress = Object.fromEntries(
    places.map(({ id }, i): [string, PlaceProgress] => {
      if (i < learned) return [id, { state: 'lit', done: 3, total: 3 }]
      if (i === learned && lessons > 0) return [id, { state: 'in_progress', done: lessons, total: 3 }]
      return [id, { state: 'ready', done: 0, total: 3 }]
    }),
  )
  return { progress, currentId: places[learned]?.id ?? null }
}
