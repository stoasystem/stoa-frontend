/*
 * The connection lines on the canvas (#121): every line the star map draws
 * between nebulae and between stars, in one place. `model/linkTiers.ts`
 * decides how strongly each is drawn; this module only turns that into
 * strokes. The Canvas 2D renderer calls it once for the lines, and once more
 * (`drawEdgeLabels`) for the names at the edge, over the stars (#138 D5).
 *
 *   far out   soft bridges between related nebulae of one galaxy, and a
 *             faint glow at the edges of the dark between two galaxies that
 *             share prerequisites; a focused nebula's bridges brighten, its
 *             bridges to other galaxies appear.
 *   closer    star-to-star lines of every star on screen, each tier fading
 *             in at its own zoom (#134); a line to another nebula fades out
 *             near its own star (direction only), and from the chosen
 *             nebula the nebula it leads to is named at the screen's edge
 *             when it is off screen -- with its subject when that is another one.
 *             On a sky of star clusters (#747, `scene.routeChapter`) only the
 *             lines inside one chapter of a cluster's route: a line to another
 *             cluster, subject or chapter waits for a star in focus (`quiet`).
 *   a star    chosen: its own lines, all four tiers, drawn to the other star.
 *
 * Names at the screen's edge (where a line or a bridge leads, #121, #136,
 * #138) are placed while the lines are drawn -- so star names keep clear of
 * them -- but painted last, over the stars (#138 D5): with `obstacles.labels`
 * they are handed back and the renderer paints them with `drawEdgeLabels`
 * after the stars and names; without it they are painted at once.
 *
 * Seam (#120): x wraps, `x mod 1`, galaxies on a ring. A line between two
 * points always takes the shorter way round (`shortestDx`), anchored on one
 * end's screen position, so it is right whichever copy of that end is
 * drawn. With `wrap`, every shape is also drawn one band to the left and
 * right, where the other copies are.
 */
import { haloInk, LABEL_TYPE, labelFont, readableInk, truncateLabel } from '@/features/starmap/render/labelType'
import { STAR_LOOKS } from '@/features/starmap/model/starMap'
import { linkWeight } from '@/features/starmap/model/links'
import {
  BRIDGE_FOCUSED,
  bridgeLook,
  galaxyHintLook,
  linkTier,
  starLineLook,
  TIER_WAITING,
  TIER_RECOMMENDED,
  type LinkTier,
  type LinkView,
  type NebulaBridge,
  type StarLine,
} from '@/features/starmap/model/linkTiers'
import { boxesOverlap, boxHitsCircle, edgeSpots, placeLabel, type Box, type Circle, type Segment } from '@/features/starmap/render/labels'
import { ditherHaze } from '@/features/starmap/render/galaxy'
import { seededRandom } from '@/features/starmap/layout/layout'
import { PANORAMA, REVEAL } from '@/features/starmap/view/semanticZoom'
import type { FlatInk, LinkInk, SceneData, SceneFrame, StarMapTheme } from '@/features/starmap/render/types'
import { LINE_LOOK, lineScale, segmentLine } from '@/features/starmap/render/constellations'
import { crispWidth } from '@/features/starmap/render/glyph'
import {
  bundleCubic,
  bundlePoint,
  cubicBounds,
  cubicLength,
  cubicSegments,
  pointAt,
  shiftCubic,
  straightCubic,
  trimCubic,
  type Cubic,
} from '@/features/starmap/render/pathShapes'

/**
 * The inks, as the `--starmap-link-*` / `--starmap-bridge` sky tokens define
 * them (`src/styles/brand-tokens.css`); used until the theme is read.
 */
export const LINK_INK: LinkInk = {
  recommended: 'rgba(212, 176, 106, 0.95)',
  inProgress: 'rgba(255, 255, 255, 0.62)',
  walked: 'rgba(212, 176, 106, 0.36)',
  waiting: 'rgba(255, 255, 255, 0.32)',
  bridge: 'rgba(170, 190, 255, 0.12)',
}

/** Stroke shapes, CSS px. */
export const LINE = {
  width: { 1: 2.8, 2: 2.2, 3: 1.6, 4: 1.6 } as Record<LinkTier, number>,
  /** Tier 4: dashed. */
  dash: [4, 4] as readonly number[],
  /** 卡 136：跨学科先修线，细虚线。 */
  crossWidth: 1.2,
  crossDash: [3, 5] as readonly number[],
  /** A line leaving the chosen nebula fades out over this share of its radius on screen, at least `fadeMin` px. */
  fade: 0.4,
  fadeMin: 48,
} as const

/**
 * The waiting web far out (#109, #138 D1). Two rules decide whether a
 * prerequisite into a waiting star is drawn, and on a map of a dozen points
 * neither reaches it: the panorama's bridges have already faded out
 * (`REVEAL.linesNear`, by glyph size, and a sparse map's glyphs are large at
 * its farthest zoom), while tier 4 waits for a star to be in focus. The
 * points are then drawn with nothing between them at all, though most of
 * them are waiting. Wherever the stars are still dots and the bridges are
 * gone, tier 4 keeps this much of its ink -- a dashed hint of the web, in
 * tier 4's own ink and dashes -- and hands back to the focus rule as the
 * dots give way to glyphs.
 */
export const WAITING_WEB = 0.75

/** How much of tier 4's ink the waiting web keeps this frame: nothing while the bridges carry the panorama. */
export function waitingWebHint(frame: Pick<SceneFrame, 'dotBlend' | 'lineReveal'>): number {
  const gap = Math.max(0, Math.min(1, frame.dotBlend)) * (1 - Math.max(0, Math.min(1, frame.lineReveal.bridges)))
  return WAITING_WEB * gap
}

/** A bridge between nebulae: trimmed this far into each cloud (share of radius), its width, and its soft passes. */
export const BRIDGE = {
  trim: 0.55,
  /** Share of the smaller radius, clamped. */
  width: 0.45,
  minWidth: 10,
  maxWidth: 56,
  /** Beads of light along it: spaced this share of its width apart, at most this many, each this share of the ink. */
  spacing: 0.35,
  maxBeads: 48,
  beadAlpha: 0.6,
  /** Where it runs through a third nebula's core. */
  inside: 0.25,
  /** Clouds closer than this (px, rim to rim after the trim) need no bridge: they touch. */
  minLength: 28,
} as const

/** The glow between two galaxies: how far into the gap it reaches (share of the gap) and how tall (share of the galaxy). */
export const HINT = { offset: 0.16, rx: 0.3, ry: 0.32, alpha: 1.6 } as const

/** A dragged star's lines, lit (#136): this wide, in the in-progress ink at this strength (gold into the recommended star). */
const DRAG_LINE_WIDTH = 1.6
const DRAG_LINE_INK = 1.4

/**
 * What the lines took in the last frame (tests, and the acceptance count of
 * #121). `bridgeLabels`: off-screen ends of a focused nebula's bridges to
 * other galaxies named at the edge (#138 D3).
 */
export type LinkStats = {
  bridges: number
  hints: number
  lines: number
  labels: number
  dragLabels: number
  bridgeLabels: number
  flows: number
  /** 卡 139 补：选中（或拖着）的星的关系弯线，一条一项。 */
  relations?: readonly RelationCurve[]
}

/** A name at the screen's edge (or beside a line): where its text goes, the box it holds, how strongly it is drawn. */
export type EdgeLabel = { text: string; x: number; y: number; box: Box; alpha: number }

/**
 * The stars on screen an edge name should keep clear of (#144 B4): `key` (the
 * recommended stars, those in progress, the gold path's, the star in focus,
 * a dragged star's linked stars) never while another place is free; `other`
 * only when nothing else is free.
 */
export type EdgeStars = { key: readonly Circle[]; other: readonly Circle[] }

/**
 * The obstacles names must keep clear of: the renderer's own lists, added to.
 * With `labels`, the edge names are placed (their boxes go into `boxes`) and
 * handed back here to be painted later, over the stars (#138 D5). `stars`:
 * the stars an edge name avoids (#144 B4), asked for only when a name is
 * placed; absent, edge names ignore the stars.
 */
export type LinkObstacles = {
  segments: Segment[]
  boxes: Box[]
  labels?: EdgeLabel[]
  stars?: () => EdgeStars
  keep?: readonly Box[]
  /** Where the leads' curves (`layoutLeads`) run, if apart from `segments`. */
  curves?: Segment[]
}

/** 卡 136：选中星的环与星名留出的地方，边上的去向名不压上去；星名框按星下方这么宽、这么高估。 */
export const FOCUS_KEEP = { nameHalfPx: 90, nameBelowPx: 36, sideSteps: [16, 40, 64] } as const

/**
 * The first of `spots` (in order of preference) clear of every placed name
 * (#144 B4): clear of the key stars too while one is, then of the others;
 * a spot over a key star only when every one is. `avoid` (the dragged star,
 * the focused nebula) is never covered. Its box goes into the obstacles.
 */
export function placeEdgeBox(spots: readonly Box[], obstacles: LinkObstacles, area: Box, avoid?: Circle): Box | null {
  const stars = obstacles.stars?.()
  // Only the stars along the spots can be under one.
  const reach = spots.reduce((u, b) => ({ x0: Math.min(u.x0, b.x0), y0: Math.min(u.y0, b.y0), x1: Math.max(u.x1, b.x1), y1: Math.max(u.y1, b.y1) }), {
    x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity,
  })
  const along = (c: Circle) => c.x + c.r > reach.x0 && c.x - c.r < reach.x1 && c.y + c.r > reach.y0 && c.y - c.r < reach.y1
  const key = stars ? stars.key.filter(along) : []
  const other = stars ? stars.other.filter(along) : []
  const cost = (box: Box) => {
    if (avoid && boxHitsCircle(box, avoid)) return Infinity
    if (obstacles.keep?.some((kept) => boxesOverlap(box, kept))) return Infinity
    let sum = 0
    for (const c of key) if (boxHitsCircle(box, c)) sum += REVEAL.edgeLabel.keyStarCost
    for (const c of other) if (boxHitsCircle(box, c)) sum += REVEAL.edgeLabel.starCost
    return sum
  }
  const box = placeLabel(spots, { boxes: obstacles.boxes, circles: [], segments: [] }, area, cost)
  if (box) obstacles.boxes.push(box)
  return box
}

export type LinkOptions = {
  /** x wraps (#120): also draw each shape one band to either side. */
  wrap?: boolean
  /**
   * The glow between two galaxies as a dithered sprite for this ink (#138:
   * drawn this faint, a plain radial gradient shows rings of 8-bit steps).
   * Absent, or null: the plain gradient.
   */
  glowSprite?: (ink: string) => CanvasImageSource | null
  /**
   * 卡 139 L：星座天空里先修连线照星座连线的画法（卡 138 B）：星框、设备像素比、每颗星伸出多远、墨色。
   * 给出时两层描边、在星外留缝、按两端星的状态着色；不给时照旧。
   */
  look?: { box: number; dpr?: number; reach: (star: number) => number; ink: FlatInk }
  /** 卡 139 补：L3 至多写几颗同座相连星的名字（窄舞台），更远的同座关系并成一条带名字的线。 */
  ownNames?: number
}

/** Size (px) of the dithered glow sprite between galaxies. */
export const GLOW_SPRITE_PX = 256

/** Stops of the glow's fade from its middle to its rim: `1 - smoothstep`, flat at both ends. */
export const GLOW_STOPS = 12

/** The glow's alpha at `t` (0 middle .. 1 rim): falls smoothly and meets the rim flat, so the rim leaves no edge. */
export function glowProfile(t: number): number {
  const u = Math.max(0, Math.min(1, t))
  return 1 - u * u * (3 - 2 * u)
}

/**
 * Paint the glow between galaxies into `canvas` (`GLOW_SPRITE_PX` square):
 * the ink's colour, opaque at the middle, fading to nothing at the rim by
 * `glowProfile` (the old linear fade met the dark at an angle and its rim
 * read as a circle), with triangular dither on its alpha sized to the levels
 * it has once drawn at the ink's own alpha (#137's `PANORAMA.dither`, as for
 * the galaxy haze), so its fade has no rings either.
 */
export function paintGlowSprite(canvas: HTMLCanvasElement, ink: string): void {
  const size = GLOW_SPRITE_PX
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const half = size / 2
  const glow = ctx.createRadialGradient(half, half, 0, half, half, half)
  const opaque = 1 / Math.max(1e-3, inkAlpha(ink))
  for (let k = 0; k <= GLOW_STOPS; k += 1) glow.addColorStop(k / GLOW_STOPS, fade(ink, opaque * glowProfile(k / GLOW_STOPS)))
  ctx.clearRect(0, 0, size, size)
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(half, half, half, 0, Math.PI * 2)
  ctx.fill()
  const image = typeof ctx.getImageData === 'function' ? ctx.getImageData(0, 0, size, size) : undefined
  if (image?.data) {
    ditherHaze(image.data, glowDitherAmplitude(ink), seededRandom(5113))
    ctx.putImageData(image, 0, 0)
  }
}

/** How far (alpha levels of the sprite) the glow's dither reaches: `PANORAMA.dither` levels as drawn, at the ink's alpha. */
export function glowDitherAmplitude(ink: string): number {
  return PANORAMA.dither / Math.max(0.02, inkAlpha(ink))
}

/** The alpha of an ink (`#RRGGBB`: 1). */
export function inkAlpha(color: string): number {
  const value = color.trim()
  if (value.startsWith('#')) return 1
  const parts = value.match(/[\d.]+/g)?.map(Number) ?? []
  return parts.length >= 4 ? Math.max(0, Math.min(1, parts[3])) : 1
}

/** An arrow pointing along `(dx, dy)` (screen y down). */
export function arrowFor(dx: number, dy: number): string {
  return dy < 0 ? (dx < 0 ? '↖' : '↗') : (dx < 0 ? '↙' : '↘')
}

/** 卡 139 补：屏幕边上的名字（去向弯线的、拖动时去处的）照 labelType.ts 的 edge 字型：正文字族 13 / 500。 */
const LABEL_FONT = (theme: StarMapTheme) => labelFont(LABEL_TYPE.edge, theme.fonts?.body ?? theme.fontFamily)

/** Paint one edge name: a patch of sky, the text over a sky halo, in an ink that keeps 4.5:1 against the sky. */
function paintEdgeLabel(ctx: CanvasRenderingContext2D, label: EdgeLabel, theme: StarMapTheme) {
  ctx.globalAlpha = label.alpha
  ctx.fillStyle = theme.sky
  ctx.fillRect(label.box.x0, label.box.y0, label.box.x1 - label.box.x0, label.box.y1 - label.box.y0)
  ctx.lineJoin = 'round'
  ctx.lineWidth = LABEL_TYPE.halo.widthPx
  ctx.strokeStyle = haloInk(theme.sky)
  ctx.strokeText(label.text, label.x, label.y)
  ctx.fillStyle = readableInk(theme.textBody, theme.sky)
  ctx.fillText(label.text, label.x, label.y)
}

/**
 * Paint the edge names `drawLinks` placed (#138 D5): the renderer's second
 * call into this module, after the stars and their names, so a name at the
 * edge is never under a star. Returns how many it painted.
 */
export function drawEdgeLabels(ctx: CanvasRenderingContext2D, labels: readonly EdgeLabel[], theme: StarMapTheme): number {
  if (labels.length === 0) return 0
  ctx.save()
  ctx.font = LABEL_FONT(theme)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.setLineDash([])
  for (const label of labels) paintEdgeLabel(ctx, label, theme)
  ctx.restore()
  return labels.length
}

/** Hand a placed name to the renderer (`obstacles.labels`), or paint it now. */
function emitLabel(ctx: CanvasRenderingContext2D, label: EdgeLabel, theme: StarMapTheme, obstacles: LinkObstacles) {
  if (obstacles.labels) obstacles.labels.push(label)
  else paintEdgeLabel(ctx, label, theme)
}

/**
 * 卡 139 补：屏幕边上的一个去处名：名字和星名一样截到 22 个字符（labelType.ts），
 * 跨学科时后面照写「 · 学科」，去处在哪个学科总读得到。
 */
function edgeName(name: string, subject: string | undefined): string {
  return `${truncateLabel(name)}${subject ? ` · ${subject}` : ''}`
}

/** `text` cut with an ellipsis to fit `max` px in the context's font. */
function fitText(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  let out = text
  while (ctx.measureText(out).width > max && out.length > 5) out = `${out.slice(0, -2)}…`
  return out
}

/**
 * Place a name at the screen's edge where the ray from `(fx, fy)` along
 * `(dx, dy)` leaves the area between the page's controls -- else slid along
 * that edge until it is free, never over `avoid` (the dragged star, the
 * focused nebula). Its box goes into the obstacles. Null: nowhere free.
 */
function placeAtEdge(
  ctx: CanvasRenderingContext2D,
  text: string,
  fx: number,
  fy: number,
  dx: number,
  dy: number,
  frame: SceneFrame,
  obstacles: LinkObstacles,
  alpha: number,
  avoid?: Circle,
): EdgeLabel | null {
  const { width, height } = frame.viewport
  const top = frame.viewport.top ?? 0
  const bottom = height - (frame.viewport.bottom ?? 0)
  const area: Box = { x0: 0, y0: top, x1: width, y1: bottom }
  const hitX = dx > 0 ? (width - 16 - fx) / dx : dx < 0 ? (16 - fx) / dx : Infinity
  const hitY = dy > 0 ? (bottom - 24 - fy) / dy : dy < 0 ? (top + 16 - fy) / dy : Infinity
  const hit = Math.min(hitX, hitY)
  if (!(hit > 0) || !Number.isFinite(hit)) return null
  const fitted = fitText(ctx, text, Math.min(220, width - 40))
  const half = ctx.measureText(fitted).width / 2 + 8
  const x = fx + dx * hit
  const y = fy + dy * hit
  // At a side the name slides up and down that side; at the top or bottom, along it.
  const box = placeEdgeBox(edgeSpots(x, y, half, area, hitY <= hitX), obstacles, area, avoid)
  if (!box) return null
  return { text: fitted, x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2, box, alpha }
}

/** `xb - xa` the shorter way round a band of width 1: in [-0.5, 0.5). */
export function shortestDx(xa: number, xb: number): number {
  return ((((xb - xa + 0.5) % 1) + 1) % 1) - 0.5
}

/** A soft bridge's axis between two nebula discs on screen, trimmed into each cloud; null if they are too close. */
export function bridgeAxis(a: Circle, b: Circle): Segment | null {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const d = Math.hypot(dx, dy)
  const ra = a.r * BRIDGE.trim
  const rb = b.r * BRIDGE.trim
  if (d <= ra + rb + BRIDGE.minLength) return null
  return { x0: a.x + (dx / d) * ra, y0: a.y + (dy / d) * ra, x1: b.x - (dx / d) * rb, y1: b.y - (dy / d) * rb }
}

type Hint = { a: number; b: number; nebulae: [number[], number[]] }

type Prepared = {
  lines: StarLine[]
  /** Galaxy of each nebula, or -1 (not one sky). */
  galaxyOf: Int16Array
  bridges: NebulaBridge[]
  hints: Hint[]
}

const prepared = new WeakMap<SceneData, Prepared>()

function prepare(scene: SceneData): Prepared {
  const hit = prepared.get(scene)
  if (hit) return hit
  const galaxyOf = new Int16Array(scene.nebulae.length).fill(-1)
  scene.galaxies?.forEach((galaxy, g) => galaxy.nebulae.forEach((n) => (galaxyOf[n] = g)))
  const recommended = new Set(scene.recommendations ?? (scene.recommended >= 0 ? [scene.recommended] : []))
  const lines: StarLine[] = []
  for (const { from, to } of scene.starLinks) {
    if (from === to || from < 0 || to < 0 || from >= scene.count || to >= scene.count) continue
    const line: StarLine = {
      from,
      to,
      fromNebula: scene.nebula[from],
      toNebula: scene.nebula[to],
      tier: linkTier(STAR_LOOKS[scene.state[from]], STAR_LOOKS[scene.state[to]], recommended.has(to)),
    }
    const [ga, gb] = [galaxyOf[line.fromNebula] ?? -1, galaxyOf[line.toNebula] ?? -1]
    if (ga >= 0 && gb >= 0 && ga !== gb) line.crossSubject = true
    // A sky of star clusters (#747): a line leaving its cluster, or its chapter, waits for its star to be in focus.
    const chapter = scene.routeChapter
    if (chapter && (line.fromNebula !== line.toNebula || chapter[from] !== chapter[to])) line.quiet = true
    lines.push(line)
  }
  const bridges: NebulaBridge[] = scene.links.map((link) => ({
    ...link,
    crossGalaxy: galaxyOf[link.a] >= 0 && galaxyOf[link.b] >= 0 && galaxyOf[link.a] !== galaxyOf[link.b],
  }))
  const hints = new Map<string, Hint>()
  for (const bridge of bridges) {
    if (!bridge.crossGalaxy) continue
    const [a, b] = [galaxyOf[bridge.a], galaxyOf[bridge.b]]
    const [ga, na, gb, nb] = a < b ? [a, bridge.a, b, bridge.b] : [b, bridge.b, a, bridge.a]
    const key = `${ga}:${gb}`
    const hint = hints.get(key) ?? { a: ga, b: gb, nebulae: [[], []] as [number[], number[]] }
    if (!hint.nebulae[0].includes(na)) hint.nebulae[0].push(na)
    if (!hint.nebulae[1].includes(nb)) hint.nebulae[1].push(nb)
    hints.set(key, hint)
  }
  const made = { lines, galaxyOf, bridges, hints: [...hints.values()] }
  prepared.set(scene, made)
  return made
}

/** `#RRGGBB` or `rgb[a]()` as rgba, its alpha multiplied by `alpha`. */
function fade(color: string, alpha: number): string {
  const value = color.trim()
  let [r, g, b, a] = [255, 255, 255, 1]
  if (value.startsWith('#')) {
    const hex = value.length === 4 ? value.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3') : value
    ;[r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))
  } else {
    const parts = value.match(/[\d.]+/g)?.map(Number) ?? []
    if (parts.length >= 3) [r, g, b] = parts
    if (parts.length >= 4) a = parts[3]
  }
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, a * alpha))})`
}

/**
 * 卡 139 L：一条先修连线照卡 138 B 的线条语言画：底层背景色描边，上层颜色按两端星的状态：
 * 有未解锁一端暗灰，可学亮灰，点亮通往学习中淡金底上金段按进度推进，两端点亮金。
 * 任何状态都是点线，比星座连线细一档（LINE_LOOK.link），不会被看成星座本身。线从 p 那端画起，画了 length，整段长 full。
 */
function strokeStarLine(
  ctx: CanvasRenderingContext2D,
  scene: SceneData,
  line: StarLine,
  p: number,
  ink: FlatInk,
  paint: (colour: string) => string | CanvasGradient,
  lw: (px: number) => number,
  k: number,
  at: { x0: number; y0: number; ux: number; uy: number; length: number; full: number },
) {
  const { x0, y0, ux, uy, length, full } = at
  const run = (from: number, to: number) => {
    ctx.beginPath()
    ctx.moveTo(x0 + ux * from, y0 + uy * from)
    ctx.lineTo(x0 + ux * to, y0 + uy * to)
    ctx.stroke()
  }
  const thin = (px: number) => lw(px * LINE_LOOK.link.share)
  const state = segmentLine(scene.state, scene.progress, line.from, line.to)
  ctx.setLineDash([])
  ctx.strokeStyle = paint(ink.lineHalo)
  ctx.lineWidth = thin(LINE_LOOK.halo)
  run(0, length)
  ctx.setLineDash(LINE_LOOK.link.dash.map((d) => d * k))
  if (state.look === 'progress') {
    ctx.strokeStyle = paint(ink.lineProgress)
    ctx.lineWidth = thin(LINE_LOOK.progressTrack)
    run(0, length)
    // 金段从点亮的一端起占整段的 fraction；从 p 画起时点亮的一端可能在远端。
    const litAtP = state.towardA ? p !== line.from : p === line.from
    const [from, to] = litAtP ? [0, state.fraction * full] : [(1 - state.fraction) * full, full]
    const a = Math.max(0, from)
    const b = Math.min(length, to)
    if (b > a) {
      ctx.strokeStyle = paint(ink.lineWalked)
      ctx.lineWidth = thin(LINE_LOOK.progress)
      run(a, b)
    }
    return
  }
  ctx.strokeStyle = paint(state.look === 'lit' ? ink.lineWalked : state.look === 'ready' ? ink.lineReady : ink.lineLocked)
  ctx.lineWidth = thin(state.look === 'lit' ? LINE_LOOK.lit : state.look === 'ready' ? LINE_LOOK.ready : LINE_LOOK.locked)
  run(0, length)
}

const inkOf = (ink: LinkInk, tier: LinkTier) =>
  tier === TIER_RECOMMENDED ? ink.recommended : tier === 2 ? ink.inProgress : tier === 3 ? ink.walked : ink.waiting

/**
 * Draw every connection line of this frame. Shapes names must avoid go into
 * `obstacles` (the bridges, the tier 1-2 lines and the focused star's lines,
 * and the boxes of the names this draws). Returns what it drew.
 */
export function drawLinks(
  ctx: CanvasRenderingContext2D,
  scene: SceneData,
  frame: SceneFrame,
  theme: StarMapTheme,
  obstacles: LinkObstacles,
  options: LinkOptions = {},
): LinkStats {
  const stats: LinkStats = { bridges: 0, hints: 0, lines: 0, labels: 0, dragLabels: 0, bridgeLabels: 0, flows: 0 }
  const ink = theme.links ?? LINK_INK
  const data = prepare(scene)
  const { width, height } = frame.viewport
  const view: LinkView = {
    bridges: frame.lineReveal.bridges,
    tiers: frame.lineReveal.tiers,
    star: frame.starFocus ?? 0,
    chosen: frame.chosenNebula,
    focusStar: frame.focusStar,
    dragStar: frame.drag?.star ?? -1,
    drag: frame.drag?.amount ?? 0,
  }
  const dragStar = view.dragStar ?? -1
  const drag = dragStar >= 0 ? (view.drag ?? 0) : 0
  // A path found (#489): its own lines are drawn over these (`drawPath`), and every
  // other line steps back as it does around a chosen star -- the same rule, eased in with the path.
  const giveWay = Math.max(0, Math.min(1, frame.path?.amount ?? 0))
  const onPath = frame.path ? new Set(frame.path.edges.map(({ from, to }) => `${from}:${to}`)) : null
  const lineView: LinkView = giveWay > 0 ? { ...view, star: Math.max(view.star, giveWay) } : view
  // How far a star is from its place (#136): a line between moved stars runs between where they are drawn.
  const offX = frame.drag?.offsetX
  const periods = options.wrap ? [0, -1, 1] : [0]
  const band = frame.scale
  const onScreen = (x0: number, y0: number, x1: number, y1: number, pad: number) =>
    Math.max(x0, x1) + pad > 0 && Math.min(x0, x1) - pad < width && Math.max(y0, y1) + pad > 0 && Math.min(y0, y1) - pad < height

  ctx.save()
  ctx.lineCap = 'round'
  ctx.setLineDash([])

  // ---- The panorama: bridges between nebulae, glows between galaxies ----
  if (view.bridges > 0) {
    const focus = frame.highlightNebula >= 0 ? frame.highlightNebula : frame.chosenNebula >= 0 ? frame.chosenNebula : (frame.hoveredNebula ?? -1)
    const cores: Circle[] = scene.nebulae.map((_, n) => ({ x: frame.nebulaX[n], y: frame.nebulaY[n], r: frame.nebulaR[n] * 0.6 }))
    const sprite = data.hints.length > 0 ? options.glowSprite?.(ink.bridge) ?? null : null

    for (const hint of data.hints) {
      const bridged = focus >= 0 && data.bridges.some((b) => b.crossGalaxy && (b.a === focus || b.b === focus) &&
        [data.galaxyOf[b.a], data.galaxyOf[b.b]].includes(hint.a) && [data.galaxyOf[b.a], data.galaxyOf[b.b]].includes(hint.b))
      const strength = galaxyHintLook(bridged, view) * (1 - giveWay)
      if (strength <= 0.001 || !scene.galaxies) continue
      let drawn = false
      for (const side of [0, 1] as const) {
        const own = scene.galaxies[side === 0 ? hint.a : hint.b]
        const other = scene.galaxies[side === 0 ? hint.b : hint.a]
        const dir = Math.sign(shortestDx((own.x0 + own.x1) / 2, (other.x0 + other.x1) / 2)) || 1
        const edge = dir > 0 ? own.x1 : own.x0
        const gap = Math.abs(shortestDx(edge, dir > 0 ? other.x0 : other.x1))
        const ys = hint.nebulae[side].map((n) => scene.nebulae[n].y)
        const cy = ys.reduce((sum, y) => sum + y, 0) / Math.max(1, ys.length)
        const rx = gap * HINT.rx * band
        const ry = Math.max(rx * 0.6, (own.y1 - own.y0) * HINT.ry * band)
        for (const k of periods) {
          const x = frame.ox + (edge + dir * gap * HINT.offset + k) * band
          const y = frame.oy + cy * band
          if (!onScreen(x - rx, y - ry, x + rx, y + ry, 0)) continue
          const alpha = Math.min(1, strength * HINT.alpha) * (own.dim ?? 1)
          if (sprite) {
            // The same fade, dithered once into a sprite: no rings of 8-bit steps (#138).
            ctx.globalAlpha = alpha * inkAlpha(ink.bridge)
            ctx.drawImage(sprite, x - rx, y - ry, rx * 2, ry * 2)
            drawn = true
            continue
          }
          ctx.save()
          ctx.translate(x, y)
          ctx.scale(rx, ry)
          const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
          glow.addColorStop(0, fade(ink.bridge, 1))
          glow.addColorStop(1, fade(ink.bridge, 0))
          ctx.globalAlpha = alpha
          ctx.fillStyle = glow
          ctx.beginPath()
          ctx.arc(0, 0, 1, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
          drawn = true
        }
      }
      if (drawn) stats.hints += 1
    }

    for (const bridge of data.bridges) {
      const strength = bridgeLook(bridge, focus, view) * (1 - giveWay)
      if (strength <= 0.001) continue
      const { a, b } = bridge
      const dx = shortestDx(scene.nebulae[a].x, scene.nebulae[b].x) * band
      const dim = Math.min(scene.nebulae[a].dim ?? 1, scene.nebulae[b].dim ?? 1)
      const others = cores.filter((_, n) => n !== a && n !== b)
      let drawn = false
      // One unit disc of light, scaled to each bead: a single gradient for the whole bridge.
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
      glow.addColorStop(0, fade(ink.bridge, 1))
      glow.addColorStop(0.5, fade(ink.bridge, 0.5))
      glow.addColorStop(1, fade(ink.bridge, 0))
      for (const k of periods) {
        const axis = bridgeAxis(
          { x: frame.nebulaX[a] + k * band, y: frame.nebulaY[a], r: frame.nebulaR[a] },
          { x: frame.nebulaX[a] + dx + k * band, y: frame.nebulaY[b], r: frame.nebulaR[b] },
        )
        const w = Math.max(BRIDGE.minWidth, Math.min(BRIDGE.maxWidth, Math.min(frame.nebulaR[a], frame.nebulaR[b]) * BRIDGE.width)) *
          (linkWeight(bridge.count).width / linkWeight(1).width)
        if (!axis || !onScreen(axis.x0, axis.y0, axis.x1, axis.y1, w)) continue
        // A row of soft beads of light: soft at the sides, fading in out of one
        // cloud and out into the next, so it melts into the star dust.
        const length = Math.hypot(axis.x1 - axis.x0, axis.y1 - axis.y0)
        const beads = Math.max(3, Math.min(BRIDGE.maxBeads, Math.ceil(length / (w * BRIDGE.spacing))))
        const shifted = k === 0 ? others : others.map((c) => ({ ...c, x: c.x + k * band }))
        ctx.fillStyle = glow
        for (let i = 0; i <= beads; i += 1) {
          const t = i / beads
          const envelope = Math.sin(Math.PI * t) ** 1.5
          if (envelope <= 0.01) continue
          const bx = axis.x0 + (axis.x1 - axis.x0) * t
          const by = axis.y0 + (axis.y1 - axis.y0) * t
          const r = (w / 2) * (0.6 + 0.4 * envelope)
          if (!onScreen(bx, by, bx, by, r)) continue
          const crossing = shifted.some((c) => Math.hypot(bx - c.x, by - c.y) < c.r) ? BRIDGE.inside : 1
          ctx.globalAlpha = Math.min(1, strength * envelope * crossing * dim * BRIDGE.beadAlpha)
          ctx.save()
          ctx.translate(bx, by)
          ctx.scale(r, r)
          ctx.beginPath()
          ctx.arc(0, 0, 1, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        }
        obstacles.segments.push(axis)
        drawn = true
      }
      if (drawn) stats.bridges += 1
      // A focused nebula's bridge into another galaxy whose far end is off
      // screen (a phone, #138 D3): the edge points to it, "↖ Trigonometry · Mathematics".
      if (bridge.crossGalaxy && focus >= 0 && (a === focus || b === focus)) {
        const far = a === focus ? b : a
        const fx = frame.nebulaX[focus]
        const fy = frame.nebulaY[focus]
        const ex = fx + shortestDx(scene.nebulae[focus].x, scene.nebulae[far].x) * band
        const ey = frame.nebulaY[far]
        const top = frame.viewport.top ?? 0
        const bottom = height - (frame.viewport.bottom ?? 0)
        if (ex >= 0 && ex <= width && ey >= top && ey <= bottom) continue
        const subject = scene.galaxies?.[data.galaxyOf[far]]?.name
        ctx.font = LABEL_FONT(theme)
        ctx.textBaseline = 'middle'
        ctx.textAlign = 'center'
        const text = `${arrowFor(ex - fx, ey - fy)} ${edgeName(scene.nebulae[far].name, subject)}`
        const own = { x: fx, y: fy, r: frame.nebulaR[focus] * 1.05 + 6 }
        const label = placeAtEdge(ctx, text, fx, fy, ex - fx, ey - fy, frame, obstacles, Math.min(1, strength / BRIDGE_FOCUSED), own)
        if (label) {
          emitLabel(ctx, label, theme, obstacles)
          stats.bridgeLabels += 1
        }
      }
    }
  }

  // ---- Closer in: lines between stars, each tier by zoom ----
  const figuredSky = Boolean(scene.figures?.length)
  const anyLines = view.tiers.some((tier) => tier > 0.001) || (view.star > 0.001 && view.focusStar >= 0) || drag > 0.001
  if (anyLines) {
    const trim = Math.max(frame.glyphSize * 0.5, frame.dotRadius * 2) + 2
    const flat = options.look
    const lk = flat ? lineScale(flat.box) : 1
    const lw = (px: number) => crispWidth(px * lk, flat?.dpr)
    const endTrim = (star: number) => (flat ? flat.reach(star) + LINE_LOOK.gap * lk : trim)
    const fadeOf = (n: number) => Math.max(LINE.fadeMin, (frame.nebulaR[n] ?? 0) * LINE.fade)
    /** Other nebulae a drawn line from the chosen one leads to: the strongest line to each, and (focused) where it runs. */
    const leadsTo = new Map<number, { strength: number; along: { x: number; y: number; ux: number; uy: number; d: number } | null }>()
    // 卡 139 补：星座天空里选中的星（没有选中时是拖着的星）的关系一律由一套弯线画（`drawRelations`），
    // 静止、拖动、缩放、动画中都一样：不再有直线，也不再有拖动时的亮白直线。
    const leadArea: Box = { x0: 0, y0: frame.viewport.top ?? 0, x1: width, y1: height - (frame.viewport.bottom ?? 0) }
    const relationStar = flat && figuredSky ? (view.focusStar >= 0 ? view.focusStar : drag > 0.001 ? dragStar : -1) : -1
    const relationAmount = relationStar < 0 ? 0 : relationStar === view.focusStar ? Math.max(view.star, relationStar === dragStar ? drag : 0) : drag
    const relations: Relation[] = []
    const ends: [number, number][] = []
    const web = waitingWebHint(frame) * (1 - giveWay)
    for (const line of data.lines) {
      if (onPath?.has(`${line.from}:${line.to}`)) continue
      // 卡 141：星座天空里不画通往别处星座的先修线，去向看第 1 级的树。
      if (figuredSky && line.fromNebula !== line.toNebula) continue
      if (relationStar >= 0 && (line.from === relationStar || line.to === relationStar)) {
        if (relationAmount > 0.001) relations.push({ line, other: line.from === relationStar ? line.to : line.from, unlock: line.from === relationStar })
        continue
      }
      const look = starLineLook(line, lineView)
      const { reach, lit } = look
      // The waiting web far out: tier 4 where neither the bridges nor the focus rule reach it (not a quiet line, #747).
      const strength = line.tier === TIER_WAITING && !line.quiet ? Math.max(look.strength, web) : look.strength
      if (strength <= 0.001) continue
      // Anchored on the dragged star, else the focused star, else on the end in the chosen nebula;
      // a line between two other nebulae is drawn from both ends, each fading out.
      ends.length = 0
      if (lit > 0) {
        ends.push(line.to === dragStar ? [line.to, line.from] : [line.from, line.to])
      } else if (view.focusStar >= 0 && (line.from === view.focusStar || line.to === view.focusStar)) {
        ends.push(line.to === view.focusStar ? [line.to, line.from] : [line.from, line.to])
      } else if (view.chosen >= 0 && (line.fromNebula === view.chosen || line.toNebula === view.chosen)) {
        ends.push(line.fromNebula === view.chosen ? [line.from, line.to] : [line.to, line.from])
      } else {
        ends.push([line.from, line.to])
        if (line.fromNebula !== line.toNebula) ends.push([line.to, line.from])
      }
      let drawn = false
      for (const [p, q] of ends) {
        const pNebula = scene.nebula[p]
        const qNebula = scene.nebula[q]
        const leaves = qNebula !== pNebula
        const px = frame.x[p]
        const py = frame.y[p]
        const qx = px + shortestDx(scene.mapX[p], scene.mapX[q]) * band + (offX ? offX[q] - offX[p] : 0)
        const qy = frame.y[q]
        const d = Math.hypot(qx - px, qy - py)
        const trimP = endTrim(p)
        const trimQ = endTrim(q)
        if (d <= trimP + trimQ) continue
        const ux = (qx - px) / d
        const uy = (qy - py) / d
        const full = d - trimP - trimQ
        const fadeLength = fadeOf(pNebula)
        const length = leaves ? Math.min(full, fadeLength + reach * Math.max(0, full - fadeLength)) : full
        const color = inkOf(ink, line.tier)
        const lineWidth = LINE.width[line.tier]
        let seen = false
        for (const k of periods) {
          const x0 = px + ux * trimP + k * band
          const y0 = py + uy * trimP
          const x1 = x0 + ux * length
          const y1 = y0 + uy * length
          if (!onScreen(x0, y0, x1, y1, 8)) continue
          const faded = leaves && reach < 0.999
          const paint = (colour: string): string | CanvasGradient => {
            if (!faded) return colour
            const gradient = ctx.createLinearGradient(x0, y0, x1, y1)
            gradient.addColorStop(0, fade(colour, 1))
            gradient.addColorStop(1, fade(colour, reach))
            return gradient
          }
          ctx.globalAlpha = Math.min(1, strength)
          if (flat) {
            strokeStarLine(ctx, scene, line, p, flat.ink, paint, lw, lk, { x0, y0, ux, uy, length, full })
          } else {
            // 卡 136：扁平，不画发光底。跨学科先修线是细虚线；星座天空里学习路线由星座连线承担，先修线一律细虚线。
            const thin = line.crossSubject === true || figuredSky
            ctx.setLineDash(line.tier === TIER_WAITING || thin ? [...(thin ? LINE.crossDash : LINE.dash)] : [])
            ctx.strokeStyle = paint(color)
            ctx.lineWidth = thin ? LINE.crossWidth : lineWidth
            ctx.beginPath()
            ctx.moveTo(x0, y0)
            ctx.lineTo(x1, y1)
            ctx.stroke()
          }
          if (lit > 0.001) {
            // A dragged star's line lights up whatever its tier: a bright solid
            // stroke over it (gold into the recommended star), eased in and out.
            ctx.setLineDash([])
            ctx.strokeStyle = line.tier === TIER_RECOMMENDED ? fade(ink.recommended, 1) : fade(ink.inProgress, DRAG_LINE_INK)
            ctx.globalAlpha = Math.min(1, lit)
            ctx.lineWidth = flat ? lw(LINE_LOOK.lit) : DRAG_LINE_WIDTH
            ctx.beginPath()
            ctx.moveTo(x0, y0)
            ctx.lineTo(x1, y1)
            ctx.stroke()
          }
          seen = true
          // Names keep clear of what carries the message now; the faint path
          // walked may run under them. The waiting web is the exception (#125):
          // far out it is the whole picture, and a name struck through by one
          // of its dashes reads as a mistake, so while it is lit it keeps
          // names clear like any other line that is carrying the message.
          if (strength >= 0.5 && (line.tier <= 2 || reach > 0 || (line.tier === TIER_WAITING && web > 0))) {
            obstacles.segments.push({ x0, y0, x1, y1 })
          }
        }
        if (!seen) continue
        drawn = true
        if (!leaves || view.chosen < 0 || (pNebula !== view.chosen && p !== view.focusStar)) continue
        const known = leadsTo.get(qNebula)
        // Across subjects even a faint direction names where it leads (#138 D2).
        const named = strength >= 0.5 || (line.crossSubject === true && strength >= 0.05)
        if (named && (!known || strength > known.strength || (reach > 0 && !known.along))) {
          leadsTo.set(qNebula, { strength, along: reach > 0 ? { x: px, y: py, ux, uy, d } : known?.along ?? null })
        }
      }
      if (drawn) stats.lines += 1
    }
    ctx.setLineDash([])

    // Where those lines lead: a nebula off screen is named at the edge, in
    // its direction; one in another galaxy also says which subject it is in.
    // While a star is dragged, its own destinations (below) take over.
    // One set of names at a time: the nebulae's in the first half of the
    // emphasis, the dragged star's destinations in the second, never both.
    const labelAlpha = Math.max(view.tiers[1] ?? 0, view.star) * Math.max(0, Math.min(1, 1 - 2 * drag))
    if (relations.length > 0 && flat) {
      const drawn = drawRelations(ctx, scene, frame, theme, data.galaxyOf, obstacles, relationStar, relations, {
        area: leadArea,
        alpha: Math.min(1, relationAmount),
        ink: flat.ink,
        ownNames: options.ownNames ?? Infinity,
        lw,
        k: lk,
        trim: endTrim,
      })
      stats.labels += drawn.labels
      stats.flows += drawn.flows
      stats.relations = drawn.curves
    }
    // 卡 140：星座天空不写别处星座的名字，去向看第 1 级的树。
    if (!figuredSky && leadsTo.size > 0 && labelAlpha > 0.01 && view.chosen >= 0) {
      const top = frame.viewport.top ?? 0
      const bottom = height - (frame.viewport.bottom ?? 0)
      const area: Box = { x0: 0, y0: top, x1: width, y1: bottom }
      const cx = frame.nebulaX[view.chosen]
      const cy = frame.nebulaY[view.chosen]
      ctx.font = LABEL_FONT(theme)
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      for (const n of [...leadsTo.keys()].sort((m, o) => leadsTo.get(o)!.strength - leadsTo.get(m)!.strength || m - o)) {
        const g = data.galaxyOf[n]
        const crosses = g >= 0 && g !== data.galaxyOf[view.chosen]
        const subject = crosses ? scene.galaxies?.[g]?.name : undefined
        const nx = cx + shortestDx(scene.nebulae[view.chosen].x, scene.nebulae[n].x) * band
        const ny = frame.nebulaY[n]
        const visible = nx >= 0 && nx <= width && ny >= top && ny <= bottom
        let text: string
        let at: { x: number; y: number }
        let horizontal = true
        let sides: { x: number; y: number }[] = []
        const along = leadsTo.get(n)!.along
        if (along && view.star >= 0.5) {
          // The star layer: the name rides on the star's own line, near the star -- the
          // screen's edge may be under the star's card.
          const t = Math.min(along.d * 0.5, 200)
          text = `${arrowFor(along.ux, along.uy)} ${edgeName(scene.nebulae[n].name, subject)}`
          const side = along.ux < 0 ? 1 : -1
          const beside = (off: number) => ({ x: along.x + along.ux * t - along.uy * off, y: along.y + along.uy * t + along.ux * off })
          at = beside(16 * side)
          // 压到选中星的环或星名时，离线远一点，或换到线的另一侧。
          sides = FOCUS_KEEP.sideSteps.flatMap((off) => [beside(off * side), beside(-off * side)]).slice(1)
        } else if (visible) {
          // On screen, its own name is drawn by it; another subject is said beside it.
          if (!subject) continue
          text = subject
          at = { x: nx, y: ny + Math.min(frame.nebulaR[n] * 0.6, 60) }
        } else {
          const dx = nx - cx
          const dy = ny - cy
          const hitX = dx > 0 ? (width - 16 - cx) / dx : dx < 0 ? (16 - cx) / dx : Infinity
          const hitY = dy > 0 ? (bottom - 24 - cy) / dy : dy < 0 ? (top + 16 - cy) / dy : Infinity
          const hit = Math.min(hitX, hitY)
          if (!(hit > 0) || !Number.isFinite(hit)) continue
          text = `${arrowFor(dx, dy)} ${edgeName(scene.nebulae[n].name, subject)}`
          at = { x: cx + dx * hit, y: cy + dy * hit }
          horizontal = hitY <= hitX
        }
        text = fitText(ctx, text, Math.min(220, width - 40))
        const half = ctx.measureText(text).width / 2 + 8
        // Clear of the key stars (#144 B4): slid along the edge it is at, or beside its line or nebula.
        const box = placeEdgeBox([at, ...sides].flatMap((p) => edgeSpots(p.x, p.y, half, area, horizontal)), obstacles, area)
        if (!box) continue
        emitLabel(ctx, { text, x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2, box, alpha: labelAlpha }, theme, obstacles)
        stats.labels += 1
      }
    }

    // A dragged star's linked stars off screen (#136 D6): they move too, their
    // lines run to the edge, and the edge names where they lead -- the
    // nebula, and its subject when that is another one ("↗ Waves · Physics").
    if (drag > 0.5 && frame.drag && relationStar < 0) {
      stats.dragLabels = drawDragDestinations(ctx, scene, frame, theme, data.galaxyOf, obstacles, Math.min(1, 2 * drag - 1))
    }
  }

  ctx.restore()
  return stats
}

/**
 * 卡 139 补：选中星通往画面外别的星座的线（去向线）。每个去处一条二次贝塞尔弯线，从星连到它在屏幕边上的名字；
 * 都往同一侧弯（行进方向的左侧），弯多少挑第一个不穿过名字、别的星和别的去向线的；名字沿屏幕边排开，彼此不压，
 * 离屏幕边至少 `margin`。虚线慢慢朝去处流动（`flowPxPerS`），减少动态时不动。
 */
export const LEAD = { margin: 16, bows: [0.16, 0.26, 0.36, 0.08], flowPxPerS: 14, samples: 16, clearPx: 6, endGap: 4 } as const

export type LeadInput = { key: number; x: number; y: number; ux: number; uy: number; half: number }
export type LeadLayout = { key: number; box: Box; curve: { x0: number; y0: number; cx: number; cy: number; x1: number; y1: number } }

const inside = (x: number, y: number, area: Box) => x >= area.x0 && x <= area.x1 && y >= area.y0 && y <= area.y1

/** A point of a quadratic curve at `t`. */
export function quadAt(c: LeadLayout['curve'], t: number): { x: number; y: number } {
  const u = 1 - t
  return { x: u * u * c.x0 + 2 * u * t * c.cx + t * t * c.x1, y: u * u * c.y0 + 2 * u * t * c.cy + t * t * c.y1 }
}

/**
 * Where each lead's name goes and how its curve runs. `area` is the room between the page's
 * controls; the names keep `LEAD.margin` inside it and clear of `obstacles` (placed names, the
 * page's panels, the key stars), and their boxes and the curves go into `obstacles`.
 */
export function layoutLeads(leads: readonly LeadInput[], area: Box, obstacles: LinkObstacles, circles: readonly Circle[], walls: readonly Box[] = []): LeadLayout[] {
  const m = LEAD.margin
  // edgeSpots keeps a box 12 inside the area it is given across, 2 up and down: the rest makes the margin.
  const room: Box = { x0: area.x0 + m - 12, y0: area.y0 + m - 2, x1: area.x1 - m + 12, y1: area.y1 - m + 2 }
  const inner: Box = { x0: area.x0 + m, y0: area.y0 + m, x1: area.x1 - m, y1: area.y1 - m }
  const order = [...leads].sort((a, b) => Math.atan2(a.uy, a.ux) - Math.atan2(b.uy, b.ux) || a.key - b.key)
  const curves: { x: number; y: number }[][] = []
  const out: LeadLayout[] = []
  for (const lead of order) {
    const hitX = lead.ux > 0 ? (inner.x1 - lead.x) / lead.ux : lead.ux < 0 ? (inner.x0 - lead.x) / lead.ux : Infinity
    const hitY = lead.uy > 0 ? (inner.y1 - lead.y) / lead.uy : lead.uy < 0 ? (inner.y0 - lead.y) / lead.uy : Infinity
    let hit = Math.min(hitX, hitY)
    if (!(hit > 0) || !Number.isFinite(hit)) continue
    let horizontal = hitY <= hitX
    // A panel of the page's (the star's card) in the way: its face is the edge, the name `margin` short of it.
    let inset = { x: 0, y: 0 }
    for (const wall of walls) {
      const entry = rayEntry(lead, wall)
      if (!entry || entry.t >= hit) continue
      hit = entry.t
      horizontal = entry.horizontal
      inset = horizontal ? { x: 0, y: -Math.sign(lead.uy) * (m + 12) } : { x: -Math.sign(lead.ux) * (m + lead.half), y: 0 }
    }
    const box = placeEdgeBox(edgeSpots(lead.x + lead.ux * hit + inset.x, lead.y + lead.uy * hit + inset.y, lead.half, room, horizontal), obstacles, room)
    if (!box) continue
    // The curve ends just short of the name's side that faces the star.
    const midX = (box.x0 + box.x1) / 2
    const midY = (box.y0 + box.y1) / 2
    const end = horizontal
      ? { x: midX, y: lead.uy < 0 ? box.y1 + LEAD.endGap : box.y0 - LEAD.endGap }
      : { x: lead.ux > 0 ? box.x0 - LEAD.endGap : box.x1 + LEAD.endGap, y: midY }
    const dx = end.x - lead.x
    const dy = end.y - lead.y
    const length = Math.hypot(dx, dy)
    if (length < 1) continue
    // Always to the left of the way it goes; how far, the first that runs clear.
    // The places kept clear, but the one round the star it starts from.
    const avoid = [...obstacles.boxes, ...(obstacles.keep ?? []).filter((kept) => !inside(lead.x, lead.y, kept))]
    const nx = -dy / length
    const ny = dx / length
    const tries = [...LEAD.bows.map((b) => b), ...LEAD.bows.map((b) => -b)]
    let best: { curve: LeadLayout['curve']; cost: number } | null = null
    for (const [k, bow] of tries.entries()) {
      const curve = { x0: lead.x, y0: lead.y, cx: (lead.x + end.x) / 2 + nx * bow * length, cy: (lead.y + end.y) / 2 + ny * bow * length, x1: end.x, y1: end.y }
      // Bowing the other way only to get clear: it costs a little, so it never wins a tie.
      const cost = leadCost(curve, box, avoid, circles, curves) + (k >= LEAD.bows.length ? 0.5 : 0)
      if (!best || cost < best.cost) best = { curve, cost }
      if (cost === 0) break
    }
    const curve = best!.curve
    const points = Array.from({ length: LEAD.samples + 1 }, (_, i) => quadAt(curve, i / LEAD.samples))
    curves.push(points)
    for (let i = 1; i < points.length; i += 1) (obstacles.curves ?? obstacles.segments).push({ x0: points[i - 1].x, y0: points[i - 1].y, x1: points[i].x, y1: points[i].y })
    out.push({ key: lead.key, box, curve })
  }
  return out
}

/** Where a ray from a lead first enters `wall`, and whether through its top or bottom face; null if it misses. */
function rayEntry(lead: LeadInput, wall: Box): { t: number; horizontal: boolean } | null {
  let enter = -Infinity
  let leave = Infinity
  let horizontal = false
  for (const [p, d, lo, hi, flat] of [
    [lead.x, lead.ux, wall.x0, wall.x1, false],
    [lead.y, lead.uy, wall.y0, wall.y1, true],
  ] as const) {
    if (Math.abs(d) < 1e-9) {
      if (p < lo || p > hi) return null
      continue
    }
    const a = (lo - p) / d
    const b = (hi - p) / d
    const near = Math.min(a, b)
    if (near > enter) {
      enter = near
      horizontal = flat
    }
    leave = Math.min(leave, Math.max(a, b))
  }
  return enter > 0 && enter <= leave ? { t: enter, horizontal } : null
}

/** How much a curve runs through: placed names but its own, stars, other curves (point by point). */
function leadCost(curve: LeadLayout['curve'], own: Box, boxes: readonly Box[], circles: readonly Circle[], curves: readonly { x: number; y: number }[][]): number {
  let cost = 0
  const pad = LEAD.clearPx
  for (let i = 1; i < LEAD.samples; i += 1) {
    const p = quadAt(curve, i / LEAD.samples)
    for (const b of boxes) if (b !== own && p.x > b.x0 - pad && p.x < b.x1 + pad && p.y > b.y0 - pad && p.y < b.y1 + pad) cost += 1
    for (const c of circles) if (Math.hypot(p.x - c.x, p.y - c.y) < c.r + pad) cost += 1
    for (const other of curves) if (other.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < pad)) cost += 1
  }
  return cost
}

/** A path found (#489): its two kinds of line, the arrow on the chain, and the glow round a missing star. */
export const PATH = {
  /** The glow round a missing star: this many times its drawn radius, at least `glowMin` px, at this strength. */
  glow: 2.6,
  glowMin: 14,
  glowAlpha: 0.55,
  /** 卡 136：发光改为扁平环，半径占原发光半径的比例与线宽。 */
  ring: { share: 0.6, width: 1.2 },
  /** The chain from the first missing star to the target: gold, a little under tier 1's width; 卡 136 起不再垫光晕。 */
  main: { width: 2 },
  /**
   * The side branches leading into it: not drawn at rest -- the glow round
   * each missing star already says which are missing. Only the star in focus
   * or under the pointer shows its own, at this width and strength, eased in
   * and out with the pointer's lift.
   */
  side: { width: 1.5, alpha: 0.8 },
  /**
   * The arrowhead halfway along each line of the chain, pointing the way to
   * walk: half its length (px) and its stroke; none on a line drawn shorter
   * than `minLength` px, where it would sit on the glows at both ends.
   */
  arrow: { size: 5, width: 1.8, minLength: 40 },
  /** A curve is kept clear of names as this many straight pieces. */
  pieces: 6,
} as const

/**
 * The line of a path's prerequisite `from -> to` on screen (#489), whole,
 * star centre to star centre: anchored on the star it leads into, the shorter
 * way round the ring (#120). Inside one nebula a straight line; between two a
 * curve pulled toward a bundle point on each nebula's side facing the other
 * (`bundlePoint`, `bundleCubic`), so the lines between the same two nebulae
 * share one trunk.
 */
export function pathCurve(scene: SceneData, frame: SceneFrame, from: number, to: number): { curve: Cubic; straight: boolean } {
  const band = frame.scale
  const b = { x: frame.x[to], y: frame.y[to] }
  const a = { x: b.x + shortestDx(scene.mapX[to], scene.mapX[from]) * band, y: frame.y[from] }
  const na = scene.nebula[from]
  const nb = scene.nebula[to]
  if (na === nb) return { curve: straightCubic(a, b), straight: true }
  // Each nebula's centre where it is on screen beside its own star: the seam is crossed the same way.
  const ca = { x: a.x + shortestDx(scene.mapX[from], scene.nebulae[na].x) * band, y: frame.nebulaY[na] }
  const cb = { x: b.x + shortestDx(scene.mapX[to], scene.nebulae[nb].x) * band, y: frame.nebulaY[nb] }
  const pa = bundlePoint(ca, frame.nebulaR[na], cb)
  const pb = bundlePoint(cb, frame.nebulaR[nb], ca)
  return { curve: bundleCubic(a, pa, pb, b), straight: false }
}

function strokeShape(ctx: CanvasRenderingContext2D, [p0, p1, p2, p3]: Cubic, straight: boolean) {
  ctx.beginPath()
  ctx.moveTo(p0.x, p0.y)
  if (straight) ctx.lineTo(p3.x, p3.y)
  else ctx.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y)
  ctx.stroke()
}

/** The arrowhead halfway along a line of the chain, pointing to the star it leads into. */
function strokeArrow(ctx: CanvasRenderingContext2D, curve: Cubic) {
  const m = pointAt(curve, 0.5)
  const before = pointAt(curve, 0.48)
  const after = pointAt(curve, 0.52)
  const d = Math.hypot(after.x - before.x, after.y - before.y)
  if (d < 1e-6) return
  const ux = (after.x - before.x) / d
  const uy = (after.y - before.y) / d
  const s = PATH.arrow.size
  ctx.lineWidth = PATH.arrow.width
  ctx.beginPath()
  ctx.moveTo(m.x - ux * s * 0.6 - uy * s, m.y - uy * s * 0.6 + ux * s)
  ctx.lineTo(m.x + ux * s * 0.6, m.y + uy * s * 0.6)
  ctx.lineTo(m.x - ux * s * 0.6 + uy * s, m.y - uy * s * 0.6 - ux * s)
  ctx.stroke()
}

/**
 * A path to a star found from Ask (#489, #488 point 2): a layer of its own
 * over every other line (`drawLinks`, which lets them step back), outside the
 * four tiers, in the recommended tier's gold, from star to star whatever the
 * zoom, never faded out as a line leaving a nebula is.
 *
 *   the chain   from the first missing star to the target: brightest, over a
 *               narrow warm halo, an arrowhead halfway along each line
 *               pointing the way to walk; its steps are numbered beside the
 *               stars (`render/pathSteps.ts`, placed with the names).
 *   the sides   the branches leading into it: hidden at rest; the star in
 *               focus or under the pointer shows its own (`reveal`), under
 *               the chain. Each missing star's glow says it is missing.
 *
 * A line inside one nebula is straight; one between two nebulae is a curve
 * bundled with the others between the same two (`pathCurve`), so a far
 * star's many prerequisites read as a few trunks. Each missing star gets a
 * soft ring of the same gold round it, under its glyph. Names keep clear of
 * the lines (a curve as `PATH.pieces` straight pieces); the chain's pieces
 * also go into `obstacles.chain`, for the step badges.
 */
export function drawPath(
  ctx: CanvasRenderingContext2D,
  scene: SceneData,
  frame: SceneFrame,
  theme: StarMapTheme,
  obstacles: Pick<LinkObstacles, 'segments'> & { chain?: Segment[] },
  options: Pick<LinkOptions, 'wrap'> & {
    /**
     * How far star `i`'s side branches are shown, 0..1: the renderer's eased
     * hover lift. Absent: 1 for the star in focus or under the pointer, else 0.
     */
    reveal?: (i: number) => number
  } = {},
): { lines: number; glows: number; curves: number; sides: number } {
  const stats = { lines: 0, glows: 0, curves: 0, sides: 0 }
  const path = frame.path
  const amount = Math.max(0, Math.min(1, path?.amount ?? 0))
  if (!path || amount <= 0.001) return stats
  const ink = (theme.links ?? LINK_INK).recommended
  const { width, height } = frame.viewport
  const periods = options.wrap ? [0, -1, 1] : [0]
  const band = frame.scale
  const onScreen = (x0: number, y0: number, x1: number, y1: number, pad: number) =>
    Math.max(x0, x1) + pad > 0 && Math.min(x0, x1) - pad < width && Math.max(y0, y1) + pad > 0 && Math.min(y0, y1) - pad < height
  const radius = Math.max(frame.glyphSize * 0.42, frame.dotRadius * 2)
  const trim = Math.max(frame.glyphSize * 0.5, frame.dotRadius * 2) + 2

  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.setLineDash([])

  // 卡 136：缺的星外加一圈扁平金环，不画径向发光。
  const r = Math.max(PATH.glowMin, radius * PATH.glow) * PATH.ring.share
  ctx.strokeStyle = fade(ink, 1)
  ctx.lineWidth = PATH.ring.width
  for (const i of path.missing) {
    let seen = false
    for (const k of periods) {
      const x = frame.x[i] + k * band
      const y = frame.y[i]
      if (!onScreen(x, y, x, y, r)) continue
      ctx.globalAlpha = PATH.glowAlpha * amount
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.stroke()
      seen = true
    }
    if (seen) stats.glows += 1
  }

  // The side branches of the star in focus or under the pointer first, the chain over them.
  const shown = options.reveal ?? ((i: number) => (i >= 0 && (i === frame.focusStar || i === (frame.hoveredStar ?? -1)) ? 1 : 0))
  const revealed = (edge: { from: number; to: number }) => Math.max(0, Math.min(1, Math.max(shown(edge.from), shown(edge.to))))
  const edges = [...path.edges.filter((edge) => !edge.main), ...path.edges.filter((edge) => edge.main)]
  const stroke = fade(ink, 1)
  ctx.strokeStyle = stroke
  for (const edge of edges) {
    const side = edge.main ? 1 : revealed(edge)
    if (side <= 0.001) continue
    const { curve, straight } = pathCurve(scene, frame, edge.from, edge.to)
    const part = trimCubic(curve, trim)
    if (!part) continue
    const passes = edge.main
      ? [[PATH.main.width, 1]] as const
      : [[PATH.side.width, PATH.side.alpha * side]] as const
    const arrowed = edge.main && cubicLength(part) >= PATH.arrow.minLength
    let seen = false
    for (const k of periods) {
      const shape = shiftCubic(part, k * band)
      const box = cubicBounds(shape)
      if (!onScreen(box.x0, box.y0, box.x1, box.y1, 8)) continue
      for (const [lineWidth, alpha] of passes) {
        ctx.globalAlpha = alpha * amount
        ctx.lineWidth = lineWidth
        strokeShape(ctx, shape, straight)
      }
      if (arrowed) {
        ctx.globalAlpha = amount
        strokeArrow(ctx, shape)
      }
      const pieces = straight ? [{ x0: shape[0].x, y0: shape[0].y, x1: shape[3].x, y1: shape[3].y }] : cubicSegments(shape, PATH.pieces)
      obstacles.segments.push(...pieces)
      // The chain's own, apart too: a step badge never sits on it (`render/pathSteps.ts`).
      if (edge.main) obstacles.chain?.push(...pieces)
      seen = true
    }
    if (seen) {
      stats.lines += 1
      if (!straight) stats.curves += 1
      if (!edge.main) stats.sides += 1
    }
  }

  ctx.restore()
  return stats
}

/**
 * Name, at the screen's edge, where a dragged star's off-screen linked stars
 * are (#136 D6): one name per other nebula they are in -- the nebula, with
 * its subject when that is another one -- in the direction of the nearest of
 * them from the dragged star, the shorter way round the ring. A linked star
 * in the dragged star's own nebula is named itself (#138 H4): its nebula's
 * name would only repeat the one on screen.
 */
function drawDragDestinations(
  ctx: CanvasRenderingContext2D,
  scene: SceneData,
  frame: SceneFrame,
  theme: StarMapTheme,
  galaxyOf: Int16Array,
  obstacles: LinkObstacles,
  alpha: number,
): number {
  const drag = frame.drag!
  const g = drag.star
  const { width, height } = frame.viewport
  const gx = frame.x[g]
  const gy = frame.y[g]
  const own = scene.nebula[g]
  // The nearest off-screen linked star of each other nebula; each one of its own nebula (keyed -1 - star).
  const nearest = new Map<number, { dx: number; dy: number; d: number; star: number }>()
  for (let i = 0; i < scene.count; i += 1) {
    if (drag.related[i] !== 1 || i === g) continue
    const dx = shortestDx(scene.mapX[g], scene.mapX[i]) * frame.scale + drag.offsetX[i] - drag.offsetX[g]
    const dy = frame.y[i] - gy
    const x = gx + dx
    const y = gy + dy
    // On screen (under the page's own controls too): its line shows where it is.
    if (x >= 0 && x <= width && y >= 0 && y <= height) continue
    const n = scene.nebula[i]
    const key = n === own ? -1 - i : n
    const d = Math.hypot(dx, dy)
    const known = nearest.get(key)
    if (!known || d < known.d) nearest.set(key, { dx, dy, d, star: i })
  }
  if (nearest.size === 0) return 0
  ctx.font = LABEL_FONT(theme)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  // Never over the dragged star itself: the hand is there.
  const held = { x: gx, y: gy, r: frame.glyphSize * 0.8 + 6 }
  let drawn = 0
  for (const [key, { dx, dy, star }] of [...nearest].sort((a, b) => a[1].d - b[1].d || a[0] - b[0])) {
    let name: string
    if (key < 0) {
      name = truncateLabel(scene.names[star])
    } else {
      const ga = galaxyOf[key]
      const subject = ga >= 0 && ga !== galaxyOf[own] ? scene.galaxies?.[ga]?.name : undefined
      name = `${edgeName(scene.nebulae[key].name, subject)}`
    }
    const label = placeAtEdge(ctx, `${arrowFor(dx, dy)} ${name}`, gx, gy, dx, dy, frame, obstacles, alpha, held)
    if (!label) continue
    emitLabel(ctx, label, theme, obstacles)
    drawn += 1
  }
  return drawn
}

/**
 * 卡 139 补：选中星的关系，一套弯线，静止、拖动、缩放时都是它。
 * - 先学（先修）：灰色细虚线，虚线朝选中的星流动；解锁：金色虚线，朝去处流动。减少动态（attention.still）时不流动。
 * - 去处在画面里、同一星座：弯线连到那颗星，名字由 L3 的星名规则写在星旁。
 * - 去处在画面里、别的星座：弯线连到那座里最近的一颗，旁边写「星座名 (几颗)」，别的学科再加「 · 学科」。
 * - 去处在画面外：弯线连到屏幕边上的名字（`layoutLeads`），同一座星座的合成一条、一个名字「星座名 (几颗)」。
 * 出了画面或别的星座的至多 `most` 条（画面里同座的短线不算）：多了同座画面外的单颗先并成一组，仍多则先学的、近的优先。
 */
export const RELATION = { most: 6, bows: [0.14, 0.24, 0.34, 0.06] } as const

type Relation = { line: StarLine; other: number; unlock: boolean }
type Quad = LeadLayout['curve']
export type RelationCurve = { key: string; unlock: boolean; stars: readonly number[]; text: string | null; curve: Quad; box: Box | null }

function drawRelations(
  ctx: CanvasRenderingContext2D,
  scene: SceneData,
  frame: SceneFrame,
  theme: StarMapTheme,
  galaxyOf: Int16Array,
  obstacles: LinkObstacles,
  star: number,
  relations: readonly Relation[],
  opts: { area: Box; alpha: number; ink: FlatInk; lw: (px: number) => number; k: number; trim: (star: number) => number; ownNames: number },
): { curves: RelationCurve[]; labels: number; flows: number } {
  const { area } = opts
  const own = scene.nebula[star]
  const rx = frame.x[star]
  const ry = frame.y[star]
  const offX = frame.drag?.offsetX
  type Target = { q: number; x: number; y: number; d: number }
  type Group = { key: string; unlock: boolean; nebula: number; targets: Target[] }
  const groups = new Map<string, Group>()
  const add = (key: string, unlock: boolean, nebula: number, target: Target) => {
    const known = groups.get(key)
    if (known) known.targets.push(target)
    else groups.set(key, { key, unlock, nebula, targets: [target] })
  }
  const seen = new Set<number>()
  for (const { other: q, unlock } of relations) {
    if (seen.has(q)) continue
    seen.add(q)
    const x = rx + shortestDx(scene.mapX[star], scene.mapX[q]) * frame.scale + (offX ? offX[q] - offX[star] : 0)
    const y = frame.y[q]
    const target = { q, x, y, d: Math.hypot(x - rx, y - ry) }
    const nebula = scene.nebula[q]
    if (nebula === own) add(inside(x, y, area) ? `s${q}` : `o${q}`, unlock, nebula, target)
    else add(`n${nebula}:${unlock ? 1 : 0}`, unlock, nebula, target)
  }
  const nearest = (g: Group) => Math.min(...g.targets.map((t) => t.d))
  /** Groups for which `which` holds go into one group of their constellation and direction. */
  const merge = (list: Group[], which: (g: Group) => boolean): Group[] => {
    const merged = new Map<string, Group>()
    for (const group of list) {
      const key = which(group) ? `n${group.nebula}:${group.unlock ? 1 : 0}` : group.key
      const known = merged.get(key)
      if (known) known.targets.push(...group.targets)
      else merged.set(key, { ...group, key, targets: [...group.targets] })
    }
    return [...merged.values()]
  }
  let list = [...groups.values()]
  // 窄舞台上 L3 只写最近几颗相连星的名字：更远的同座星并成一组，名字写在线头。
  const onScreenOwn = list.filter((g) => g.key.startsWith('s')).sort((a, b) => nearest(a) - nearest(b))
  const unnamed = new Set(onScreenOwn.slice(opts.ownNames).map((g) => g.key))
  if (unnamed.size > 0) list = merge(list, (g) => unnamed.has(g.key))
  // 画面里同座的星：短弯线连到写了名字的星上，不成扇形，不算进 `most`。其余（出了画面、别的星座）至多 `most` 条：
  // 多了先把同座画面外的单颗并成一组，仍多则先学的先留，再按远近。
  const counted = (g: Group) => !g.key.startsWith('s')
  if (list.filter(counted).length > RELATION.most) list = merge(list, (g) => g.key.startsWith('o'))
  const rank = (g: Group) => (g.unlock ? 1 : 0)
  const kept = list.filter(counted).sort((a, b) => rank(a) - rank(b) || nearest(a) - nearest(b) || (a.key < b.key ? -1 : 1))
  list = [...list.filter((g) => !counted(g)), ...kept.slice(0, RELATION.most)]

  ctx.font = LABEL_FONT(theme)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  const textOf = (g: Group): string | null => {
    const single = g.targets.length === 1 && g.nebula === own
    if (single) return truncateLabel(scene.names[g.targets[0].q])
    const ga = galaxyOf[g.nebula]
    const subject = ga >= 0 && ga !== galaxyOf[own] ? scene.galaxies?.[ga]?.name : undefined
    const count = g.targets.length > 1 ? ` (${g.targets.length})` : ''
    return `${truncateLabel(scene.nebulae[g.nebula].name)}${count}${subject ? ` · ${subject}` : ''}`
  }
  const others = obstacles.stars?.()
  const circles = others ? [...others.key, ...others.other].filter((c) => Math.hypot(c.x - rx, c.y - ry) > 1) : []
  const out: RelationCurve[] = []
  const startTrim = opts.trim(star)
  const anchorOf = (g: Group) => g.targets.reduce((best, t) => (t.d < best.d ? t : best))

  // 画面外的去处：名字在屏幕边上。
  const away = list.filter((g) => !inside(anchorOf(g).x, anchorOf(g).y, area))
  const inputs = away.map((g, i) => {
    const a = anchorOf(g)
    const text = fitText(ctx, textOf(g) ?? '', Math.min(220, area.x1 - area.x0 - 40))
    const ux = (a.x - rx) / Math.max(1, a.d)
    const uy = (a.y - ry) / Math.max(1, a.d)
    return { key: i, text, half: ctx.measureText(text).width / 2 + 8, x: rx + ux * startTrim, y: ry + uy * startTrim, ux, uy }
  })
  for (const lay of layoutLeads(inputs, area, obstacles, circles, frame.keepOut ?? [])) {
    const g = away[lay.key]
    out.push({ key: g.key, unlock: g.unlock, stars: g.targets.map((t) => t.q), text: inputs[lay.key].text, curve: lay.curve, box: lay.box })
  }

  // 画面里的去处：弯线连到星上。
  const placed: { x: number; y: number }[][] = []
  for (const g of list) {
    const a = anchorOf(g)
    if (!inside(a.x, a.y, area)) continue
    if (a.d <= startTrim + opts.trim(a.q) + 2) continue
    const ux = (a.x - rx) / a.d
    const uy = (a.y - ry) / a.d
    const x0 = rx + ux * startTrim
    const y0 = ry + uy * startTrim
    const x1 = a.x - ux * opts.trim(a.q)
    const y1 = a.y - uy * opts.trim(a.q)
    const length = Math.hypot(x1 - x0, y1 - y0)
    const nx = -(y1 - y0) / length
    const ny = (x1 - x0) / length
    const near = circles.filter((c) => Math.hypot(c.x - a.x, c.y - a.y) > 1)
    let best: { curve: Quad; cost: number } | null = null
    for (const [i, bow] of [...RELATION.bows, ...RELATION.bows.map((b) => -b)].entries()) {
      const curve = { x0, y0, cx: (x0 + x1) / 2 + nx * bow * length, cy: (y0 + y1) / 2 + ny * bow * length, x1, y1 }
      const cost = leadCost(curve, NO_BOX, obstacles.boxes, near, placed) + (i >= RELATION.bows.length ? 0.5 : 0)
      if (!best || cost < best.cost) best = { curve, cost }
      if (cost === 0) break
    }
    const curve = best!.curve
    const points = Array.from({ length: LEAD.samples + 1 }, (_, i) => quadAt(curve, i / LEAD.samples))
    placed.push(points)
    for (let i = 1; i < points.length; i += 1) (obstacles.curves ?? obstacles.segments).push({ x0: points[i - 1].x, y0: points[i - 1].y, x1: points[i].x, y1: points[i].y })
    let text: string | null = null
    let box: Box | null = null
    if (!g.key.startsWith('s')) {
      // 别的星座（或窄舞台上 L3 不写名字的同座星）：名字写在最近那颗星旁边。
      text = fitText(ctx, textOf(g) ?? '', Math.min(220, area.x1 - area.x0 - 40))
      const half = ctx.measureText(text).width / 2 + 8
      const r = opts.trim(a.q) + 4
      const spots = [
        { x: a.x + r + half, y: a.y },
        { x: a.x - r - half, y: a.y },
        { x: a.x, y: a.y + r + 12 },
        { x: a.x, y: a.y - r - 12 },
      ].flatMap((p) => edgeSpots(p.x, p.y, half, area, true).slice(0, 3))
      // 没有完全空的地方时，只躲开别的名字（可以压线、压星，字有描边）。
      box = placeEdgeBox(spots, obstacles, area) ?? placeEdgeBox(spots, { segments: [], boxes: obstacles.boxes }, area)
      if (!box && spots[0]) {
        box = spots[0]
        obstacles.boxes.push(box)
      }
    }
    out.push({ key: g.key, unlock: g.unlock, stars: g.targets.map((t) => t.q), text, curve, box })
  }

  const still = frame.attention?.still ?? true
  const flow = still ? 0 : ((frame.time ?? 0) / 1000) * LEAD.flowPxPerS
  let labels = 0
  ctx.globalAlpha = opts.alpha
  for (const each of out) strokeRelation(ctx, opts.ink, opts.lw, opts.k, each.curve, each.unlock ? flow : -flow, each.unlock)
  for (const each of out) {
    if (!each.box || !each.text) continue
    emitLabel(ctx, { text: each.text, x: (each.box.x0 + each.box.x1) / 2, y: (each.box.y0 + each.box.y1) / 2, box: each.box, alpha: opts.alpha }, theme, obstacles)
    labels += 1
  }
  ctx.globalAlpha = 1
  return { curves: out, labels, flows: still ? 0 : out.length }
}

const NO_BOX: Box = { x0: 0, y0: 0, x1: 0, y1: 0 }

/**
 * 一条关系弯线：底层背景色描边，上面虚线。解锁金色（`lineWalked`），先学灰色（`lineReady`）、细一档。
 * `flow` 为正时虚线从选中的星流向去处，为负时反过来（先学：流向选中的星）。
 */
function strokeRelation(ctx: CanvasRenderingContext2D, ink: FlatInk, lw: (px: number) => number, k: number, c: Quad, flow: number, unlock: boolean) {
  const run = () => {
    ctx.beginPath()
    ctx.moveTo(c.x0, c.y0)
    ctx.quadraticCurveTo(c.cx, c.cy, c.x1, c.y1)
    ctx.stroke()
  }
  const thin = (px: number) => lw(px * LINE_LOOK.link.share)
  ctx.setLineDash([])
  ctx.strokeStyle = ink.lineHalo
  ctx.lineWidth = thin(LINE_LOOK.halo)
  run()
  const dash = LINE_LOOK.link.dash.map((d) => d * k)
  ctx.setLineDash(dash)
  const period = dash.reduce((sum, d) => sum + d, 0) || 1
  ctx.lineDashOffset = -(((flow % period) + period) % period)
  ctx.strokeStyle = unlock ? ink.lineWalked : ink.lineReady
  ctx.lineWidth = thin(unlock ? LINE_LOOK.lit : LINE_LOOK.ready)
  run()
  ctx.lineDashOffset = 0
  ctx.setLineDash([])
}
