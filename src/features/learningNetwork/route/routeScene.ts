/*
 * Where a selected zone's route lands on screen (#830): its lines, every
 * name, the edge labels of endpoints off screen, and where the zone's card
 * goes so it covers none of it. Pure: the view draws exactly this, and the
 * sweep in the tests checks exactly this, for every selectable zone.
 *
 * Names: the route's names (selected, up path, endpoints) never give way;
 * a clash is resolved by moving a name to another spot round its star. The
 * other names within the budget (ADR 0008 decision 9) are shown only where
 * they clash with nothing, and only as many as the budget has left.
 *
 * The card: tried at a few docks (sides and corners on a wide screen, top or
 * bottom on a phone); the first that covers no on-screen line, star, name or
 * edge label wins, the one it had before first. When none is free,
 * `cameraForSelection` moves the camera so the route fits beside a dock.
 */
import { COLUMN_WIDTH, ROW_HEIGHT, type NetworkLayout, type Point } from '@/features/learningNetwork/layout/layoutNetwork'
import { hubRadius } from '@/features/learningNetwork/view/HubGlyph'
import { placeOf, type RouteLine, type SelectionRoute } from '@/features/learningNetwork/route/selectionRoute'
import { clampScale, fitCamera, project, type Camera, type Insets, type Viewport } from '@/features/learningNetwork/view/camera'
import { fitName } from '@/features/learningNetwork/view/names'

export type Rect = { x: number; y: number; width: number; height: number }

/** Below this width the phone's budget and card apply (as the view's `PHONE_WIDTH`). */
export const PHONE_WIDTH = 640
/** A star glyph's smallest box, in screen pixels. */
export const GLYPH_BOX = 22

/** A hub's box on screen at a camera scale (`view/HubGlyph.tsx`), never under `GLYPH_BOX`. */
export function glyphBoxAt(scale: number): number {
  return Math.max(GLYPH_BOX, 2 * hubRadius(ROW_HEIGHT * scale))
}
/** Height of one name's box; its width comes from the text. */
export const NAME_HEIGHT = 15
/** Rough width of one character of a 12px name (as `names.ts`). */
export const NAME_CHAR_WIDTH = 6.4
/** A route name is never cut shorter than this. */
export const ROUTE_NAME_CHARS = 30
export const EDGE_LABEL_HEIGHT = 28
/** The zone card (#830), with its "enter" button (#831). */
export const CARD_SIZE = { wide: { width: 300, height: 192 }, phone: { height: 176 } } as const
/** A horizon chapter's card (#831) takes the zone card's place, taller: it says more (less tall on a phone's wider card). */
export const HORIZON_CARD_HEIGHT = { wide: 340, phone: 284 } as const
/** Screen pixels kept between the card and the frame's edge. */
export const CARD_MARGIN = 12

/**
 * The star map's shell over the network (its top line: where you are, the
 * planets and the status strip), and the bottom strip: the planet horizon
 * with the Ask composer on it. Screen pixels.
 */
export const SHELL_TOP = { wide: 120, phone: 132, phoneSelected: 60 } as const
export const SHELL_BOTTOM = 88

/**
 * The shell's top line while a zone is selected: on a phone only its first
 * row stays (the way back and the tools), as the map's phone top line keeps
 * the planets for its whole view alone (card 139).
 */
function shellTop(viewport: Viewport): number {
  return Math.min(viewport.height / 3, viewport.width < PHONE_WIDTH ? SHELL_TOP.phoneSelected : SHELL_TOP.wide)
}

/** Screen space the network shares with things over it: the shell's top line, the horizon and the Ask composer. */
export function reservedRects(viewport: Viewport): Rect[] {
  return [
    { x: 0, y: 0, width: viewport.width, height: shellTop(viewport) },
    { x: 0, y: viewport.height - SHELL_BOTTOM, width: viewport.width, height: SHELL_BOTTOM },
  ]
}

/** The part of the frame a route can be read in: all of it but the shell's top line and the bottom strip. */
export function usableRect(viewport: Viewport): Rect {
  const top = shellTop(viewport)
  return { x: 0, y: top, width: viewport.width, height: Math.max(0, viewport.height - top - SHELL_BOTTOM) }
}

export type Segment = { a: Point; b: Point }
export type PlacedName = { id: string; text: string; full: string; rect: Rect; route: boolean }
export type EdgeLabel = { id: string; text: string; full: string; rect: Rect; angle: number }
export type Dock = 'left' | 'right' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'top' | 'bottom'
export type CardPlace = { dock: Dock; rect: Rect; clear: boolean }

export type RouteScene = {
  segments: Segment[]
  /** Screen points of every route node, by id. */
  points: Map<string, Point>
  names: PlacedName[]
  edgeLabels: EdgeLabel[]
  card: CardPlace
}

export type SceneInput = {
  layout: NetworkLayout
  route: SelectionRoute
  camera: Camera
  viewport: Viewport
  /** A node's or root fold's name. */
  nameOf: (id: string) => string
  /** The names within the budget, most important first. */
  budget: readonly string[]
  /** Nodes drawn with a glyph (names must not sit on them where it can be helped). */
  glyphIds: readonly string[]
  previousDock?: Dock | null
  /** The card's height when it is not the zone card's (a horizon chapter's). */
  cardHeight?: number
}

export function overlaps(a: Rect, b: Rect, margin = 0): boolean {
  return (
    a.x < b.x + b.width + margin &&
    b.x < a.x + a.width + margin &&
    a.y < b.y + b.height + margin &&
    b.y < a.y + a.height + margin
  )
}

function inside(inner: Rect, outer: Rect): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height
}

export function pointIn(point: Point, rect: Rect, margin = 0): boolean {
  return point.x >= rect.x - margin && point.x <= rect.x + rect.width + margin && point.y >= rect.y - margin && point.y <= rect.y + rect.height + margin
}

/** Does the segment cross the rectangle? (Liang-Barsky clipping.) */
export function segmentHits(segment: Segment, rect: Rect): boolean {
  const { a, b } = segment
  const dx = b.x - a.x
  const dy = b.y - a.y
  let t0 = 0
  let t1 = 1
  const edges: [number, number][] = [
    [-dx, a.x - rect.x],
    [dx, rect.x + rect.width - a.x],
    [-dy, a.y - rect.y],
    [dy, rect.y + rect.height - a.y],
  ]
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false
      continue
    }
    const t = q / p
    if (p < 0) {
      if (t > t1) return false
      if (t > t0) t0 = t
    } else {
      if (t < t0) return false
      if (t < t1) t1 = t
    }
  }
  return true
}

function glyphRect(point: Point, size = GLYPH_BOX): Rect {
  return { x: point.x - size / 2, y: point.y - size / 2, width: size, height: size }
}

function textWidth(text: string): number {
  return text.length * NAME_CHAR_WIDTH + 6
}

/** The route's lines in world coordinates: lit skeleton, lit trunks, extra up lines, down lines. */
export function routeWorldPaths(layout: NetworkLayout, route: SelectionRoute): Point[][] {
  const paths: Point[][] = []
  const straight = (line: RouteLine) => {
    const a = placeOf(layout, line.from)
    const b = placeOf(layout, line.to)
    if (a && b) paths.push([a, b])
  }
  route.upSkeleton.forEach(straight)
  for (const lit of route.upTrunks) {
    const trunk = layout.trunks.find((candidate) => candidate.foldId === lit.foldId && candidate.targetSubjectId === lit.targetSubjectId)
    if (!trunk) continue
    paths.push(trunk.path)
    for (const branch of trunk.branches) if (lit.branchTo.includes(branch.to)) paths.push(branch.path)
  }
  route.upExtra.forEach(straight)
  route.down.forEach(straight)
  return paths
}

/** Every world point the route should be seen with. */
export function routeWorldPoints(layout: NetworkLayout, route: SelectionRoute): Point[] {
  const points = routeWorldPaths(layout, route).flat()
  for (const id of route.named) {
    const place = placeOf(layout, id)
    if (place) points.push(place)
  }
  return points
}

/** Spots round a star a name may take, as the centre of the name's box (`w` its width). */
function candidates(point: Point, w: number, box = GLYPH_BOX): Point[] {
  const half = box / 2
  const below = half + NAME_HEIGHT / 2 + 3
  const side = half + 6 + w / 2
  return [
    { x: point.x, y: point.y + below },
    { x: point.x, y: point.y - below },
    { x: point.x + side, y: point.y },
    { x: point.x - side, y: point.y },
    { x: point.x + w / 2 + 2, y: point.y + below },
    { x: point.x - w / 2 - 2, y: point.y + below },
    { x: point.x + w / 2 + 2, y: point.y - below },
    { x: point.x - w / 2 - 2, y: point.y - below },
    { x: point.x, y: point.y + below + NAME_HEIGHT + 2 },
    { x: point.x, y: point.y - below - NAME_HEIGHT - 2 },
    { x: point.x + side + 10, y: point.y + NAME_HEIGHT },
    { x: point.x - side - 10, y: point.y + NAME_HEIGHT },
    // Crowded: further out, stacked above and below, and beside at other heights.
    ...[2, 3, 4, 5].flatMap((k) => {
      const step = k * (NAME_HEIGHT + 2)
      return [
        { x: point.x, y: point.y + below + step - NAME_HEIGHT - 2 },
        { x: point.x, y: point.y - below - step + NAME_HEIGHT + 2 },
        { x: point.x + side, y: point.y + step - NAME_HEIGHT },
        { x: point.x - side, y: point.y + step - NAME_HEIGHT },
        { x: point.x + side, y: point.y - step + NAME_HEIGHT },
        { x: point.x - side, y: point.y - step + NAME_HEIGHT },
      ]
    }),
  ]
}

function rectAround(centre: Point, w: number, h = NAME_HEIGHT): Rect {
  return { x: centre.x - w / 2, y: centre.y - h / 2, width: w, height: h }
}

const ARROW_ROOM = 26

function edgeLabels(
  endpoints: readonly string[],
  points: Map<string, Point>,
  origin: Point,
  area: Rect,
  nameOf: (id: string) => string,
): EdgeLabel[] {
  const labels: EdgeLabel[] = []
  const inner = { x: area.x + 10, y: area.y + 10, width: area.width - 20, height: area.height - 20 }
  for (const id of endpoints) {
    const point = points.get(id)
    if (!point || pointIn(point, inner)) continue
    const full = nameOf(id)
    const text = fitName(full, 22 * NAME_CHAR_WIDTH + 8)
    const width = textWidth(text) + ARROW_ROOM
    const height = EDGE_LABEL_HEIGHT
    // Walk from the origin towards the endpoint until the label would leave the area.
    const box = { x: inner.x + width / 2, y: inner.y + height / 2, width: inner.width - width, height: inner.height - height }
    const dx = point.x - origin.x
    const dy = point.y - origin.y
    let t = 1
    if (dx > 0) t = Math.min(t, (box.x + box.width - origin.x) / dx)
    if (dx < 0) t = Math.min(t, (box.x - origin.x) / dx)
    if (dy > 0) t = Math.min(t, (box.y + box.height - origin.y) / dy)
    if (dy < 0) t = Math.min(t, (box.y - origin.y) / dy)
    const centre = {
      x: Math.min(box.x + box.width, Math.max(box.x, origin.x + dx * Math.max(0, t))),
      y: Math.min(box.y + box.height, Math.max(box.y, origin.y + dy * Math.max(0, t))),
    }
    let rect = rectAround(centre, width, height)
    // Labels sharing an edge are stacked apart along it.
    for (let step = 1; step < 12 && labels.some((label) => overlaps(label.rect, rect, 4)); step += 1) {
      const along = Math.ceil(step / 2) * (height + 6) * (step % 2 === 0 ? -1 : 1)
      const onSide = centre.x <= box.x + 0.5 || centre.x >= box.x + box.width - 0.5
      const shifted = onSide
        ? { x: centre.x, y: Math.min(box.y + box.height, Math.max(box.y, centre.y + along)) }
        : { x: Math.min(box.x + box.width, Math.max(box.x, centre.x + along * 3)), y: centre.y }
      rect = rectAround(shifted, width, height)
    }
    labels.push({ id, text, full, rect, angle: (Math.atan2(dy, dx) * 180) / Math.PI })
  }
  return labels
}

function cardDocks(viewport: Viewport, cardHeight?: number): { dock: Dock; rect: Rect }[] {
  const area = usableRect(viewport)
  const m = CARD_MARGIN
  if (viewport.width < PHONE_WIDTH) {
    const width = viewport.width - 2 * m
    const height = cardHeight ?? CARD_SIZE.phone.height
    return [
      { dock: 'bottom', rect: { x: m, y: area.y + area.height - height - m, width, height } },
      { dock: 'top', rect: { x: m, y: area.y + m, width, height } },
    ]
  }
  const { width } = CARD_SIZE.wide
  const height = cardHeight ?? CARD_SIZE.wide.height
  const left = m
  const right = viewport.width - width - m
  const top = area.y + m
  const bottom = area.y + area.height - height - m
  const middle = area.y + (area.height - height) / 2
  return [
    { dock: 'bottom-left', rect: { x: left, y: bottom, width, height } },
    { dock: 'top-left', rect: { x: left, y: top, width, height } },
    { dock: 'bottom-right', rect: { x: right, y: bottom, width, height } },
    { dock: 'top-right', rect: { x: right, y: top, width, height } },
    { dock: 'left', rect: { x: left, y: middle, width, height } },
    { dock: 'right', rect: { x: right, y: middle, width, height } },
  ]
}

/** How much of the route a card at `rect` would cover (0: none). */
export function cardCost(rect: Rect, scene: Omit<RouteScene, 'card'>, viewport: Viewport): number {
  const padded = { x: rect.x - 6, y: rect.y - 6, width: rect.width + 12, height: rect.height + 12 }
  let cost = 0
  for (const segment of scene.segments) if (segmentHits(segment, padded)) cost += 1
  for (const point of scene.points.values()) if (overlaps(glyphRect(point), padded)) cost += 1
  for (const name of scene.names) if (name.route && overlaps(name.rect, padded)) cost += 1
  for (const label of scene.edgeLabels) if (overlaps(label.rect, padded)) cost += 1
  for (const reserved of reservedRects(viewport)) if (overlaps(reserved, rect)) cost += 1
  return cost
}

export function routeScene(input: SceneInput): RouteScene {
  const { layout, route, camera, viewport, nameOf } = input
  const at = (point: Point) => project(camera, viewport, point)
  const area = usableRect(viewport)

  const segments: Segment[] = []
  for (const path of routeWorldPaths(layout, route)) {
    for (let index = 1; index < path.length; index += 1) segments.push({ a: at(path[index - 1]), b: at(path[index]) })
  }
  const points = new Map<string, Point>()
  for (const id of route.named) {
    const world = placeOf(layout, id)
    if (world) points.set(id, at(world))
  }

  // ---- names ----
  const box = glyphBoxAt(camera.scale)
  const routeBoxes = [...points.entries()].map(([id, point]) => ({ id, rect: glyphRect(point, id === route.selected ? box + 10 : box) }))
  const otherBoxes = input.glyphIds
    .filter((id) => !points.has(id))
    .map((id) => placeOf(layout, id))
    .filter((place): place is Point => place !== null)
    .map((place) => glyphRect(at(place), box))
  const reserved = reservedRects(viewport)
  const names: PlacedName[] = []
  const place = (id: string, text: string, full: string, point: Point, route: boolean): boolean => {
    const width = textWidth(text)
    let best: { rect: Rect; cost: number } | null = null
    candidates(point, width, box).forEach((centre, index) => {
      const rect = rectAround(centre, width)
      let cost = index
      if (!inside(rect, area)) cost += 5000
      for (const name of names) if (overlaps(name.rect, rect, 2)) cost += 2000
      for (const box of routeBoxes) if (box.id !== id && overlaps(box.rect, rect)) cost += 400
      for (const box of reserved) if (overlaps(box, rect)) cost += 300
      for (const box of otherBoxes) if (overlaps(box, rect)) cost += 30
      if (!best || cost < best.cost) best = { rect, cost }
    })
    const chosen = best as { rect: Rect; cost: number } | null
    if (!chosen) return false
    if (!route && chosen.cost >= 30) return false
    names.push({ id, text, full, rect: chosen.rect, route })
    return true
  }
  // Route names first: the selected zone, then the endpoints and the up path, nearest first.
  const selectedPoint = points.get(route.selected)
  const byDistance = (a: string, b: string) => {
    const pa = points.get(a)
    const pb = points.get(b)
    if (!pa || !pb || !selectedPoint) return 0
    return Math.hypot(pa.x - selectedPoint.x, pa.y - selectedPoint.y) - Math.hypot(pb.x - selectedPoint.x, pb.y - selectedPoint.y)
  }
  const routeOrder = [route.selected, ...route.named.filter((id) => id !== route.selected).sort(byDistance)]
  for (const id of routeOrder) {
    const point = points.get(id)
    if (!point || !pointIn(point, area, GLYPH_BOX)) continue
    const full = nameOf(id)
    place(id, fitName(full, ROUTE_NAME_CHARS * NAME_CHAR_WIDTH + 8), full, point, true)
  }
  const room = Math.max(0, input.budget.length - names.length)
  let extra = 0
  for (const id of input.budget) {
    if (extra >= room) break
    if (points.has(id)) continue
    const world = placeOf(layout, id)
    if (!world) continue
    const point = at(world)
    if (!pointIn(point, area)) continue
    const full = nameOf(id)
    if (place(id, fitName(full, COLUMN_WIDTH * camera.scale), full, point, false)) extra += 1
  }

  // ---- edge labels ----
  const origin = selectedPoint && pointIn(selectedPoint, area) ? selectedPoint : { x: area.x + area.width / 2, y: area.y + area.height / 2 }
  const labels = edgeLabels(route.endpoints, points, origin, area, nameOf)

  // ---- the card ----
  const partial = { segments, points, names, edgeLabels: labels }
  const docks = cardDocks(viewport, input.cardHeight).map((candidate) => ({ ...candidate, cost: cardCost(candidate.rect, partial, viewport) }))
  const previous = docks.find((candidate) => candidate.dock === input.previousDock && candidate.cost === 0)
  const chosen = previous ?? [...docks].sort((a, b) => a.cost - b.cost)[0]
  return { ...partial, card: { dock: chosen.dock, rect: chosen.rect, clear: chosen.cost === 0 } }
}

/** Route names that sit on each other (0 when every route name is clear). */
export function nameClashes(scene: RouteScene): number {
  const route = scene.names.filter((name) => name.route)
  let clashes = 0
  for (const [index, a] of route.entries()) for (const b of route.slice(index + 1)) if (overlaps(a.rect, b.rect)) clashes += 1
  return clashes
}

/** What is wrong with a scene: the card on the route, route names on each other. */
export function sceneCost(scene: RouteScene, viewport: Viewport): number {
  return cardCost(scene.card.rect, scene, viewport) + nameClashes(scene)
}

/** Zoom-in steps tried when the route is too crowded to name at the fitted scale. */
const CROWD_ZOOMS = [1, 1.5, 2, 3, 4]

/**
 * The camera to show a newly selected route with: the current one when the
 * selected zone is on screen, the card has a free dock and no two route
 * names clash; otherwise one that fits the route beside a dock (never
 * zooming in past the current scale) -- and when the route is too crowded
 * for its names at that scale, closer in round the selected zone (endpoints
 * then left off screen get edge labels). The first try with nothing wrong
 * wins, else the least wrong.
 */
export function cameraForSelection(input: Omit<SceneInput, 'camera'> & { camera: Camera }): Camera {
  const { layout, route, viewport, camera } = input
  const area = usableRect(viewport)
  const selected = placeOf(layout, route.selected)
  if (!selected) return camera
  const now = routeScene({ ...input, previousDock: null })
  if (pointIn(project(camera, viewport, selected), area) && sceneCost(now, viewport) === 0) return camera

  const world = routeWorldPoints(layout, route)
  const bounds = {
    minX: Math.min(...world.map((p) => p.x)),
    maxX: Math.max(...world.map((p) => p.x)),
    minY: Math.min(...world.map((p) => p.y)),
    maxY: Math.max(...world.map((p) => p.y)),
  }
  const bottomStrip = viewport.height - (area.y + area.height)
  let best: { camera: Camera; cost: number } | null = null
  for (const zoom of CROWD_ZOOMS) {
    for (const { rect } of cardDocks(viewport, input.cardHeight)) {
      const insets: Insets = { top: area.y + 16, right: 16, bottom: bottomStrip + 8, left: 16 }
      if (viewport.width < PHONE_WIDTH) {
        if (rect.y < area.y + area.height / 2) insets.top = rect.y + rect.height + 8
        else insets.bottom = viewport.height - rect.y + 8
      } else if (rect.x < viewport.width / 2) insets.left = rect.x + rect.width + 8
      else insets.right = viewport.width - rect.x + 8
      const fitted = fitCamera(bounds, viewport, insets)
      const scale = clampScale(Math.min(fitted.scale, camera.scale) * zoom)
      // Fitted: the route's middle in the free area; closer in: the selected zone there.
      const centre = zoom === 1 ? { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 } : selected
      const candidate = {
        scale,
        x: centre.x - (insets.left - insets.right) / 2 / scale,
        y: centre.y + (insets.top - insets.bottom) / 2 / scale,
      }
      const cost = sceneCost(routeScene({ ...input, camera: candidate, previousDock: null }), viewport)
      if (cost === 0) return candidate
      if (!best || cost < best.cost) best = { camera: candidate, cost }
    }
  }
  return best?.camera ?? camera
}
