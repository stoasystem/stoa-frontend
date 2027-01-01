import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { useHeadingAfterLoading } from '@/app/router/RouteArrival'
import { PartErrorBoundary } from '@/components/common/AppErrorBoundary'
import { AskHost } from '@/features/ask/AskHost'
import type { AskRoute } from '@/features/ask/useAskController'
import { MapExtrasProvider } from '@/features/starmap/fold/mapExtras'
import { AppLayout } from '@/layouts/AppLayout'
import { SolarHomeLoading } from '@/features/solarSystem/SolarHomeLoading'
import { StarMapRouteChunk } from '@/pages/map/starMapRouteChunk'

/**
 * The star map (or the page given instead) fills Ask's sky surface; the panel stays outside its token scope.
 * The map's route and engine load on demand (#984): until they are in, the same dot as while the sky is read,
 * inside the shell, so Ask's dock stays mounted. A map that fails shows the page's error in its place, and
 * Ask stays as the student left it (#1007).
 */
export function PlanetScreen({ ask, children }: { ask?: AskRoute; children?: ReactNode }) {
  const { subjectId } = useParams()

  return (
    <AppLayout bleed surface="sky" seamlessBar>
      <AskHost route={ask} browsingSubjectId={subjectId}>
        {children ?? (
          <MapExtrasProvider>
            <PartErrorBoundary onSky>
              <StarMapOnceLoaded />
            </PartErrorBoundary>
          </MapExtrasProvider>
        )}
      </AskHost>
    </AppLayout>
  )
}

/**
 * The map's route behind its chunk. A reader who came while it was on the wire
 * found no heading, so the arrival put focus on <main> (RouteArrival); once
 * the map is drawn, focus goes on to its heading, as when it was there at once.
 */
function StarMapOnceLoaded() {
  const [loaded, setLoaded] = useState(false)
  useHeadingAfterLoading(!loaded)
  return (
    <Suspense fallback={<SolarHomeLoading />}>
      <StarMapRouteChunk />
      <Drawn onDrawn={setLoaded} />
    </Suspense>
  )
}

/** Says when the content of its Suspense boundary is in the document. */
function Drawn({ onDrawn }: { onDrawn: (drawn: true) => void }) {
  useEffect(() => onDrawn(true), [onDrawn])
  return null
}
