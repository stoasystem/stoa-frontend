/*
 * The star map's route and engine, loaded on demand (#984).
 *
 * `PlanetScreen` is the shell of the map, of Ask and of the home page, and the
 * home page (the solar system) does not draw the map. With the route imported
 * statically, a student's home waited for the engine too, about 180 kB gzip.
 * Loaded through `lazyPage`, a chunk that fails reloads the tab the way a
 * page's does (chunkReload.ts).
 *
 * The routes that show the map (`/map/*`, `/ask`) ask for it beside their own
 * page (routeManifest.ts); the home page asks for it in the frame after it is
 * painted, or sooner when the reader reaches for the map (mapEngineAhead.ts),
 * so going on to the map waits for little or nothing.
 */
import { lazyPage } from '@/app/router/lazyPage'

export const StarMapRouteChunk = lazyPage('StarMapRoute', () => import('@/features/starmap/StarMapRoute'))
