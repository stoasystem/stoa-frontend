/* The star map (#13 point 1; #47, #72). Every map route shows the same map
 * and the path picks what is chosen -- the galaxy, a nebula, a star. The
 * manifest still passes each page a `titleKey`; the map names itself instead
 * (the subject, the nebula, or the star). */
import { useEffect } from 'react'
import { useHeadingAfterLoading } from '@/app/router/RouteArrival'
import { useInterfaceTier } from '@/features/interfaceTier/interfaceTier'
import { JuniorNoSky } from '@/features/solarSystem/JuniorHome'
import { SolarHomeLoading } from '@/features/solarSystem/SolarHomeLoading'
import { SolarSystemHome } from '@/features/solarSystem/SolarSystemHome'
import { useSolarHome } from '@/features/solarSystem/useSolarHome'
import { PlanetScreen } from '@/pages/map/PlanetScreen'
import { StarMapRouteChunk } from '@/pages/map/starMapRouteChunk'

function MapScreen() {
  return <PlanetScreen />
}

/**
 * `/`: the solar system (card 136) for a student past the first landing;
 * for everyone the first landing is still for, the default subject's star
 * map as before (last opened, else the first with content).
 *
 * In the student's interface tier (ADR 0009). While that is read, neither is
 * drawn. The primary tier has its own words for a sky that could not be read
 * or has nothing in it, which the star map says otherwise.
 */
export function MapHomePage() {
  const tier = useInterfaceTier()
  const home = useSolarHome(tier === 'full')
  const loading = tier === 'reading' || home === 'pending'
  useHeadingAfterLoading(loading)
  // The map's engine is not the home's (#984). Drawn without it, the home asks
  // for it when the browser is idle, so the step onto a planet waits for
  // nothing; the first landing draws the map itself, so it asks at once.
  const drawsMap = !loading && home !== 'galaxy' && tier !== 'simple'
  useEffect(() => {
    if (loading) return
    if (drawsMap) return StarMapRouteChunk.preload()
    if (typeof window.requestIdleCallback !== 'function') {
      const timer = window.setTimeout(StarMapRouteChunk.preload, 1_000)
      return () => window.clearTimeout(timer)
    }
    const idle = window.requestIdleCallback(StarMapRouteChunk.preload, { timeout: 3_000 })
    return () => window.cancelIdleCallback(idle)
  }, [loading, drawsMap])
  // One page either way, so Ask's dock stays mounted when the choice is made.
  return (
    <PlanetScreen>
      {loading ? (
        <SolarHomeLoading />
      ) : home === 'galaxy' ? (
        <SolarSystemHome tier={tier} />
      ) : tier === 'simple' ? (
        <JuniorNoSky />
      ) : undefined}
    </PlanetScreen>
  )
}

/**
 * `/map/:subjectId`, `/map/:subjectId/:topicId` and
 * `/map/:subjectId/:topicId/:unitId`: one page for all three, so choosing a
 * nebula or a star keeps the map mounted and the camera flies there (#134);
 * a page per route made React swap the whole map on every choice.
 */
export function MapPage() {
  return <MapScreen />
}
