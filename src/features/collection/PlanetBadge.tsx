/*
 * 卡 137、#871：星球徽章，画的就是学科页上那颗星球自己。收齐的外面一整圈金；学过没收齐的，金弧是学会的那一份，
 * 其余是灰轨；没开始的同一颗星球压暗，不画圈。不变灰也不上锁：先修从不锁人（ADR 0004）。
 * 状态由所在链接的读屏名说，这里只给眼睛看。
 */
import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { BADGE, badgeScale } from '@/features/collection/badgeBody'
import type { RegionProgress } from '@/features/starmap/constellation/regions'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { RegionPlanetGlyph } from '@/features/starmap/regionPlanet/RegionPlanetGlyph'
import { canPlay, playSequence } from '@/motion'
import '@/features/collection/collection.css'

/** 星球的画四边各到 72。 */
const PICTURE = 144

export function PlanetBadge({ progress, size = 'wall', fresh = false }: { progress: RegionProgress; size?: 'home' | 'compact' | 'wall' | 'near'; fresh?: boolean }) {
  const { state, lit, total, region } = progress
  const root = useRef<HTMLSpanElement>(null)
  const reduced = usePrefersReducedMotion()
  // 新收集：星球转进来，金圈画满，只播一次。页面照常画好完成的样子。
  useLayoutEffect(() => {
    if (!fresh || reduced || !canPlay() || !root.current) return
    const playing = playSequence(
      'collect',
      { planet: root.current.querySelectorAll('[data-region-planet]'), ring: root.current.querySelectorAll('.collection-ring-lit') },
      () => playing.cancel(),
    )
    return () => playing.cancel()
  }, [fresh, reduced])
  const done = state === 'done'
  const share = done ? 1 : total > 0 ? lit / total : 0
  return (
    <span
      ref={root}
      className="collection-badge"
      data-collection-badge={region.regionId}
      data-state={state}
      data-fresh={fresh || undefined}
      style={{ '--collection-badge': `var(--collection-badge-${size})` } as CSSProperties}
    >
      <RegionPlanetGlyph regionId={region.regionId} size={`${((badgeScale(region.regionId) * PICTURE) / BADGE.box) * 100}%`} className="collection-planet" />
      {state !== 'untouched' && (
        <svg aria-hidden="true" viewBox={`${-BADGE.box / 2} ${-BADGE.box / 2} ${BADGE.box} ${BADGE.box}`} className="collection-ring" data-collection-ring={Math.round(share * 100)}>
          {!done && <circle r={BADGE.ring} strokeWidth={BADGE.line} className="collection-ring-track" />}
          {share > 0 && <circle r={BADGE.ring} strokeWidth={BADGE.line} pathLength={1} strokeDasharray={done ? undefined : `${share} 1`} transform="rotate(-90)" className="collection-ring-lit" />}
        </svg>
      )}
    </span>
  )
}
