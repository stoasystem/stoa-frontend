/*
 * Where names go on the star map (#72; review of #71): each name sits by its
 * own nebula or star, never pushed away from it, and never on top of another
 * name, a nebula's core, a line between nebulae, or another star's glyph.
 * A name with nowhere free to go is left out -- the parallel DOM still has it.
 * Two kinds of name insist (#144): a key star's may sit over other stars and
 * lines, on an opaque backing (#755) (`placeInsisting`), and a name at the
 * screen's edge slides along it (`edgeSpots`) to keep clear of the key stars.
 * No name sits on a galaxy name's letters while it has a free spot off them
 * (`Obstacles.covers`); a star's name that must sit there anyway gets the
 * same backing, and a nebula's name never does: the galaxy name makes way
 * (#764, canvas2d.ts).
 */
import { REVEAL } from '@/features/starmap/view/semanticZoom'

export type Box = { x0: number; y0: number; x1: number; y1: number }
export type Circle = { x: number; y: number; r: number }
/** arrow：减弱动效时学习路线正中的小箭头，不是线。 */
export type Segment = { x0: number; y0: number; x1: number; y1: number; arrow?: boolean }

export function boxesOverlap(a: Box, b: Box): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0
}

export function boxHitsCircle(box: Box, c: Circle): boolean {
  const nx = Math.max(box.x0, Math.min(c.x, box.x1))
  const ny = Math.max(box.y0, Math.min(c.y, box.y1))
  return (nx - c.x) ** 2 + (ny - c.y) ** 2 < c.r * c.r
}

/** Whether a segment crosses (or lies inside) a box: Liang-Barsky clipping. */
export function boxHitsSegment(box: Box, s: Segment): boolean {
  const dx = s.x1 - s.x0
  const dy = s.y1 - s.y0
  let t0 = 0
  let t1 = 1
  const clip = (p: number, q: number) => {
    if (p === 0) return q >= 0
    const t = q / p
    if (p < 0) {
      if (t > t1) return false
      if (t > t0) t0 = t
    } else {
      if (t < t0) return false
      if (t < t1) t1 = t
    }
    return true
  }
  return (
    clip(-dx, s.x0 - box.x0) && clip(dx, box.x1 - s.x0) && clip(-dy, s.y0 - box.y0) && clip(dy, box.y1 - s.y0) && t0 <= t1
  )
}

export type Obstacles = {
  boxes: Box[]
  circles: readonly Circle[]
  segments: readonly Segment[]
  /** Text no name may cover, unlike `boxes` not added to: the galaxy names' letters. */
  covers?: readonly Box[]
}

/** Whether `box` lies on any of `covers` (a galaxy name's letters). */
export function coversAny(box: Box, covers: readonly Box[]): boolean {
  return covers.some((cover) => boxesOverlap(box, cover))
}

/**
 * The first free box among `candidates` (in order of preference): none may
 * overlap a placed name or a line; the least in the way of cores wins.
 * A candidate outside `area` does not count, so a name near a control band
 * moves to the side of its nebula that is clear of it. `null`: leave the
 * name out.
 */
export function placeLabel(
  candidates: readonly Box[],
  obstacles: Obstacles,
  /** Where a name may go: the viewport less the bands the page keeps for its controls. */
  area: Box,
  /** Extra cost for a candidate, e.g. for sitting nearer another nebula than its own. */
  extraCost: (box: Box) => number = () => 0,
): Box | null {
  let best: Box | null = null
  let bestCost = Number.POSITIVE_INFINITY
  candidates.forEach((box, order) => {
    if (box.x0 < area.x0 || box.y0 < area.y0 || box.x1 > area.x1 || box.y1 > area.y1) return
    if (obstacles.boxes.some((placed) => boxesOverlap(box, placed))) return
    if (obstacles.covers && coversAny(box, obstacles.covers)) return
    if (obstacles.segments.some((segment) => boxHitsSegment(box, segment))) return
    let cost = order * 0.5
    for (const circle of obstacles.circles) if (boxHitsCircle(box, circle)) cost += 10
    cost += extraCost(box)
    if (!Number.isFinite(cost)) return
    if (cost < bestCost) {
      best = box
      bestCost = cost
    }
  })
  return best
}

/** Candidate boxes around a disc for a label of `width` x `height`: below, above, right, left. */
export function aroundDisc(x: number, y: number, r: number, width: number, height: number, gap: number): Box[] {
  const half = width / 2
  return [
    { x0: x - half, y0: y + r + gap, x1: x + half, y1: y + r + gap + height },
    { x0: x - half, y0: y - r - gap - height, x1: x + half, y1: y - r - gap },
    { x0: x + r + gap, y0: y - height / 2, x1: x + r + gap + width, y1: y + height / 2 },
    { x0: x - r - gap - width, y0: y - height / 2, x1: x - r - gap, y1: y + height / 2 },
  ]
}

/**
 * `aroundDisc`'s four spots, then the four corners (below right, below left,
 * above right, above left): for a name that should find a place if any is
 * free (#138 B2: a key star's lines leave it every way, often through all
 * four sides).
 */
export function aroundDiscWide(x: number, y: number, r: number, width: number, height: number, gap: number): Box[] {
  const d = (r + gap) * Math.SQRT1_2
  return [
    ...aroundDisc(x, y, r, width, height, gap),
    { x0: x + d, y0: y + d, x1: x + d + width, y1: y + d + height },
    { x0: x - d - width, y0: y + d, x1: x - d, y1: y + d + height },
    { x0: x + d, y0: y - d - height, x1: x + d + width, y1: y - d },
    { x0: x - d - width, y0: y - d - height, x1: x - d, y1: y - d },
  ]
}

/**
 * Spots for a name of half-width `half` (24 px tall) at the screen's edge
 * around `(x, y)` (#144 B4): there first, then slid further and further
 * either way -- along the edge (`horizontal`: at the top or the bottom) or
 * up and down it (at a side) -- every one inside `area`.
 */
export function edgeSpots(x: number, y: number, half: number, area: Box, horizontal: boolean): Box[] {
  const { slideSteps, slideX, slideY } = REVEAL.edgeLabel
  const clampX = (v: number) => Math.max(area.x0 + half + 12, Math.min(area.x1 - half - 12, v))
  const clampY = (v: number) => Math.max(area.y0 + 14, Math.min(area.y1 - 14, v))
  const spots: Box[] = []
  const seen = new Set<string>()
  for (let k = 0; k <= slideSteps * 2; k += 1) {
    const shift = k === 0 ? 0 : k % 2 === 1 ? (k + 1) / 2 : -k / 2
    const sx = clampX(x + (horizontal ? shift * slideX : 0))
    const sy = clampY(y + (horizontal ? 0 : shift * slideY))
    const key = `${Math.round(sx)}:${Math.round(sy)}`
    if (seen.has(key)) continue
    seen.add(key)
    spots.push({ x0: sx - half, y0: sy - 12, x1: sx + half, y1: sy + 12 })
  }
  return spots
}

/**
 * A key star's name when no free place is left (#144 B5): it may sit over
 * other stars (`circles`) and cross lines, on an opaque backing (#755), but never
 * over a placed name, over a key star (`keyCircles`) while another spot is
 * clear of them, or outside `area`. Over a star weighs less than across a
 * line, a line less than a galaxy name's letters (`covers`); the nearer spots
 * win. Null only if every spot is under a placed name.
 */
export function placeInsisting(
  candidates: readonly Box[],
  boxes: readonly Box[],
  circles: readonly Circle[],
  keyCircles: readonly Circle[],
  segments: readonly Segment[],
  area: Box,
  /** Extra cost for a spot, as `placeLabel`'s. */
  extraCost: (box: Box) => number = () => 0,
  /** Galaxy names' letters: `galaxyNameCost` each a spot lies on. */
  covers: readonly Box[] = [],
): Box | null {
  const { keyStarCost, starCost, lineCost, galaxyNameCost } = REVEAL.keyName
  return placeLabel(candidates, { boxes: [...boxes], circles: [], segments: [] }, area, (box) => {
    let cost = extraCost(box)
    for (const c of keyCircles) if (boxHitsCircle(box, c)) cost += keyStarCost
    for (const c of circles) if (boxHitsCircle(box, c)) cost += starCost
    for (const s of segments) if (boxHitsSegment(box, s)) cost += lineCost
    for (const g of covers) if (boxesOverlap(box, g)) cost += galaxyNameCost
    return cost
  })
}

/**
 * How many of `others` lie nearer the middle of `box` than `own` does: a
 * name there could be read as theirs (#144 B5). 0: it reads as its own.
 */
export function nearerStars(box: Box, own: { x: number; y: number }, others: readonly Circle[]): number {
  const cx = (box.x0 + box.x1) / 2
  const cy = (box.y0 + box.y1) / 2
  const d = Math.hypot(cx - own.x, cy - own.y)
  let count = 0
  for (const c of others) if (Math.hypot(cx - c.x, cy - c.y) < d) count += 1
  return count
}

/** `text` cut with an ellipsis until it fits `max` px; `cut`: it lost its end already, so it ends in one whatever its width. */
export function cutToWidth(text: string, measure: (text: string) => number, max: number, cut = false): string {
  if (!cut && measure(text) <= max) return text
  let out = text
  while (out.length > 1 && measure(`${out}…`) > max) out = out.slice(0, -1)
  return `${out.trimEnd()}…`
}

/**
 * The backing under a name that has to sit over a line or a star (#755): the
 * name's box (its text with 3 px either side and 2 px above and below) grown
 * so the text has `pad` px of backing all round.
 */
export function backingBox(box: Box, pad: number): Box {
  const dx = Math.max(0, pad - 3)
  const dy = Math.max(0, pad - 2)
  return { x0: box.x0 - dx, y0: box.y0 - dy, x1: box.x1 + dx, y1: box.y1 + dy }
}

/** How far a box is from a point: 0 inside it, else to its nearest edge. */
function boxDistance(box: Box, x: number, y: number): number {
  return Math.hypot(Math.max(box.x0, Math.min(x, box.x1)) - x, Math.max(box.y0, Math.min(y, box.y1)) - y)
}

/**
 * Whether a name at `box` could be read as another star's (#755): its middle
 * is nearer another star than its own (`nearerStars`), or another star's
 * centre is about as near the box's nearest edge as its own star's centre --
 * within `ratio` times. Measured to the edge, not the middle: a name in two
 * wide lines is read by the star its edge touches.
 */
export function ownerUnclear(box: Box, own: { x: number; y: number }, others: readonly Circle[], ratio: number): boolean {
  if (nearerStars(box, own, others) > 0) return true
  const d = boxDistance(box, own.x, own.y)
  return others.some((c) => boxDistance(box, c.x, c.y) < d * ratio)
}

/**
 * A thin leader from a star to its name (#755), where the name alone might
 * not say whose it is: it sits on the far ring (`far`), its middle is
 * nearer another star than its own (`nearerStars`), or another star is
 * about as near the box as its own -- within `ratio` times its own star's
 * distance. It runs from `gap` px past the star's rim to the nearest point
 * of the name's box; null when no leader is wanted, or the two nearly touch
 * (under `minLength` px apart).
 */
export function leaderLine(box: Box, own: Circle, others: readonly Circle[], far: boolean, gap: number, minLength: number, ratio = 1): Segment | null {
  if (!far && !ownerUnclear(box, own, others, ratio)) return null
  const tx = Math.max(box.x0, Math.min(own.x, box.x1))
  const ty = Math.max(box.y0, Math.min(own.y, box.y1))
  const d = Math.hypot(tx - own.x, ty - own.y)
  const start = own.r + gap
  if (d - start < minLength) return null
  const ux = (tx - own.x) / d
  const uy = (ty - own.y) / d
  return { x0: own.x + ux * start, y0: own.y + uy * start, x1: tx, y1: ty }
}

/** Every part of a label must lie nearer its own centre than another nebula's. */
export function belongsTo(box: Box, own: Circle, others: readonly Circle[]): boolean {
  return [[box.x0, box.y0], [box.x1, box.y0], [box.x0, box.y1], [box.x1, box.y1]].every(([x, y]) =>
    others.every((other) => Math.hypot(x - own.x, y - own.y) < Math.hypot(x - other.x, y - other.y)))
}

/** One place a name could take: `cost` says how good it is beside its own star, before the other names are looked at. */
export type Spot = { box: Box; cost: number }

/**
 * A constellation's names placed together, not one after another: the choice of one spot each
 * that costs least in all, no two touching. One at a time, an early name takes the only spot a
 * later one had. A name with no spot left is null. Gives the best found within `budget` steps.
 */
export function placeTogether<T extends Spot>(names: readonly (readonly T[])[], budget = 50000): (T | null)[] {
  const skip = 1e4
  const spots = names.map((own) => [...own].sort((a, b) => a.cost - b.cost))
  // Fewest choices first: a dead end shows early.
  const order = spots.map((_, i) => i).sort((a, b) => spots[a].length - spots[b].length || a - b)
  const least = new Float64Array(order.length + 1)
  for (let k = order.length - 1; k >= 0; k -= 1) least[k] = least[k + 1] + (spots[order[k]][0]?.cost ?? skip)
  const now: (T | null)[] = names.map(() => null)
  let best = [...now]
  let bestCost = Number.POSITIVE_INFINITY
  let steps = 0
  const go = (k: number, cost: number) => {
    if (cost + least[k] >= bestCost || steps > budget) return
    if (k === order.length) {
      best = [...now]
      bestCost = cost
      return
    }
    const i = order[k]
    for (const spot of spots[i]) {
      steps += 1
      if (order.slice(0, k).some((j) => now[j] !== null && boxesOverlap(now[j]!.box, spot.box))) continue
      now[i] = spot
      go(k + 1, cost + spot.cost)
    }
    now[i] = null
    go(k + 1, cost + skip)
  }
  go(0, 0)
  return best
}

/** At the constellation layer (level 2) no more than this many stars of a constellation are named at once. */
export const REGION_NAMED = 2

/**
 * 卡 139 补：星座近景（第 2 级）只给关键星写名字，每座至多 `REGION_NAMED` 颗：先是下一步那颗
 * （呼吸的那颗，`regionNext`，即 regions.ts 的 restingNext），再是在学的，按星序。其余的悬停、聚焦、
 * 点按或放大到第 3 级才写。
 */
export function regionKeyStars(
  scene: { count: number; state: ArrayLike<number>; nebula: ArrayLike<number>; regionNext?: ArrayLike<number>; starNumber?: ArrayLike<number> },
  inProgress: number,
): Uint8Array {
  const key = new Uint8Array(scene.count)
  const named = new Map<number, number>()
  const mark = (i: number) => {
    const n = scene.nebula[i]
    const had = named.get(n) ?? 0
    if (key[i] === 1 || had >= REGION_NAMED) return
    key[i] = 1
    named.set(n, had + 1)
  }
  const next = scene.regionNext ?? []
  for (let n = 0; n < next.length; n += 1) if (next[n] >= 0 && next[n] < scene.count) mark(next[n])
  const learning: number[] = []
  for (let i = 0; i < scene.count; i += 1) if (scene.state[i] === inProgress) learning.push(i)
  const number = scene.starNumber
  if (number) learning.sort((a, b) => (number[a] || Infinity) - (number[b] || Infinity) || a - b)
  for (const i of learning) mark(i)
  return key
}

/** What `keyStars` reads of a scene: its stars' states, its prerequisites and its recommended stars. */
export type KeyStarScene = {
  count: number
  state: ArrayLike<number>
  starLinks: readonly { from: number; to: number }[]
  recommended: number
  recommendations?: readonly number[]
}

/**
 * The stars named first, at the nebula band (#138 B2), 1 each: every
 * recommended star, every star in progress (`inProgress`, the state's
 * number), and every star the gold path (tier 1, a line into a recommended
 * star) runs through. The rest are named on hover, or zoomed further in.
 */
export function keyStars(scene: KeyStarScene, inProgress: number): Uint8Array {
  const key = new Uint8Array(scene.count)
  const beacons = scene.recommendations ?? (scene.recommended >= 0 ? [scene.recommended] : [])
  const recommended = new Set<number>()
  for (const i of beacons) {
    if (i < 0 || i >= scene.count) continue
    recommended.add(i)
    key[i] = 1
  }
  for (let i = 0; i < scene.count; i += 1) if (scene.state[i] === inProgress) key[i] = 1
  for (const { from, to } of scene.starLinks) {
    if (!recommended.has(to) || from < 0 || from >= scene.count) continue
    key[from] = 1
  }
  return key
}

/**
 * 卡 138 B：只在词与词之间折行，不拆单词；最多 maxLines 行。fits 为 false 表示有词比 max 宽、
 * 或行数超了：那个词截断加省略号，超出的最后一行截断加省略号。
 */
export function wrapWords(text: string, measure: (line: string) => number, max: number, maxLines = Infinity): { lines: string[]; fits: boolean } {
  const words = text.trim().replace(/\s+/g, ' ').split(' ')
  let fits = true
  const lines: string[] = []
  for (const word of words) {
    const last = lines.length - 1
    if (last >= 0 && measure(`${lines[last]} ${word}`) <= max) lines[last] = `${lines[last]} ${word}`
    else lines.push(word)
  }
  const out = lines.map((line) => {
    if (measure(line) <= max) return line
    fits = false
    return cutToWidth(line, measure, max)
  })
  if (out.length <= maxLines) return { lines: out, fits }
  const kept = out.slice(0, maxLines - 1)
  const tail = cutToWidth(lines.slice(maxLines - 1).join(' '), measure, max, true)
  return { lines: [...kept, tail], fits: false }
}

/**
 * 卡 138 B：名字按 sizes 依次试字号（大到小），取第一个整词放得下的；都放不下时用最小号并截断。
 * measureAt(px) 返回该字号下的量宽函数。
 */
export function wrapWholeWords(
  text: string,
  measureAt: (px: number) => (line: string) => number,
  sizes: readonly number[],
  max: number,
  maxLines = Infinity,
): { lines: string[]; px: number } {
  let result = { lines: [text], px: sizes[0] }
  for (const px of sizes) {
    const wrapped = wrapWords(text, measureAt(px), max, maxLines)
    result = { lines: wrapped.lines, px }
    if (wrapped.fits) break
  }
  return result
}
