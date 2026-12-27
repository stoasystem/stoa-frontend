/*
 * One place on a planet's map (stoa-frontend#859): its island and, under it, its
 * button -- one link, inside the place. The state is said by the tick, the
 * arrow and the segments as well as by the colour.
 */
import { memo, type MouseEvent, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Murmi } from '@/components/brand/Murmi'
import { Coin } from '@/features/starmap/islands/Coin'
import { Landform } from '@/features/starmap/planetMap/art/Landform'
import { isle } from '@/features/starmap/planetMap/art/tone'
import { MOST_SEGMENTS } from '@/features/starmap/planetMap/mapLayout'
import type { IslandSite } from '@/features/starmap/planetMap/mapSites'
import { asleep, lookOf } from '@/features/starmap/planetMap/mapState'
import type { PlaceProgress } from '@/features/starmap/surface/progress'
import type { SurfacePlanet } from '@/features/starmap/surface/themes'

export type IslandLink = { to: string; state: unknown; onClick: (event: MouseEvent) => void }

type MapIslandProps = {
  planet: SurfacePlanet
  site: IslandSite
  name: string
  /** The place before it, where it builds on that one. */
  buildsOn: string | null
  scale: number
  phone: boolean
  progress: PlaceProgress
  chosen: boolean
  current: boolean
  /** The rocket is on its way here: still asleep, and Murmi not there yet. */
  awaited: boolean
  /** Learned a moment ago: its tick springs up. */
  learned: boolean
  /** Murmi has just come by rocket. */
  arrived: boolean
  /** Into the place; null: nothing to go into yet, its card says so. */
  link: IslandLink | null
  onSelect: (id: string) => void
}

function Segments({ site, progress: { done, total }, gap }: { site: IslandSite; progress: PlaceProgress; gap: number }) {
  if (total <= 0) return null
  const shares = total > MOST_SEGMENTS ? [done / total] : Array.from({ length: total }, (_, i) => (i < done ? 1 : 0))
  return (
    <span className="planet-map__segments" style={{ gap }}>
      {shares.map((share, i) => (
        <span key={i} style={{ width: site.label.segment }}>
          {share > 0 ? <span style={{ width: `${Math.min(1, share) * 100}%` }} /> : null}
        </span>
      ))}
    </span>
  )
}

export const MapIsland = memo(function MapIsland({ planet, site, name, buildsOn, scale, phone, progress, chosen, current, awaited, learned, arrived, link, onSelect }: MapIslandProps) {
  const { t } = useTranslation('starmap')
  const { label, island, murmi, x, y, kind } = site
  const look = lookOf(progress, current)
  const { state, done, total } = progress
  const box = { left: Math.min(island.left, label.left), top: Math.min(island.top, label.top), right: Math.max(island.right, label.right), bottom: Math.max(island.bottom, label.bottom) }
  const common = {
    className: 'planet-surface__place planet-map__place',
    'data-chosen': chosen || undefined,
    'data-just-learned': learned || undefined,
    'aria-label': [name, t(`state.${state}`), t('star.lessons', { done, total }), buildsOn && t('ground.map.buildsOn', { name: buildsOn }), chosen && t('ground.map.chosen')].filter(Boolean).join(', '),
    'aria-current': current ? ('step' as const) : undefined,
    style: { left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top },
  }
  const icon = phone ? 14 : 18
  const inside: ReactNode = (
    <>
      <svg className="planet-map__isle" data-asleep={asleep(progress, current && !awaited) || undefined} data-learned={look === 'learned' || undefined} data-landform={kind} width="1" height="1" fill="none" aria-hidden="true" focusable="false" style={{ left: x - box.left, top: y - box.top }}>
        <g className="planet-map__lift">
          <g transform={`scale(${scale})`}>
            <Landform planet={planet} kind={kind} />
          </g>
        </g>
      </svg>
      <span className="planet-map__label" style={{ left: label.left - box.left, top: label.top - box.top, width: label.right - label.left, height: label.bottom - label.top }}>
        <span className="planet-surface__name planet-map__button" data-look={look} style={{ position: 'relative', fontSize: Math.round(label.fontSize * (current ? 1.1 : 1) * 10) / 10, lineHeight: `${label.lineHeight}px`, paddingBlock: label.lines.length > 1 ? 6 : 0 }}>
          {look === 'learned' ? <Coin phone={phone} className="planet-map__tick" /> : null}
          <span>
            {label.lines.map((line) => (
              <span key={line} style={{ display: 'block' }}>
                {line}
              </span>
            ))}
          </span>
          <Segments site={site} progress={progress} gap={3} />
          {look === 'now' ? <ChevronRight size={icon} strokeWidth={3.6} aria-hidden="true" /> : null}
        </span>
      </span>
    </>
  )
  return (
    <li>
      {link ? (
        <Link {...common} data-island to={link.to} state={link.state} onClick={link.onClick}>
          {inside}
        </Link>
      ) : (
        <button type="button" {...common} onClick={() => onSelect(site.id)}>
          {inside}
        </button>
      )}
      {current && !awaited ? (
        <span className="planet-surface__murmi planet-map__murmi" style={{ left: murmi.left, top: murmi.top, ['--stands-on' as string]: isle(`${kind === 'moon' ? 'moon-crater' : `${kind}-wall`}`) }}>
          <Murmi key={arrived ? 'arrived' : 'there'} mood={arrived ? 'cheering' : 'calling'} size={Math.round(murmi.right - murmi.left)} animated={arrived} entrance={arrived} />
        </span>
      ) : null}
    </li>
  )
})
