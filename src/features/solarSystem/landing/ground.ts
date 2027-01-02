/*
 * The pressed planet, from a ball in space to the ground underfoot, and what
 * stands on it. Close up it is taken apart: what is behind the disc (the back
 * of a ring), the disc with its own pattern, and what is in front. Every
 * stripe and patch is a layer of its own, so that it can lie down into the
 * ground, and no picture has to be swapped for another.
 *
 * All of it is drawn about its own origin (0, 0) and moved there. The last
 * picture is the planet as the subject page's canvas draws it
 * (`render/constellations.ts` `drawPlanet`), in the same place.
 */
import type { PlanetBody } from '@/features/solarSystem/planetArt'
import { ramp, restOf, soft, standOf, type Place, type Pose } from '@/features/solarSystem/landing/camera'
import { LANDS, PIECE_HEIGHTS, type Land, type Spot, type Tone } from '@/features/solarSystem/landing/lands'
import { drawingsOf, type Drawings } from '@/features/solarSystem/landing/pieces'
import { HORIZON } from '@/features/starmap/render/horizon'
import { clamp, mix, smoothstep, type FilmPart } from '@/motion'

const SVG = 'http://www.w3.org/2000/svg'
/** Radius of every planet in its own picture, and half that picture (`planetArt.tsx`). */
const ART = { r: 40, half: 72 }
/** The small picture of the planet is drawn for this radius (px); the large one comes over it once it is that large and half again. */
const SMALL = { wide: 200, phone: 96 }
/** The large one, in parts. */
const LARGE = { wide: 680, phone: 300 }
/** From this size on (against the ground) only its edge and its pattern are left to see. */
const CLOSE = 0.93
/** Not seen, but the browser paints it before it is needed. */
const WARM = 0.006

let used = 0
/** A copy with names of its own for its clips: the same picture is there several times. */
function copyOf<E extends SVGElement>(source: E): E {
  const copy = source.cloneNode(true) as E
  const own = `landing${(used += 1)}-`
  for (const part of copy.querySelectorAll('[id]')) part.id = own + part.id
  for (const part of copy.querySelectorAll('[clip-path]')) part.setAttribute('clip-path', part.getAttribute('clip-path')!.replace('#', `#${own}`))
  return copy
}

export function layer(...children: Element[]): HTMLDivElement {
  const element = document.createElement('div')
  element.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0'
  element.append(...children)
  return element
}

function picture(markup: string, { x, y, width, height, box, stretch = false }: { x: number; y: number; width: number; height: number; box: string; stretch?: boolean }): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg')
  for (const [name, value] of Object.entries({ width, height, viewBox: box, fill: 'none', ...(stretch ? { preserveAspectRatio: 'none' } : {}) })) svg.setAttribute(name, String(value))
  svg.style.cssText = `position:absolute;display:block;max-width:none;left:${x}px;top:${y}px`
  svg.innerHTML = markup
  return svg
}

type Patch = { shape: SVGElement; fill: string; cx: number; cy: number; halfWidth: number; halfHeight: number }

/** Points round a patch of the picture: a circle, an ellipse, or a path of `M` and `C`. */
function outline(shape: SVGElement): [number, number][] {
  const number = (name: string) => Number(shape.getAttribute(name) ?? 0)
  if (shape.tagName !== 'path') {
    const [rx, ry] = shape.tagName === 'circle' ? [number('r'), number('r')] : [number('rx'), number('ry')]
    return Array.from({ length: 40 }, (_, i) => [number('cx') + rx * Math.cos((i * Math.PI) / 20), number('cy') + ry * Math.sin((i * Math.PI) / 20)])
  }
  const values = (shape.getAttribute('d')!.match(/-?[\d.]+/g) ?? []).map(Number)
  const points: [number, number][] = []
  for (let i = 0; i + 7 < values.length; i += 6) {
    for (let t = 0; t < 1; t += 0.05) {
      const at = (k: number) => (1 - t) ** 3 * values[i + k] + 3 * t * (1 - t) ** 2 * values[i + 2 + k] + 3 * t * t * (1 - t) * values[i + 4 + k] + t ** 3 * values[i + 6 + k]
      points.push([at(0), at(1)])
    }
  }
  return points
}

/** As it lies once the view has turned. */
function patchOf(shape: SVGElement, turned: number): Patch {
  const [cos, sin] = [Math.cos((turned * Math.PI) / 180), Math.sin((turned * Math.PI) / 180)]
  const points = outline(shape).map(([x, y]) => [x * cos - y * sin, x * sin + y * cos])
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)]
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  return { shape, fill: shape.getAttribute('fill')!, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, halfWidth: (x1 - x0) / 2, halfHeight: (y1 - y0) / 2 }
}

/** From one size or place to another by the same share each moment; `to` has the side it ends on. */
const evenly = (from: number, to: number, t: number) => Math.sign(to) * Math.exp(mix(Math.log(Math.abs(from)), Math.log(Math.abs(to)), t))
/** How far between two sizes, even for the eye. */
const between = (size: number, from: number, to: number) => clamp(Math.log(size / from) / Math.log(to / from))
const eased = (t: number) => mix(t, smoothstep(0, 1, t), 0.5)

export const landOf = (body: PlanetBody): Land | undefined => LANDS[body]

/** Draws what a landing on `body` needs, ahead of it. */
export function prepareGround(body: PlanetBody) {
  const land = LANDS[body]
  if (land) drawingsFor(body, land)
}

export type Ground = { element: HTMLElement; parts: FilmPart<Pose>[] }

/** The planet's picture at radius `radius`, keeping only what `keep` says of its parts; `disc` is the number of the disc's. */
function planet(art: Drawings, radius: number, keep: (part: Element, index: number, disc: number) => boolean): SVGSVGElement {
  const svg = copyOf(art.planet)
  const side = (radius * ART.half) / ART.r
  svg.setAttribute('width', String(2 * side))
  svg.setAttribute('height', String(2 * side))
  svg.style.cssText = `position:absolute;display:block;max-width:none;left:${-side}px;top:${-side}px`
  const all = [...svg.children].filter((part) => part.tagName !== 'defs')
  const disc = all.findIndex((part) => part.hasAttribute('clip-path'))
  all.forEach((part, index) => keep(part, index, disc) || part.remove())
  return svg
}

// Its night side is a part of its own: the planet turns, the light stays where it is.
const isNight = (part: Element) => part.getAttribute('fill') === 'var(--planet-shade)'
const night = (art: Drawings, radius: number) =>
  planet(art, radius, (part, index, disc) => {
    if (index !== disc) return false
    for (const one of [...part.children]) if (!isNight(one)) one.remove()
    return true
  })

const drawingsFor = (body: PlanetBody, land: Land) => drawingsOf(body, [...land.spots.wide, ...land.spots.phone].flatMap((spot) => spot.pieces.map(({ name }) => name)))

const turning = (pose: Pose) => ({ turn: pose.roll })

/**
 * The planet as the home shows it, small enough to be there at once. `dim`: how
 * faint it is there, its subject not taken. It stays under the large one, so
 * that there is never a gap, however long that takes to be drawn.
 */
export function createBall(body: PlanetBody, { phone, horizon }: Place, dim = 1): Ground | null {
  const land = LANDS[body]
  if (!land) return null
  const art = drawingsFor(body, land)
  const small = SMALL[phone ? 'phone' : 'wide']
  const svg = planet(art, small, () => true)
  for (const part of svg.querySelectorAll('*')) if (isNight(part)) part.remove()
  const ball = layer(svg)
  const element = layer(ball, night(art, small))
  return {
    element,
    parts: [
      { element: ball, at: turning },
      { element, at: (pose) => ({ x: pose.cx, y: pose.cy, scale: (Math.min(pose.size, CLOSE) * horizon.r) / small, opacity: pose.size < CLOSE ? mix(dim, 1, ramp(pose.down, 0, 0.12)) : 0 }) },
    ],
  }
}

/** The ground itself: the same planet, large and in parts, over the small one. */
export function createGround(body: PlanetBody, place: Place): Ground | null {
  const land = LANDS[body]
  if (!land) return null
  const { phone, horizon } = place
  const { r, rise } = horizon
  const size = phone ? 'phone' : 'wide'
  const art = drawingsFor(body, land)
  const tone = (name: Tone) => `var(--planet-${body}-${name})`
  const parts: FilmPart<Pose>[] = []
  const element = layer()
  element.dataset.landingGround = body
  const large = LARGE[size]

  const warm = (pose: Pose, opacity: number) => (pose.down < 0.5 ? Math.max(WARM, opacity) : opacity)
  /** The large picture takes over from the small one here. */
  const near = (SMALL[size] * 1.5) / r

  /** One thing on the disc, cut off at its edge. */
  const onDisc = (wanted: (part: Element) => boolean) => {
    let found = false
    const svg = planet(art, large, (part, index, disc) => {
      if (index !== disc) return false
      const pattern = part.firstElementChild!
      for (const one of [...part.children]) if (one !== pattern) one.remove()
      for (const one of [...pattern.children]) {
        if (wanted(one)) found = true
        else one.remove()
      }
      return true
    })
    return found ? svg : null
  }

  /** A large picture that stays with the planet until only its edge is left to see. */
  const along = (svg: SVGSVGElement | null, at: (pose: Pose) => { y?: number; opacity: number } = () => ({ opacity: 1 }), turns = true) => {
    if (!svg?.querySelector(':scope > :not(defs)')) return null
    const inner = layer(svg)
    const host = layer(inner)
    if (turns) parts.push({ element: inner, at: turning })
    parts.push({
      element: host,
      at: (pose) => {
        const own = at(pose)
        return { x: pose.cx, y: pose.cy + (own.y ?? 0), scale: (Math.min(pose.size, CLOSE) * r) / large, opacity: warm(pose, pose.size > near && pose.size < CLOSE ? own.opacity : 0) }
      },
    })
    return host
  }
  const behind = along(planet(art, large, (part, index, disc) => index < disc && part.tagName === 'g'))
  const front = along(planet(art, large, (part, index, disc) => index > disc && part.tagName === 'g'))
  const shade = along(night(art, large), undefined, false)
  const clouds = along(
    onDisc((part) => part.tagName === 'rect'),
    (pose) => {
      const gone = ramp(pose.size, 0.05, 0.34)
      return { y: r * pose.size * 1.1 * gone * gone, opacity: gone < 1 ? 1 : 0 }
    },
  )

  // The disc: a round window as large as on the ground, its middle the planet's.
  const settled = (horizon.cy - r) % 1
  const drop = rise * 0.12
  const window = document.createElement('div')
  window.style.cssText = `position:absolute;left:${-r}px;top:${-r}px;width:${2 * r}px;height:${2 * r}px;clip-path:circle(50%);background:${tone('base')}`
  const middle = layer()
  middle.style.cssText += `;left:${r}px;top:${r}px`
  window.append(middle)
  const skin = layer(window)
  parts.push({ element: skin, at: (pose) => ({ x: pose.cx, y: pose.cy, scale: pose.size, opacity: warm(pose, pose.size > near ? 1 : 0) }) })

  // Arcs of the planet's own circles, as the subject page's canvas draws them: the edge, and the narrow stripes under it.
  // Wide enough to reach past the window while the planet is still half as large.
  const half = Math.ceil(place.width * 1.2)
  const deep = Math.ceil(rise + half ** 2 / 2 / r) + 40
  const ring = (radius: number, y: number, inner: number, below: number, name: Tone) =>
    `<path fill="${tone(name)}" fill-rule="evenodd" d="M${-radius} ${y}a${radius} ${radius} 0 1 1 ${2 * radius} 0a${radius} ${radius} 0 1 1 ${-2 * radius} 0ZM${-inner} ${below}a${inner} ${inner} 0 1 1 ${2 * inner} 0a${inner} ${inner} 0 1 1 ${-2 * inner} 0Z"/>`
  const arcs = (markup: string) => layer(picture(markup, { x: -half, y: -HORIZON.rim - 1, width: 2 * half, height: deep, box: `${-half} ${-r - HORIZON.rim - 1 - settled} ${2 * half} ${deep}` }))
  const rim = arcs(ring(r + HORIZON.rim, 0, r - 0.5, 0, 'dark') + ring(r, 0, r - 0.5, drop, 'light') + ring(r, drop, r - rise * 0.42, drop, 'base'))
  parts.push({ element: rim, at: (pose) => ({ x: pose.cx, y: pose.top - settled * pose.size, scale: pose.size, opacity: warm(pose, soft(pose.size, 0.4, 0.6)) }) })
  const hoop = (from: number, to: number, name: Tone) => ring(r - rise * from, drop, r - rise * to, drop, name)
  const narrow = arcs(hoop(0.4, 0.62, 'band') + hoop(0.8, 1.02, 'dark'))
  // They come over the horizon.
  parts.push({ element: narrow, at: (pose) => ({ y: -(1 - soft(pose.size, 0.42, 0.96)) * rise * 1.25 }) })
  const edge = layer(narrow)
  edge.style.top = `${-r - settled}px`
  const pattern = layer()
  parts.push({ element: pattern, at: (pose) => ({ turn: pose.roll - land.roll }) })
  middle.append(edge)
  const cap = onDisc((part) => part.tagName === 'ellipse' && part.getAttribute('cy') === '-40')
  if (cap) {
    const inner = layer(cap)
    const host = layer(inner)
    middle.append(host)
    parts.push({ element: inner, at: turning }, { element: host, at: (pose) => ({ scale: r / large, opacity: pose.size < CLOSE ? 1 : 0 }) })
  }
  middle.append(pattern)

  // Each edge of a stripe: a curve that starts out straight, and plain colour under it.
  const reach = phone ? Math.max(240, place.width * 0.62) : Math.max(810, place.width * 0.5625)
  const sag = (reach * reach) / 2 / r
  const spread = phone ? 0.9 : 1
  // Drawn this much higher than it lies in the end: the browser draws it once, and a flat curve pulled up shows corners.
  const tall = phone ? 6 : 3
  for (const [from, under, name] of land.stripes) {
    const high = Math.ceil(sag * tall) + 1
    const line = layer(picture(`<path d="M${-reach} ${high + 1}V${sag * tall}Q0 ${-sag * tall} ${reach} ${sag * tall}V${high + 1}Z" fill="${tone(name)}"/>`, { x: -reach, y: 0, width: 2 * reach, height: high, box: `${-reach} 0 ${2 * reach} ${high}`, stretch: true }))
    const plain = document.createElement('div')
    plain.style.cssText = `position:absolute;left:${-reach}px;top:0;width:${2 * reach}px;height:1000px;background:${tone(name)}`
    const below = layer(plain)
    pattern.append(line, below)
    const at = ({ size: now }: Pose) => ({
      y: -r + evenly((from / ART.r + 1) * r, under * spread + drop, eased(between(now, 0.13, 0.95))),
      wide: Math.min((r / reach) * 1.05, 1 / now),
      bent: smoothstep(0, 1, between(now, 0.12, 0.6)) / Math.max(now, 0.1) ** 2,
    })
    parts.push(
      {
        element: line,
        at: (pose) => {
          const { y, wide, bent } = at(pose)
          // Not seen yet, it is held at its own size: the browser keeps the picture it drew first, and that must not be a flat one.
          if (pose.size < near * 0.8) return { y, scale: 1 / pose.size }
          return { y, scaleX: wide, scaleY: Math.max(bent / tall, 1e-4) }
        },
      },
      { element: below, at: (pose) => { const { y, wide, bent } = at(pose); return { y: y + sag * bent - (bent > 0.02 ? 1 / pose.size : 0), scaleX: wide, scaleY: Math.min(6.5, 1 / pose.size) } } },
    )
  }

  // What it has instead of stripes, or on them: each patch becomes a piece of ground, its lower edge a shade darker.
  const pattern0 = [...art.planet.children].find((part) => part.hasAttribute('clip-path'))!.firstElementChild!
  const patches = [...pattern0.querySelectorAll<SVGElement>('path, circle, ellipse')]
    .filter((shape) => (shape.tagName === 'path' ? shape.getAttribute('d')!.includes('C') : shape.getAttribute('cy') !== '-40'))
    .map((shape) => patchOf(shape, land.roll + land.tilted))
  const unit = large / ART.r
  const stand = standOf(place)
  const shift = restOf(place) - stand
  /** What is nearer goes down faster as the view goes up: each spot is off the foot of the screen in the end. */
  const nearness = (spot: Spot) => {
    const tall = Math.max(spot.patch?.ry ?? 0, ...spot.pieces.map(({ name, y = 0, scale = 1 }) => (PIECE_HEIGHTS[name] * scale - y) * spot.scale))
    return Math.max(1.45, (place.height + 14 - (stand + spot.under - tall)) / shift)
  }
  const pieces = layer()
  // A wider window spreads them out, a narrower one draws them in.
  const across = place.width / (phone ? 390 : 1440)
  land.spots[size].forEach((spot, index) => {
    const x = spot.x * across
    const under = spot.under + (x * x) / 2 / r
    const faster = nearness(spot) - 1
    const patch = spot.patch && patches[spot.patch.index]
    let on: ((pose: Pose) => { x: number; y: number }) | null = null
    if (patch && spot.patch) {
      const { rx, ry } = spot.patch
      const [halfWidth, halfHeight] = [patch.halfWidth * unit, patch.halfHeight * unit]
      const draw = (fill: string) => {
        const shape = copyOf(patch.shape)
        shape.setAttribute('fill', fill)
        const box = picture('', { x: -30 * unit, y: -30 * unit, width: 60 * unit, height: 60 * unit, box: `${patch.cx - 30} ${patch.cy - 30} 60 60` })
        const turned = document.createElementNS(SVG, 'g')
        turned.setAttribute('transform', `rotate(${land.roll + land.tilted})`)
        turned.append(shape)
        box.append(turned)
        const inner = layer(box)
        parts.push({ element: inner, at: (pose) => ({ turn: pose.roll - land.roll }) })
        return inner
      }
      const lip = layer(draw(`color-mix(in srgb, ${patch.fill} 76%, ${tone('dark')})`))
      const host = layer(lip, draw(patch.fill))
      middle.append(host)
      const where = ({ size: now, roll }: Pose) => {
        const t = eased(between(now, 0.13, 0.86))
        const turned = ((roll - land.roll) * Math.PI) / 180
        const [cos, sin] = [Math.cos(turned), Math.sin(turned)]
        const px = ((patch.cx * cos - patch.cy * sin) * r) / ART.r
        const py = ((patch.cx * sin + patch.cy * cos + ART.r) * r) / ART.r
        return {
          t,
          x: Math.sign(px) === Math.sign(x) && px !== 0 ? evenly(px, x, t) : mix(px, x, t),
          y: evenly(py, under, t),
          wide: evenly(r / ART.r / unit, (rx * across) / halfWidth, t),
          high: evenly(r / ART.r / unit, ry / halfHeight, t),
        }
      }
      parts.push(
        { element: host, at: (pose) => { const { x: px, y, wide, high } = where(pose); return { x: px, y: -r + y + pose.fallen * faster * pose.size, scaleX: wide, scaleY: high } } },
        { element: lip, at: (pose) => { const { t, high } = where(pose); return { y: (ry * 0.3 * soft(t, 0.5, 1)) / high } } },
      )
      on = where
    }
    if (spot.pieces.length === 0) return
    const svg = picture('', { x: -350 * spot.scale, y: -200 * spot.scale, width: 700 * spot.scale, height: 260 * spot.scale, box: '-350 -200 700 260' })
    for (const { name, x: px = 0, y: py = 0, scale = 1 } of spot.pieces) {
      const piece = art.piece(name)
      piece.setAttribute('transform', `translate(${px} ${py}) scale(${scale})`)
      svg.append(piece)
    }
    const host = layer(svg)
    pieces.append(host)
    // Solid from the first moment: they grow up from their foot, as soon as there is ground to stand on.
    const from = on ? 0.4 + index * 0.04 : 0.17 + index * 0.03
    const to = on ? 0.78 + index * 0.05 : 0.5 + index * 0.06
    parts.push({
      element: host,
      at: (pose) => {
        const grown = ramp(pose.size, from, to)
        const foot = on?.(pose) ?? { x, y: under }
        return {
          x: pose.cx + foot.x * pose.size,
          y: pose.top + foot.y * pose.size + pose.fallen * faster * pose.size * pose.size,
          scale: pose.size * Math.max(0.002, 1 - (1 - grown) ** 2),
          opacity: warm(pose, grown > 0 ? 1 : 0),
        }
      },
    })
  })
  const scenery = layer(pieces)
  scenery.className = 'subject-land'
  scenery.dataset.planet = body
  // Their shadows lie on this ground, by day.
  scenery.style.cssText += `;--isle-foot:${tone('dark')};--isle-shade:${tone('dark')};--isle-gem-foot:${tone('dark')};--isle-track:${tone('dark')}`

  element.append(...[behind, skin, clouds, front, shade, rim, scenery].filter((part) => part !== null))
  return { element, parts }
}
