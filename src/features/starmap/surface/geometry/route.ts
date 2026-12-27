import type { SurfacePlace } from '@/features/starmap/surface/geometry/types'

/** Whether a place builds directly on the one before it. */
export const buildsOn = (place: SurfacePlace, before: SurfacePlace) => place.needs.includes(before.id)

/** No place of the constellation needs another of its places: they are islands in one lagoon. */
export function isArchipelago(places: readonly SurfacePlace[]): boolean {
  const ids = new Set(places.map((place) => place.id))
  return !places.some((place) => place.needs.some((id) => id !== place.id && ids.has(id)))
}
