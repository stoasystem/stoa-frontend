import { lazy, Suspense, type ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { AskHost } from '@/features/ask/AskHost'
import type { AskRoute } from '@/features/ask/useAskController'
import { networkAskedFor, networkSwitchOn } from '@/features/learningNetwork/networkSwitch'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import { AppLayout } from '@/layouts/AppLayout'

// The learning network (#829; the default since #835) loads lazily; with `?network=0` nothing of it is fetched.
const LearningNetworkRoute = lazy(() =>
  import('@/features/learningNetwork/LearningNetworkRoute').then((module) => ({ default: module.LearningNetworkRoute })),
)

/** The star map (or the page given instead) fills Ask's sky surface; the panel stays outside its token scope. */
export function PlanetScreen({ ask, children }: { ask?: AskRoute; children?: ReactNode }) {
  const { subjectId } = useParams()
  const [search] = useSearchParams()
  const network = subjectId && networkSwitchOn(search)

  return (
    <AppLayout bleed surface="sky" seamlessBar>
      <AskHost route={ask} browsingSubjectId={subjectId}>
        {children ??
          (network ? (
            <Suspense fallback={null}>
              {/* Until the backend sends zones (stoa-backend#758) the old map stands in, unless the network was asked for. */}
              <LearningNetworkRoute subjectId={subjectId} fallback={networkAskedFor(search) ? undefined : <StarMapRoute />} />
            </Suspense>
          ) : (
            <StarMapRoute />
          ))}
      </AskHost>
    </AppLayout>
  )
}
