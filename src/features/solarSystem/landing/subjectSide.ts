/*
 * The subject page in a landing: a still copy of it, taken once its map is
 * drawn. Sky and ground are one piece: every small planet hangs where it is at
 * rest over the page's own horizon from the first moment, and the one tilt of
 * the camera moves them all. The horizon itself is the ground's (`ground.ts`).
 */
import { ramp, soft, type Place, type Pose } from '@/features/solarSystem/landing/camera'
import { layer } from '@/features/solarSystem/landing/ground'
import { copyPage, createLift } from '@/features/solarSystem/landing/lift'
import { HORIZON, horizonCircle } from '@/features/starmap/render/horizon'
import { mix, type FilmPart, type LandingTimes } from '@/motion'

export type SubjectSide = { horizon: Place['horizon']; sky: HTMLElement; controls: HTMLElement; dock: HTMLElement; parts: FilmPart<Pose>[] }

const SKY = 'canvas, [data-constellation-tree], [data-starmap-tree-sky], [data-starmap-ground]'

/** The planet under a subject page's map whose stage is here. */
export function horizonIn({ left, top, width, height }: { left: number; top: number; width: number; height: number }): Place['horizon'] {
  const { cx, cy, r, rise } = horizonCircle(Math.round(width), Math.round(height))
  return { cx: left + cx, cy: top + cy, r, rise }
}

/** The stage of the subject page on screen, if it shows the whole subject. */
export function subjectShown(): HTMLElement | null {
  const stage = [...document.querySelectorAll<HTMLElement>('[data-starmap-stage]')].find((one) => !one.closest('[data-motion-copy]'))
  return stage?.dataset.layer === 'map' && stage.getBoundingClientRect().width > 0 ? stage : null
}

/** What the picture of the map depends on: it has its final places once this stays the same. */
export function layoutOf(stage: HTMLElement): string {
  return [stage, ...stage.querySelectorAll('[data-orbit-id], [data-starmap-map-rows] > *')]
    .map((element) => {
      const { left, top, width } = element.getBoundingClientRect()
      return `${left.toFixed(1)},${top.toFixed(1)},${width.toFixed(1)}`
    })
    .join(';')
}

type Node = { x: number; y: number; r: number; number: number; button: HTMLElement; name: HTMLElement | null; shown: number }

/** Its sky goes right after `under`, for good: what runs by itself in the copy goes on from where it was, and what was scrolled stays so. */
export function takeSubject(stage: HTMLElement, under: Element): SubjectSide | null {
  const page = stage.closest<HTMLElement>('[data-ask-page]')
  const copy = page && copyPage(page, true)
  if (!copy) return null
  const { of } = copy
  const parts: FilmPart<Pose>[] = []
  const box = stage.getBoundingClientRect()
  const horizon = horizonIn(box)
  const sky = layer()
  under.after(sky)
  copy.place(sky)

  const controls = createLift(copy)
  const dock = createLift(copy)
  const split = (element: Element) => {
    for (const child of element.children) {
      if (!(child instanceof HTMLElement)) continue
      if (child.matches('[data-ask-docked]')) dock.add(child)
      else if (child.matches('[data-constellation-tree]')) {
        // The lighthouse's button stands in the tree's corner.
        for (const one of child.children) if (one instanceof HTMLElement && !one.matches('[data-tree-turn]')) controls.add(one)
      } else if (child.matches(SKY)) continue
      else if (child.querySelector(SKY) || child.querySelector('[data-ask-docked]')) split(child)
      else {
        controls.add(child)
        if (sky.contains(of(child))) of(child).remove()
      }
    }
  }
  split(page)

  // Its planet is the ground here.
  for (const canvas of stage.querySelectorAll<HTMLCanvasElement>(':scope > canvas')) {
    const context = of(canvas).getContext('2d')
    if (!context || !(canvas.width > 0)) continue
    context.setTransform(canvas.width / box.width, 0, 0, canvas.height / box.height, 0, 0)
    context.globalCompositeOperation = 'destination-out'
    context.beginPath()
    context.arc(horizon.cx - box.left, horizon.cy - box.top, horizon.r + HORIZON.rim + 2, 0, 2 * Math.PI)
    context.fill()
  }

  const rest = horizon.cy - horizon.r
  parts.push({
    element: sky,
    at: ({ top, fly, times, skySince }) => ({ y: top - rest, opacity: soft(fly, times.fly * 0.4, times.fly * 0.8) * soft(skySince, 0, 140) }),
  })
  const fadeIn = ({ sky: clock, times, skySince }: Pose, from: number, to: number) => soft(clock, from, Math.min(times.end, to)) * soft(skySince, 0, 100)
  parts.push({ element: controls.element, at: (pose) => ({ opacity: fadeIn(pose, pose.times.controls - pose.times.pop * 0.5, pose.times.controls + pose.times.pop) }) })
  parts.push({ element: dock.element, at: ({ skySince }) => ({ opacity: soft(skySince, 0, 140) }) })
  const tree = stage.querySelector<HTMLElement>('[data-constellation-tree] [data-tree-scroll]')
  if (tree) parts.push(...lights(tree, of, horizon))
  return { horizon, sky, controls: controls.element, dock: dock.element, parts }
}

/** The small planets, dark at first; then a light goes from one to the next in their order and lights each. */
function lights(scroll: HTMLElement, of: <E extends Element>(original: E) => E, horizon: Place['horizon']): FilmPart<Pose>[] {
  const parts: FilmPart<Pose>[] = []
  const content = scroll.firstElementChild as HTMLElement
  const origin = content.getBoundingClientRect()
  const seen = scroll.getBoundingClientRect()
  const nodes: Node[] = []
  const others: { element: HTMLElement | SVGElement; shown: number }[] = []
  const shownOf = (element: Element) => Number(getComputedStyle(element).opacity)
  for (const item of content.querySelectorAll<HTMLElement>('li[data-orbit-id]')) {
    const button = item.querySelector<HTMLElement>('[data-tree-node]')!
    const name = item.querySelector<HTMLElement>('[data-tree-name]')
    const number = Number(item.querySelector('[data-tree-number]')?.textContent)
    const spot = button.getBoundingClientRect()
    const foot = (name ?? button).getBoundingClientRect().bottom
    if (spot.bottom < seen.top || spot.top > seen.bottom) continue
    const r = Number(item.dataset.orbitR)
    const y = spot.top + spot.height / 2
    // Cut by the edge of what can be seen, it comes once that edge has come to rest.
    if (!number || y - r < seen.top - 5 || foot > seen.bottom + 4) others.push({ element: of(item), shown: 1 })
    else nodes.push({ x: spot.left + spot.width / 2 - origin.left, y: y - origin.top, r, number, button: of(button), name: name && of(name), shown: shownOf(button) })
  }
  nodes.sort((a, b) => a.number - b.number)
  for (const { element, shown } of others) parts.push({ element, at: ({ up, skySince }) => ({ opacity: shown * soft(up, 0.95, 0.998) * soft(skySince, 0, 100) }) })

  // The ways between them: first the orbits they hang on, and the route with the one to go to next.
  const dark = (pose: Pose) => soft(pose.sky, ...pose.times.dark) * soft(pose.skySince, 0, 100)
  const drawing = content.querySelector<SVGSVGElement>(':scope > svg')
  const nextAt = Math.max(0, nodes.findIndex(({ button }) => button.getAttribute('aria-current') === 'step'))
  const when = timetable(nodes, horizon, origin)
  if (drawing) {
    const route = of(drawing)
    const orbits = route.cloneNode(true) as SVGSVGElement
    for (const line of orbits.querySelectorAll('g:not(:has(> .starmap-tree-orbit))')) line.remove()
    for (const orbit of route.querySelectorAll('.starmap-tree-orbit')) orbit.remove()
    route.before(orbits)
    parts.push({ element: orbits, at: (pose) => ({ opacity: dark(pose) }) })
    parts.push({ element: route, at: (pose) => { const lit = when.at(pose.times, nextAt); return { opacity: nodes.length ? soft(pose.sky, lit + pose.times.pop * 0.3, Math.min(pose.times.end, lit + pose.times.pop * 1.5)) : dark(pose) } } })
  }
  for (const other of content.querySelectorAll<HTMLElement>(':scope > :not(svg, ul, [hidden])')) {
    const shown = shownOf(other)
    parts.push({ element: of(other), at: (pose) => ({ opacity: shown * dark(pose) }) })
  }
  if (nodes.length === 0) return parts

  const air = layer()
  of(content).insertBefore(air, of(content).querySelector(':scope > ul'))
  const head = document.createElement('div')
  head.style.cssText = 'position:absolute;left:-4px;top:-4px;width:7px;height:7px;border-radius:50%;background:var(--lit-core)'
  for (const { length, across, from, ux, uy, reach, gap, index } of when.legs) {
    const line = document.createElement('div')
    line.style.cssText = `position:absolute;left:${from.x + ux * gap}px;top:${from.y + uy * gap - 1}px;width:${length}px;height:2px;border-radius:1px;background:var(--on-sky-text);transform-origin:0 1px`
    air.append(line)
    parts.push({
      element: line,
      fine: true,
      at: ({ times, sky }) => {
        const [a, b] = [when.at(times, index - 1), when.at(times, index)]
        return {
          turn: (Math.atan2(uy, ux) * 180) / Math.PI,
          scaleX: Math.min(1, Math.max(1e-4, (((sky - a) / (b - a)) * reach - gap) / length)),
          scaleY: 1,
          opacity: sky <= a ? 0 : (across < -0.5 ? 0.45 : 0.8) * (1 - soft(sky, b, b + times.pop * 1.1)),
        }
      },
    })
  }
  air.append(head)
  parts.push({
    element: head,
    fine: true,
    at: ({ times, sky }) => {
      const last = times.light + times.lit
      if (sky <= times.light || sky >= last) return { x: 0, y: 0, opacity: 0 }
      const index = nodes.findIndex((_, i) => sky <= when.at(times, i))
      const { from, ux, uy, reach } = when.legs[index]
      const way = ((sky - when.at(times, index - 1)) / (when.at(times, index) - when.at(times, index - 1))) * reach
      return { x: from.x + ux * way, y: from.y + uy * way, opacity: Math.min(1, (sky - times.light) / 40, (last - sky) / 40) }
    },
  })
  nodes.forEach(({ x, y, r, button, name, shown }, index) => {
    const disc = document.createElement('div')
    disc.style.cssText = `position:absolute;left:${x - r}px;top:${y - r}px;width:${2 * r}px;height:${2 * r}px;border-radius:50%;background:color-mix(in srgb, var(--on-sky-text) 9%, var(--sky))`
    air.append(disc)
    parts.push({ element: disc, at: (pose) => { const lit = when.at(pose.times, index) + pose.times.pop * 0.5; return { opacity: dark(pose) * (1 - ramp(pose.sky, lit, lit + pose.times.pop * 0.1)) } } })
    parts.push({
      element: button,
      at: ({ times, sky }) => {
        const lit = when.at(times, index)
        const t = ramp(sky, lit - 20, lit + times.pop)
        // Springs a little over its size.
        return { scale: 0.9 + 0.1 * t + 0.275 * Math.sin(Math.PI * t) * (1 - t), opacity: shown * ramp(t, 0, 0.4) }
      },
    })
    if (name) parts.push({ element: name, at: ({ times, sky }) => { const lit = when.at(times, index); return { opacity: soft(sky, lit + times.pop * 0.25, lit + times.pop) } } })
  })
  return parts
}

/** When the light is at each, and its ways there: the longer, the longer it takes, but for the far ones not by as much. */
function timetable(nodes: readonly Node[], horizon: Place['horizon'], origin: { left: number; top: number }) {
  // It comes from the ground we stand on.
  let from = nodes[0] && { x: mix(nodes[0].x, horizon.cx - origin.left, 0.35), y: horizon.cy - horizon.r + 24 - origin.top, r: 9 }
  const legs = nodes.map((node, index) => {
    const reach = Math.max(1, Math.hypot(node.x - from.x, node.y - from.y))
    const [ux, uy] = [(node.x - from.x) / reach, (node.y - from.y) / reach]
    const gap = from.r + 10
    const leg = { from, index, ux, uy, across: ux, reach, gap, length: Math.max(4, reach - gap - node.r - 10) }
    from = node
    return leg
  })
  const mean = legs.reduce((sum, { length }) => sum + length, 0) / Math.max(1, legs.length)
  let sum = 0
  const ends = legs.map(({ length }) => (sum += 0.55 + (0.45 * length) / mean)).map((end) => end / sum)
  return { legs, at: ({ light, lit }: LandingTimes, index: number) => light + lit * (index < 0 ? 0 : (ends[index] ?? 1)) }
}

