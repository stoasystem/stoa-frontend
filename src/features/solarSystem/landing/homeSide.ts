/*
 * The home in a landing: a still copy of it, every planet, the sun and the
 * orbits a layer of their own, so that it flies past the one that was pressed.
 */
import type { Place, Pose } from '@/features/solarSystem/landing/camera'
import { ramp, soft } from '@/features/solarSystem/landing/camera'
import { layer } from '@/features/solarSystem/landing/ground'
import { at, copyPage, createLift, shellOf } from '@/features/solarSystem/landing/lift'
import type { FilmPart } from '@/motion'

/** The planet's radius, and its picture's side. */
const ART = { r: 40, side: 144 }
/** What flies past is gone long before it is this much larger. */
const NEAR = 8
const LINGERS = 1.7

export type HomeSide = {
  start: Place['start']
  /** As faint as a planet not taken is there. */
  dim: number
  /** Under the sky to come; over it; over the planet; and the page's foot. */
  sky: HTMLElement
  objects: HTMLElement
  chrome: HTMLElement
  dock: HTMLElement
  parts: FilmPart<Pose>[]
  /** Arrived: the page's own goes on from where the copy stood still. */
  handOver: () => void
}

const isHome = (section: Element) => !section.closest('[data-motion-copy]')
const planetOf = (section: Element, subjectId: string) => section.querySelector<HTMLElement>(`[data-solar-planet="${CSS.escape(subjectId)}"]`)

/** The home on the page, once its planets have their places. */
export function homeShown(subjectId: string): HTMLElement | null {
  const section = [...document.querySelectorAll<HTMLElement>('[data-solar-home]')].find(isHome)
  const glyph = section && planetOf(section, subjectId)?.querySelector('svg[data-planet]')
  return glyph && glyph.getBoundingClientRect().width > 0 ? section : null
}

export function takeHome(section: HTMLElement, subjectId: string): HomeSide | null {
  const page = section.closest<HTMLElement>('[data-ask-page]')
  const link = planetOf(section, subjectId)
  const content = section.querySelector<HTMLElement>('[data-solar-box]')?.firstElementChild as HTMLElement | null
  const glyph = link?.querySelector<SVGElement>('svg[data-planet]')
  const copy = page && copyPage(page, false)
  if (!copy || !link || !content || !glyph) return null
  const { of } = copy
  const middle = (element: Element) => {
    const box = element.getBoundingClientRect()
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, r: (box.width * ART.r) / ART.side }
  }
  const start = middle(glyph)
  const parts: FilmPart<Pose>[] = []
  const pageBox = page.getBoundingClientRect()
  const contentBox = content.getBoundingClientRect()

  // Caught as they are, wherever they are on their way.
  const swaying = [...section.querySelectorAll<HTMLElement>('.solar-sway')]
  for (const moving of [...swaying, ...section.querySelectorAll<HTMLElement>('.solar-planet-glyph, .solar-sun-link svg[data-planet]')]) {
    of(moving).style.transform = getComputedStyle(moving).transform
  }
  const held = swaying.flatMap((element) => element.getAnimations?.() ?? []).map((animation) => ({ animation, time: animation.currentTime }))

  const objects = createLift(copy)
  const chrome = createLift(copy)
  /** One thing of the home, on its own about the point `c`. */
  const piece = (original: Element, c: { x: number; y: number }, into = objects) => {
    const inner = at(shellOf(of(content)), { left: contentBox.left - c.x, top: contentBox.top - c.y, width: contentBox.width, height: contentBox.height })
    inner.append(of(original))
    const host = layer(inner)
    Object.assign(host.style, { left: `${c.x}px`, top: `${c.y}px`, zIndex: getComputedStyle(original).zIndex })
    into.shell(content).append(host)
    return host
  }
  /** As far off as the pressed one it goes past as fast; further away, slower. */
  const past = (element: HTMLElement, c: { x: number; y: number }, depth: number, grows: number, gone: [number, number]) =>
    parts.push({
      element,
      at: ({ roll, grown, ax, ay, down }) => {
        const near = Math.min(grown, NEAR)
        const turned = (roll * Math.PI) / 180
        const [dx, dy] = [(c.x - start.x) * near ** depth, (c.y - start.y) * near ** depth]
        return {
          x: ax + dx * Math.cos(turned) - dy * Math.sin(turned) - c.x,
          y: ay + dx * Math.sin(turned) + dy * Math.cos(turned) - c.y,
          turn: roll,
          scale: near ** grows,
          opacity: 1 - soft(down, ...gone),
        }
      },
    })

  const sun = content.querySelector('.solar-sun-link svg[data-planet]')
  const centre = sun ? middle(sun) : start
  const planets = [...content.querySelectorAll<HTMLElement>('[data-solar-planet]')]
  const largest = Math.max(...planets.map((planet) => middle(planet.querySelector('svg')!).r))
  for (const original of [...content.children]) {
    if (!(original instanceof HTMLElement)) {
      past(piece(original, centre), centre, 0.72, 0.72, [0.03, 0.34])
    } else if (original.contains(link)) {
      const host = piece(original, start, chrome)
      parts.push({
        element: host,
        at: ({ cx, cy, grown, roll }) => ({ x: cx - start.x, y: cy - start.y, scale: Math.min(grown, LINGERS), turn: roll, opacity: 1 - soft(grown, 1.02, LINGERS) }),
      })
    } else if (original.matches('.solar-body')) {
      const c = middle(original.querySelector('svg[data-planet]')!)
      // A smaller one is further away.
      past(piece(original, c), c, 0.6 + (0.35 * c.r) / largest, 0.5, [0.2, 0.36])
    } else if (sun && original.contains(sun)) {
      past(piece(original, centre), centre, 0.72, 0.42, [0.2, 0.36])
    } else if (original.matches('.solar-orbs')) {
      parts.push({ element: piece(original, centre), at: ({ cx, down }) => ({ x: (cx - start.x) * 0.2, scale: 1 + 0.3 * down, opacity: 1 - soft(down, 0, 0.4) }) })
    } else {
      // The cards drop out of view.
      const way = pageBox.bottom - Math.min(original.getBoundingClientRect().top, ...[...original.children].map((child) => child.getBoundingClientRect().top))
      parts.push({
        element: piece(original, centre),
        at: ({ fly, times }) => {
          const t = ramp(fly, 0, times.fly * 0.34)
          return { y: t * t * Math.max(0, way), opacity: t < 1 ? 1 : 0 }
        },
      })
    }
  }
  // What a new student is told over it.
  for (const original of section.children) {
    if (original instanceof HTMLElement && !original.contains(content) && objects.add(original)) {
      parts.push({ element: of(original), at: ({ down }) => ({ opacity: 1 - soft(down, 0, 0.1) }) })
    }
  }
  // Only the planet itself is drawn by the ground.
  of(glyph).style.visibility = 'hidden'

  const dock = createLift(copy)
  const foot = page.querySelector<HTMLElement>('[data-ask-docked]')
  if (foot) dock.add(foot)
  // The same on both pages: once the other is there, one of them is enough.
  parts.push({ element: dock.element, at: ({ skySince, up }) => ({ opacity: skySince < 140 || up <= 0 ? 1 : 0 }) })

  // The page with nothing on it is its sky: far away, so it hardly moves.
  copy.root.replaceChildren()
  // Its stars lie otherwise once the home is no longer in it (`:has` in index.css).
  copy.root.style.backgroundImage = getComputedStyle(page).backgroundImage
  const sky = layer(at(copy.root, { left: -pageBox.width / 2, top: -pageBox.height / 2, width: pageBox.width, height: pageBox.height }))
  Object.assign(sky.style, { left: `${pageBox.left + pageBox.width / 2}px`, top: `${pageBox.top + pageBox.height / 2}px` })
  parts.push({
    element: sky,
    at: ({ cx, down, fallen, up, homeSince }) => ({ x: (cx - start.x) * 0.05, y: fallen * 1.2, scale: 1 + 0.16 * down, opacity: (1 - soft(up, 0, 0.75)) * soft(homeSince, 0, 140) }),
  })

  let dim = 1
  for (let element: Element | null = glyph; element && element !== content; element = element.parentElement) dim *= Number(getComputedStyle(element).opacity)
  return {
    start, dim, sky, parts,
    objects: objects.element,
    chrome: chrome.element,
    dock: dock.element,
    handOver() {
      for (const { animation, time } of held) if (animation.playState === 'running') animation.currentTime = time
    },
  }
}
