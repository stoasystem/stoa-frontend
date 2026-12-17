/*
 * The subject's planet along the bottom of the network, as the star map
 * draws it under its constellations (`drawHorizon` in
 * `starmap/render/constellations.ts`, same `HORIZON` sizes): flat discs of
 * the planet's own tones, one over the other -- the dark rim, the lit face,
 * the base, a band, the base again, the shadowed side. The Ask composer sits
 * on it. It does not move with the camera.
 */
import { planetOrMoon } from '@/features/solarSystem/subjectPlanet'
import { HORIZON } from '@/features/starmap/render/constellations'

export function PlanetHorizon({ subjectId, width, height }: { subjectId: string; width: number; height: number }) {
  const body = planetOrMoon(subjectId)
  const tone = (part: 'base' | 'light' | 'dark' | 'band') => `var(--planet-${body}-${part})`
  const rise = Math.max(HORIZON.minPx, Math.min(HORIZON.maxPx, height * HORIZON.share))
  const r = Math.max(width, height) * HORIZON.radius
  const cx = width / 2
  const cy = height - rise + r
  const drop = rise * 0.12
  const disc = (radius: number, part: 'base' | 'light' | 'dark' | 'band', shift = 0) => (
    <circle cx={cx} cy={cy + shift} r={Math.max(0, radius)} fill={tone(part)} />
  )
  return (
    <g data-planet-horizon={body} aria-hidden="true">
      {disc(r + HORIZON.rim, 'dark')}
      {disc(r, 'light')}
      {disc(r, 'base', drop)}
      {disc(r - rise * 0.4, 'band', drop)}
      {disc(r - rise * 0.62, 'base', drop)}
      {disc(r - rise * 0.8, 'dark', drop)}
    </g>
  )
}
