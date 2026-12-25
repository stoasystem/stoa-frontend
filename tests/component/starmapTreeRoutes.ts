/** The subject map shows one route at a time (#859): how a test of the whole subject goes along all of them. */
import { fireEvent } from '@testing-library/react'
import { routesOf } from '@/features/starmap/routes/subjectRoutes'

/** The route a constellation is on. */
const routeOfRegion = (regionId: string) => routesOf(regionId.split('-')[0]).find((route) => route.regionIds.includes(regionId))!.id

/** The routes there are buttons for; `[null]` where the subject is one route. */
export function routeIds(container: ParentNode = document): (string | null)[] {
  const ids = [...container.querySelectorAll('[data-route]')].map((button) => button.getAttribute('data-route'))
  return ids.length > 0 ? ids : [null]
}

export function showRoute(id: string | null, container: ParentNode = document) {
  const button = id === null ? null : container.querySelector(`[data-route="${id}"]`)
  if (button && button.getAttribute('aria-pressed') !== 'true') fireEvent.click(button)
}

/** Shows the route this constellation is on. */
export const showRouteOf = (regionId: string, container: ParentNode = document) => showRoute(routeOfRegion(regionId), container)

/** Goes along every route; `see` looks at the one shown. */
export function onEveryRoute<T>(see: (id: string | null) => T, container: ParentNode = document): T[] {
  return routeIds(container).map((id) => {
    showRoute(id, container)
    return see(id)
  })
}
