import { Suspense, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { AskHost } from '@/features/ask/AskHost'
import type { AskRoute } from '@/features/ask/useAskController'
import { MapExtrasProvider } from '@/features/starmap/fold/mapExtras'
import { AppLayout } from '@/layouts/AppLayout'
import { SolarHomeLoading } from '@/features/solarSystem/SolarHomeLoading'
import { StarMapRouteChunk } from '@/pages/map/starMapRouteChunk'

/**
 * The star map (or the page given instead) fills Ask's sky surface; the panel stays outside its token scope.
 * The map's route and engine load on demand (#984): until they are in, the same dot as while the sky is read,
 * inside the shell, so Ask's dock stays mounted.
 */
export function PlanetScreen({ ask, children }: { ask?: AskRoute; children?: ReactNode }) {
  const { subjectId } = useParams()

  return (
    <AppLayout bleed surface="sky" seamlessBar>
      <AskHost route={ask} browsingSubjectId={subjectId}>
        {children ?? (
          <MapExtrasProvider>
            <Suspense fallback={<SolarHomeLoading />}>
              <StarMapRouteChunk />
            </Suspense>
          </MapExtrasProvider>
        )}
      </AskHost>
    </AppLayout>
  )
}
