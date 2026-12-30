/*
 * Where the card of a picked constellation stands (stoa-frontend#875).
 *
 *   - Wide: beside its planet, in what is seen. Never over the planet, what it is
 *     tied to or their names, nor their lines, wherever there is a place that is not;
 *     then off the names of the others, and as near as that allows. Only one too tall for
 *     any such place is made lower, and scrolls inside (2026-12-30: near it counts for less than whole).
 *   - Phone: along the tree's foot, with the tree in the room over it. It gives up rows
 *     of its lists, which scroll, only where that brings more of what it is tied to in sight.
 *
 * Pure, in the tree's own coordinates.
 */
import type { Box } from '@/features/starmap/fold/edgeHints'
import type { Point } from '@/features/starmap/fold/orbitLayout'

export const CARD_COST = {
  /** Over the picked planet or its name; over one it is tied to. */
  picked: 20000,
  tied: 4000,
  /** Over one further back on the way, or its name. */
  onWay: 1000,
  /** Over a line in or out, every sampled point; over one to a hint; over one further back. */
  line: 800,
  hintLine: 30,
  back: 12,
  /** Over the planet or name of one off the route; over a hint. */
  other: 50,
  hint: 15,
  /** Every px from the planet, and more once it no longer reads as the planet's. */
  away: 1 / 6,
  near: 110,
  far: 0.7,
  /** Every px given up of its height. */
  cut: 3,
} as const
/** Kept between the card and a box, and between it and a line. */
const GAP = 6
const LINE_GAP = 4
const STEP = 24
/** What costs this much is not to be covered as long as the card has any other place, even at its full height. */
const NEVER = CARD_COST.line

type Room = { left: number; right: number; top: number; bottom: number }
/** Whether a card there lies on a box, or on a point of a line. */
const onBox = (left: number, top: number, right: number, bottom: number, box: Box) =>
  left < box.left + box.width + GAP && right > box.left - GAP && top < box.top + box.height + GAP && bottom > box.top - GAP
const onPoint = (left: number, top: number, right: number, bottom: number, p: Point) => p.x > left - LINE_GAP && p.x < right + LINE_GAP && p.y > top - LINE_GAP && p.y < bottom + LINE_GAP

export type CardRoom = { width: number; height: number; room: Room }

/** Whether a card this tall has a place in the room that is off all of these. */
export function hasClearPlace({ width, height, room }: CardRoom, boxes: readonly Box[], lines: readonly (readonly Point[])[]): boolean {
  const points = lines.flat()
  for (let top = room.top; top <= Math.max(room.top, room.bottom - height); top += STEP) {
    for (let left = room.left; left <= Math.max(room.left, room.right - width); left += STEP) {
      if (isClear({ left, top, width, height }, boxes, points)) return true
    }
  }
  return false
}

/** Whether a card there is off all of these. */
export function isClear({ left, top, width, height }: Box, boxes: readonly Box[], points: readonly Point[]): boolean {
  const [right, bottom] = [left + width, top + height]
  return !boxes.some((box) => onBox(left, top, right, bottom, box)) && !points.some((p) => onPoint(left, top, right, bottom, p))
}

export type CardPlace = { left: number; top: number; height: number }

export function placeCard({ planet, beside, width, heights, room, boxes, lines, step = STEP }: {
  planet: Point
  /** How far from the planet's middle its card may start: to the side, over it, under it with its name. */
  beside: { aside: number; over: number; under: number }
  width: number
  /** The heights it may have, tallest first. */
  heights: readonly number[]
  /** What is seen of the tree, less the map's own buttons. */
  room: Room
  boxes: readonly { box: Box; weight: number }[]
  lines: readonly { points: readonly Point[]; weight: number }[]
  /** How closely the places in between are tried, px. */
  step?: number
}): CardPlace {
  const [first, last] = [room.left, Math.max(room.left, room.right - width)]
  const lefts = new Set([planet.x - width / 2, planet.x + beside.aside, planet.x - beside.aside - width].map((left) => Math.round(Math.max(first, Math.min(last, left)))))
  for (let left = first; left < last; left += step) lefts.add(Math.round(left))
  lefts.add(Math.round(last))
  const never = { boxes: boxes.filter(({ weight }) => weight >= NEVER).map(({ box }) => box), points: lines.filter(({ weight }) => weight >= NEVER).flatMap(({ points }) => points) }
  let best: CardPlace = { left: first, top: room.top, height: heights[0] }
  let least = Infinity
  for (const height of heights) {
    const lowest = Math.max(room.top, room.bottom - height)
    const tops = new Set([planet.y - beside.over - height, planet.y + beside.under, planet.y - height / 2].map((top) => Math.round(Math.max(room.top, Math.min(lowest, top)))))
    for (let top = room.top; top < lowest; top += step) tops.add(Math.round(top))
    tops.add(Math.round(lowest))
    for (const top of tops) {
      for (const left of lefts) {
        const away = Math.hypot(Math.max(left - planet.x, 0, planet.x - left - width), Math.max(top - planet.y, 0, planet.y - top - height))
        let cost = (heights[0] - height) * CARD_COST.cut + away * CARD_COST.away + Math.max(0, away - CARD_COST.near) * CARD_COST.far
        if (cost >= least) continue
        const [right, bottom] = [left + width, top + height]
        for (const { box, weight } of boxes) {
          if (onBox(left, top, right, bottom, box)) cost += weight
        }
        if (cost >= least) continue
        for (const { points, weight } of lines) {
          for (const p of points) if (onPoint(left, top, right, bottom, p)) cost += weight
          if (cost >= least) break
        }
        if (cost < least) [best, least] = [{ left, top, height }, cost]
      }
    }
    if (isClear({ ...best, width }, never.boxes, never.points)) return best
  }
  return best
}

/** Kept over what is in sight once the tree is scrolled: its top edge fades. */
const TOP_FADE = 8

export type Tied = { box: Box; worth: number }

/** What is whole in sight in a view this tall, scrolled this far, by its worth. */
export function inSight(tied: readonly Tied[], at: number, view: number): number {
  return tied.reduce((sum, { box, worth }) => (box.top >= at + (at > 0 ? TOP_FADE : 0) && box.top + box.height <= at + view ? sum + worth : sum), 0)
}

/** How far a tree `tall` can be scrolled in a view, as many places as are worth trying. */
export function scrollStops(tall: number, view: number): number[] {
  const last = Math.max(0, tall - view)
  return Array.from({ length: Math.ceil(last / 6) + 1 }, (_, i) => Math.min(last, i * 6))
}

/** Of the heights a phone's card may have, tallest first, the first that leaves the most in sight over it. */
export function cardHeight(heights: readonly number[], tied: readonly Tied[], tall: number, viewOver: (height: number) => number): number {
  let [best, most] = [heights[0], -1]
  for (const height of heights) {
    const view = viewOver(height)
    const seen = Math.max(...scrollStops(tall, view).map((at) => inSight(tied, at, view)))
    if (seen > most) [best, most] = [height, seen]
  }
  return best
}
