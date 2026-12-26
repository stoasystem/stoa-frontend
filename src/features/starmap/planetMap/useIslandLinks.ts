/*
 * The way from an island into its place (stoa-frontend#859): the chapter
 * itself, not the star's card. The chapter is told where it was opened from,
 * so its way back leads to this map.
 */
import { useMemo, type MouseEvent, type RefObject } from 'react'
import { useLocation } from 'react-router-dom'
import type { ChapterFrom } from '@/features/chapter/chapterFrom'
import { useChapterAhead } from '@/features/chapter/flight/useStarFlight'
import { chapterPath } from '@/features/chapter/useChapter'
import { regionMembers, withoutStar } from '@/features/starmap/components/RegionShell'
import { subjectOfNebula, type StarMap } from '@/features/starmap/model/starMap'
import { islandZoom } from '@/features/starmap/planetMap/islandZoom'
import type { IslandLink } from '@/features/starmap/planetMap/MapIsland'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { surfacePlanetOf } from '@/features/starmap/surface/themes'
import { pathForTarget } from '@/features/starmap/view/layers'
import { usePassage } from '@/motion'

/** A click that opens a new tab or window, or was taken by someone else, stays the link's own. */
const linksOwn = (event: MouseEvent) => event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey

export function useIslandLinks(map: StarMap, nebulaId: string, root: RefObject<HTMLElement | null>): (unitId: string) => IslandLink | null {
  const { search } = useLocation()
  const passage = usePassage()
  const reduced = usePrefersReducedMotion()
  const subjectId = subjectOfNebula(map, nebulaId)
  useChapterAhead(surfacePlanetOf(subjectId) === 'saturn' ? { subjectId, topicId: nebulaId } : null)
  const links = useMemo(() => {
    const here = pathForTarget(subjectId, { layer: 'nebula', nebulaId }) + withoutStar(search)
    return new Map(
      regionMembers(map, nebulaId)
        // With no lessons there is nothing to go into: its card says what there is.
        .filter((star) => star.chapter.lessonCount > 0)
        .map((star): [string, IslandLink] => {
          const to = chapterPath(star.unitId)
          const state: ChapterFrom = { chapterFrom: { star: here, constellation: here, lit: star.state === 'lit' } }
          const onClick = (event: MouseEvent) => {
            if (linksOwn(event) || reduced || !passage) return
            passage.start((controls) => islandZoom(root.current, star.unitId, here, controls))
          }
          return [star.unitId, { to, state, onClick }]
        }),
    )
  }, [map, nebulaId, subjectId, search, passage, reduced, root])
  return (unitId) => links.get(unitId) ?? null
}
