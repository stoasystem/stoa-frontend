/*
 * The star clusters' panorama hint (#747): the first time a student sees
 * the sky gathered into clusters, Murmi stands beside the cluster that holds
 * their recommended star and says what a cluster is and that a tap opens
 * its learning route. A student who has learnt or started anything already
 * knew the old map, and is told it has a new look.
 *
 * Card 136 (third round): the sky is drawn as real constellations now, so the
 * hint says so, and stands in one fixed place on every subject instead of
 * beside a cluster; it is remembered under a new key, so everyone sees the
 * new words once (`shownOnce.ts`).
 *
 * Shown once per account (`shownOnce.ts`): it goes on its ✕, its "Got it",
 * Escape, or the first cluster opened, and is remembered then. Only on the
 * whole view of a sky of clusters, and never over another first-run screen
 * or Murmi (the caller's `blocked`): the language, "About you", the subject
 * question, the first landing, a lighting moment and the first reveal come
 * first.
 *
 * A newcomer is not shown it (#769): their first landing stands by the same
 * cluster and says the same thing (`ClusterLandingBubble`), and once that
 * landing is over -- its cluster opened, or "Look around first" -- the hint
 * is remembered as shown, so there are never two bubbles in a row.
 */
import { X } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { WAY_FIRST, WAY_TEXT } from '@/features/starmap/components/bubbleWays'
import { Murmi } from '@/components/brand/Murmi'
import { cn } from '@/lib/utils'
import { BUBBLE_EXIT_MS, MurmiBubble, REDUCED_EXIT_MS } from '@/features/starmap/components/MurmiBubble'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import type { FrameScheduler, StarOnScreen } from '@/features/starmap/engine/starMapEngine'
import { orderedNebulae, subjectOfNebula, type Star, type StarMap } from '@/features/starmap/model/starMap'
import { isNewcomer, recommendedIn } from '@/features/starmap/onboarding/firstLanding'
import { markShown, shownBefore, useTipsReset } from '@/features/starmap/onboarding/shownOnce'

/** Whether the sky is laid out as star clusters (`layoutClusteredSky` gives every star its route chapter). */
export function isClusterSky(map: Pick<StarMap, 'stars'>): boolean {
  return map.stars.some((star) => star.routeChapterId !== undefined)
}

/** The cluster the hint stands by: the one holding the recommended star of the galaxy in focus, else its first. */
export function hintCluster(map: StarMap): string | null {
  const star = recommendedIn(map)
  if (star) return star.nebulaId
  return orderedNebulae(map).find((nebula) => subjectOfNebula(map, nebula.topicId) === map.subject.subjectId && map.stars.some((s) => s.nebulaId === nebula.topicId))?.topicId ?? null
}

export type ClusterHint = {
  /** The cluster Murmi stands beside, while the hint is up. */
  clusterId: string | null
  /** The galaxy's other clusters, which the bubble keeps clear of. */
  others: string[]
  /** The student knew the map before clusters: "a new look". */
  changed: boolean
  /** Waved away (✕, "Got it", Escape): gone, and remembered. */
  dismiss: () => void
  /** A cluster was opened: the hint has done its job, and is remembered. */
  opened: () => void
}

/** `hold`: the sky is not the server's yet (a cached one, #757): neither decided nor shown until it is. */
export function useClusterHint(map: StarMap, ownerId: string, { blocked, hold = false }: { blocked: boolean; hold?: boolean }): ClusterHint {
  const [done, setDone] = useState(() => shownBefore('clusterHint', ownerId))
  useTipsReset(ownerId, () => setDone(false))
  // Decided once, on the first sky read: lighting a star on the way does not turn "new" into "a new look".
  const [changed, setChanged] = useState<boolean | null>(() => (!hold && map.stars.length > 0 ? !isNewcomer(map) : null))
  if (changed === null && !hold && map.stars.length > 0) setChanged(!isNewcomer(map))
  const remember = useCallback(() => {
    markShown('clusterHint', ownerId)
    setDone(true)
  }, [ownerId])
  const up = !done && !blocked && !hold && isClusterSky(map)
  const clusterId = up ? hintCluster(map) : null
  const others = useMemo(() => otherClusters(map, clusterId), [map, clusterId])
  return { clusterId, others, changed: changed ?? false, dismiss: remember, opened: remember }
}

/** The clusters of the galaxy in focus other than `clusterId`: the ones a bubble beside it keeps clear of. */
export function otherClusters(map: StarMap, clusterId: string | null): string[] {
  if (clusterId === null) return []
  return orderedNebulae(map)
    .filter((nebula) => nebula.topicId !== clusterId && subjectOfNebula(map, nebula.topicId) === map.subject.subjectId)
    .map((nebula) => nebula.topicId)
}

/** The share of a cluster's disc its stars fill: the disc keeps room round them, which the bubble need not. */
export const CLUSTER_STARS_SHARE = 0.72

export type ClusterHintBubbleProps = {
  clusterId: string
  changed: boolean
  onDismiss: () => void
  /** 卡 137：有别的学科可换时，卡里写一句怎么换。 */
  subjectHint?: boolean
}

/**
 * 卡 136 三轮：公告不再站到某个天区旁边，固定在一处，各学科一样。宽屏贴右下，与左下图例同高、
 * 在停靠输入框之上；手机贴在输入框上方，收成一行，点「Mehr」才展开正文。
 */
export function ClusterHintBubble({ clusterId, changed, onDismiss, subjectHint = false }: ClusterHintBubbleProps) {
  const { t } = useTranslation('starmap')
  const titleId = useId()
  const [open, setOpen] = useState(false)
  const reducedMotion = usePrefersReducedMotion()
  const [leaving, setLeaving] = useState(false)
  const dismissRef = useRef(onDismiss)
  useEffect(() => {
    dismissRef.current = onDismiss
  }, [onDismiss])
  useEffect(() => {
    if (!leaving) return
    const timer = window.setTimeout(() => dismissRef.current(), reducedMotion ? REDUCED_EXIT_MS : BUBBLE_EXIT_MS)
    return () => window.clearTimeout(timer)
  }, [leaving, reducedMotion])
  useEffect(() => {
    if (leaving) return
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return
      event.stopPropagation()
      setLeaving(true)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [leaving])
  const title = changed ? t('clusterGuide.hintTitleChanged') : t('clusterGuide.hintTitle')
  const leave = () => setLeaving(true)
  return (
    <div data-cluster-hint={clusterId} className="pointer-events-none absolute inset-0">
      <p role="status" className="sr-only">
        {leaving ? '' : title}
      </p>
      <aside
        data-starmap-overlay
        data-canvas-keepout
        data-hint-open={open ? '' : undefined}
        aria-labelledby={titleId}
        className={cn(
          'absolute inset-x-3 bottom-[calc(0.75rem+var(--page-bottom-inset,0px))] md:inset-x-auto md:bottom-[calc(1.5rem+var(--page-bottom-inset,0px))] md:right-6 md:w-[var(--starmap-hint-width)]',
          leaving ? 'pointer-events-none' : 'pointer-events-auto',
        )}
      >
        <div className="starmap-first-landing starmap-flat-bubble space-y-2 px-4 py-2 text-on-sky md:py-3" data-shown data-leaving={leaving || undefined}>
          <div className="flex items-center gap-2">
            <Murmi mood="pointing" size={32} facing="right" />
            <h2 id={titleId} className="m-0 min-w-0 flex-1 text-[14px] font-semibold text-[color:var(--on-sky-text)] md:text-[15px]">
              {title}
            </h2>
            {!open && (
              <button
                type="button"
                data-hint-more
                aria-expanded={false}
                onClick={() => setOpen(true)}
                className="inline-flex min-h-11 shrink-0 cursor-pointer items-center border-0 bg-transparent px-1 text-[13px] font-semibold text-[color:var(--on-sky-plain)] underline underline-offset-2 hover:opacity-70 md:hidden"
              >
                {t('clusterGuide.more')}
              </button>
            )}
            <button
              type="button"
              aria-label={t('clusterGuide.close')}
              title={t('clusterGuide.close')}
              onClick={leave}
              className="-mr-2 -my-1 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent p-0 text-[color:var(--on-sky-plain)] hover:bg-[color:var(--shell136-chip)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring"
            >
              <X size={18} strokeWidth={1.6} aria-hidden="true" />
            </button>
          </div>
          <p data-hint-body className={cn('m-0 text-[13px] leading-5 text-[color:var(--on-sky-text-body)] md:block', !open && 'hidden')}>
            {changed ? t('clusterGuide.hintBodyChanged') : t('clusterGuide.hintBody')}
          </p>
          {/* 卡 137：怎么换学科写在卡里，不在卡外另起一行压着卡。 */}
          {subjectHint && (
            <p data-hint-subjects className={cn('m-0 t-meta text-type-dim md:block', !open && 'hidden')}>
              <span className="hidden md:inline">{t('shell137.keysHint')}</span>
              <span className="md:hidden">{t('shell137.swipeHint')}</span>
            </p>
          )}
          <div className={cn('items-center gap-2 pb-1 pt-0.5 md:flex md:pb-0', open ? 'flex' : 'hidden')}>
            <Button {...WAY_FIRST} onClick={leave}>
              {t('clusterGuide.gotIt')}
            </Button>
          </div>
        </div>
      </aside>
    </div>
  )
}

/** A cluster by the part its stars fill, so Murmi stands close to them and the others stay clear. */
function useNearCluster(clusterId: string, others: readonly string[] | undefined, locate: (id: string) => StarOnScreen | null) {
  const clusters = useMemo(() => new Set([clusterId, ...(others ?? [])]), [clusterId, others])
  return useCallback(
    (id: string) => {
      const spot = locate(id)
      return spot && clusters.has(id) ? { ...spot, size: spot.size * CLUSTER_STARS_SHARE } : spot
    },
    [locate, clusters],
  )
}

export type ClusterLandingBubbleProps = {
  /** The cluster holding the recommended star. */
  clusterId: string
  /** The recommended star, which Murmi names. */
  star: Star
  /** The other clusters on screen: the bubble keeps clear of them. */
  others?: readonly string[]
  /** Where a star or a cluster is drawn now, from the map's engine. */
  locate: (id: string) => StarOnScreen | null
  watch?: (listener: () => void) => () => void
  /** "Look around first", or Escape. */
  onDismiss: () => void
  /** For tests: the frame clock. */
  scheduler?: FrameScheduler
}

/**
 * A newcomer's first landing on a sky of clusters (#769): Murmi beside the
 * cluster holding the recommended star says to begin there, and that a tap
 * on it opens its learning route. One bubble, in place of the clusters' hint;
 * "Look around first" (or Escape) waves it away, as on any first landing.
 */
export function ClusterLandingBubble({ clusterId, star, others, locate, watch, onDismiss, scheduler }: ClusterLandingBubbleProps) {
  const { t } = useTranslation('starmap')
  const near = useNearCluster(clusterId, others, locate)
  return (
    <MurmiBubble
      unitId={clusterId}
      avoid={others}
      marker="data-cluster-landing"
      // Recommended for the year group the profile says (#591): Murmi says so.
      title={star.recommendation?.reason === 'grade' ? t('clusterGuide.startTitleGrade') : t('clusterGuide.startTitle')}
      body={t('clusterGuide.startBody', { name: star.name })}
      locate={near}
      watch={watch}
      onDismiss={onDismiss}
      scheduler={scheduler}
      ways={({ leave }) => (
        <Button {...WAY_TEXT} onClick={leave}>
          {t('firstLanding.later')}
        </Button>
      )}
    />
  )
}
