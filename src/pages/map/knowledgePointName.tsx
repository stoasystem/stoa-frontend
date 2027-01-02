import { useParams, useSearchParams } from 'react-router-dom'
import { usePageName } from '@/app/router/RouteArrival'
import { useStarMapSource } from '@/features/starmap/starMapSource'
import { DEFAULT_SUBJECT_ID, DEMO_STAR_COUNT, fixtureSizeFrom, useStarMap } from '@/features/starmap/useStarMap'

/**
 * A knowledge point names its page (#994): the tab and what is said on arrival
 * are the star's name, not "Knowledge point". Read from the same sky the map
 * draws; while that is on the wire the arrival waits, and a star it does not
 * have (or a sky that failed) leaves the route's name.
 *
 * The star is the path's (`/map/:subject/:topic/:unit`) or, on a planet's
 * address (`/map/:subject/cluster/:id`, where the home button, the search and
 * the carousel open a star), `?star=`; with neither, the route's name stands.
 *
 * Said once: a move to a star within the map keeps the page, so the arrival
 * says nothing and the map says the star itself; an arrival from another page
 * says this name, and the map says nothing on arrival.
 */
export function KnowledgePointName() {
  const { subjectId, unitId: pathUnit } = useParams()
  const [search] = useSearchParams()
  const unitId = pathUnit ?? search.get('star')
  const source = useStarMapSource()
  const map = useStarMap(subjectId ?? DEFAULT_SUBJECT_ID, fixtureSizeFrom(search, DEMO_STAR_COUNT))
  const name = unitId ? map.stars.find((star) => star.unitId === unitId)?.name.trim() : undefined
  usePageName(name ? name : unitId && source.status === 'pending' ? undefined : null)
  return null
}
