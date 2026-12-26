/* The planet itself: horizon, sea, land, what stands on it. Nothing here depends on progress. */
import { memo, useId } from 'react'
import { Cloud, Put, tone } from '@/features/starmap/surface/art/bits'
import { CRAFTS } from '@/features/starmap/surface/art/crafts'
import { Sandbar, SCENERY } from '@/features/starmap/surface/art/scenery'
import type { LandShape, SurfaceGeometry, Vehicle } from '@/features/starmap/surface/geometry/types'
import { cliffOf } from '@/features/starmap/surface/surfaceGeometry'
import { THEMES, type SurfacePlanet } from '@/features/starmap/surface/themes'

/** The planet's bands, as on the home: how far below the horizon each starts, how wide it is, and its colour. */
const BANDS: Record<SurfacePlanet, readonly (readonly [from: number, wide: number, colour: string])[]> = {
  saturn: [[0, 12, 'band-edge'], [12, 30, 'band-rim'], [96, 54, 'band'], [250, 70, 'band'], [430, 40, 'shelf'], [560, 110, 'band']],
  earth: [[0, 10, 'band-edge'], [10, 26, 'band-rim'], [130, 60, 'band'], [330, 80, 'band'], [560, 80, 'band']],
  mars: [[0, 8, 'band-edge'], [8, 16, 'band-rim'], [110, 46, 'band'], [290, 70, 'band'], [520, 110, 'band']],
  jupiter: [[0, 12, 'band-edge'], [12, 32, 'band-rim'], [90, 50, 'band'], [200, 30, 'band-rim'], [300, 80, 'band'], [450, 36, 'band-rim'], [560, 90, 'band']],
}

type GroundProps = { planet: SurfacePlanet; geometry: SurfaceGeometry }

export const Land = memo(function Land({ planet, land, grain }: { planet: SurfacePlanet; land: LandShape; grain: number }) {
  const cliff = cliffOf(grain)
  const props = land.scenery.map((prop) => (
    <Put key={`${prop.x} ${prop.y}`} x={prop.x} y={prop.y} scale={prop.scale}>
      {SCENERY[planet][prop.art]}
    </Put>
  ))
  if (THEMES[planet].puffy) {
    // A cloud, not an island: the same puffs, lower and darker, show its thickness.
    const layer = (colour: string) => (
      <g fill={tone(colour)}>
        <path d={land.shore} />
        <path d={land.puffs} />
      </g>
    )
    return (
      <>
        <g transform={`translate(${cliff * 0.8} ${cliff * 3})`} opacity="0.16">
          {layer('shade')}
        </g>
        <g transform={`translate(0 ${cliff * 1.3})`}>{layer('cliff')}</g>
        <g transform={`translate(0 ${Math.round(cliff * 0.55)})`}>{layer('under')}</g>
        {layer('beach')}
        <path d={land.mid} fill={tone('mid')} />
        <path d={land.up} fill={tone('up')} />
        {props}
      </>
    )
  }
  return (
    <>
      <path d={land.shore} transform={`translate(${cliff * 0.9} ${cliff * 2.1})`} fill={tone('shade')} opacity="0.22" />
      <path d={land.shore} transform={`translate(0 ${cliff})`} fill={tone('cliff')} />
      <path d={land.shore} fill={tone('beach')} />
      <path d={land.top} fill={tone('top')} />
      <path d={land.mid} fill={tone('mid')} />
      <path d={land.up} fill={tone('up')} />
      <path d={land.peak} fill={tone('peak')} />
      {props}
    </>
  )
})

/**
 * One layer of it, from below: `planet` is the same wherever on it one stands,
 * and so is the `night` side over all of it; `water`, `land` and `tufts` are
 * the constellation's own. The first and the last stay while those go by.
 */
export type GroundLayer = 'planet' | 'water' | 'land' | 'tufts' | 'night'

export const SurfaceGround = memo(function SurfaceGround({ planet, geometry, only }: GroundProps & { only: GroundLayer }) {
  const clip = `ground-${useId().replace(/\W/g, '')}`
  const { width, height, grain, horizon, water, lands, sandbars, texture } = geometry
  const phone = grain < 1
  const across = width / (phone ? 390 : 1440)
  // The night side: everything outside one great circle of light.
  const [lightX, lightY, light] = phone ? [160 * across, 150, 420 * across] : [450 * across, 250, 1010 * across]
  return (
    <g data-part="ground">
      {only === 'planet' ? (
        <>
          <path d={horizon.far} fill={tone('ridge-far')} />
          <path d={horizon.near} fill={tone('ridge-near')} />
        </>
      ) : null}
      <clipPath id={clip}>
        <circle cx={horizon.x} cy={horizon.y} r={horizon.r} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {only === 'planet' ? (
          <>
            <rect width={width} height={height} fill={tone('sea')} />
            {BANDS[planet].map(([from, wide, colour]) => (
              <circle key={from} cx={horizon.x} cy={horizon.y} r={horizon.r - (from + wide / 2) * grain} stroke={tone(colour)} strokeWidth={wide * grain} />
            ))}
          </>
        ) : null}
        {only === 'water' ? (
          <>
            {water.lagoon ? (
              <>
                <path d={water.lagoonFar ?? ''} fill={tone('shelf-far')} />
                <path data-part="lagoon" d={water.lagoon} fill={tone('lagoon')} stroke={tone('paper')} strokeWidth={3 * grain} strokeDasharray={`${34 * grain} ${12 * grain} ${9 * grain} ${18 * grain}`} />
              </>
            ) : (
              <path d={water.shelfFar} fill={tone('shelf-far')} />
            )}
            <path d={water.shelf} fill={tone(water.lagoon ? 'lagoon-shelf' : 'shelf')} />
            {sandbars.map((bar) => (
              <Put key={`${bar.x} ${bar.y}`} x={bar.x} y={bar.y} scale={bar.scale}>
                <Sandbar art={bar.art} planet={planet} />
              </Put>
            ))}
            {water.foam ? <path d={water.foam} stroke={tone('paper')} strokeWidth={2.4 * grain} strokeDasharray={`${22 * grain} ${9 * grain} ${6 * grain} ${11 * grain}`} opacity="0.6" /> : null}
            <path d={texture.sea} stroke={tone('wave')} strokeWidth={2.2 * grain} />
          </>
        ) : null}
        {only === 'land'
          ? lands.map((land, i) => (
              <g key={i} data-part="land">
                <Land planet={planet} land={land} grain={grain} />
              </g>
            ))
          : null}
        {only === 'tufts' ? <path d={texture.land} stroke={tone('tuft')} strokeWidth={2 * grain} /> : null}
        {only === 'night' ? (
          <path
            d={`M0 0H${width}V${height}H0ZM${lightX - light} ${lightY}a${light} ${light} 0 1 0 ${2 * light} 0a${light} ${light} 0 1 0 ${-2 * light} 0Z`}
            fill={tone('shade')}
            fillRule="evenodd"
            opacity="0.16"
          />
        ) : null}
      </g>
    </g>
  )
})

/** What crosses the sea, on its own feet. */
export function Craft({ planet, vehicle: { x, y, scale, facing } }: { planet: SurfacePlanet; vehicle: Vehicle }) {
  return (
    <g data-part="vehicle" transform={`translate(${Math.round(x)} ${Math.round(y)}) scale(${scale * facing} ${scale})`}>
      {CRAFTS[planet]}
    </g>
  )
}

/** Over the roads: what crosses the sea, unless it is drawn apart, and the clouds. */
export const SurfaceAloft = memo(function SurfaceAloft({ planet, geometry, crafts = true }: GroundProps & { crafts?: boolean }) {
  return (
    <>
      {crafts ? geometry.vehicles.map((vehicle) => <Craft key={`${vehicle.x} ${vehicle.y}`} planet={planet} vehicle={vehicle} />) : null}
      {geometry.clouds.map((cloud) => (
        <g key={`${cloud.x} ${cloud.y}`}>
          <g opacity="0.2">
            <Put x={cloud.x + 9 * cloud.scale} y={cloud.y + 16 * cloud.scale} scale={cloud.scale}>
              <Cloud face="shade" shade={null} />
            </Put>
          </g>
          <Put x={cloud.x} y={cloud.y} scale={cloud.scale}>
            <Cloud />
          </Put>
        </g>
      ))}
    </>
  )
})
