import { useContext, useEffect, type MouseEvent } from 'react'
import { QueryClientContext } from '@tanstack/react-query'
import { matchPath, useLocation } from 'react-router-dom'
import { preloadPage } from '@/app/router/preloadPage'
import { usePassage } from '@/motion'
import { getPracticeRoadmap } from '@/services/practice/practiceApi'
import { practiceQueryKeys } from '@/services/practice/practiceQueryKeys'
import { isIsland } from '@/features/chapter/island/lands'
import { regionOfUnit } from '@/features/starmap/constellation/regions'
import { chapterPath } from '@/features/chapter/useChapter'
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
    // An island is zoomed into, no star flies there (#859).
    if (!passage || isIsland(regionOfUnit(unitId)?.subjectId ?? matchPath('/map/:subjectId/*', pathname)?.params.subjectId)) return
    // Still on its way back from there: round again, from where it is.
    if (passage.running && passage.endAt(chapterPath(unitId)) === 1) passage.turn(1)
    else passage.start((controls) => starFlight(unitId, pathname + search, controls))
  }
}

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
