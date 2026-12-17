/*
 * The learning network's switch (#829, ADR 0008). Since #835 the network is
 * what a subject's map shows by default; `?network=0` brings the old
 * constellation-zone map back for the trial. Deleting the switch (and the old
 * map with it) waits until after the trial.
 *
 * `?network=1` asks for the network explicitly: then a backend that sends no
 * zones yet gets the "not ready" page, where the default falls back to the
 * old map (`PlanetScreen`).
 */
export const NETWORK_PARAM = 'network'

export function networkSwitchOn(search: URLSearchParams): boolean {
  return search.get(NETWORK_PARAM) !== '0'
}

/** The network was asked for by address, not just by default. */
export function networkAskedFor(search: URLSearchParams): boolean {
  return search.get(NETWORK_PARAM) === '1'
}
