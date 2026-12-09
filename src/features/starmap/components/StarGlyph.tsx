/*
 * The star glyph in SVG, for the star layer and the legend. Card 136 draws it
 * flat: solid discs and rings, no glow, rays or blur. Its sizes are the
 * canvas's (`render/glyph.ts`), so a star reads the same size on both.
 *
 *   lit          a pale gold disc on a gold ring
 *   in progress  a gold disc in a track, the lessons done as a gold arc
 *   ready        a hollow ring on the sky
 *   waiting      the ready ring smaller and fainter, solid, as the canvas draws it
 */
import { FLAT_GLYPH, GLYPH_LARGE, GLYPH_SMALL, WAITING_RING_ALPHA } from '@/features/starmap/render/glyph'
import type { StarLook } from '@/features/starmap/model/starMap'

const LIT = 'var(--lit)'
const SOFT = 'var(--lit-soft)'
const WHITE = 'var(--on-sky-text)'
const SKY = 'var(--sky)'
const STAR_RING = 'var(--starmap-star-ring)'
const STAR_FILL = 'var(--starmap-star-fill)'

export function StarGlyph({
  state,
  size,
  progress = 0,
  recommended = false,
  reviewDue = false,
  breathe = false,
}: {
  /** How the star is drawn: its learning state, or `waiting` (`starLook`). */
  state: StarLook
  size: number
  progress?: number
  recommended?: boolean
  reviewDue?: boolean
  /** Breathing (CSS, held still under reduced motion): the recommended star only. */
  breathe?: boolean
}) {
  const cut = size >= 30 ? GLYPH_LARGE : GLYPH_SMALL
  const half = cut.box / 2
  const line = cut.waiting.ringWidth

  let body
  if (state === 'lit') {
    const g = cut.lit
    body = (
      <>
        <circle r={g.orb * 1.15} fill={LIT} fillOpacity={0.24} />
        <circle className="starmap-star" r={g.orb * 0.55} fill={SOFT} />
      </>
    )
  } else if (state === 'in_progress') {
    const g = cut.inProgress
    const circumference = 2 * Math.PI * g.ring
    body = (
      <>
        <circle r={g.ring} fill="none" stroke={WHITE} strokeOpacity={0.16} strokeWidth={g.ringWidth * 0.6} />
        <circle
          r={g.ring}
          fill="none"
          stroke={LIT}
          strokeWidth={g.ringWidth * 0.6}
          strokeLinecap="round"
          strokeDasharray={`${circumference * Math.min(1, Math.max(0, progress))} ${circumference}`}
          transform="rotate(-90)"
        />
        <circle className="starmap-star" r={g.orb * 0.62} fill={LIT} />
      </>
    )
  } else if (state === 'ready') {
    const g = cut.ready
    body = <circle className="starmap-star" r={g.orb * 0.8} fill={SKY} stroke={WHITE} strokeOpacity={0.85} strokeWidth={line * 0.8} />
  } else {
    // 卡 136：与画布 drawStateGlyph 同一画法：实线圈，整体降透明度。
    const g = FLAT_GLYPH.waiting
    body = <circle r={g.ring * cut.box} fill={STAR_FILL} stroke={STAR_RING} strokeWidth={g.width * cut.box} opacity={WAITING_RING_ALPHA / 0.85} />
  }

  const r = cut.recommended
  const review = cut.review
  const pip = review.offset / Math.SQRT2

  return (
    <svg
      width={size}
      height={size}
      viewBox={`${-half} ${-half} ${cut.box} ${cut.box}`}
      aria-hidden="true"
      focusable="false"
      style={{ display: 'block', overflow: 'visible' }}
      data-starmap-breathe={breathe ? '' : undefined}
      data-glyph-state={state}
    >
      {recommended && <circle r={r.ring} fill="none" stroke={LIT} strokeWidth={r.ringWidth} strokeDasharray={r.dash.join(' ')} strokeLinecap="round" />}
      {body}
      {reviewDue && (
        <>
          <circle cx={pip} cy={-pip} r={review.radius + review.outline} fill={SKY} />
          <circle cx={pip} cy={-pip} r={review.radius} fill={WHITE} />
        </>
      )}
    </svg>
  )
}
