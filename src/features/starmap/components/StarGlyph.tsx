/*
 * 星的字形（SVG），用于图例、星卡、学习顺序条等 DOM 里的星。卡 137 与画布同源：
 * 尺寸一律从 glyph.ts 的 STATE_GLYPH 按框边长换算，画法照 constellation137.ts 的 drawStar。
 *
 *   未解锁    小灰点
 *   可以学    空心圆，白描边
 *   推荐      外加金色虚线环
 *   学习中    淡金底环上一段实金进度弧，内有金芯
 *   已点亮    金色四芒星，中心浅金点
 *   该复习    四芒星右上加白点
 */
import { progressArc, STATE_GLYPH } from '@/features/starmap/render/glyph'
import type { StarLook } from '@/features/starmap/model/starMap'

const LIT = 'var(--lit)'
const SKY = 'var(--sky)'
const WHITE = 'var(--on-sky-text)'
const STAR_FILL = 'var(--starmap-star-fill)'
const LOCKED = 'var(--starmap-star-locked)'
const LIT_CORE = 'var(--starmap-lit-core)'
const TRACK = 'var(--line-progress)'

/** 四芒星的八个顶点，与画布 sparklePath 同一条路径。 */
export function sparklePoints(tip: number, waist: number): [number, number][] {
  const k = tip * waist
  return [
    [0, -tip],
    [k, -k],
    [tip, 0],
    [k, k],
    [0, tip],
    [-k, k],
    [-tip, 0],
    [-k, -k],
  ]
}

export type GlyphShape =
  | {
      part: string
      kind: 'circle'
      cx: number
      cy: number
      r: number
      fill: string
      stroke?: string
      strokeWidth?: number
      dash?: readonly [number, number]
      /** 卡 138 B：只画从正上方顺时针的这一段，弧度。 */
      sweep?: number
    }
  | { part: string; kind: 'polygon'; points: [number, number][]; fill: string }

/** 一颗星在 size px 框里的图形，单位 px、以星心为原点；线宽与最小半径的下限与画布相同。 */
export function glyphShapes(state: StarLook, size: number, { recommended = false, reviewDue = false, progress = 0 } = {}): GlyphShape[] {
  const g = STATE_GLYPH
  const line = (share: number) => Math.max(g.minStroke, share * size)
  const out: GlyphShape[] = []
  if (state === 'lit') {
    out.push({ part: 'sparkle', kind: 'polygon', points: sparklePoints(g.lit.tip * size, g.lit.waist), fill: LIT })
    out.push({ part: 'core', kind: 'circle', cx: 0, cy: 0, r: Math.max(1, g.lit.core * size), fill: LIT_CORE })
    if (reviewDue) {
      const off = g.review.offset * size
      out.push({ part: 'review', kind: 'circle', cx: off, cy: -off, r: Math.max(1.5, g.review.radius * size), fill: WHITE, stroke: SKY, strokeWidth: line(g.review.outline) })
    }
  } else if (state === 'in_progress') {
    const r = g.inProgress.ring * size
    out.push({ part: 'ring', kind: 'circle', cx: 0, cy: 0, r, fill: STAR_FILL, stroke: TRACK, strokeWidth: line(g.inProgress.width) })
    const arc = progressArc(progress)
    if (arc.to > arc.from) out.push({ part: 'arc', kind: 'circle', cx: 0, cy: 0, r, fill: 'none', stroke: LIT, strokeWidth: line(g.inProgress.width), sweep: arc.to - arc.from })
    out.push({ part: 'core', kind: 'circle', cx: 0, cy: 0, r: g.inProgress.core * size, fill: LIT })
  } else if (state === 'ready' && recommended) {
    // 卡 139 补：一颗星至多一圈环，推荐的那一圈是外面的金色虚线环；里面只有实心底与金芯（与画布同一套）。
    out.push({ part: 'ring', kind: 'circle', cx: 0, cy: 0, r: Math.max(2, g.ready.ring * size), fill: STAR_FILL })
    out.push({ part: 'core', kind: 'circle', cx: 0, cy: 0, r: g.inProgress.core * size, fill: LIT })
  } else if (state === 'ready') {
    out.push({ part: 'ring', kind: 'circle', cx: 0, cy: 0, r: Math.max(2, g.ready.ring * size), fill: STAR_FILL, stroke: WHITE, strokeWidth: line(g.ready.width) })
  } else {
    out.push({ part: 'dot', kind: 'circle', cx: 0, cy: 0, r: Math.max(1.5, g.waiting.dot * size), fill: LOCKED })
  }
  // 学习中的星已有进度环，不再加虚线环。
  if (recommended && state !== 'in_progress') {
    const r = g.recommended
    out.unshift({
      part: 'recommended',
      kind: 'circle',
      cx: 0,
      cy: 0,
      r: r.ring * size,
      fill: 'none',
      stroke: LIT,
      strokeWidth: line(r.width),
      dash: [Math.max(2, r.dash[0] * size), Math.max(2, r.dash[1] * size)],
    })
  }
  return out
}

/** 卡 138 B：图例里学习中的星不给进度时画半圈，看得出是进度弧。 */
export const LEGEND_PROGRESS = 0.5

export function StarGlyph({
  state,
  size,
  progress = LEGEND_PROGRESS,
  recommended = false,
  reviewDue = false,
  breathe = false,
}: {
  /** How the star is drawn: its learning state, or `waiting` (`starLook`). */
  state: StarLook
  size: number
  /** 学习中的星的课程完成比例：淡金底环上画这一段实金弧，与画布同一画法；不给时按图例画半圈。 */
  progress?: number
  recommended?: boolean
  reviewDue?: boolean
  /** Breathing (CSS, held still under reduced motion). */
  breathe?: boolean
}) {
  const half = size / 2
  const shapes = glyphShapes(state, size, { recommended, reviewDue, progress: state === 'in_progress' ? progress : 0 })
  return (
    <svg
      width={size}
      height={size}
      viewBox={`${-half} ${-half} ${size} ${size}`}
      aria-hidden="true"
      focusable="false"
      style={{ display: 'block', overflow: 'visible' }}
      data-starmap-breathe={breathe ? '' : undefined}
      data-glyph-state={state}
    >
      {shapes.map((shape) =>
        shape.kind === 'polygon' ? (
          <polygon key={shape.part} className="starmap-star" data-glyph-part={shape.part} points={shape.points.map((p) => p.join(',')).join(' ')} fill={shape.fill} />
        ) : (
          <circle
            key={shape.part}
            className={shape.part === 'core' || shape.part === 'ring' || shape.part === 'dot' ? 'starmap-star' : undefined}
            data-glyph-part={shape.part}
            cx={shape.cx || undefined}
            cy={shape.cy || undefined}
            r={shape.r}
            fill={shape.fill}
            stroke={shape.stroke}
            strokeWidth={shape.strokeWidth}
            strokeLinecap={shape.sweep !== undefined ? 'round' : undefined}
            strokeDasharray={
              shape.sweep !== undefined ? `${shape.r * shape.sweep} ${2 * Math.PI * shape.r}` : shape.dash ? shape.dash.join(' ') : undefined
            }
            transform={shape.sweep !== undefined ? 'rotate(-90)' : undefined}
          />
        ),
      )}
    </svg>
  )
}
