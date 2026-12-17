/*
 * A zone in the learning network, drawn as the star map draws a constellation
 * on the subject's whole view (card 136/137): a dark disc in a thin ring with
 * a core, never a bare dot. The same four looks, told by shape as well as
 * colour:
 *
 *   lit          a soft gold disc round a gold ring, a white core;
 *   in progress  a faint ring with the gold arc of what is done, a cream core;
 *   ready        a faint ring, a pale core;
 *   waiting      a faint ring, a small dim core.
 *
 * Its size follows the zoom within bounds (`hubRadius`), as the map's glyphs
 * do. The colours are the map's own tokens (`render/flatInk.ts`).
 */
import type { StarLook } from '@/features/starmap/model/starMap'

/**
 * A hub's radius, px: a share of one row's height on screen, kept between
 * these -- at most the star map's own constellation size (about 22 px), and
 * small enough that a name fits under it before the next row.
 */
export const HUB = { share: 0.26, min: 9, max: 22 } as const

export function hubRadius(rowPx: number): number {
  return Math.max(HUB.min, Math.min(HUB.max, rowPx * HUB.share))
}

/** The gold arc of what is done, from the top, clockwise. */
function arcPath(r: number, progress: number): string {
  const done = Math.max(0, Math.min(0.999, progress))
  const angle = -Math.PI / 2 + done * 2 * Math.PI
  const x = r * Math.cos(angle)
  const y = r * Math.sin(angle)
  return `M0,${-r} A${r},${r} 0 ${done > 0.5 ? 1 : 0} 1 ${x.toFixed(2)},${y.toFixed(2)}`
}

export function HubGlyph({ x, y, r, look, progress = 0 }: { x: number; y: number; r: number; look: StarLook; progress?: number }) {
  const lit = look === 'lit'
  return (
    <g transform={`translate(${x.toFixed(1)},${y.toFixed(1)})`} data-glyph-state={look}>
      {lit && <circle r={r * 1.38} fill="var(--starmap-lit-disc)" />}
      <circle r={r} fill="var(--starmap-star-fill)" stroke={lit ? 'var(--starmap-line-lit)' : 'var(--starmap-line)'} strokeWidth={lit ? 1.5 : 1.1} />
      {look === 'in_progress' && progress > 0 && <path d={arcPath(r, progress)} fill="none" stroke="var(--line-lit)" strokeWidth={1.8} strokeLinecap="round" />}
      {lit ? (
        <circle r={Math.max(2, r * 0.3)} fill="var(--on-sky-text)" />
      ) : look === 'in_progress' ? (
        <circle r={Math.max(2.5, r * 0.44)} fill="var(--starmap-lit-core)" />
      ) : look === 'waiting' ? (
        <circle r={Math.max(1.5, r * 0.22)} fill="var(--starmap-star-locked)" />
      ) : (
        <circle r={Math.max(2, r * 0.34)} fill="var(--starmap-star-ring)" opacity={0.75} />
      )}
    </g>
  )
}

/** The dotted gold ring the map puts round the constellation it is on: here, the selected zone. */
export function HubRing({ x, y, r }: { x: number; y: number; r: number }) {
  return <circle cx={x} cy={y} r={r * 1.62} fill="none" stroke="var(--line-lit)" strokeWidth={1.2} strokeDasharray="1.5 3" strokeLinecap="round" data-route-selected-ring />
}
