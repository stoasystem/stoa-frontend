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
 *
 * On a phone there is one place per step instead, a dock (`Dock`): under the
 * page's top rows, over Ask's bar, over a star's sheet or over what it points
 * at. In a constellation the route lays itself out clear of it (`guideBand`,
 * StarMapView); the corner buttons in its way step aside (`steppingAside`); on
 * the tree a small scroll keeps it from cutting a name in half (`settleTree`).
 * On a wide screen a step with nothing to point at stands over Ask's bar.
 */
import { placeCard } from '@/features/starmap/fold/cardPlace'
import type { Box } from '@/features/starmap/fold/edgeHints'
import { CLUSTER_FRAME } from '@/features/starmap/view/semanticZoom'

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

/** Whether an element is drawn: in the page, with a size, under nothing hidden. What has stepped aside for the bubble is: it comes back as that goes on. */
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

/** What is on the page now, by how much the bubble keeps off it. `own`: the guide's own layer; `stars`: a constellation's, drawn on the canvas; `gone`: about to step aside. */
export function inTheWay(own: Element, els: readonly Element[], stars: readonly Box[], gone: readonly Element[] = []): Weighted[] {
  const target = around(boxesOf(els))
  const window_ = { width: window.innerWidth, height: window.innerHeight }
  const seen = (box: Box) => box.left < window_.width && box.top < window_.height && box.left + box.width > 0 && box.top + box.height > 0
  const all: Weighted[] = stars.filter(seen).map((box) => ({ box, weight: WEIGHT.star }))
  for (const control of drawnAll(CONTROLS)) {
    if (own.contains(control) || gone.includes(control) || control.matches('[data-constellation-tree]')) continue
    const box = boxOf(control)
    // A layer over the whole stage is not a control.
    if (!seen(box) || (!control.matches(CARDS) && box.width * box.height > window_.width * window_.height * 0.6)) continue
    all.push({ box: grown(box, ROOM), weight: NEVER })
  }
  // Not one that is left already, and only fades.
  const tree = [...document.querySelectorAll('[data-constellation-tree]')].find((one) => !one.closest('[inert]'))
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
  const ways = [...document.querySelectorAll<SVGPathElement>('[data-tree-branch]:not([opacity]) path')].filter((way) => !way.closest('[inert]'))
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

/** A phone, upright: the bubble has one place per step. */
export const docksHere = (): boolean => window.innerWidth < 768 && window.innerHeight >= CLUSTER_FRAME.aside.belowPx

/** `above`: what it points at; `aboveOrUnder`: the same, or under the top rows where that is up there with them. */
export type Dock = 'header' | 'composer' | 'sheet' | 'above' | 'aboveOrUnder'

const DOCK_GAP = CLUSTER_FRAME.phone.guideGapPx

/** Ask's bar: in Ask once it is open, else the docked one. */
const composer = (): HTMLElement | undefined => drawnAll('[data-ask-surface] [data-ask-composer-area]')[0] ?? drawnAll('[data-ask-docked] [data-composer]')[0]

/** Where a bubble of this size stands in its dock; null where what it docks at is not on the page, or has no room there. */
export function dockPlace(dock: Dock, target: Box | null, size: { width: number; height: number }): { left: number; top: number } | null {
  const centred = (middle: number) => Math.round(Math.max(EDGE, Math.min(window.innerWidth - EDGE - size.width, middle - size.width / 2)))
  const at = (left: number, top: number) => (top >= EDGE && top + size.height <= window.innerHeight - EDGE ? { left, top: Math.round(top) } : null)
  const mid = window.innerWidth / 2
  if (dock === 'above' || dock === 'aboveOrUnder') {
    if (!target) return null
    return dock === 'aboveOrUnder' && target.top < window.innerHeight / 3 ? dockPlace('header', target, size) : at(centred(mid), target.top - DOCK_GAP - size.height)
  }
  if (dock === 'header') {
    const rows = around(boxesOf(drawnAll('[data-starmap-phone-top]')))
    return rows && at(centred(mid), rows.top + rows.height + DOCK_GAP)
  }
  const under = dock === 'sheet' ? drawnAll('[data-star-sheet]')[0] : composer()
  if (!under) return null
  const box = boxOf(under)
  return at(centred(box.left + box.width / 2), box.top - DOCK_GAP - size.height)
}

export const meets = (a: Box, b: Box): boolean => a.left < b.left + b.width && a.left + a.width > b.left && a.top < b.top + b.height && a.top + a.height > b.top

/** Whether a bubble there is over nothing it must keep off: anything weighing `from` or more. */
export function standsClear(bubble: Box, target: Box | null, clear: readonly Box[], way: readonly Weighted[], from: number = NEVER): boolean {
  return ![...(target ? [target] : []), ...clear].some((box) => meets(bubble, box)) && !way.some(({ box, weight }) => weight >= from && meets(bubble, box))
}

/** The map's corner buttons, by corner. */
const CORNERS = ['[data-starmap-help-corner]', '[data-starmap-view-toggle], [data-starmap-zoom], [data-starmap-whole]', '[data-constellation-nav]']

/** The corner buttons that step aside for a docked bubble: a corner with one in its way, unless what it points at is there. */
export function steppingAside(bubble: Box, els: readonly Element[]): HTMLElement[] {
  return CORNERS.flatMap((corner) => {
    const controls = [...document.querySelectorAll<HTMLElement>(corner)]
    if (controls.some((control) => els.some((el) => control.contains(el)))) return []
    return controls.some((control) => meets(grown(bubble, DOCK_GAP), boxOf(control))) ? controls : []
  })
}

/** The tree fades out over this much at its foot and top, CSS px. */
const TREE_FADE = 8

/** How far the tree may be scrolled for the bubble (`further`: where a name would still be cut), and how far a bubble that is not on Ask's bar may move from its dock, CSS px. */
const SETTLE = { scroll: 96, further: 256, nudge: 32, shift: 28, step: 2, cut: 1000, cutPlanet: 100, parted: 40, covered: 0.3, hidden: 5000, moved: 3 } as const

/**
 * What keeps a docked bubble from cutting a planet's name in half -- and then
 * its planet, and from parting the two: a
 * scroll of the tree (`by`) and a move of the bubble away from its dock
 * (`shift`), the least of both. `reveal`: what is pointed at is brought to the
 * middle of what the bubble leaves. `stays`: the bubble is up already, moved by that much from its dock.
 */
export function settleTree(bubble: Box, dock: Dock, els: readonly HTMLElement[], reveal: boolean, stays?: number): { scroller: HTMLElement | null; by: number; shift: number } {
  const scroller = drawnAll('[data-tree-scroll]')[0]
  if (!scroller) return { scroller: null, by: 0, shift: stays ?? 0 }
  const view = boxOf(scroller)
  // Over an open card, its planet is what is kept whole in sight, in the little room there is.
  const card = drawnAll('[data-tree-card]')[0]
  // The tree's foot fades: what is pointed at stands over that.
  const floor = Math.min(composer()?.getBoundingClientRect().top ?? Infinity, view.top + view.height) - (card ? 0 : TREE_FADE)
  const mine = card ? drawnAll(`[data-tree-node="${CSS.escape(card.dataset.treeCard ?? '')}"]`) : els.filter((el) => scroller.contains(el))
  const pointed = around(boxesOf(mine.flatMap((el) => [el, ...drawnAll(`[data-tree-name="${CSS.escape(el.dataset.treeNode ?? '')}"]`)])))
  const planets = [...scroller.querySelectorAll<HTMLElement>('[data-tree-node]')].map((node) => ({
    boxes: boxesOf([node, ...drawnAll(`[data-tree-name="${CSS.escape(node.dataset.treeNode ?? '')}"]`)]),
    // What an open card's planet is tied to, which the step talks about: not under the bubble either, though better there than cut in half.
    tied: card !== undefined && !node.closest('[data-tree-faded]'),
  }))
  const others = planets.flatMap(({ boxes, tied }) => [...boxes.map((box, i) => ({ box, tied, weight: i === 0 ? SETTLE.cutPlanet : SETTLE.cut })), ...(boxes.length > 1 && !card ? [{ box: around(boxes)!, tied, weight: SETTLE.parted }] : [])]).filter(({ box }) => box.width > 0)
  const [least, most] = [-scroller.scrollTop, scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop]
  const wish = reveal && pointed ? pointed.top + pointed.height / 2 - (dock === 'header' ? (bubble.top + bubble.height + floor) / 2 : (view.top + bubble.top) / 2) : 0
  const from = Math.max(least, Math.min(most, wish))
  const away = dock === 'header' ? 1 : -1
  let best = { scroller, by: from, shift: stays ?? 0 }
  let cost = Infinity
  const [first, furthest] = stays === undefined ? [0, dock === 'composer' ? 0 : SETTLE.shift] : [Math.abs(stays), Math.abs(stays)]
  // The tree has scrolled itself for what an open card is about: no more than a nudge.
  for (const reach of card ? [SETTLE.nudge] : [SETTLE.scroll, SETTLE.further]) {
    if (cost < SETTLE.cut) break
    for (let shift = first; shift <= furthest; shift += SETTLE.step) {
      const stood = { ...bubble, top: bubble.top + away * shift }
      for (let d = -reach; d <= reach; d += SETTLE.step) {
        const by = from + d
        if (by < least || by > most) continue
        let now = Math.abs(d) + shift * SETTLE.moved
        if (now >= cost) continue
        const moved = (box: Box): Box => ({ ...box, top: box.top - by })
        if (pointed && (meets(grown(stood, card ? 0 : DOCK_GAP), moved(pointed)) || pointed.top - by < view.top || pointed.top + pointed.height - by > floor)) now += SETTLE.hidden
        for (const { box: other, tied, weight } of others) {
          const box = moved(other)
          // What the tree's own edges leave of it.
          const [top, bottom] = [Math.max(box.top, view.top), Math.min(box.top + box.height, view.top + view.height)]
          if (bottom <= top || !meets(grown(stood, 2), { ...box, top, height: bottom - top })) continue
          if (top < stood.top - 1 || bottom > stood.top + stood.height + 1 || box.left < stood.left || box.left + box.width > stood.left + stood.width) now += weight
          else if (tied) now += weight * SETTLE.covered
        }
        if (now < cost) [best, cost] = [{ scroller, by, shift: away * shift }, now]
      }
    }
  }
  return best
}

/** The furthest a bubble may be from what it points at and still be read as its, CSS px. */
const BESIDE = 160

/** Whether the place it had (its lower edge kept) is still a good one for what it points at now. */
export function stillGood(bubble: Box, target: Box, clear: readonly Box[], way: readonly Weighted[]): boolean {
  if (bubble.top < EDGE || bubble.top + bubble.height > window.innerHeight - EDGE || gapTo(target, bubble) > BESIDE || !standsClear(bubble, target, clear, way, WEIGHT.star)) return false
  return !treeWays().some(({ points }) => points.some((p) => p.x > bubble.left && p.x < bubble.left + bubble.width && p.y > bubble.top && p.y < bubble.top + bubble.height))
}

/** Whether something laid over the page since -- a card, a sheet, Ask's bar -- is where the bubble stands. */
export const comeOver = (bubble: Box, own: Element): boolean => boxesOf([...drawnAll(CARDS), ...[composer() ?? []].flat()].filter((el) => !own.contains(el))).some((box) => meets(bubble, box))

/** The cards open now: a place is only good for as long as they stay as they are. */
export const cardsNow = (): Box[] => boxesOf(drawnAll(CARDS))

/** The bubble's top left corner, for a `size` bubble pointing at `target` (null: nothing to point at, nor a bar to stand over: the bottom left corner). */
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
