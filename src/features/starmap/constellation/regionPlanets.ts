/*
 * 一座星座画成哪颗星球：按它在这一科里的次序定，折叠、换语言、换档位都不变。
 * 星座树（中学档）和小学档的路线都从这里取，同一座在两处是同一颗。
 */
import type { PlanetBody } from '@/features/solarSystem/planetArt'

/** 每座换着用的星球（这一科自己的行星除外）；步长与个数互质，相邻的不重样。 */
const BODIES: readonly PlanetBody[] = ['venus', 'neptune', 'mars', 'uranus', 'jupiter', 'mercury', 'earth', 'pluto', 'moon', 'saturn']
const BODY_STEP = 5

/** `regionIds`：这一科全部的星座，按重组表顺序；`ownBody`：这一科自己的行星。 */
export function regionPlanets(regionIds: readonly string[], ownBody: PlanetBody): Map<string, PlanetBody> {
  const bodies = BODIES.filter((body) => body !== ownBody)
  return new Map(regionIds.map((id, i) => [id, bodies[(i * BODY_STEP) % bodies.length]]))
}
