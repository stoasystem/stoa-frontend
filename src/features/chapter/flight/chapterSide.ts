/*
 * The chapter's end of the way: the page's own elements, or a still copy of
 * them once the page has gone, each coming in at its time. Only opacity and
 * transform, and all of it inline, so taking it off leaves the page as it was.
 */
import { clamp, createPaint, mix, smoothstep, takeCopy, type Copy } from '@/motion'
import { nameAtHome, type NameAtHome } from './nameDrawing'
import type { StarAtHome } from './starDrawing'

type Window = readonly [number, number]

/** When each part comes in, of the way from 0 to 1: the route from its first stop on, each card after its stop. */
const WHEN = {
  wide: { route: [0.36, 0.9], stop: [0.32, 0.54, 0.075], card: [0.38, 0.66, 0.065], back: [0.5, 0.78], eyebrow: [0.5, 0.78], title: [0.5, 0.78], count: [0.53, 0.81], murmi: [0.57, 0.85], first: [0.6, 0.87], planet: [0.4, 0.85], home: [0.78, 0.94] },
  phone: { route: [0.36, 0.82], stop: [0.31, 0.53, 0.05], card: [0.38, 0.64, 0.05], back: [0.6, 0.85], eyebrow: [0.64, 0.87], title: [0.64, 0.87], count: [0.72, 0.9], murmi: [0.62, 0.85], first: [0.54, 0.79], planet: [0.5, 0.85], home: [0.78, 0.94] },
} as const

/** Under this there is nothing of the page to see. */
export const CHAPTER_FROM = 0.28
/** How much the page takes part in the camera's own movement. */
const DEPTH = 0.13
export const ZOOM = Math.log(3.4)

type Part = { element: Element; when: Window; base: number; grows?: boolean }

export type ChapterSide = {
  root: HTMLElement
  /** Where the star comes to be, and its name if the page writes it there on one line. */
  home: StarAtHome & { kind: 'route' | 'head' }
  name: NameAtHome | null
  /** `at`: where the star is drawn, in the window the page was measured in. */
  frame: (progress: number, presence: number, at: { x: number; y: number }, named: boolean) => void
  /** The page as it stands behind what is drawn: nothing of its own ground, over `behind`. */
  clear: () => void
  /** A still copy into `layer`, taken while the page is in the document; null with no layout. */
  copyTo: (layer: HTMLElement) => { side: ChapterSide; copy: Copy } | null
}

const centre = (box: DOMRect) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 })

/** The star of the page: at the end of the route, or, where that is not on the first screen, in the heading. */
export function starOf(root: HTMLElement, top: number): { element: SVGElement; kind: 'route' | 'head'; box: DOMRect } | null {
  const seen = (box: DOMRect) => box.width > 0 && box.top >= top - 1 && box.bottom <= window.innerHeight + 1
  const end = root.querySelector<SVGElement>('[data-flight-destination] .flight-star')
  const track = root.querySelector<HTMLElement>('.flight-track')
  if (end && track && getComputedStyle(track).flexDirection === 'row') {
    const box = end.getBoundingClientRect()
    if (seen(box)) return { element: end, kind: 'route', box }
  }
  const head = root.querySelector<SVGElement>('[data-chapter-star]')
  const box = head?.getBoundingClientRect()
  return head && box && seen(box) ? { element: head, kind: 'head', box } : null
}

/** Null if the page has no star on screen to come to. `root` is `.chapter-page`, with nothing painted on it. */
export function chapterSide(root: HTMLElement): ChapterSide | null {
  const page = root.closest('main')
  if (!page) return null
  const top = document.querySelector('[data-route-pages] [data-top-bar]')?.getBoundingClientRect().bottom ?? 0
  const star = starOf(root, top)
  if (!star) return null
  const { kind } = star
  const wide = kind === 'route'
  const when = wide ? WHEN.wide : WHEN.phone
  const at = centre(star.box)
  const box = root.getBoundingClientRect()
  const destination = root.querySelector<HTMLElement>('[data-flight-destination]')
  const title = wide ? (destination?.querySelector<HTMLElement>('.t-title-3') ?? null) : root.querySelector<HTMLElement>('h1')
  const ring = star.element.querySelector('[data-flight-star-ring]')
  const home = { ...at, unit: star.box.width / 100, progress: Number(ring?.getAttribute('data-flight-star-ring') ?? 0) / 100, lit: star.element.hasAttribute('data-star-lit'), kind }
  const name = title ? nameAtHome(title, at.x, at.y, !wide) : null

  const parts: Part[] = []
  const add = (element: Element | null | undefined, window: Window, grows = false) => {
    if (element) parts.push({ element, when: window, base: Number(getComputedStyle(element).opacity) || 1, grows })
  }
  const step = ([from, to, each]: readonly [number, number, number], i: number): Window => {
    const late = Math.min(each * i, 0.98 - to)
    return [from + late, to + late]
  }
  add(root.querySelector('[data-chapter-back]'), when.back)
  add(root.querySelector('.chapter-head .t-eyebrow'), when.eyebrow)
  if (wide) add(root.querySelector('h1'), when.title)
  add(root.querySelector('[data-route-count]'), when.count)
  const standing = root.querySelector('.chapter-standing')
  add(standing?.firstElementChild, when.murmi)
  add(root.querySelector('.chapter-first-learn'), when.first)
  add(root.querySelector('.flight-planet'), when.planet)
  const stops = [...root.querySelectorAll('.flight-stop')]
  stops.forEach((stop, i) => {
    add(stop.querySelector('.flight-slot'), step(when.stop, i), true)
    add(stop.querySelector('.flight-card'), step(when.card, i))
  })
  const words = destination?.lastElementChild
  // What the page writes under the star with its name goes with the star, not with the page.
  const beside = wide ? [...(words?.children ?? [])].filter((part) => part !== title) : []
  for (const part of beside) add(part, when.home)
  if (!wide && destination) {
    add(destination.firstElementChild, step(when.stop, stops.length), true)
    add(words, step(when.card, stops.length))
  }
  const legs = [...root.querySelectorAll<HTMLElement>('.flight-leg')].map((outer) => ({ outer, inner: outer.firstElementChild as HTMLElement | null, box: outer.getBoundingClientRect() }))
  const paint = createPaint()
  const set = (element: Element | null | undefined, property: string, value: string) => paint.set(element as HTMLElement | null, property, value)
  const seen = (value: number) => (value > 0.998 ? '1' : value.toFixed(4))

  return {
    root,
    home,
    name,
    frame(p, presence, star2, named) {
      const back = 1 - p
      const on = p > CHAPTER_FROM
      set(root, 'opacity', on ? seen(presence) : '0')
      const k = Math.exp(-ZOOM * DEPTH * back)
      set(root, 'transform-origin', `${(at.x - box.left).toFixed(2)}px ${(at.y - box.top).toFixed(2)}px`)
      set(root, 'transform', p === 1 ? 'none' : `translate(${((star2.x - at.x) * DEPTH).toFixed(2)}px, ${((star2.y - at.y) * DEPTH + (wide ? 20 : 26) * back).toFixed(2)}px) scale(${k.toFixed(4)})`)
      // The star is drawn by whoever flies it, and its name with it.
      set(star.element, 'opacity', '0')
      set(title, 'opacity', named ? '0' : seen(smoothstep(when.title[0], when.title[1], p)))
      if (!on) return
      for (const { element, when: window, base, grows } of parts) {
        const [from, to] = window
        set(element, 'transition', 'none')
        if (grows) {
          // Solid first, then to its size: the line never shows through it.
          set(element, 'opacity', seen(base * smoothstep(from, from + 0.05, p)))
          set(element, 'transform', p >= to ? 'none' : `scale(${mix(0.55, 1, smoothstep(from, to, p)).toFixed(4)})`)
        } else set(element, 'opacity', seen(base * smoothstep(from, to, p)))
      }
      const own = { x: ((star2.x - at.x) * (1 - DEPTH)) / k, y: ((star2.y - at.y) * (1 - DEPTH) - 20 * back) / k }
      for (const part of beside) set(part, 'transform', p === 1 ? 'none' : `translate(${own.x.toFixed(2)}px, ${own.y.toFixed(2)}px)`)
      // The route is drawn from its first stop towards the star, and the pen never overtakes it.
      let drawn = smoothstep(when.route[0], when.route[1], p) * legs.length
      if (wide && legs.length > 0) {
        const limit = at.x + ((star2.x - at.x) * (1 - DEPTH)) / k - 46 * home.unit * (1 - smoothstep(0.88, 1, p))
        const reached = legs.reduce((sum, leg) => sum + clamp((limit - leg.box.left) / Math.max(1, leg.box.width)), 0)
        drawn = Math.min(drawn, reached)
      }
      legs.forEach(({ outer, inner, box: leg }, i) => {
        const left = (1 - clamp(drawn - i)) * (wide ? leg.width : leg.height)
        const axis = wide ? 'X' : 'Y'
        set(outer, 'opacity', drawn > i ? '1' : '0')
        set(outer, 'transform', left > 0 ? `translate${axis}(${(-left).toFixed(2)}px)` : 'none')
        set(inner, 'transform', left > 0 ? `translate${axis}(${left.toFixed(2)}px)` : 'none')
      })
    },
    clear: () => paint.clear(),
    copyTo(layer) {
      paint.clear()
      const copy = takeCopy(page, [])
      const twin = copy?.surface.querySelector<HTMLElement>('.chapter-page')
      if (!copy || !twin) return null
      copy.surface.style.background = 'none'
      copy.place(layer)
      const side = chapterSide(twin)
      if (side) return { side, copy }
      copy.remove()
      return null
    },
  }
}
