import { useId } from 'react'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { MOON, PLANET_RADIUS, regionPlanetArt, type PlanetMoon, type PlanetRing } from '@/features/starmap/regionPlanet/regionPlanetArt'

type RegionPlanetGlyphProps = {
  regionId: string
  /** Rendered width and height, a CSS length. */
  size: string
  className?: string
}

/** The small planet of one constellation, in the same picture as `PlanetGlyph`. Decorative. */
export function RegionPlanetGlyph({ regionId, size, className }: RegionPlanetGlyphProps) {
  const id = `region-planet-${useId().replace(/:/g, '')}`
  const art = regionPlanetArt(regionId)
  // Not drawn yet: a plain moon, no subject's own planet.
  if (!art) return <PlanetGlyph body="moon" size={size} className={className} />
  const { base, surface, rings = [], tilt = 0, moons = [] } = art
  return (
    <svg viewBox="-72 -72 144 144" width={size} height={size} className={className} data-region-planet={regionId} aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={`${id}-disc`}>
          <circle r={PLANET_RADIUS} />
        </clipPath>
        {rings.length > 0 && (
          <clipPath id={`${id}-front`}>
            <rect x={-80} y={0} width={160} height={60} />
          </clipPath>
        )}
      </defs>
      {rings.length > 0 && (
        <g transform={`rotate(${tilt})`}>
          <Rings rings={rings} />
        </g>
      )}
      <circle cx={4} cy={5} r={PLANET_RADIUS} fill="var(--planet-cast)" opacity={0.35} />
      <circle r={PLANET_RADIUS} fill={base} />
      <g clipPath={`url(#${id}-disc)`}>
        {surface}
        <path d="M-40,0a40,40 0 1,0 80,0a40,40 0 1,0 -80,0Z M-54,-12a42,42 0 1,0 84,0a42,42 0 1,0 -84,0Z" fill="var(--planet-shade)" fillRule="evenodd" opacity={0.26} />
      </g>
      {rings.length > 0 && (
        <g transform={`rotate(${tilt})`}>
          <g clipPath={`url(#${id}-front)`}>
            <Rings rings={rings} />
          </g>
        </g>
      )}
      {moons.map((moon, i) => (
        <Moon key={i} moon={moon} clip={`${id}-moon${i}`} />
      ))}
    </svg>
  )
}

function Rings({ rings }: { rings: readonly PlanetRing[] }) {
  return rings.map(({ rx, ry, width, color, dots }) => (
    <ellipse key={rx} rx={rx} ry={ry} fill="none" stroke={color} strokeWidth={width} strokeDasharray={dots} strokeLinecap={dots ? 'round' : undefined} />
  ))
}

function Moon({ moon: { angle, color, orbit = MOON.orbit }, clip }: { moon: PlanetMoon; clip: string }) {
  const { r } = MOON
  const a = (angle * Math.PI) / 180
  const [x, y] = [orbit * Math.cos(a), orbit * Math.sin(a)].map((n) => +n.toFixed(1))
  return (
    <g data-planet-moon={orbit === MOON.orbit ? 'free' : 'ring'} transform={`translate(${x} ${y})`}>
      <clipPath id={clip}>
        <circle r={r} />
      </clipPath>
      <circle cx={1} cy={1.4} r={r} fill="var(--planet-cast)" opacity={0.35} />
      <circle r={r} fill={color} />
      {/* The night side: all of it but a disc a little to the upper left. */}
      <path clipPath={`url(#${clip})`} d="M-8,-8h16v16h-16Z M-8.1,-1.8a6.3,6.3 0 1,0 12.6,0a6.3,6.3 0 1,0 -12.6,0Z" fill="var(--planet-shade)" fillRule="evenodd" opacity={0.26} />
    </g>
  )
}
