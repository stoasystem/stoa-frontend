/*
 * The route rings over the star map (#787, part 1; `routeRule.ts` says the
 * rule). Drawn straight over the canvas, under Murmi and the map's controls,
 * and never taking a pointer event (so it is no `data-starmap-overlay`): a
 * click on a ringed cluster still reaches the engine, which opens its route
 * scene as before.
 *
 * It follows the camera through the engine's `onFrame`, which `StarMapView`
 * hands down as `watchFrames`: after every frame drawn it reads whether the
 * map is at the whole view, which cluster the mouse rings, and where each
 * cluster's ring is, so rings and labels move with a pinch or the wheel. The
 * whole view and the ringed cluster go through React only when they change;
 * positions are written straight onto the elements.
 *
 *   - Mouse: only the cluster under it (or the one the preview holds), with a
 *     glow, breathing gently, and "Open learning route" beside it.
 *   - Touch: every cluster, a faint ring and a small "Learning route".
 *   - Zoomed in past the whole view, or while a newcomer's first landing
 *     rings its own cluster (#769), or with a star chosen: none.
 *
 * Reduced motion: no breathing and no fade; rings come and go at once.
 */
import { Route } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { labelTop, previewHeldCluster } from '@/features/starmap/routeRings/routeRule'
import type { LayerTarget } from '@/features/starmap/view/layers'
import { TOUCH_QUERY, useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { cn } from '@/lib/utils'

export type RouteRingsProps = {
  /** The map's engine, read after each frame. */
  engine: () => StarMapEngine | null
  /** Subscribe to the engine's frames (`onFrame`); returns the way to stop. */
  watchFrames: (listener: () => void) => () => void
  /** The clusters on the map, by id. */
  clusters: readonly string[]
  /** Whether a cluster chosen on the whole view opens its route scene (the page passed `onOpenCluster`). */
  clustersOpen: boolean
  /** A newcomer's first landing rings a cluster (#769): the route rings stand back meanwhile. */
  landing: boolean
  layer: LayerTarget['layer']
  stageWidth: number
  stageHeight: number
  /** The band along the bottom for the help star and the zoom buttons, CSS px: labels stay out of it. */
  bottomBand: number
}

const GLASS = {
  background: 'var(--sky-glass)',
  backdropFilter: 'blur(var(--sky-glass-blur))',
  WebkitBackdropFilter: 'blur(var(--sky-glass-blur))',
} as const

export function RouteRings({ engine, watchFrames, clusters, clustersOpen, landing, layer, stageWidth, stageHeight, bottomBand }: RouteRingsProps) {
  const { t } = useTranslation('starmap')
  const touch = useMediaQuery(TOUCH_QUERY)
  const reducedMotion = usePrefersReducedMotion()
  const [whole, setWhole] = useState(() => engine()?.zoom.wholeView ?? true)
  const [hovered, setHovered] = useState<string | null>(null)
  const held = previewHeldCluster()
  const rings = useRef(new Map<string, SVGGElement>())
  const labels = useRef(new Map<string, HTMLElement>())
  const now = useRef({ whole, hovered, width: stageWidth, height: stageHeight, bottom: bottomBand })
  now.current.width = stageWidth
  now.current.height = stageHeight
  now.current.bottom = bottomBand

  const follow = useCallback(() => {
    const e = engine()
    if (!e) return
    const w = e.zoom.wholeView
    if (w !== now.current.whole) {
      now.current.whole = w
      setWhole(w)
    }
    const h = e.hoverRingCluster
    if (h !== now.current.hovered) {
      now.current.hovered = h
      setHovered(h)
    }
    const { width, height, bottom } = now.current
    for (const [id, group] of rings.current) {
      const ring = e.clusterRingOnScreen(id)
      // Not drawn (another galaxy round the sky's ring): hidden, not left where it was.
      group.style.visibility = ring ? '' : 'hidden'
      if (!ring) continue
      for (const circle of group.querySelectorAll('circle')) {
        circle.setAttribute('cx', ring.x.toFixed(1))
        circle.setAttribute('cy', ring.y.toFixed(1))
        circle.setAttribute('r', ring.r.toFixed(1))
      }
      const label = labels.current.get(id)
      if (!label) continue
      const name = e.nebulaOnScreen(id)?.name
      const top = labelTop(ring, name ? (name.y0 + name.y1) / 2 : null, label.offsetHeight)
      const off = ring.x < 0 || ring.x > width || top < 0 || top > height
      label.style.visibility = off ? 'hidden' : ''
      if (off) continue
      const half = label.offsetWidth / 2 + 8
      const x = width > 2 * half ? Math.max(half, Math.min(width - half, ring.x)) : ring.x
      // Never down into the band of the help star and the zoom buttons.
      const y = Math.min(top, height - bottom - label.offsetHeight)
      label.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translateX(-50%)`
    }
  }, [engine])

  useEffect(() => {
    const stop = watchFrames(follow)
    // Mounted after the map came to rest: place them now, not at the next frame.
    follow()
    return stop
  }, [watchFrames, follow])
  // A label's text, and so its width, changes with the ring under the mouse: placed again at once.
  useLayoutEffect(() => follow(), [follow, hovered, held, touch])

  const shownAtAll = whole && clustersOpen && !landing && layer !== 'star'
  const fade = reducedMotion ? 'transition-none' : 'transition-opacity duration-300 ease-[var(--ease-out)]'
  const mode = !shownAtAll ? 'none' : touch ? 'all' : 'hover'

  const ringRef = (id: string) => (element: SVGGElement | null) => {
    if (element) rings.current.set(id, element)
    else rings.current.delete(id)
  }
  const labelRef = (id: string) => (element: HTMLElement | null) => {
    if (element) labels.current.set(id, element)
    else labels.current.delete(id)
  }

  return (
    <div data-route-rings={mode} aria-hidden="true" className="pointer-events-none absolute inset-0">
      <svg className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          <filter id="stoa-route-ring-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>
        {clusters.map((id) => {
          const hot = hovered === id || held === id
          const shown = shownAtAll && (touch || hot)
          return (
            <g key={id} ref={ringRef(id)} data-route-ring={id} data-hot={hot ? '' : undefined} data-shown={shown ? '' : undefined} className={fade} style={{ opacity: shown ? 1 : 0 }}>
              <circle fill="none" stroke="var(--lit)" strokeWidth={8} opacity={hot ? 0.35 : 0} filter={hot ? 'url(#stoa-route-ring-glow)' : undefined} />
              <circle
                fill="none"
                stroke="var(--lit)"
                strokeWidth={hot ? 2.5 : 1.25}
                opacity={hot ? 1 : 0.45}
                data-route-ring-breathe={hot && shown && !reducedMotion ? '' : undefined}
              />
            </g>
          )
        })}
      </svg>
      {clusters.map((id) => {
        const hot = hovered === id || held === id
        const shown = shownAtAll && (touch || hot)
        return (
          <div key={id} ref={labelRef(id)} className="absolute top-0 left-0">
            <span
              data-route-ring-label={id}
              data-shown={shown ? '' : undefined}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border border-solid px-2 whitespace-nowrap',
                hot ? 'h-7 border-[color:var(--lit)] text-[12px] font-semibold text-on-sky' : 'h-6 border-[color:var(--lit)]/50 text-[11px] text-[color:var(--on-sky-text-body)]',
                fade,
                shown ? 'opacity-100' : 'opacity-0',
              )}
              style={GLASS}
            >
              <Route size={hot ? 14 : 12} strokeWidth={1.8} aria-hidden="true" className="text-[color:var(--lit)]" />
              {t(hot ? 'routeRings.open' : 'routeRings.label')}
            </span>
          </div>
        )
      })}
    </div>
  )
}
