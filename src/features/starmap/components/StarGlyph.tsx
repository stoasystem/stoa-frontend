/*
 * The star glyph in SVG, for the star layer, the legend and the cluster route.
 * Card 136 draws it flat, the same as the canvas (`drawStateGlyph`, `FLAT_GLYPH`),
 * so the legend reads true wherever the glyph is drawn:
 *
 *   lit          a pale gold core on a faint gold disc
 *   in progress  a gold core in a gold ring, the lessons done as a solid arc on it
 *   ready        a dark disc in a white ring
 *   waiting      the ready ring smaller and fainter
 */
import { FLAT_GLYPH, GLYPH_LARGE, GLYPH_SMALL, WAITING_RING_ALPHA } from '@/features/starmap/render/glyph'
import type { StarLook } from '@/features/starmap/model/starMap'

const LIT = 'var(--lit)'
const SKY = 'var(--sky)'
const WHITE = 'var(--on-sky-text)'
const STAR_RING = 'var(--starmap-star-ring)'
const STAR_FILL = 'var(--starmap-star-fill)'
const LIT_CORE = 'var(--starmap-lit-core)'
const LIT_DISC = 'var(--starmap-lit-disc)'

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
  const u = cut.box
  const half = u / 2

  let body
  if (state === 'lit') {
    const g = FLAT_GLYPH.lit
    body = (
      <>
        <circle r={g.disc * u} fill={LIT_DISC} />
        <circle className="starmap-star" r={g.core * u} fill={LIT_CORE} />
      </>
    )
  } else if (state === 'in_progress') {
    const g = FLAT_GLYPH.inProgress
    const r = g.ring * u
    const circumference = 2 * Math.PI * r
    const done = Math.min(1, Math.max(0, progress))
    body = (
      <>
        <circle r={r} fill="none" stroke={LIT} strokeOpacity={g.track} strokeWidth={g.width * u} data-glyph-part="track" />
        {done > 0 && (
          <circle
            r={r}
            fill="none"
            stroke={LIT}
            strokeWidth={g.width * u}
            strokeDasharray={`${circumference * done} ${circumference}`}
            transform="rotate(-90)"
            data-glyph-part="arc"
          />
        )}
        <circle className="starmap-star" r={g.core * u} fill={LIT} />
      </>
    )
  } else if (state === 'ready') {
    const g = FLAT_GLYPH.ready
    body = <circle className="starmap-star" r={g.ring * u} fill={STAR_FILL} stroke={STAR_RING} strokeWidth={g.width * u} />
  } else {
    const g = FLAT_GLYPH.waiting
    body = <circle r={g.ring * u} fill={STAR_FILL} stroke={STAR_RING} strokeWidth={g.width * u} opacity={WAITING_RING_ALPHA / 0.85} />
  }

  const r = FLAT_GLYPH.recommended
  const review = FLAT_GLYPH.review
  const pip = (review.offset * u) / Math.SQRT2
  // 与画布同样的下限：虚线环至少 1.2px 宽、每段至少 2px。
  const px = u / size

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
      {recommended && <circle r={r.ring * u} fill="none" stroke={LIT} strokeOpacity={0.9} strokeWidth={Math.max(r.width * u, 1.2 * px)} strokeDasharray={`${Math.max(r.dash[0] * u, 2 * px)} ${Math.max(r.dash[1] * u, 2 * px)}`} />}
      {body}
      {reviewDue && (
        <>
          <circle cx={pip} cy={-pip} r={(review.radius + review.outline) * u} fill={SKY} />
          <circle cx={pip} cy={-pip} r={review.radius * u} fill={WHITE} />
        </>
      )}
    </svg>
  )
}
