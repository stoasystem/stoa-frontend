/*
 * The learning network's switch (#829, ADR 0008): `?network=1` on a subject's
 * map shows the network instead of the constellation layout. Off by default,
 * because `main` deploys straight to production and there is no staging; the
 * switch-over itself is #835 and needs the user's go-ahead.
 */
export const NETWORK_PARAM = 'network'

export function networkSwitchOn(search: URLSearchParams): boolean {
  return search.get(NETWORK_PARAM) === '1'
}

/**
 * Whether the page shows the network: the switch on, on a subject's own map
 * only. A constellation (`/map/:subject/cluster/:id`), a nebula or a star is
 * the star map's own view, also with the switch on: entering a zone opens its
 * constellation there (#831), and the switch stays in the address so the
 * way back to the subject's map leads to the network again.
 */
export function networkShown(params: { subjectId?: string; clusterId?: string; topicId?: string; unitId?: string }, search: URLSearchParams): boolean {
  return Boolean(params.subjectId) && !params.clusterId && !params.topicId && !params.unitId && networkSwitchOn(search)
}
