/*
 * The camera over the star map (#72 point 5): a flat map, panned and zoomed,
 * never rotated.
 *
 * The map lives in normalised coordinates, [0, 1] on both axes. A view names
 * the map point `(cx, cy)` to show at the screen position `(fx, fy)` (a
 * fraction of the viewport: 0.5 is the middle) and a zoom `k`. At `k = 1` the
 * whole map fits the viewport.
 *
 * One sky wraps horizontally (#120, #117 B3): the band is a ring of
 * circumference `wrap` (1) map units, so `cx` runs on without bound and only
 * `cx mod wrap` says where on the ring the view is. Vertically the map stays
 * bounded. With `wrap = 0` (every other map) nothing wraps.
 */

/**
 * The page area, CSS px. `top` and `bottom` are bands the page keeps for its
 * own controls (the subject switcher above, the legend below); the whole map
 * fits between them. `sheet`, on a phone: how far up from the bottom the
 * collapsed star sheet reaches (#139); a chosen star is framed above it.
 */
export type Viewport = { width: number; height: number; top?: number; bottom?: number; sheet?: number; panels?: ClusterPanels }

/**
 * 卡 139：星座近景盖在画布上的面板，CSS px： * 右侧星卡连同它离屏边的距离（手机为 0）、页面底部输入框占的高度。
 * 手机第 2 级另有量到的页头下沿（离画布上沿）与星座导航上沿（离画布下沿），路线占满两者之间（#873）；没量到时按 CLUSTER_FRAME.phone 估。
 * aside：矮屏（手机横放）页头底下没有地方，路线改在页头旁边：量到的那一块，离画布左、上、右、下的位置。
 */
export type ClusterPanels = { card: number; inset: number; head?: number; nav?: number; aside?: { left: number; top: number; right: number; bottom: number }; guide?: { top: number; bottom: number } }

/** The height left for the map between the page's own controls. */
export function usableHeight({ height, top = 0, bottom = 0 }: Viewport): number {
  return Math.max(height * 0.4, height - top - bottom)
}

export type View = {
  cx: number
  cy: number
  k: number
  fx: number
  fy: number
}

/**
 * The part of the map that holds anything, in map units. `reachY`: how far up and down the focus point
 * may go, where a constellation is drawn taller than laid out (#873); absent, `minY` to `maxY`.
 */
export type Bounds = { minX: number; minY: number; maxX: number; maxY: number; reachY?: readonly [number, number] }

export const UNIT_BOUNDS: Bounds = { minX: 0, minY: 0, maxX: 1, maxY: 1 }

/**
 * Pixels per map unit at `k = 1`: the map's bounds fill 90% of the width or
 * 92% of the height between the page's own controls, whichever is tighter.
 */
export function baseScale(viewport: Viewport, bounds: Bounds): number {
  const bw = Math.max(1e-6, bounds.maxX - bounds.minX)
  const bh = Math.max(1e-6, bounds.maxY - bounds.minY)
  return Math.max(1, Math.min((viewport.width * 0.9) / bw, (usableHeight(viewport) * 0.92) / bh))
}

export type Transform = { scale: number; ox: number; oy: number }

/** screen = o + map * scale. */
export function transformOf(view: View, viewport: Viewport, bounds: Bounds): Transform {
  const scale = baseScale(viewport, bounds) * view.k
  return {
    scale,
    ox: viewport.width * view.fx - view.cx * scale,
    oy: viewport.height * view.fy - view.cy * scale,
  }
}

export function toScreen(t: Transform, x: number, y: number): [number, number] {
  return [t.ox + x * t.scale, t.oy + y * t.scale]
}

export function toMap(t: Transform, sx: number, sy: number): [number, number] {
  return [(sx - t.ox) / t.scale, (sy - t.oy) / t.scale]
}

/** The whole map, centred in the band between the page's own controls. */
export function overviewView(bounds: Bounds, viewport?: Viewport): View {
  const fy = viewport && viewport.height > 0 ? ((viewport.top ?? 0) + usableHeight(viewport) / 2) / viewport.height : 0.5
  return { cx: (bounds.minX + bounds.maxX) / 2, cy: (bounds.minY + bounds.maxY) / 2, k: 1, fx: 0.5, fy }
}

/** `x` brought into `[0, wrap)`; unchanged without a wrap. */
export function wrapX(x: number, wrap: number): number {
  if (!(wrap > 0)) return x
  const r = x % wrap
  return r < 0 ? r + wrap : r
}

/**
 * Which turn of the ring puts the map point `x` nearest `ref`: the whole
 * number of circumferences to add to `x`. Ties go to the lower copy.
 */
export function turnsToward(x: number, ref: number, wrap: number): number {
  if (!(wrap > 0)) return 0
  return Math.ceil((ref - x) / wrap - 0.5) + 0 // never -0
}

/** The copy of map point `x` nearest `ref`: on a ring, the shorter way round. */
export function nearestCopy(x: number, ref: number, wrap: number): number {
  return x + turnsToward(x, ref, wrap) * wrap
}

/**
 * Keep the focus point over the map: a pan may not lose the map off screen.
 * On a ring only `cy` is bounded; `cx` may run on round it.
 */
export function clampView(view: View, bounds: Bounds, wrap = 0): View {
  const [top, bottom] = bounds.reachY ?? [bounds.minY, bounds.maxY]
  return {
    ...view,
    cx: wrap > 0 ? view.cx : Math.min(bounds.maxX, Math.max(bounds.minX, view.cx)),
    cy: Math.min(bottom, Math.max(top, view.cy)),
  }
}

/** Move the view by a screen-space drag of `(dx, dy)` pixels. */
export function panBy(view: View, dx: number, dy: number, viewport: Viewport, bounds: Bounds, wrap = 0): View {
  const scale = baseScale(viewport, bounds) * view.k
  return clampView({ ...view, cx: view.cx - dx / scale, cy: view.cy - dy / scale }, bounds, wrap)
}
