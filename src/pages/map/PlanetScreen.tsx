import type { ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { AskHost } from '@/features/ask/AskHost'
import type { AskRoute } from '@/features/ask/useAskController'
import { MapExtrasProvider } from '@/features/starmap/fold/mapExtras'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import { AppLayout } from '@/layouts/AppLayout'

/** The star map (or the page given instead) fills Ask's sky surface; the panel stays outside its token scope. */
export function PlanetScreen({ ask, children }: { ask?: AskRoute; children?: ReactNode }) {
  const { subjectId } = useParams()

  return (
    <AppLayout bleed surface="sky" seamlessBar>
      <AskHost route={ask} browsingSubjectId={subjectId}>
        {children ?? (
          <MapExtrasProvider>
            <StarMapRoute />
          </MapExtrasProvider>
        )}
      </AskHost>
    </AppLayout>
  )
}
