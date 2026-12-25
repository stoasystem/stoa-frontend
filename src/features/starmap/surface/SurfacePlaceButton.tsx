/* One place on the planet: a real button over its landform and its name. */
import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { Murmi } from '@/components/brand/Murmi'
import { Landform } from '@/features/starmap/surface/art/Landform'
import { tone } from '@/features/starmap/surface/art/bits'
import type { Site } from '@/features/starmap/surface/geometry/types'
import type { PlaceProgress } from '@/features/starmap/surface/progress'
import type { SurfacePlanet } from '@/features/starmap/surface/themes'

type SurfacePlaceButtonProps = {
  site: Site
  name: string
  planet: SurfacePlanet
  unit: number
  progress: PlaceProgress
  selected: boolean
  current: boolean
  onSelect: (id: string) => void
}

export const SurfacePlaceButton = memo(function SurfacePlaceButton({ site, name, planet, unit, progress, selected, current, onSelect }: SurfacePlaceButtonProps) {
  const { t } = useTranslation('starmap')
  const { label, landform, murmi, x, y } = site
  const left = Math.min(landform.left, label.left)
  const top = landform.top
  const { state, done, total } = progress
  return (
    <li>
      <button
        type="button"
        className="planet-surface__place"
        aria-label={[name, t(`state.${state}`), t('star.lessons', { done, total })].join(', ')}
        aria-pressed={selected}
        aria-current={current ? 'step' : undefined}
        onClick={() => onSelect(site.id)}
        style={{ left, top, width: Math.max(landform.right, label.right) - left, height: label.bottom - top }}
      >
        <svg width="1" height="1" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={{ left: x - left, top: y - top }}>
          <g transform={`scale(${unit})`}>
            {/* The light the next place stands in (ADR 0008). */}
            {current ? (
              <g data-part="halo" stroke={tone('gold-road')} strokeWidth="5">
                <ellipse cy="15" rx="82" ry="27" opacity="0.6" />
                <ellipse cy="15" rx="101" ry="33" opacity="0.28" />
              </g>
            ) : null}
            <ellipse className="planet-surface__selected" cy="15" rx="70" ry="23.5" stroke={tone('shade')} strokeWidth="2.8" />
            <Landform planet={planet} kind={site.kind} done={done} total={total} learned={state === 'lit'} />
          </g>
        </svg>
        <span
          className="planet-surface__name"
          style={{ left: label.left - left, top: label.top - top, width: label.right - label.left, height: label.bottom - label.top, fontSize: label.fontSize, lineHeight: `${label.lineHeight}px` }}
        >
          {label.lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
      </button>
      {current ? (
        <span className="planet-surface__murmi" style={{ left: murmi.left, top: murmi.top }}>
          <Murmi mood="waving" size={murmi.right - murmi.left} />
        </span>
      ) : null}
    </li>
  )
})
