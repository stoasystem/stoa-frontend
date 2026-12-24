/*
 * Where Murmi's guide bubble stands (#787): beside what it points at, and off
 * everything the student needs there. The same search that places a picked
 * constellation's card on the tree (`placeCard`), over the whole window:
 *
 *   - never over what it points at or the card, sheet or bar that is part of,
 *     nor over any control of the page: the map's corner buttons, the help
 *     star, the top rows, Ask's bar, the classroom's tools (`NEVER`);
 *   - off the names beside what it points at, and off what a picked
 *     constellation is tied to;
 *   - then off the other planets, stars and names, and as near as that allows.
 */
import { placeCard } from '@/features/starmap/fold/cardPlace'
import type { Box } from '@/features/starmap/fold/edgeHints'

/** From the window's edges, CSS px. */
export const EDGE = 12
/** Kept round a control, on top of `placeCard`'s own gap. */
const ROOM = 5
/** A name this near to what is pointed at is part of it, CSS px. */
const NEAR = 120
const NEVER = 40000
/** How closely a drawn way is looked at, CSS px. */
const WAY_STEP = 24
const WEIGHT = { nameNear: 4000, tied: 1500, star: 200, name: 60, node: 30, aside: 10, way: 12 } as const

/** Controls of a page the guide is on: never under the bubble. */
const CONTROLS = [
  '[data-starmap-overlay]',
  '[data-tree-card]',
  '[data-star-card]',
  '[data-star-sheet]',
  '[data-ask-docked]',
  '[data-ask-surface] [data-ask-composer-area]',
  '[data-composer-menu]',
  '[data-demo-bar]',
  '[data-demo-toolbar]',
  '[data-demo-tab]',
  '[data-demo-chat] form',
  'header',
].join(', ')
/** Cards of what is chosen: kept clear of however tall they are. */
const CARDS = '[data-tree-card], [data-star-card], [data-star-sheet]'

type Weighted = { box: Box; weight: number }

/** Whether an element is drawn: in the page, with a size, under nothing hidden. */
export function drawn(el: Element | null | undefined): el is HTMLElement {
  if (!(el instanceof HTMLElement) || !el.isConnected) return false
  if (el.closest('[hidden], [inert], [data-away]')) return false
  const box = el.getBoundingClientRect()
  return box.width > 0 && box.height > 0
}

/** The drawn elements of `selector` in the document. */
export function drawnAll(selector: string): HTMLElement[] {
  return [...document.querySelectorAll(selector)].filter(drawn)
}

const boxOf = (el: Element): Box => {
  const { left, top, width, height } = el.getBoundingClientRect()
  return { left, top, width, height }
}

/** One box round all of `boxes`. */
export function around(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) return null
  const left = Math.min(...boxes.map((b) => b.left))
  const top = Math.min(...boxes.map((b) => b.top))
  const right = Math.max(...boxes.map((b) => b.left + b.width))
  const bottom = Math.max(...boxes.map((b) => b.top + b.height))
  return { left, top, width: right - left, height: bottom - top }
}

export const boxesOf = (els: readonly Element[]): Box[] => els.map(boxOf)

const grown = (box: Box, by: number): Box => ({ left: box.left - by, top: box.top - by, width: box.width + 2 * by, height: box.height + 2 * by })
const gapTo = (a: Box, b: Box): number =>
  Math.max(0, a.left - b.left - b.width, b.left - a.left - a.width, a.top - b.top - b.height, b.top - a.top - a.height)

/** What is on the page now, by how much the bubble keeps off it. `own`: the guide's own layer; `stars`: a constellation's, drawn on the canvas. */
export function inTheWay(own: Element, els: readonly Element[], stars: readonly Box[]): Weighted[] {
  const target = around(boxesOf(els))
  const window_ = { width: window.innerWidth, height: window.innerHeight }
  const seen = (box: Box) => box.left < window_.width && box.top < window_.height && box.left + box.width > 0 && box.top + box.height > 0
  const all: Weighted[] = stars.filter(seen).map((box) => ({ box, weight: WEIGHT.star }))
  for (const control of drawnAll(CONTROLS)) {
    if (own.contains(control) || control.matches('[data-constellation-tree]')) continue
    const box = boxOf(control)
    // A layer over the whole stage is not a control.
    if (!seen(box) || (!control.matches(CARDS) && box.width * box.height > window_.width * window_.height * 0.6)) continue
    all.push({ box: grown(box, ROOM), weight: NEVER })
  }
  const tree = document.querySelector('[data-constellation-tree]')
  if (tree) {
    // What is pointed at is on the tree: its neighbours count. Elsewhere, near it matters more.
    const about = els.some((el) => tree.contains(el))
    const picked = tree.querySelector('[data-tree-card]') !== null
    for (const el of tree.querySelectorAll<HTMLElement>('[data-tree-name], [data-tree-node], [data-tree-hints] button')) {
      const box = boxOf(el)
      if (box.width === 0 || !seen(box)) continue
      const name = el.matches('[data-tree-name]')
      const beside = target !== null && name && gapTo(target, box) < NEAR && els[0].matches('[data-tree-node]')
      const weight = !about ? WEIGHT.aside : beside ? WEIGHT.nameNear : picked && !el.closest('[data-tree-faded]') ? WEIGHT.tied : name ? WEIGHT.name : WEIGHT.node
      all.push({ box, weight })
    }
  }
  return all
}

/** The ways drawn on the tree now -- the ship's, a picked constellation's -- every so far along each, in the window's px. */
function treeWays(): { points: { x: number; y: number }[]; weight: number }[] {
  const ways = [...document.querySelectorAll<SVGPathElement>('[data-tree-branch]:not([opacity]) path')]
  return ways.flatMap((way) => {
    const onScreen = way.getScreenCTM?.()
    const length = way.getTotalLength?.() ?? 0
    if (!onScreen || length === 0) return []
    const points = Array.from({ length: Math.ceil(length / WAY_STEP) + 1 }, (_, i) => {
      const { x, y } = way.getPointAtLength(Math.min(length, i * WAY_STEP))
      return { x: onScreen.a * x + onScreen.e, y: onScreen.d * y + onScreen.f }
    })
    return [{ points, weight: WEIGHT.way }]
  })
}

/** The bubble's top left corner, for a `size` bubble pointing at `target` (null: nothing to point at, the bottom left corner). */
export function placeGuide({ target, clear, size, way }: { target: Box | null; clear: readonly Box[]; size: { width: number; height: number }; way: readonly Weighted[] }): { left: number; top: number } {
  const at = target ?? { left: EDGE, top: window.innerHeight - EDGE, width: 0, height: 0 }
  const never = [...(target ? [target] : []), ...clear].map((box) => ({ box: grown(box, ROOM), weight: NEVER }))
  const gap = ROOM + 7
  return placeCard({
    planet: { x: at.left + at.width / 2, y: at.top + at.height / 2 },
    beside: { aside: at.width / 2 + gap, over: at.height / 2 + gap, under: at.height / 2 + gap },
    width: size.width,
    heights: [size.height],
    room: { left: EDGE, right: window.innerWidth - EDGE, top: EDGE, bottom: window.innerHeight - EDGE },
    boxes: [...never, ...way],
    lines: target ? treeWays() : [],
    step: 8,
  })
}
