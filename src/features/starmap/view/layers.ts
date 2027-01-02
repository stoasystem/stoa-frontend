/*
 * What the route chooses (#72 point 8), and the flight to it. Since #134 the
 * zoom is continuous and these are no longer layers the camera stops at:
 * they are what is chosen, and the route follows the choice, never the zoom.
 *
 *   map     nothing chosen: the galaxy the header names (`/map/<subject>`);
 *   nebula  a nebula chosen (`/map/<subject>/<nebula>`): the camera flies in
 *           until its stars are full glyphs;
 *   star    a star chosen (`.../<star>`): its card opens beside the map (HTML/
 *           SVG: skills, progress, markers, the way into its chapter).
 *
 * What the map shows -- names, lines -- follows the zoom instead
 * (`view/semanticZoom.ts`).
 *
 * The flight is d3-zoom's smooth zoom (van Wijk & Nuij, rho = sqrt 2) in two
 * dimensions: a long move pulls back first, a short one zooms straight in.
 */
import type { Star, StarMap } from '@/features/starmap/model/starMap'
import { regionOfTopic } from '@/features/starmap/constellation/regionSky'
import { baseScale, overviewView, usableHeight, type Bounds, type View, type Viewport } from '@/features/starmap/view/camera'
import { CLUSTER_FRAME, LEVELS, SHEET, ZOOM } from '@/features/starmap/view/semanticZoom'
import type { NebulaDisc } from '@/features/starmap/view/geometry'

export type LayerTarget =
  /**
   * `fly`: pull back even from a choice let go (the first reveal), not stay;
   * `frame`: the stars to frame instead of the whole galaxy, and `flightMs`
   * how long the pull-back takes.
   */
  | { layer: 'map'; fly?: true; frame?: readonly string[]; flightMs?: number }
  /** `whole`: the nebula seen whole, `star` kept in view: back on the map from a lighting (#140). */
  | { layer: 'nebula'; nebulaId: string; whole?: { star: string } }
  | { layer: 'star'; nebulaId: string; unitId: string }

const RHO = Math.SQRT2
const RHO2 = 2
const RHO4 = 4
const EPSILON2 = 1e-12

const { cosh, sinh, tanh } = Math

/**
 * The view at `t` in [0, 1] between two views (the caller applies easing).
 * `base` is the pixels per map unit at k = 1, `size` the viewport's shorter side.
 */
export function interpolateView(from: View, to: View, size: number, base: number) {
  // d3.interpolateZoom's [ux, uy, w]: w is the width of the view in map units.
  const w0 = size / (base * from.k)
  const w1 = size / (base * to.k)
  const dx = to.cx - from.cx
  const dy = to.cy - from.cy
  const d2 = dx * dx + dy * dy
  const d1 = Math.sqrt(d2)
  let path: (t: number) => { u: number; w: number }

  if (d2 < EPSILON2) {
    const S = Math.log(w1 / w0) / RHO
    path = (t) => ({ u: t, w: w0 * Math.exp(RHO * t * S) })
  } else {
    const b0 = (w1 * w1 - w0 * w0 + RHO4 * d2) / (2 * w0 * RHO2 * d1)
    const b1 = (w1 * w1 - w0 * w0 - RHO4 * d2) / (2 * w1 * RHO2 * d1)
    const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0)
    const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1)
    const S = (r1 - r0) / RHO
    path = (t) => {
      const s = t * S
      const coshr0 = cosh(r0)
      const u = (w0 / (RHO2 * d1)) * (coshr0 * tanh(RHO * s + r0) - sinh(r0))
      return { u, w: (w0 * coshr0) / cosh(RHO * s + r0) }
    }
  }

  return (t: number): View => {
    if (t <= 0) return from
    if (t >= 1) return to
    const { u, w } = path(t)
    return {
      cx: from.cx + dx * u,
      cy: from.cy + dy * u,
      k: size / (base * w),
      fx: from.fx + (to.fx - from.fx) * t,
      fy: from.fy + (to.fy - from.fy) * t,
    }
  }
}

/** A wide screen keeps the star card beside the map; a phone puts it below. */
export function isWide(viewport: Viewport): boolean {
  return viewport.width >= 768
}

/** Zoom that makes a nebula fill about 85% of the shorter side. */
export function nebulaZoom(disc: NebulaDisc, viewport: Viewport, bounds: Bounds): number {
  const shorter = Math.min(viewport.width, viewport.height)
  const base = baseScale(viewport, bounds)
  return Math.max(1.4, Math.min(30, (0.85 * shorter) / (2 * disc.r * base)))
}

/**
 * A nebula seen whole (#140): all its stars within `ZOOM.wholeNebulaFill`
 * of the band between the page's controls, centred in that band, at a zoom
 * within `zoom` (the engine's, from `ZOOM.wholeNebulaGlyph`), with `star`
 * kept near the middle (`ZOOM.wholeNebulaKeep`) even where the nebula is too
 * big for the screen. Null for a nebula with no stars.
 */
export function wholeNebulaView(
  nebulaId: string,
  star: string,
  stars: readonly Pick<Star, 'unitId' | 'nebulaId' | 'x' | 'y'>[],
  viewport: Viewport,
  bounds: Bounds,
  [least, most]: readonly [number, number],
): View | null {
  const own = stars.filter((candidate) => candidate.nebulaId === nebulaId)
  if (own.length === 0) return null
  const xs = own.map((candidate) => candidate.x)
  const ys = own.map((candidate) => candidate.y)
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const usable = usableHeight(viewport)
  const base = baseScale(viewport, bounds)
  const room = { width: ZOOM.wholeNebulaFill * viewport.width, height: ZOOM.wholeNebulaFill * usable }
  const fit = Math.min(room.width / Math.max(1e-6, (maxX - minX) * base), room.height / Math.max(1e-6, (maxY - minY) * base))
  const k = Math.max(least, Math.min(most, fit))
  let cx = (minX + maxX) / 2
  let cy = (minY + maxY) / 2
  const kept = own.find((candidate) => candidate.unitId === star)
  if (kept) {
    const reachX = (ZOOM.wholeNebulaKeep * room.width) / 2 / (base * k)
    const reachY = (ZOOM.wholeNebulaKeep * room.height) / 2 / (base * k)
    cx = Math.max(kept.x - reachX, Math.min(kept.x + reachX, cx))
    cy = Math.max(kept.y - reachY, Math.min(kept.y + reachY, cy))
  }
  const fy = viewport.height > 0 ? ((viewport.top ?? 0) + usable / 2) / viewport.height : 0.5
  return { cx, cy, k, fx: 0.5, fy }
}

/**
 * A few stars framed together (the first reveal: the star just lit and the
 * one recommended next): all of them within `ZOOM.revealFill` of the band
 * between the page's controls, centred in it, at a zoom within `zoom` -- never
 * further out than the galaxy, never closer than its nebulae seen whole. Null
 * when none of them is on the map.
 */
export function framedView(
  unitIds: readonly string[],
  stars: readonly Pick<Star, 'unitId' | 'x' | 'y'>[],
  viewport: Viewport,
  bounds: Bounds,
  [least, most]: readonly [number, number],
): View | null {
  const own = stars.filter((candidate) => unitIds.includes(candidate.unitId))
  if (own.length === 0) return null
  const xs = own.map((candidate) => candidate.x)
  const ys = own.map((candidate) => candidate.y)
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const usable = usableHeight(viewport)
  const base = baseScale(viewport, bounds)
  const room = { width: ZOOM.revealFill * viewport.width, height: ZOOM.revealFill * usable }
  const fit = Math.min(room.width / Math.max(1e-6, (maxX - minX) * base), room.height / Math.max(1e-6, (maxY - minY) * base))
  const k = Math.max(least, Math.min(most, fit))
  const fy = viewport.height > 0 ? ((viewport.top ?? 0) + usable / 2) / viewport.height : 0.5
  return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, k, fx: 0.5, fy }
}

/** Where a choice is seen: its centre, and where on screen (`fx`, `fy`); the engine sets the zoom (`view/semanticZoom.ts`'s `ZOOM`). */
export function viewForTarget(
  target: LayerTarget,
  map: Pick<StarMap, 'stars'>,
  discs: ReadonlyMap<string, NebulaDisc>,
  bounds: Bounds,
  viewport: Viewport,
): View {
  if (target.layer === 'map') return overviewView(bounds, viewport)
  const disc = discs.get(target.nebulaId)
  if (!disc) return overviewView(bounds, viewport)
  const k = nebulaZoom(disc, viewport, bounds)
  if (target.layer === 'nebula') return { cx: disc.x, cy: disc.y, k, fx: 0.5, fy: 0.5 }
  const star = map.stars.find((candidate) => candidate.unitId === target.unitId)
  if (!star) return { cx: disc.x, cy: disc.y, k, fx: 0.5, fy: 0.5 }
  const wide = isWide(viewport)
  return { cx: star.x, cy: star.y, k: k * 1.8, fx: wide ? 0.34 : 0.5, fy: wide ? 0.5 : starFrameY(viewport) }
}

/**
 * How far up from the bottom a phone's collapsed star sheet reaches (#139),
 * with the room kept clear above it: the page's bottom inset (Ask's docked
 * composer, #49), the sheet's margin, its collapsed height and the clearance.
 */
export function sheetBand(bottomInset = 0): number {
  return bottomInset + SHEET.marginPx + SHEET.collapsedPx + SHEET.clearancePx
}

/**
 * Where on a phone a chosen star is framed, as a share of the height: the
 * middle of the map's clear area, between the page's top controls and the
 * collapsed sheet (`viewport.sheet`, #139), so the star is never framed
 * under the sheet. Without a sheet, the card's old place (0.3).
 */
export function starFrameY(viewport: Viewport): number {
  if (viewport.sheet === undefined || viewport.height <= 0) return 0.3
  const top = viewport.top ?? 0
  const bottom = viewport.height - Math.max(viewport.bottom ?? 0, viewport.sheet)
  return bottom > top ? (top + bottom) / 2 / viewport.height : 0.5
}

/**
 * The choice a route asks for, made safe: a nebula or star the map does not
 * have falls back to the nearest choice it does have.
 */
export function resolveTarget(map: StarMap, topicId: string | undefined, unitId: string | undefined): LayerTarget {
  if (!topicId) return { layer: 'map' }
  const hasStars = (id: string) => map.nebulae.some((candidate) => candidate.topicId === id) && map.stars.some((star) => star.nebulaId === id)
  const named = unitId ? map.stars.find((candidate) => candidate.unitId === unitId) : undefined
  // The map's nebulae are star clusters (#747), and a link made from the
  // backend's own topic (the chapter, Ask, a lighting) names the topic: its
  // cluster is meant, else the cluster of the star it names. 卡 137：一个主题分在几个星座区，点名的星在哪个区就去哪个区。
  const nebulaId = (named && hasStars(named.nebulaId) ? named.nebulaId : undefined) ?? [topicId, regionOfTopic(topicId)].find(hasStars) ?? named?.nebulaId
  if (!nebulaId) return { layer: 'map' }
  const star = named?.nebulaId === nebulaId ? named : undefined
  if (!star) return { layer: 'nebula', nebulaId }
  return { layer: 'star', nebulaId, unitId: star.unitId }
}

/** The choice one step out: a star's card closed (its nebula), a nebula let go (the galaxy). */
export function outerTarget(target: LayerTarget): LayerTarget {
  if (target.layer === 'star') return { layer: 'nebula', nebulaId: target.nebulaId }
  return { layer: 'map' }
}

/**
 * Navigation state that hands the focus to a star's card once it opens: the
 * star was asked for from elsewhere (#487, a card in Ask), so its card is
 * where the student reads on, not the map under it.
 */
export type StarCardFocus = { focusStarCard: string }

/** 卡 139：导航状态：进学科第 1 级时转盘停在这个星座区（首页行星带着推荐起点那座）。 */
export type CarouselWish = { carouselTo: string }

/** The route a choice lives at (#72 point 8). */
export function pathForTarget(subjectId: string, target: LayerTarget): string {
  const subject = `/map/${encodeURIComponent(subjectId)}`
  if (target.layer === 'map') return subject
  const nebula = `${subject}/${encodeURIComponent(target.nebulaId)}`
  if (target.layer === 'nebula') return nebula
  return `${nebula}/${encodeURIComponent(target.unitId)}`
}

/**
 * The learning route scene of one star cluster (#747, ADR 0007):
 * `/map/:subjectId/cluster/:clusterId`, with `?star=` to open it on that star.
 */
export function clusterPath(subjectId: string, clusterId: string, unitId?: string | null): string {
  const scene = `/map/${encodeURIComponent(subjectId)}/cluster/${encodeURIComponent(clusterId)}`
  return unitId ? `${scene}?star=${encodeURIComponent(unitId)}` : scene
}

/**
 * Whether two choices are the same. The galaxy framing some stars (the first
 * reveal, a path found, #489) is another choice than the galaxy seen whole,
 * and than the galaxy framing other stars.
 */
export function sameTarget(a: LayerTarget, b: LayerTarget): boolean {
  if (a.layer !== b.layer) return false
  if (a.layer === 'map') {
    const [x, y] = [a.frame ?? [], (b as typeof a).frame ?? []]
    return x.length === y.length && x.every((unitId, i) => unitId === y[i])
  }
  if (a.layer === 'nebula') return a.nebulaId === (b as typeof a).nebulaId
  return a.nebulaId === (b as typeof a).nebulaId && a.unitId === (b as typeof a).unitId
}

/** The height of a nebula link's focus indicator (its name pill), CSS px. */
export const NEBULA_FOCUS_HEIGHT = 36

/** A star link's box over its glyph, CSS px: the glyph, but never under 32, so the focus ring can be seen. */
export function starLinkSize(glyph: number): number {
  return Math.round(Math.max(32, Math.min(56, glyph * 0.75)))
}

/**
 * How near a star's centre a tap has to be to pick that star rather than its
 * nebula, CSS px.
 *
 * Once stars are big enough to pick (#134, `REVEAL.starsPickableFrom`) it is
 * the old generous reach. Below that -- the panorama, where every tap used to
 * fly to the nebula however exactly it hit the star (#125: "I clicked the
 * planet and nothing happened") -- it is half the box the parallel DOM
 * already draws over the glyph, so the pointer picks a star exactly where the
 * page says one is. The caller still has to find the tap clearly on one star:
 * where stars crowd closer than their boxes, the panorama's dots want the
 * nebula.
 */
export function starPickRadius(glyph: number, pickable: boolean): number {
  return pickable ? Math.max(22, glyph * 0.5) : starLinkSize(glyph) / 2
}

/**
 * A nebula's name is grown to this tall, CSS px, as a tap target (#125,
 * WCAG 2.5.8): the drawn name is 16 px tall, which no finger can land on.
 * `NEBULA_NAME_PAD_X` is the same courtesy either side.
 */
export const NEBULA_NAME_TOUCH = 44
export const NEBULA_NAME_PAD_X = 8

/** Whether `(x, y)` is on a nebula name drawn at `box`, its target grown to `NEBULA_NAME_TOUCH` tall. */
export function hitsNebulaName(box: { x0: number; y0: number; x1: number; y1: number }, x: number, y: number): boolean {
  const padY = Math.max(0, (NEBULA_NAME_TOUCH - (box.y1 - box.y0)) / 2)
  return x >= box.x0 - NEBULA_NAME_PAD_X && x <= box.x1 + NEBULA_NAME_PAD_X && y >= box.y0 - padY && y <= box.y1 + padY
}

/**
 * Where a focused nebula link shows its name (WCAG 2.4.11: a focus indicator
 * the page's own controls never cover): just below the nebula, else just
 * above it, else across its middle -- always inside the band between the
 * page's controls, and horizontally clamped clear of the edges. `x` is the
 * pill's centre, `y` its top.
 */
export function nebulaFocusSpot(
  disc: { x: number; y: number; r: number },
  viewport: { width: number; height: number },
  bands: { top: number; bottom: number },
  pill = { width: 280, height: NEBULA_FOCUS_HEIGHT },
): { x: number; y: number } {
  const top = bands.top + 4
  const bottom = viewport.height - bands.bottom - 4 - pill.height
  const below = disc.y + disc.r + 8
  const above = disc.y - disc.r - 8 - pill.height
  const y = below <= bottom ? below : above >= top ? above : disc.y - pill.height / 2
  const margin = Math.min(pill.width / 2, viewport.width / 2)
  return {
    x: Math.max(margin, Math.min(viewport.width - margin, disc.x)),
    y: Math.max(top, Math.min(bottom, y)),
  }
}

/** The part of the stage where the map can be seen on the star layer: inside the page's controls, beside the card or above the sheet. */
export type ClearArea = { left: number; top: number; right: number; bottom: number }

/**
 * 卡 139：星座近景里整座星座可以落的区域，舞台 CSS px，已扣掉星名余量。
 * 第 2 级（nebula）扣星座导航（两侧栏已去掉，卡 139 补），第 3 级（star）扣右侧星卡；手机第 2 级扣页头与星座导航，第 3 级扣星卡抽屉。
 */
export function clusterRoom(viewport: Viewport, chosen: 'nebula' | 'star'): ClearArea {
  const { width, height } = viewport
  const panels = viewport.panels ?? { card: 0, inset: 0 }
  const top = viewport.top ?? 0
  const least = CLUSTER_FRAME.leastPx
  const fit = (left: number, upper: number, right: number, lower: number): ClearArea => {
    const [l, r] = right - left >= least ? [left, right] : [(left + right - least) / 2, (left + right + least) / 2]
    const [t, b] = lower - upper >= least ? [upper, lower] : [(upper + lower - least) / 2, (upper + lower + least) / 2]
    return { left: l, top: t, right: r, bottom: b }
  }
  if (chosen === 'nebula' && panels.aside) {
    const { left, right, top: upper, bottom } = panels.aside
    const f = CLUSTER_FRAME.aside
    return fit(left + f.padX, upper + f.padTop, right - f.padX, bottom - f.padBottom)
  }
  if (viewport.sheet !== undefined) {
    const f = CLUSTER_FRAME.phone
    /** 上沿 head 到下沿 lower 之间：地方紧就少留边。 */
    const between = (head: number, lower: number): ClearArea => {
      const roomy = Math.max(0, Math.min(1, (lower - head - f.tight[0]) / (f.tight[1] - f.tight[0])))
      const mix = (from: number, to: number) => from + (to - from) * roomy
      const [t, b] = [head + mix(f.tightTop, f.headPadPx), lower - mix(f.tightBottom, f.padBottom)]
      const sides = fit(f.padX, t, width - f.padX, b)
      // 再挤也不越过页头与底部：leastPx 会把它撑出去。
      return b > t ? { ...sides, top: t, bottom: b } : sides
    }
    // #787：引导气泡停在页头下或底部控件上，和它们一样占地方，看整座和看一颗星都让开。
    if (panels.guide) return between(panels.guide.top, height - panels.guide.bottom)
    // 量到的页头下沿：第一行让得远一点，名字写得下。
    const upper = chosen === 'star' ? top + f.crumbPx : panels.head !== undefined ? panels.head + f.headPadPx - f.padTop : top + f.crumbPx + f.headingPx
    const lower = height - (chosen === 'star' ? viewport.sheet : (panels.nav ?? panels.inset + f.navPx))
    if (chosen === 'nebula' && panels.head !== undefined && panels.nav !== undefined) return between(panels.head, lower)
    return fit(f.padX, upper + f.padTop, width - f.padX, lower - f.padBottom)
  }
  const f = CLUSTER_FRAME.wide
  const card = chosen === 'star' && panels.card > 0 ? panels.card + f.sideGapPx : 0
  return fit(f.padX, top + f.padTop, width - card - f.padX, height - panels.inset - f.navPx - f.padBottom)
}

/**
 * 放大停下时该把画面挪开多少，让星不被浮层或画布边遮住一截（`LEVELS.clear`）：遮住的最少，其次挪得最少；
 * 挪了也不会更少就是 null。原本看得见的星不能为此挪出画面，原本就在画面外的不管。
 */
export function shiftClear(
  stars: readonly { x: number; y: number; r: number }[],
  covers: readonly { x0: number; y0: number; x1: number; y1: number }[],
  stage: { width: number; height: number },
): { dx: number; dy: number } | null {
  const { most, step, pad } = LEVELS.clear
  const look = (x: number, y: number, r: number): 'clear' | 'hidden' | 'off' => {
    if (x + r <= 0 || y + r <= 0 || x - r >= stage.width || y - r >= stage.height) return 'off'
    const room = r + pad
    if (x < room || y < room || x > stage.width - room || y > stage.height - room) return 'hidden'
    const covered = covers.some((b) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1)) < room)
    return covered ? 'hidden' : 'clear'
  }
  const before = stars.map((star) => look(star.x, star.y, star.r))
  let fewest = before.filter((state) => state === 'hidden').length
  if (fewest === 0) return null
  let best: { dx: number; dy: number } | null = null
  let nearest = Infinity
  for (let dx = -most; dx <= most; dx += step) {
    for (let dy = -most; dy <= most; dy += step) {
      const far = Math.hypot(dx, dy)
      if (far > most) continue
      let lost = 0
      stars.forEach((star, i) => {
        const state = look(star.x + dx, star.y + dy, star.r)
        if (state === 'hidden' || (state === 'off' && before[i] !== 'off')) lost += 1
      })
      if (lost < fewest || (lost === fewest && best !== null && far < nearest)) {
        fewest = lost
        best = { dx, dy }
        nearest = far
      }
    }
  }
  return best
}

/** 画布太矮，三行的路线排不开：手机按 `phone.compactBelowPx`，宽屏按页头旁边那一块（`aside`）的门槛。 */
export function compactRoutes(viewport: Viewport): boolean {
  if (viewport.height <= 0) return false
  return viewport.height < (viewport.sheet !== undefined ? CLUSTER_FRAME.phone.compactBelowPx : CLUSTER_FRAME.aside.belowPx)
}

/**
 * 卡 139：一座星座在 room 里的视图：外接框等比缩放居中，不超过 `CLUSTER_FRAME.span` 给星数定的最长边，
 * 但不低于 floor（放得进 room 时）。
 */
export function constellationView(
  box: { x0: number; y0: number; x1: number; y1: number },
  starCount: number,
  room: ClearArea,
  viewport: Viewport,
  bounds: Bounds,
  floor = 0,
): View {
  const base = baseScale(viewport, bounds)
  const w = Math.max(1e-6, box.x1 - box.x0)
  const h = Math.max(1e-6, box.y1 - box.y0)
  const fit = Math.min((room.right - room.left) / (w * base), (room.bottom - room.top) / (h * base))
  const span = (CLUSTER_FRAME.span.basePx + CLUSTER_FRAME.span.perStarPx * starCount) / (Math.max(w, h) * base)
  return {
    cx: (box.x0 + box.x1) / 2,
    cy: (box.y0 + box.y1) / 2,
    k: Math.min(fit, Math.max(span, floor)),
    fx: viewport.width > 0 ? (room.left + room.right) / 2 / viewport.width : 0.5,
    fy: viewport.height > 0 ? (room.top + room.bottom) / 2 / viewport.height : 0.5,
  }
}

/**
 * The star layer's way back (#132): once the focused star is panned out of
 * the clear area, a hint sits on the area's edge where a line from its middle
 * to the star leaves it, pointing at the star. `angle` is in radians, 0 to
 * the right, clockwise (screen y grows down); `alignX` / `alignY` say which
 * edge of the hint touches the point (0 start, 0.5 middle, 1 end), so it
 * stays inside the area. Null while the star is in the area.
 */
export function starHintSpot(
  star: { x: number; y: number },
  area: ClearArea,
  slack = 0,
): { x: number; y: number; angle: number; alignX: number; alignY: number } | null {
  if (area.right <= area.left || area.bottom <= area.top) return null
  // Within `slack` px of the area the star still counts as seen: no hint beside a star in plain sight.
  const seen = (value: number, low: number, high: number) => value >= low - slack && value <= high + slack
  if (seen(star.x, area.left, area.right) && seen(star.y, area.top, area.bottom)) return null
  const cx = (area.left + area.right) / 2
  const cy = (area.top + area.bottom) / 2
  const dx = star.x - cx
  const dy = star.y - cy
  const halfW = (area.right - area.left) / 2
  const halfH = (area.bottom - area.top) / 2
  // How far along the ray the area's edge is: the nearer of the two sides it can cross.
  const reach = Math.min(dx === 0 ? Infinity : halfW / Math.abs(dx), dy === 0 ? Infinity : halfH / Math.abs(dy))
  const x = cx + dx * reach
  const y = cy + dy * reach
  const edge = (value: number, low: number, high: number) => (value <= low + 0.5 ? 0 : value >= high - 0.5 ? 1 : 0.5)
  return { x, y, angle: Math.atan2(dy, dx), alignX: edge(x, area.left, area.right), alignY: edge(y, area.top, area.bottom) }
}
