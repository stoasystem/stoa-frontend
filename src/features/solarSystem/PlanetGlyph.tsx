import { useId } from 'react'
import { PLANET_ART, type PlanetBody } from '@/features/solarSystem/planetArt'

type PlanetGlyphProps = {
  body: PlanetBody
  /** Rendered width and height, a CSS length. */
  size: string
  /** Accessible name; without one the planet is decorative. */
  label?: string
  className?: string
}

/** One flat planet of the solar system (card 136). */
export function PlanetGlyph({ body, size, label, className }: PlanetGlyphProps) {
  const id = useId().replace(/:/g, '')
  return (
    <svg
      viewBox="-72 -72 144 144"
      width={size}
      height={size}
      className={className}
      data-planet={body}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {PLANET_ART[body](`planet-${id}`)}
    </svg>
  )
}
