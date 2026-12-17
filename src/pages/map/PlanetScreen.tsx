import { lazy, Suspense, type ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { AskHost } from '@/features/ask/AskHost'
import type { AskRoute } from '@/features/ask/useAskController'
import { networkShown } from '@/features/learningNetwork/networkSwitch'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import { AppLayout } from '@/layouts/AppLayout'

// The learning network (#829) loads only when its switch is on: off, nothing of it is fetched.
const LearningNetworkRoute = lazy(() =>
  import('@/features/learningNetwork/LearningNetworkRoute').then((module) => ({ default: module.LearningNetworkRoute })),
)

/** The star map (or the page given instead) fills Ask's sky surface; the panel stays outside its token scope. */
export function PlanetScreen({ ask, children }: { ask?: AskRoute; children?: ReactNode }) {
  const params = useParams()
  const { subjectId } = params
  const [search] = useSearchParams()
  const network = subjectId && networkShown(params, search)

  return (
    <AppLayout bleed surface="sky" seamlessBar>
      <AskHost route={ask} browsingSubjectId={subjectId}>
        {children ??
          (network ? (
            <Suspense fallback={null}>
              <LearningNetworkRoute subjectId={subjectId} />
            </Suspense>
          ) : (
            <StarMapRoute />
          ))}
      </AskHost>
    </AppLayout>
  )
}
