/*
 * The planets of the tree sliding along their orbits to where a pick puts them
 * (`usePickLayout.ts`), and home again. React has them where they end; until they
 * are there, each is drawn as far off it as it still has to go (`createSlide`, the
 * site's own pace), with its name, the gap its name leaves in the lines, and its
 * end of every line, which goes from its old shape to the new one on the way.
 *
 * React draws nothing on the way: what moves is looked up once, and only that is
 * written every frame. It is marked in the tree:
 *
 *   data-orbit-id          goes with that planet
 *   data-orbit-line        a line, as it is drawn when all stand; `data-orbit-from`, `-to`: what it joins
 *   data-orbit-head        the arrow at its end
 *
 * While they slide the root carries `data-orbit-sliding`: what follows a line
 * without being part of it (the light along a route, #982) keeps out of sight
 * until the lines are where React has them.
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { sagAt, type OrbitLayout, type Point } from '@/features/starmap/fold/orbitLayout'
import { evenly, type Points } from '@/features/starmap/fold/pickLines'
import { createSlide, type Slide } from '@/motion'

type At = ReadonlyMap<string, Point>
type Off = { x: number; y: number }
const STILL: Off = { x: 0, y: 0 }
/** As many points in a line on the way. */
const POINTS = 40
/** How far the whole of it still has to go, 1 to 0: the lines change shape by it. */
const WAY = '*way'

/** One line on the way: its last shape, the one it had when they set out, and what draws it. */
type Moving = { key: string; from: string | null; to: string | null; last: Points; was: Points | null; now: Points; paths: SVGElement[]; rides: SVGElement[]; head: SVGElement | null }
type Going = { planets: { id: string; elements: (HTMLElement | SVGElement)[] }[]; lines: Moving[] }

const pointsOf = (d: string): Points => {
  const numbers = d.slice(1).split(/[L ]/).map(Number)
  return { xs: Float64Array.from(numbers.filter((_, i) => i % 2 === 0)), ys: Float64Array.from(numbers.filter((_, i) => i % 2 === 1)) }
}
const SLIDING = 'data-orbit-sliding'
const keyOf = (group: Element) => `${group.getAttribute('data-orbit-from')}>${group.getAttribute('data-orbit-to')}`
const linesOf = (root: HTMLElement) => [...root.querySelectorAll<SVGGElement>('[data-orbit-line]')].filter((group) => group.getAttribute('data-orbit-line')!.length > 4)

/** The line between its two planets as they are now: its shape on the way, both ends carried to where they belong. */
function shapeInto({ last, was, now }: Moving, way: number, from: Off, to: Off) {
  const end = POINTS - 1
  const between = (l: number, w: number) => l + (w - l) * way
  const xs = was ? was.xs : last.xs
  const ys = was ? was.ys : last.ys
  const [x0, y0] = [last.xs[0] + from.x - between(last.xs[0], xs[0]), last.ys[0] + from.y - between(last.ys[0], ys[0])]
  const [x1, y1] = [last.xs[end] + to.x - between(last.xs[end], xs[end]), last.ys[end] + to.y - between(last.ys[end], ys[end])]
  for (let i = 0; i <= end; i += 1) {
    const t = i / end
    now.xs[i] = between(last.xs[i], xs[i]) + x0 * (1 - t) + x1 * t
    now.ys[i] = between(last.ys[i], ys[i]) + y0 * (1 - t) + y1 * t
  }
}

const tenth = (v: number) => Math.round(v * 10) / 10
const drawnAs = ({ xs, ys }: Points) => {
  let d = ''
  for (let i = 0; i < xs.length; i += 1) d += `${i === 0 ? 'M' : 'L'}${tenth(xs[i])} ${tenth(ys[i])}`
  return d
}
function drawLine({ paths, rides, head }: Moving, d: string, { xs, ys }: Points) {
  for (const path of paths) path.setAttribute('d', d)
  for (const ride of rides) ride.setAttribute('path', d)
  const [p, q] = [xs.length - 1, Math.max(0, xs.length - 4)]
  head?.setAttribute('transform', `translate(${xs[p]} ${ys[p]}) rotate(${(Math.atan2(ys[p] - ys[q], xs[p] - xs[q]) * 180) / Math.PI})`)
}
function drawPlanet(element: HTMLElement | SVGElement, { x, y }: Off) {
  const still = x === 0 && y === 0
  if (element instanceof HTMLElement) element.style.transform = still ? '' : `translate(${x}px, ${y}px)`
  else if (still) element.removeAttribute('transform')
  else element.setAttribute('transform', `translate(${x} ${y})`)
}

export function useOrbitSlide(root: RefObject<HTMLElement | null>, { sky, at, width, reducedMotion, onDone }: {
  /** Laid out anew, everything simply stands there. */
  sky: OrbitLayout
  at: At
  width: number
  reducedMotion: boolean
  onDone?: () => void
}) {
  const state = useRef<{ sky: OrbitLayout; at: At; slide: Slide<string> } | null>(null)
  const going = useRef<Going | null>(null)
  const frame = useRef(0)
  const latest = useRef({ at, width, onDone })
  /** Every line as it was drawn last, by what it joins. */
  const drawn = useRef(new Map<string, string>())

  const offOf = (id: string | null, off: Readonly<Record<string, number>>): Off => {
    const { at, width } = latest.current
    const x = (id !== null && off[id]) || 0
    const p = id !== null && x !== 0 ? at.get(id) : undefined
    return p ? { x, y: sagAt(p.x + x, width) - sagAt(p.x, width) } : STILL
  }
  const paint = (off: Readonly<Record<string, number>>) => {
    if (!going.current) return
    for (const { id, elements } of going.current.planets) {
      const by = offOf(id, off)
      for (const element of elements) drawPlanet(element, by)
    }
    for (const line of going.current.lines) {
      shapeInto(line, off[WAY], offOf(line.from, off), offOf(line.to, off))
      drawLine(line, drawnAs(line.now), line.now)
    }
  }
  /** What moves, looked up; the shapes the lines had stay with them. */
  const lookUp = (element: HTMLElement, off: Readonly<Record<string, number>>, was: ReadonlyMap<string, Points>): Going => {
    const planets = new Map<string, (HTMLElement | SVGElement)[]>()
    for (const one of element.querySelectorAll<HTMLElement | SVGElement>('[data-orbit-id]')) {
      const id = one.getAttribute('data-orbit-id')!
      if (off[id]) planets.set(id, [...(planets.get(id) ?? []), one])
    }
    const lines = linesOf(element).map((group): Moving => {
      const key = keyOf(group)
      return {
        key,
        from: group.getAttribute('data-orbit-from'),
        to: group.getAttribute('data-orbit-to'),
        last: evenly(pointsOf(group.getAttribute('data-orbit-line')!), POINTS),
        was: was.get(key) ?? null,
        now: { xs: new Float64Array(POINTS), ys: new Float64Array(POINTS) },
        paths: [...group.querySelectorAll<SVGElement>('path[data-orbit-path]')],
        rides: [...group.querySelectorAll<SVGElement>('animateMotion')],
        head: group.querySelector<SVGElement>('[data-orbit-head]'),
      }
    })
    return { planets: [...planets].map(([id, elements]) => ({ id, elements })), lines }
  }
  /** Everything as React has it. */
  const settle = (slide: Slide<string>) => {
    cancelAnimationFrame(frame.current)
    frame.current = 0
    slide.settle()
    root.current?.removeAttribute(SLIDING)
    if (!going.current) return
    for (const { elements } of going.current.planets) for (const element of elements) drawPlanet(element, STILL)
    if (root.current) {
      for (const group of linesOf(root.current)) {
        const line = going.current.lines.find((one) => one.key === keyOf(group))
        const d = group.getAttribute('data-orbit-line')!
        if (line) drawLine(line, d, pointsOf(d))
      }
    }
    going.current = null
  }
  const run = (slide: Slide<string>) => {
    let last: number | null = null
    const tick = (now: number) => {
      slide.step(last === null ? 16 : now - last)
      last = now
      if (slide.running && !document.hidden) {
        paint(slide.at)
        frame.current = requestAnimationFrame(tick)
        return
      }
      settle(slide)
      latest.current.onDone?.()
    }
    frame.current = requestAnimationFrame(tick)
  }

  useLayoutEffect(() => {
    latest.current = { at, width, onDone }
    const before = state.current
    const same = before?.sky === sky
    if (before && !same) settle(before.slide)
    const slide = same && before ? before.slide : createSlide<string>('card', { ...Object.fromEntries([...at.keys()].map((id) => [id, 0.25])), [WAY]: 0.003 })
    state.current = { sky, at, slide }
    const element = root.current
    if (!element) return
    const set = same && before && before.at !== at ? Object.fromEntries([...at].map(([id, p]) => [id, before.at.get(id)!.x - p.x])) : null
    if (set && Object.values(set).some((by) => Math.abs(by) > 0.01)) {
      if (reducedMotion || document.hidden) settle(slide)
      else {
        // On from what is seen: the shape a line has on the way, or the one it stood in.
        const was = new Map([...drawn.current].map(([key, d]) => [key, evenly(pointsOf(d), POINTS)]))
        for (const line of going.current?.lines ?? []) was.set(line.key, { xs: line.now.xs.slice(), ys: line.now.ys.slice() })
        // Those that set out before and have nothing left to go stand still again.
        for (const { elements } of going.current?.planets ?? []) for (const one of elements) drawPlanet(one, STILL)
        slide.from({ ...set, [WAY]: 1 - slide.at[WAY] })
        going.current = lookUp(element, slide.at, was)
        element.setAttribute(SLIDING, '')
        if (!frame.current) run(slide)
      }
    } else if (slide.running && going.current) {
      // Drawn anew on the way: there may be other lines now.
      going.current = lookUp(element, slide.at, new Map(going.current.lines.flatMap(({ key, was }) => (was ? [[key, was]] : []))))
    }
    // Before the browser paints them where React has them.
    if (slide.running) paint(slide.at)
    drawn.current = new Map(linesOf(element).map((group) => [keyOf(group), group.getAttribute('data-orbit-line')!]))
  })
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current)
      root.current?.removeAttribute(SLIDING)
    },
    [root],
  )
}
