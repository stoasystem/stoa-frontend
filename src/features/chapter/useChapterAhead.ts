import { useContext, useEffect } from 'react'
import { QueryClientContext } from '@tanstack/react-query'
import { preloadPage } from '@/app/router/preloadPage'
import { getPracticeRoadmap } from '@/services/practice/practiceApi'
import { practiceQueryKeys } from '@/services/practice/practiceQueryKeys'

/**
 * The chapter of a star whose card is open is likely next: its code and its
 * topic's lessons, under the key the chapter reads them by (`useChapter`), so
 * it asks for them no second time while they are fresh. The card says the
 * topic, so nothing is read to find it: not on a map drawn from the sky kept
 * on this device either (stoa-backend#844).
 */
export function useChapterAhead(star: { subjectId: string; topicId: string } | null) {
  const client = useContext(QueryClientContext)
  const { subjectId, topicId } = star ?? {}
  useEffect(() => {
    if (!subjectId || !topicId || !client) return
    preloadPage('/chapter/:unitId')
    // The chapter asks again itself and says so if it cannot be read.
    void client.prefetchQuery({
      queryKey: practiceQueryKeys.roadmap(subjectId, topicId),
      queryFn: () => getPracticeRoadmap(subjectId, topicId),
    })
  }, [client, subjectId, topicId])
}
