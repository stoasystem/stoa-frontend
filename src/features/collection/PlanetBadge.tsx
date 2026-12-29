/*
 * 卡 137：星座徽章。圆框里画星座连线，点亮的星与两端都亮的连线为金色；
 * 收齐的金框，动过没收齐的外圈画进度弧，没动过的整体压暗。
 */
import type { CSSProperties } from 'react'
import { CONSTELLATIONS } from '@/features/starmap/constellation/constellationSky.data'
import type { RegionProgress } from '@/features/starmap/constellation/regions'
import type { LearningState } from '@/features/starmap/model/starMap'
import '@/features/collection/collection.css'

const FIGURES = new Map(CONSTELLATIONS.map((c) => [c.id, c]))

/** 星座坐标按宽归一，高不超过 0.8。 */
const VIEW_H = 0.8
const STAR_R = { lit: 0.034, open: 0.028, spare: 0.016 }

/** 星座小图：states 按星序，多出的连线星是空星。fresh 时连线按星序逐段描金。 */
export function MiniConstellation({ constellation, states, fresh = false, className }: { constellation: string; states: readonly LearningState[]; fresh?: boolean; className?: string }) {
  const figure = FIGURES.get(constellation)
  if (!figure) return null
  const count = figure.stars.length / 2
  const at = (i: number) => [figure.stars[2 * i], figure.stars[2 * i + 1]] as const
  const state = (i: number): LearningState | 'spare' => (i < states.length ? states[i] : 'spare')
  const lit = (i: number) => state(i) === 'lit'
  const segments = figure.lines.flatMap((line) => line.slice(1).map((b, k) => [line[k], b] as const))
  let step = 0
  return (
    <svg aria-hidden="true" viewBox={`0 0 1 ${VIEW_H}`} className={className ?? 'collection-mini'} data-collection-mini={constellation}>
      {segments.map(([a, b], k) => {
        const [x1, y1] = at(a)
        const [x2, y2] = at(b)
        const both = lit(a) && lit(b)
        const half = !both && ((lit(a) && state(b) === 'in_progress') || (lit(b) && state(a) === 'in_progress'))
        const kind = both ? 'lit' : half ? 'half' : 'dim'
        const draw = fresh && both
        const style = draw ? ({ '--collection-draw-index': step++ } as CSSProperties) : undefined
        return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} pathLength={1} className={draw ? 'collection-line collection-draw' : 'collection-line'} data-line={kind} style={style} />
      })}
      {Array.from({ length: count }, (_, i) => {
        const [x, y] = at(i)
        const s = state(i)
        const r = s === 'lit' ? STAR_R.lit : s === 'spare' ? STAR_R.spare : STAR_R.open
        return <circle key={i} cx={x} cy={y} r={r} className="collection-star" data-star={s} />
      })}
    </svg>
  )
}

export function ConstellationBadge({
  progress,
  states,
  size = 'wall',
  fresh = false,
}: {
  progress: RegionProgress
  states: readonly LearningState[]
  size?: 'home' | 'phone' | 'wall'
  fresh?: boolean
}) {
  const { state, lit, total } = progress
  const share = total > 0 ? lit / total : 0
  return (
    <span
      className={fresh ? 'collection-badge collection-flip' : 'collection-badge'}
      data-collection-badge={progress.region.regionId}
      data-state={state}
      data-fresh={fresh || undefined}
      style={{ '--collection-badge': `var(--collection-badge-${size})` } as CSSProperties}
    >
      {lit > 0 && state !== 'done' && (
        <svg aria-hidden="true" viewBox="-50 -50 100 100" className="collection-ring" data-collection-ring={Math.round(share * 100)}>
          <circle r={47} className="collection-ring-track" />
          <circle r={47} pathLength={100} strokeDasharray={`${share * 100} 100`} transform="rotate(-90)" className="collection-ring-lit" />
        </svg>
      )}
      <MiniConstellation constellation={progress.region.constellation} states={states} fresh={fresh} />
    </span>
  )
}
