import { useContext, useEffect, type MouseEvent } from 'react'
import { QueryClientContext } from '@tanstack/react-query'
import { useLocation } from 'react-router-dom'
import { preloadPage } from '@/app/router/preloadPage'
import { usePassage } from '@/motion'
import { getCurriculumCatalog, getPracticeRoadmap } from '@/services/practice/practiceApi'
import { practiceQueryKeys } from '@/services/practice/practiceQueryKeys'
import { chapterPath } from '@/features/chapter/useChapter'
import { KNOWLEDGE_MAP_KEY } from '@/hooks/practice/useKnowledgeMapQuery'
import { placeOfStar } from '@/hooks/practice/useKnowledgeMapStars'
import type { KnowledgeMapResponse } from '@/types/practice'
import { starFlight } from './flight'

/** A click that opens a new tab or window, or was taken by someone else, stays the link's own. */
const linksOwn = (event: MouseEvent) => event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey

/**
 * What a link into a star's chapter does besides going there: the flight from
 * the star, if it is on the map on screen. The link goes at once either way.
 */
export function useStarFlight() {
  const passage = usePassage()
  const { pathname, search } = useLocation()
  return (unitId: string) => (event?: MouseEvent) => {
    if (event && linksOwn(event)) return
    if (!passage) return
    // Still on its way back from there: round again, from where it is.
    if (passage.running && passage.endAt(chapterPath(unitId)) === 1) passage.turn(1)
    else passage.start((controls) => starFlight(unitId, pathname + search, controls))
  }
}

/**
 * The chapter of a star whose card is open is likely next: its code and
 * its topic's lessons, under the keys the chapter reads them by
 * (`useChapter`), so it asks for none again while they are fresh. The sky
 * says the star's topic; without it the catalog does.
 */
export function useChapterAhead(unitId: string | null) {
  const client = useContext(QueryClientContext)
  useEffect(() => {
    if (!unitId || !client) return
    preloadPage('/chapter/:unitId')
    const roadmapAhead = ({ subjectId, topicId }: { subjectId: string; topicId: string }) =>
      client.prefetchQuery({
        queryKey: practiceQueryKeys.roadmap(subjectId, topicId),
        queryFn: () => getPracticeRoadmap(subjectId, topicId),
      })
    const place = placeOfStar(client.getQueryData<KnowledgeMapResponse>(KNOWLEDGE_MAP_KEY), unitId)
    if (place) {
      void roadmapAhead(place)
      return
    }
    let over = false
    void client
      .fetchQuery({ queryKey: practiceQueryKeys.curriculumCatalog(undefined, undefined, false), queryFn: () => getCurriculumCatalog({ includePreview: false }) })
      .then((catalog) => {
        const unit = catalog.units.find((candidate) => candidate.id === unitId)
        if (!unit || over) return
        return roadmapAhead(unit)
      })
      // The chapter asks again itself and says so if it cannot be read.
      .catch(() => undefined)
    return () => {
      over = true
    }
  }, [client, unitId])
}
