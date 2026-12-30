import { BrowserRouter } from 'react-router-dom'
import { Suspense } from 'react'
import { PageSkeleton } from '@/components/common/PageSkeleton'
import { AppRoutes } from '@/app/router/AppRoutes'
import { AuthBootstrap } from '@/app/router/AuthBootstrap'
import { RouteArrival } from '@/app/router/RouteArrival'
import { PassageHost } from '@/motion'
import { RoleSwitcher } from '@/components/dev/RoleSwitcher'
import { PageViewTracker } from '@/services/analytics/PageViewTracker'
import { KnowledgeMapSourceProvider } from '@/features/starmap/readModelSourceProvider'
import { LightingEventsProvider } from '@/features/starmap/lighting/readModelLighting'

// Routes, guards and navigation are all generated from `routeManifest.ts`;
// add or change a route there, not here.
export function AppRouter() {
  return (
    <BrowserRouter>
      <AuthBootstrap />
      <PageViewTracker />
      <RoleSwitcher />
      {/* Every page is loaded on demand, so one boundary covers them all. */}
      {/* #48: the star map reads the backend read model from here down. The
        * design preview and the bench override this seam with their own
        * source, so neither reaches the API. */}
      <KnowledgeMapSourceProvider>
        {/* #51: the lighting moment reads the same sky response, so a point lit
          * for the first time is celebrated once. The design preview builds its
          * own tree and supplies the demo source there. */}
        <LightingEventsProvider>
          {/* Over the routes, so the way from one page into another outlives both (docs/agents/motion.md). */}
          <PassageHost>
            {/* #406: focus and a spoken name for each page the reader moves to. */}
            <RouteArrival>
              {/* Every page is loaded on demand, so one boundary covers them all. */}
              <Suspense fallback={<PageSkeleton rows={4} />}>
                <AppRoutes />
              </Suspense>
            </RouteArrival>
          </PassageHost>
        </LightingEventsProvider>
      </KnowledgeMapSourceProvider>
    </BrowserRouter>
  )
}
