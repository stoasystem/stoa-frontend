/*
 * The map's end of the way: a picture of the sky without the star, taken once,
 * and a still copy of what lies over it (the trail and the tools, the star's
 * card or sheet, the way to the next constellations, Ask's field). The camera
 * goes into the picture; the rest makes way.
 */
import { clamp, createPaint, smoothstep, takeCopy } from '@/motion'
import type { LiveMap, MapPicture } from '@/features/starmap/liveMap'
import { ZOOM } from './chapterSide'

type Moved = { element: HTMLElement; base: number; translate: readonly [string, string] }

export type MapSide = {
  picture: MapPicture
  /** The window it was taken in, and the stage in it. */
  size: string
  stage: { left: number; top: number; width: number; height: number }
  wide: boolean
  /** The planet along the bottom, for its place among the layers: over the star, under the chapter. */
  planet: HTMLElement | null
  /** Into the layers, behind and above. */
  show: (behind: HTMLElement, above: HTMLElement) => void
  hide: () => void
  frame: (progress: number, presence: number, at: { x: number; y: number }) => void
}

export const windowSize = () => `${window.innerWidth}x${window.innerHeight}`

/** Where the bar's edge takes the picture in, px. */
const BAR_FADE = 44

const make = (style: Partial<CSSStyleDeclaration>, into?: HTMLElement) => {
  const element = document.createElement('div')
  Object.assign(element.style, { position: 'absolute', ...style })
  into?.append(element)
  return element
}

/** Null with no layout, or with the star not to be seen. */
export function mapSide(map: LiveMap, unitId: string): MapSide | null {
  const { stage } = map
  const page = stage.closest('main')
  const box = stage.getBoundingClientRect()
  if (!page || !(box.width > 0) || !(box.height > 0)) return null
  const picture = map.take(unitId)
  if (!picture) return null
  const copy = takeCopy(page, [])
  if (!copy) return null
  // The page may be out of sight behind the way already.
  copy.surface.style.opacity = ''
  // Not the sky (that is the picture), and not the links that stand in for the stars.
  for (const canvas of copy.surface.querySelectorAll('canvas')) canvas.remove()
  copy.surface.querySelector('[data-nebula]')?.closest('nav')?.remove()
  // Nor the ground of a constellation: the picture is a copy of it already. Its header stays.
  for (const part of copy.surface.querySelectorAll('[data-starmap-tree-sky], .planet-surface__sky, .planet-surface__ground, .planet-surface__places, .planet-landing, .planet-map__planet, .planet-map__route')) part.remove()
  for (const part of copy.surface.querySelectorAll<HTMLElement>('.planet-surface')) part.style.background = 'none'
  const twin = copy.surface.querySelector<HTMLElement>('[data-starmap-stage]')
  for (let ground: HTMLElement | null = twin; ground; ground = ground.parentElement) ground.style.background = 'none'
  // The search stands in the bar, which stays: only the other page's has none.
  const slot = document.querySelector<HTMLElement>('[data-route-pages] [data-top-bar-slot]')
  const tools = slot?.firstElementChild instanceof HTMLElement ? takeCopy(slot.firstElementChild, []) : null
  if (tools) tools.surface.style.opacity = ''

  const wide = !copy.surface.querySelector('[data-star-sheet], [data-starmap-phone-top]')
  const stageBox = { left: box.left, top: box.top, width: box.width, height: box.height }
  const sky = make({ left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, overflow: 'hidden', isolation: 'isolate' })
  Object.assign(picture.canvas.style, {
    position: 'absolute', inset: '0', width: '100%', height: '100%', maxWidth: 'none', willChange: 'transform',
    transformOrigin: `${picture.star.x}px ${picture.star.y}px`,
  })
  sky.append(picture.canvas)
  const bar = make({ inset: '0 0 auto', height: `${BAR_FADE}px`, background: 'linear-gradient(var(--sky), transparent)' }, sky)

  const planet = picture.planet?.canvas ?? null
  if (planet && picture.planet) {
    const { x, y, width, height } = picture.planet
    Object.assign(planet.style, { position: 'absolute', left: `${box.left + x}px`, top: `${box.top + y}px`, width: `${width}px`, height: `${height}px`, maxWidth: 'none' })
  }

  let parts: { card: Moved | null; foot: Moved[]; ask: Moved[]; hud: Moved[]; tools: Moved | null } | null = null
  const paint = createPaint()
  let cardAt = { x: 0, y: 0 }

  function moved(element: HTMLElement): Moved {
    const style = getComputedStyle(element)
    const [x = '0px', y = '0px'] = style.translate && style.translate !== 'none' ? style.translate.split(' ') : []
    const base = Number(style.opacity) || 0
    // Drawn frame by frame: a transition of its own would trail behind.
    element.style.transition = 'none'
    return { element, base, translate: [x, y] }
  }

  function collect(surface: HTMLElement) {
    const card = surface.querySelector<HTMLElement>('[data-star-card], [data-star-sheet]')
    const foot = [...surface.querySelectorAll<HTMLElement>('[data-constellation-nav]')]
    const ask = [...surface.querySelectorAll<HTMLElement>('[data-ask-docked]')]
    const kept = [card, ...foot, ...ask].filter((element) => element !== null)
    // Whatever else stands on the stage or beside it goes as the tools do.
    const hud: HTMLElement[] = []
    const rest = (element: HTMLElement) => {
      for (const child of element.children) {
        if (!(child instanceof HTMLElement || child instanceof SVGElement) || kept.includes(child as HTMLElement)) continue
        if ([twin, ...kept].some((one) => one && child.contains(one))) rest(child as HTMLElement)
        else hud.push(child as HTMLElement)
      }
    }
    rest(surface)
    return { card: card && moved(card), foot: foot.map(moved), ask: ask.map(moved), hud: hud.map(moved), tools: tools && moved(tools.surface) }
  }

  const put = ({ element, base, translate }: Moved, alpha: number, y = 0, x = 0) => {
    const seen = base * clamp(alpha)
    paint.set(element, 'visibility', seen > 0.002 ? 'inherit' : 'hidden')
    // Too: what is inside may say it is visible itself (Murmi's bubble), and show through a hidden parent.
    paint.set(element, 'opacity', seen > 0.998 ? '1' : seen > 0.002 ? seen.toFixed(4) : '0')
    if (seen <= 0.002) return
    paint.set(element, 'translate', x || y || translate[0] !== '0px' || translate[1] !== '0px' ? `calc(${translate[0]} + ${x.toFixed(2)}px) calc(${translate[1]} + ${y.toFixed(2)}px)` : 'none')
  }

  return {
    picture,
    size: windowSize(),
    stage: stageBox,
    wide,
    planet,
    show(behind, above) {
      behind.append(sky)
      copy.place(above)
      tools?.place(above)
      if (parts) return
      parts = collect(copy.surface)
      const own = parts.card?.element.getBoundingClientRect()
      if (own) cardAt = { x: own.left + own.width / 2, y: own.top + own.height / 2 }
    },
    hide() {
      sky.remove()
      planet?.remove()
      copy.remove()
      tools?.remove()
    },
    frame(p, presence, at) {
      if (!parts) return
      const near = 1 - smoothstep(0.1, 0.52, p)
      sky.style.display = near > 0.002 ? '' : 'none'
      if (near > 0.002) {
        const k = Math.exp(ZOOM * p)
        sky.style.opacity = (near * presence).toFixed(4)
        picture.canvas.style.transform = p > 0 ? `translate(${(at.x - box.left - picture.star.x).toFixed(2)}px, ${(at.y - box.top - picture.star.y).toFixed(2)}px) scale(${k.toFixed(4)})` : 'none'
        // Under the bar it thins out rather than being cut.
        bar.style.opacity = smoothstep(0, 0.08, p).toFixed(4)
      }
      const sink = smoothstep(0, 0.55, p) * (wide ? 112 : 104)
      const up = (1 - smoothstep(0, wide ? 0.26 : 0.11, p)) * presence
      const lift = -14 * smoothstep(0, 0.3, p)
      for (const part of parts.hud) put(part, up, lift)
      for (const part of parts.foot) put(part, (1 - smoothstep(0, 0.26, p)) * presence, sink * 0.6)
      if (planet) {
        planet.style.visibility = p < 0.55 ? '' : 'hidden'
        planet.style.opacity = presence.toFixed(4)
        planet.style.transform = sink > 0 ? `translateY(${sink.toFixed(2)}px)` : 'none'
      }
      for (const part of parts.ask) put(part, p < 0.55 ? presence : 0, sink)
      if (parts.tools) put(parts.tools, (1 - smoothstep(0, 0.3, p)) * presence)
      const { card } = parts
      if (card) {
        const gone = smoothstep(0, 0.24, p)
        const alpha = (1 - smoothstep(0.03, wide ? 0.19 : 0.24, p)) * presence
        if (wide) {
          // Towards its star, as if it went back into it.
          put(card, alpha, (box.top + picture.star.y - cardAt.y) * 0.13 * gone, (box.left + picture.star.x - cardAt.x) * 0.13 * gone)
          paint.set(card.element, 'scale', (1 - 0.06 * gone).toFixed(4))
        } else put(card, alpha, 90 * gone)
      }
    },
  }
}
