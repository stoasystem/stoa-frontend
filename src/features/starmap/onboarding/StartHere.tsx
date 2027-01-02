/*
 * 卡 137 入口指引：一个学科一颗星都还没开始时，首次进它的全景，顶部出一条「从这里开始：<星座> · <起点星>」。
 * 点了飞进那个星座区并选中起点星；关掉或点过就不再出，同一会话里每个学科只出一次。
 * 星座与星就是这一科的下一步（regions.ts 的 nextStepOf）。
 */
import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { nextStepOf, subjectRegionProgress, type ConstellationRegion } from '@/features/starmap/constellation/regions'
import type { Star, StarMap } from '@/features/starmap/model/starMap'
import { clusterPath } from '@/features/starmap/view/layers'
import { ATTN_PRIORITY, markSeenInSession, seenInSession, useLiveAttention } from '@/lib/attention'
import { cn } from '@/lib/utils'

export type StartHerePick = { region: ConstellationRegion; star: Star }

/** 学科一颗都没开始时，从哪个区的哪颗星开始；有进度或没有可开始的星时为 null。 */
export function startHereOf(map: StarMap, subjectId: string = map.subject.subjectId): StartHerePick | null {
  if (subjectRegionProgress(map, subjectId).some((p) => p.state !== 'untouched')) return null
  const step = nextStepOf(map, subjectId)
  return step?.region ? { region: step.region, star: step.star } : null
}

const key = (ownerId: string, subjectId: string) => `startHere.${ownerId}.${subjectId}`

export function useStartHere(map: StarMap, ownerId: string, { blocked }: { blocked: boolean }) {
  const subjectId = map.subject.subjectId
  const [closed, setClosed] = useState<string | null>(null)
  const pick = blocked || closed === subjectId ? null : startHereOf(map)
  const fresh = pick !== null && !seenInSession(key(ownerId, subjectId))
  const shownKey = fresh ? key(ownerId, subjectId) : null
  const [showing, setShowing] = useState<string | null>(null)
  // 换了学科，上一科的提示就收起
  useEffect(() => () => setShowing(null), [subjectId])
  useEffect(() => {
    if (!shownKey) return
    markSeenInSession(shownKey)
    setShowing(shownKey)
  }, [shownKey])
  const up = pick !== null && (fresh || showing === key(ownerId, subjectId))
  return {
    pick: up ? pick : null,
    dismiss: () => {
      setShowing(null)
      setClosed(subjectId)
    },
  }
}

export function StartHere({ pick, subjectId, onDismiss }: { pick: StartHerePick; subjectId: string; onDismiss: () => void }) {
  const { t } = useTranslation('starmap')
  const navigate = useNavigate()
  const label = t('shell137.startHere', { region: t(pick.region.nameKey), star: pick.star.name })
  // The pulse takes the first of the screen's places for what keeps moving (#982); with less motion `.attn-beacon` stands still anyway.
  const pulsing = useLiveAttention(ATTN_PRIORITY.beacon, true)
  return (
    <div
      data-starmap-overlay
      data-start-here={pick.region.regionId}
      className="starmap-flat pointer-events-auto absolute top-[calc(var(--starmap-top-line,var(--starmap-top-line-fallback))+var(--space-12))] left-1/2 flex max-w-[calc(100%-var(--space-32))] -translate-x-1/2 items-center gap-1 rounded-[var(--corner-pill)] py-0.5 pr-0.5 pl-1"
    >
      <button
        type="button"
        data-start-here-go
        onClick={() => {
          onDismiss()
          navigate(clusterPath(subjectId, pick.region.regionId, pick.star.unitId), { state: { fromSky: true } })
        }}
        className="inline-flex min-h-11 min-w-0 cursor-pointer items-center gap-2.5 rounded-[var(--corner-pill)] border-0 bg-transparent px-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span aria-hidden="true" className="relative inline-flex size-3 shrink-0 items-center justify-center">
          <span data-start-here-pulse={pulsing || undefined} className={cn(pulsing && 'attn-beacon', 'absolute inset-0 rounded-full border border-solid border-[color:var(--lit)]')} />
          <span className="size-2 rounded-full bg-[color:var(--lit)]" />
        </span>
        <span className="t-label t-clamp-1 text-type-primary">{label}</span>
      </button>
      <button
        type="button"
        aria-label={t('shell137.close')}
        title={t('shell137.close')}
        onClick={onDismiss}
        className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-[color:var(--on-sky-plain)] hover:bg-[color:var(--shell136-chip)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <X size={16} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </div>
  )
}
