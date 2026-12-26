/*
 * A constellation of mathematics as a map of Saturn (stoa-frontend#859): each
 * knowledge point is a raised island, joined in learning order. Where things
 * stand is `mapLayout.ts`'s, what they look like `art/`'s. It takes the place
 * of `surface/PlanetSurface.tsx` on this planet and keeps its class names for
 * what the rest of the page looks for: the places, their names, the scroller.
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { isle } from '@/features/starmap/planetMap/art/tone'
import { MapIsland, type IslandLink } from '@/features/starmap/planetMap/MapIsland'
import { mapLayout } from '@/features/starmap/planetMap/mapLayout'
import { MapRoute } from '@/features/starmap/planetMap/MapRoute'
import type { MapInput } from '@/features/starmap/planetMap/mapSites'
import { lookOf } from '@/features/starmap/planetMap/mapState'
import { PlanetSky } from '@/features/starmap/planetMap/PlanetSky'
import { useIdle, useJourney } from '@/features/starmap/planetMap/useMapMotion'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { textWidth } from '@/features/starmap/surface/geometry/label'
import { LandingClouds, LandingSpace } from '@/features/starmap/surface/LandingScene'
import type { PlanetSurfaceProps } from '@/features/starmap/surface/PlanetSurface'
import { UNTOUCHED } from '@/features/starmap/surface/progress'
import { useLanding } from '@/features/starmap/surface/useLanding'
import { MotionSwap } from '@/motion'
import { surfacePlanetOf } from '@/features/starmap/surface/themes'
import '@/features/starmap/surface/surface.css'
import '@/features/starmap/planetMap/planetMap.css'
import '@/features/starmap/planetMap/planets/colours.css'

export type PlanetMapProps = PlanetSurfaceProps & {
  /** The constellation's name as the header writes it. */
  heading: string
  /** The way into a place, by its id; null: there is none yet, and its card says so. */
  linkOf: (id: string) => IslandLink | null
}

/** The header's left side: the trail and the constellation's name, which is set at this size. */
const TITLE = { left: 60, size: 25, least: 330 }
/** Its right side: the way to another subject, the streak. */
const TOOLS = { width: 180, bottom: 124 }

export function headerCorner(name: string, width: number, right: number): NonNullable<MapInput['corner']> {
  return { left: TITLE.left + Math.max(TITLE.least, textWidth(name) * TITLE.size), right: Math.min(width - TOOLS.width, width - right), bottom: TOOLS.bottom }
}

/** Which way the island where the student is has gone out of sight; null while it is there. */
function useAway(root: RefObject<HTMLElement | null>, currentId: string | null, foot: number, shape: unknown) {
  const [away, setAway] = useState<'up' | 'down' | null>(null)
  useEffect(() => {
    const scroller = root.current?.querySelector('.planet-surface__scroll')
    const place = root.current?.querySelector('[data-motion-swap="in"] .planet-surface__place[aria-current]')
    if (!scroller || !place || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => setAway(entry.isIntersecting ? null : entry.boundingClientRect.top < (entry.rootBounds?.top ?? 0) ? 'up' : 'down'),
      { root: scroller, rootMargin: `0px 0px -${Math.round(foot)}px 0px`, threshold: 0.35 },
    )
    observer.observe(place)
    return () => {
      observer.disconnect()
      setAway(null)
    }
  }, [root, currentId, foot, shape])
  return away
}

export function PlanetMap({ subjectId, name, id = name, places, progress, selectedId, currentId, onSelect, width, height, layout, reserved, children, landing = false, onLanded, heading, linkOf }: PlanetMapProps) {
  const { t } = useTranslation('starmap')
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  const landingNow = useLanding(root, landing, onLanded)
  const at = (id: string) => progress[id] ?? UNTOUCHED
  const planet = surfacePlanetOf(subjectId)
  const phone = layout === 'phone'
  // By value: a parent that builds its places anew on every render does not make the map be worked out again.
  const key = JSON.stringify({
    planet,
    places: places.map((place) => ({ ...place, lessons: at(place.id).total })),
    width,
    height,
    layout,
    reserved,
    corner: phone ? undefined : headerCorner(heading, width, reserved.right),
  } satisfies MapInput)
  const geometry = useMemo(() => mapLayout(JSON.parse(key) as MapInput), [key])
  const { sites, legs, scale } = geometry
  const { flying, learned, arrived } = useJourney(root, places[0]?.id ?? '', { currentId, progress })
  useIdle(root, !landingNow && flying === null, `${key} ${currentId}`)
  const away = useAway(root, currentId, reserved.bottom, key)
  const lookKey = legs.map(({ to }) => lookOf(at(sites[to].id), sites[to].id === currentId)).join(' ')
  const looks = useMemo(() => (lookKey === '' ? [] : lookKey.split(' ')) as ReturnType<typeof lookOf>[], [lookKey])
  const halo = sites.find((site) => site.id === currentId && site.id !== flying)
  // Another one is another planet: no walk along the horizon, the one gives way to the other.
  const walk = { id, scroller }
  const Arrow = away === 'up' ? ArrowUp : ArrowDown
  return (
    <div ref={root} className="planet-surface planet-map" data-surface="sky" data-planet={planet} data-layout={layout} data-archipelago={geometry.archipelago || undefined} data-landing={landingNow || undefined} data-flying={flying ?? undefined} style={{ width, height }}>
      {landingNow ? <LandingSpace subjectId={subjectId} planet={planet} width={width} height={height} phone={phone} /> : null}
      {/* A place reached by keyboard comes to rest clear of the header and of what lies over the foot. */}
      <div ref={scroller} className="planet-surface__scroll" style={{ scrollPaddingTop: Math.min(reserved.top, 72), scrollPaddingBottom: reserved.bottom }}>
        <div style={{ position: 'relative', width, height: geometry.height }}>
          <div className="planet-surface__reach">
            <MotionSwap role="ground" {...walk}>
              <PlanetSky planet={planet} geometry={geometry} screen={height} phone={phone} />
            </MotionSwap>
            <MotionSwap role="terrain" {...walk}>
              {halo && halo.kind !== 'moon' ? (
                <svg className="planet-map__planet" data-landing-part={landingNow ? 'late' : undefined} width="1" height="1" overflow="visible" aria-hidden="true" focusable="false">
                  <ellipse data-part="halo" cx={halo.x + 6 * scale} cy={halo.y + 34 * scale} rx={205 * scale} ry={128 * scale} fill={isle('halo')} />
                </svg>
              ) : null}
              <MapRoute geometry={geometry} looks={looks} phone={phone} flying={landingNow} />
            </MotionSwap>
          </div>
          {children}
          <div className="planet-surface__reach">
            <MotionSwap role="signs" {...walk}>
              <ol className="planet-surface__places" aria-label={name}>
                {sites.map((site, i) => (
                  <MapIsland
                    key={site.id}
                    planet={planet}
                    site={site}
                    name={places[i].name}
                    buildsOn={legs[i - 1]?.kind === 'builds' ? places[i - 1].name : null}
                    scale={scale}
                    phone={phone}
                    progress={at(site.id)}
                    chosen={site.id === selectedId}
                    current={site.id === currentId}
                    awaited={site.id === flying}
                    learned={site.id === learned}
                    arrived={site.id === arrived}
                    link={linkOf(site.id)}
                    onSelect={onSelect}
                  />
                ))}
              </ol>
            </MotionSwap>
          </div>
        </div>
      </div>
      {away && !landingNow ? (
        <button
          type="button"
          data-starmap-overlay
          data-back-to-murmi={away}
          className="planet-map__back"
          style={{ bottom: reserved.bottom }}
          onClick={() => {
            const place = root.current?.querySelector<HTMLElement>('[data-motion-swap="in"] .planet-surface__place[aria-current]')
            place?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
            place?.focus({ preventScroll: true })
          }}
        >
          <Arrow size={16} strokeWidth={2.6} aria-hidden="true" />
          {t('ground.map.backToMurmi')}
        </button>
      ) : null}
      {landingNow ? <LandingClouds width={width} height={height} phone={phone} /> : null}
    </div>
  )
}
