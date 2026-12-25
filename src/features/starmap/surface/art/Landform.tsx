/*
 * One place as a landform. Its lessons are its layers: each one done turns the
 * next layer gold, from the foot up, or from the outside in for a lake, a pit
 * or a storm. Learned, all of it is gold, a flag stands on it and something
 * golden grows round it. Gold means nothing else.
 */
import { memo, useId } from 'react'
import { Crystal, Pine, Put, Rock, Shade, tone } from '@/features/starmap/surface/art/bits'
import { LANDFORMS, Sprig, type Basin, type Mound } from '@/features/starmap/surface/art/landformShapes'
import type { LandformKind, SurfacePlanet } from '@/features/starmap/surface/themes'

/** Lighter towards the top (or the middle), gold or not. */
const STEPS = ['foot', 'mid', 'top'] as const
const PAPER = tone('paper')
/** The foot of every landform. */
const FOOT = 16

type Look = { planet: SurfacePlanet; learned: boolean; layers: number; colour: (layer: number, shade?: boolean) => string }

/** The rock beside and behind the layers: dark until learned. */
const sideRock = (learned: boolean) => (learned ? { face: 'gold-mid', shade: 'gold-foot-shade' } : { face: 'rock-mid-shade', shade: 'rock-foot-shade' })
const backRock = (learned: boolean) => (learned ? ['gold-far', 'gold-far-shade'] : ['rock-top-shade', 'rock-mid-shade'])

export function Flag({ x, y }: { x: number; y: number }) {
  return (
    <g data-part="flag" transform={`translate(${x} ${y})`}>
      <rect x="-1.2" y="-23" width="2.4" height="26" rx="1.2" fill={tone('pole')} />
      <circle cy="-24" r="2" fill={PAPER} />
      <path d="M1 -22Q7 -26 12 -22T22 -22L18.5 -16L22 -10Q17 -7 12 -10T1 -10Z" fill={tone('flag')} />
      <Shade d="M1 -14Q7 -18 12 -14T20 -13.5L22 -10Q17 -7 12 -10T1 -10Z" by={0.18} />
    </g>
  )
}

/** The top edge of a layer at height `y`: straight in rock and ice, rough on earth, billowing in cloud. */
function layerPath(planet: SurfacePlanet, y: number): string {
  if (planet === 'jupiter') return `M-70 ${y}${'q9 -8 18 0'}${'t18 0'.repeat(7)}V24H-70Z`
  if (planet === 'earth') return `M-70 ${y}l10 -3l8 5l9 -5l8 3l9 -4l10 6l8 -5l9 4l8 -4l9 5l10 -4l12 4l14 -3l16 3V24H-70Z`
  return `M-70 ${y}H70V24H-70Z`
}

function Layers({ planet, layers, colour, shape, shade = false }: Look & { shape: Mound; shade?: boolean }) {
  const height = (FOOT - shape.top) / layers
  return (
    <>
      <rect x="-70" y="-64" width="140" height="86" fill={colour(layers - 1, shade)} data-layer={shade ? undefined : layers - 1} />
      {Array.from({ length: layers - 1 }, (_, i) => layers - 2 - i).map((layer) => {
        // The topmost edge stays clear of a cap's own.
        const y = Math.round((FOOT - height * (layer + 1) + (shape.cap && layer === layers - 2 ? 3 : 0)) * 10) / 10
        return (
          <path key={layer} d={layerPath(planet, y)} fill={colour(layer, shade)} data-layer={shade ? undefined : layer} {...(shade ? {} : { stroke: PAPER, strokeWidth: 1.5 })} />
        )
      })}
    </>
  )
}

function MoundArt({ shape, id, ...look }: Look & { shape: Mound; id: string }) {
  const { learned, colour, layers, planet } = look
  const [back, backShade] = backRock(learned)
  const side = sideRock(learned)
  const cap = shape.cap && (learned ? (['gold-pale', 'gold-top-shade'] as const) : shape.cap.colours)
  return (
    <>
      <ellipse cx="8" cy={shape.afloat ? 26 : 18} rx={shape.afloat ? 30 : 62} ry={shape.afloat ? 5 : 9} fill={tone('shade')} opacity="0.18" />
      {shape.under}
      {shape.behind?.map(([body, shade]) => (
        <g key={body}>
          <path d={body} fill={tone(back)} />
          <path d={shade} fill={tone(backShade)} />
        </g>
      ))}
      {learned ? <Flag x={shape.flagX} y={shape.top + 3} /> : null}
      <clipPath id={`${id}-body`}>
        <path d={shape.body} />
      </clipPath>
      <clipPath id={`${id}-shade`}>
        <path d={shape.shade} />
      </clipPath>
      <g clipPath={`url(#${id}-body)`}>
        <Layers {...look} shape={shape} />
      </g>
      <g clipPath={`url(#${id}-shade)`}>
        <Layers {...look} shape={shape} shade />
      </g>
      <path d={shape.relief} stroke={tone('shade')} strokeWidth="1.8" opacity="0.2" />
      {shape.cap && cap ? (
        <>
          <path d={shape.cap.body} fill={tone(cap[0])} />
          <path d={shape.cap.shade} fill={tone(cap[1])} />
        </>
      ) : null}
      {shape.vent ? (
        <>
          <ellipse cx="-1" cy={shape.vent.y} rx={shape.vent.r} ry={shape.vent.r * 0.27} fill={colour(layers - 1)} />
          <ellipse cx="-1" cy={shape.vent.y + 0.5} rx={shape.vent.r - 4} ry={shape.vent.r * 0.18} fill={tone(shape.vent.lava ? 'lava' : 'rock-foot-shade')} />
        </>
      ) : null}
      {shape.over?.(learned)}
      {shape.afloat || planet === 'jupiter' ? null : (
        <>
          <Rock x={-44} y={18} scale={0.85} {...side} />
          <Rock x={-34} y={20} scale={0.5} {...side} />
          <Rock x={36} y={19} scale={0.95} {...side} />
          <Rock x={26} y={21} scale={0.55} {...side} />
        </>
      )}
    </>
  )
}

function BasinArt({ shape, ...look }: Look & { shape: Basin }) {
  const { learned, colour, layers } = look
  const { ring, inside } = shape
  const [peak, peakShade] = backRock(learned)
  const side = sideRock(learned)
  const pit = inside === 'pit'
  const step = Math.min(0.26, 0.62 / layers)
  return (
    <>
      <path d={ring} transform="translate(2 8) scale(1.12)" fill={tone('cliff')} />
      <path d={ring} transform="translate(0 1) scale(1.12)" fill={tone(pit ? 'beach' : 'up')} />
      {/* What the impact threw out. */}
      {pit ? <path d="M-64 -5l-5 -2M-58 20l-7 5M62 -7l7 -3M58 20l8 4M0 -20v-6" stroke={tone('beach')} strokeWidth="3" /> : null}
      {Array.from({ length: layers }, (_, layer) => {
        const size = Math.round((1 - layer * step) * 100) / 100
        const still = inside === 'ice' || inside === 'storm'
        return (
          <path
            key={layer}
            d={ring}
            data-layer={layer}
            transform={`translate(${still ? 0 : layer * 2} ${Math.round(layer * (pit ? 3.4 : 1.4) * 10) / 10}) scale(${size})`}
            fill={colour(layer)}
            stroke={PAPER}
            strokeOpacity="0.9"
            strokeWidth={Math.round((1.3 / size) * 10) / 10}
          />
        )
      })}
      {inside === 'storm' ? (
        <path
          d="M-46 4C-42 -10 -8 -14 22 -9M46 6C42 18 8 22 -20 18M-26 6C-22 -4 4 -6 16 0C24 5 10 13 -4 10"
          stroke={tone(learned ? 'gold-stem' : 'snow')}
          strokeWidth="2.6"
          opacity={learned ? 0.6 : 0.55}
        />
      ) : null}
      {inside === 'lake' || inside === 'ice' ? <path d="M-36 2h11M20 -7h12M-19 15h13M26 9h9" stroke={PAPER} strokeWidth="2" opacity="0.75" /> : null}
      {learned ? <Flag x={inside === 'pit' ? -1 : 2} y={inside === 'pit' ? -10 : inside === 'lake' ? -11 : 3} /> : null}
      {pit ? (
        <>
          <path d="M-18 14L-8 -2L-2 -10L5 -3L18 14Q0 19 -18 14Z" fill={tone(peak)} />
          <path d="M-2 -10L5 -3L18 14Q10 16.5 4 16.7Z" fill={tone(peakShade)} />
          <Rock x={-54} y={-6} scale={0.75} {...side} />
          <Rock x={53} y={16} scale={0.9} {...side} />
        </>
      ) : null}
      {inside === 'ice' ? (
        <>
          <Crystal x={-4} y={8} scale={0.7} turn={-8} face={peak} shade={peakShade} />
          <Crystal x={5} y={9} scale={0.48} turn={10} face={peak} shade={peakShade} />
        </>
      ) : null}
      {inside === 'lake' ? (
        <>
          <path d="M-14 6L-8 -4L-4 -5L1 -14L6 -7L10 -5L17 6Q2 11 -14 6Z" fill={tone(peak)} />
          <path d="M1 -14L6 -7L10 -5L17 6Q10 8.5 5 8.7L7 0L1 -5Z" fill={tone(peakShade)} />
          <Sprig x={-50} y={-4} scale={0.8} leaf={learned ? 'gold-mid' : 'leaf'} />
          <Sprig x={-41} y={-9} scale={1} leaf={learned ? 'gold-top' : 'leaf-light'} />
          <Rock x={48} y={14} scale={0.9} {...side} />
          <Rock x={39} y={18} scale={0.55} {...side} />
        </>
      ) : null}
    </>
  )
}

/** What grows round a place once it is learned: trees, crystals, shoots, small clouds. */
function Grown({ planet }: { planet: SurfacePlanet }) {
  if (planet === 'earth') {
    return (
      <>
        <Sprig x={-54} y={20} scale={1} leaf="gold-mid" />
        <Sprig x={-44} y={24} scale={0.8} leaf="gold-top" />
        <Sprig x={54} y={21} scale={1.05} leaf="gold-mid" />
        <Sprig x={43} y={25} scale={0.75} leaf="gold-top" />
      </>
    )
  }
  if (planet === 'saturn') {
    const deep = { face: 'gold-top', shade: 'gold-foot' }
    const pale = { face: 'gold-pale', shade: 'gold-mid' }
    return (
      <>
        <Crystal x={-52} y={20} scale={0.82} turn={-14} {...deep} />
        <Crystal x={-45} y={22} scale={1} turn={4} {...pale} />
        <Crystal x={-38} y={23} scale={0.65} turn={18} {...deep} />
        <Crystal x={47} y={22} scale={0.9} turn={-5} {...pale} />
        <Crystal x={55} y={21} scale={0.65} turn={14} {...deep} />
      </>
    )
  }
  if (planet === 'mars') {
    return [[-52, 22, 1.1], [-41, 25, 0.85], [46, 23, 1.1], [57, 21, 0.8]].map(([x, y, scale]) => (
      <Put key={x} x={x} y={y} scale={scale}>
        <path d="M0 0V-9" stroke={tone('gold-stem')} strokeWidth="2" />
        <path d="M0 -7C-9 -7 -10 -14 -9 -16C-3 -16 0 -12 0 -7Z" fill={tone('gold-top')} />
        <path d="M0 -7C9 -7 11 -15 10 -18C3 -17 0 -13 0 -7Z" fill={tone('gold-mid')} />
      </Put>
    ))
  }
  return [[-50, 20, 0.3], [-36, 25, 0.22], [48, 21, 0.32]].map(([x, y, scale]) => (
    <Put key={x} x={x} y={y} scale={scale}>
      <rect x="-46" y="0" width="92" height="19" rx="9.5" fill={tone('gold-mid')} />
      <rect x="-22" y="-14" width="56" height="19" rx="9.5" fill={tone('gold-top')} />
    </Put>
  ))
}

export type LandformProps = {
  planet: SurfacePlanet
  kind: LandformKind
  /** Lessons done, and lessons in all. */
  done: number
  total: number
  learned: boolean
}

export const Landform = memo(function Landform({ planet, kind, done, total, learned }: LandformProps) {
  const id = `landform-${useId().replace(/\W/g, '')}`
  const shape = LANDFORMS[planet][kind]
  if (!shape) throw new Error(`${planet} has no ${kind}`)
  const layers = Math.max(1, Math.round(total))
  const golden = learned ? layers : done
  const look: Look = {
    planet,
    learned,
    layers,
    colour: (layer, shade = false) => {
      const step = STEPS[layers === 1 ? 1 : Math.round((layer * 2) / (layers - 1))]
      return tone(`${layer < golden ? 'gold' : 'rock'}-${step}${shade ? '-shade' : ''}`)
    },
  }
  return (
    <g data-landform={kind} data-learned={learned || undefined}>
      {'ring' in shape ? <BasinArt {...look} shape={shape} /> : <MoundArt {...look} shape={shape} id={id} />}
      {planet === 'earth' && kind === 'mons' && !learned ? (
        <>
          <Pine x={-52} y={19} scale={0.6} leaf="pine" />
          <Pine x={-43} y={21} scale={0.72} leaf="leaf" />
          <Pine x={50} y={20} scale={0.7} leaf="pine" />
        </>
      ) : null}
      {learned ? <Grown planet={planet} /> : null}
    </g>
  )
})
