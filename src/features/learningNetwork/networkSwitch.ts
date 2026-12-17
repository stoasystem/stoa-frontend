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
