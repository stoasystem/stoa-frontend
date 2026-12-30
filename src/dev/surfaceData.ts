/*
 * Every constellation as a planet's map takes it (#859): its places in
 * learning order with their short names and prerequisites, from the real
 * knowledge base the preview carries. For the scans over them in
 * `tests/component/planetMap859.test.ts`.
 */
import { KNOWLEDGE_BASE } from '@/dev/demo/clusters/knowledgeBase'
import { allRegions } from '@/features/starmap/constellation/regions'
import { REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { SHORT_NAMES } from '@/features/starmap/constellation/shortNames.data'
import type { SurfacePlace } from '@/features/starmap/surface/geometry/types'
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
