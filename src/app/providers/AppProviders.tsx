import { QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Toaster } from 'sonner'
import { queryClient } from '@/app/query/queryClient'
import { useBackgroundHeartbeat } from '@/hooks/notifications/useBackgroundHeartbeat'
import { captureAttributionFromUrl } from '@/lib/utm'
import { useGuideStore } from '@/store/guideStore'

/** Murmi's guide's one bubble (#787): above the routes, so it stays as they change. Loaded once the guide first runs. */
const GuideLayer = lazy(() => import('@/features/guide/GuideLayer').then((module) => ({ default: module.GuideLayer })))

type AppProvidersProps = {
  children: ReactNode
}

export function AppProviders({ children }: AppProvidersProps) {
  const { i18n } = useTranslation()
  const guided = useGuideStore((state) => state.run !== null)
  const [guide, setGuide] = useState(guided)
  if (guided && !guide) setGuide(true)

  useEffect(() => {
    captureAttributionFromUrl()
  }, [])

  // A teacher's or admin's hidden tab still counts as here (#717).
  useBackgroundHeartbeat()

  /**
   * Refetch server-rendered content when the reader changes language.
   *
   * Requests carry `Accept-Language`, so curriculum titles, question history
   * and assistant answers come back in the language the app is being read in.
   * Cached responses are in the previous one, and this is the single place
   * that retires them.
   *
   * `invalidateQueries` rather than `removeQueries` or a language-keyed cache
   * key: the content already on screen stays while the refetch runs, so the
   * switch reads as the text updating rather than the whole page reloading
   * behind skeletons.
   */
  useEffect(() => {
    function handleLanguageChanged() {
      void queryClient.invalidateQueries()
    }

    i18n.on('languageChanged', handleLanguageChanged)
    return () => {
      i18n.off('languageChanged', handleLanguageChanged)
    }
  }, [i18n])

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {guide && (
        <Suspense fallback={null}>
          <GuideLayer />
        </Suspense>
      )}
      <Toaster position="top-center" richColors />
    </QueryClientProvider>
  )
}
