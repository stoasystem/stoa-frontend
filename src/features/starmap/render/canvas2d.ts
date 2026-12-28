/*
 * The Canvas 2D renderer (#11 point 1, kept by #72).
 *
 * A frame is: the sky; every nebula's haze; the blurred stars of nebulae
 * outside the focus (one tile each); the connection lines (`render/links.ts`,
 * #121); then, for the focus only, one sprite per star
 * (a small dot on the whole map, a full glyph zoomed in), the few marks that
 * differ star by star, and names placed clear of each other. Stars outside
 * the focus are never drawn one by one, and nothing is blurred per frame.
 */
import { CHOSEN, crispWidth, DOT_CUT, dotBoxFor, FLAT_DOT, FLAT_GLYPH, GLYPH_LARGE, GLYPH_SMALL, HOVER, STAR_INK, WAITING_RING_ALPHA, PRESS, SMALL_CUT_BELOW, STATE_GLYPH, type DotCut, type GlyphCut } from '@/features/starmap/render/glyph'
import { drawIgnition, drawIgnitionGlow, ignitionLooks, ignitionReach } from '@/features/starmap/render/ignition'
import { drawFigures, figureLines, drawHorizon, FIGURE_HOVER, figureBox, figureDrawnBox, figureNameAlpha, LINE_LOOK, lineScale, type FigureStats, type HorizonPlanets } from '@/features/starmap/render/constellations'
import { FLAT_INK, flatInkOf, fontsOf, withAlpha } from '@/features/starmap/render/flatInk'
import { haloInk, LABEL_TYPE, labelFont, labelLineHeight, readableInk, truncateLabel, type LabelFace } from '@/features/starmap/render/labelType'
import { chosenLook, chosenRings, drawChosenRings, drawLineDraws, drawLiveMarks, drawStar, drawUnlockIgnites, drawUnlockLines, markAmount, sparklePath, starReach, unlockLooks } from '@/features/starmap/render/constellation137'
import { aroundDiscWide, wrapWholeWords, backingBox, belongsTo, boxesOverlap, boxHitsCircle, boxHitsSegment, coversAny, keyStars, leaderLine, nearerStars, ownerUnclear, placeInsisting, placeLabel, placeTogether, regionKeyStars, type Box, type Circle, type Segment, type Spot } from '@/features/starmap/render/labels'
import { CLUSTER_FRAME, DRAG, LANDING_MARK, panoramaDot, panoramaLook, ramp, reachFade, REVEAL, type Ramp } from '@/features/starmap/view/semanticZoom'
import { createTileCache, nebulaStateKeys, tileKey, tileSizeFor, TILE_REACH, type TileCache } from '@/features/starmap/render/nebulaTiles'
import { CLOUD_REACH, galaxyHazeAlpha, galaxyHazeBox, nebulaGlowAlpha, paintGalaxy, paintGalaxyHaze, paintNebulaCloud } from '@/features/starmap/render/galaxy'
import { createGalaxyNames } from '@/features/starmap/render/galaxyNames'
import { drawEdgeLabels, drawLinks, drawPath, FOCUS_KEEP, LINK_INK, paintGlowSprite, type EdgeLabel, type EdgeStars } from '@/features/starmap/render/links'
import { paintStepBadges, placeStepBadges } from '@/features/starmap/render/pathSteps'
import { chainSteps } from '@/features/starmap/model/missingStars'
import { sheetBand } from '@/features/starmap/view/layers'
import { DRAW_THRESHOLD } from '@/features/starmap/view/foveation'
import type { Viewport } from '@/features/starmap/view/camera'
import {
  STATE_IN_PROGRESS,
  STATE_LIT,
  STATE_WAITING,
  STATE_READY,
  REGION_DONE,
  REGION_UNTOUCHED,
  type NebulaNameBox,
  type RenderStats,
  type SceneData,
  type SceneFrame,
  type StarMapRenderer,
  type StarMapTheme,
  type StarNameBox,
} from '@/features/starmap/render/types'

/** A name's fade (#134): how far in it is, the side it took, whether it had a place last frame. */
type LabelFade = {
  alpha: number
  slot: number
  placed: boolean
  seen: number
  /** On the opaque backing (#755): it sits over a star or across a line (#144 B5). */
  backed: boolean
  /** A nebula's name: which of its forms it took (0 one line, 1 two lines on a wide screen). */
  form?: number
  /** 手机星座近景里一起排的那一处（`zoneSpots` 的第几个），下一帧优先留在原处。 */
  spot?: number
  /** 名字画在离它的星多远的地方；换了选中的星、名字挪了一点时，还差多少没挪到（px）。 */
  drawn?: { x: number; y: number }
  slide?: { x: number; y: number }
  /** 上一次排好的样子，相对自己的星：星座转走时名字照这样跟着星走，不重排。 */
  hold?: { box: Box; lines: readonly string[]; name: string; width: number; far: boolean }
}
const shifted = (b: Box, dx: number, dy: number): Box => ({ x0: b.x0 + dx, y0: b.y0 + dy, x1: b.x1 + dx, y1: b.y1 + dy })
/** 换了选中的星，名字挪得比这远（换到了星的另一边）就不滑过去，在新的地方淡入，CSS px。 */
const NAME_SLIDE_MOST = 28

/** 手机星座近景里一颗星的名字可以在的一处：写成哪几行、第几个候选、离星远不远（远的带引线）。 */
type ZoneSpot = Spot & { lines: readonly string[]; index: number; far: boolean }

/**
 * 手机（含横放）的星座近景：名字放在哪几圈（离星缘 gapPx，cost 是那一圈的代价）、上下两处可以沿横向错开；
 * 写成两行、可能被读成别的星的，各加一份代价。clearPx：离连线至少这么远。
 */
const ZONE_NAME = {
  rings: [{ gapPx: LABEL_TYPE.gapPx, cost: 0 }, { gapPx: 4, cost: 1 }, { gapPx: 20, cost: 3 }, { gapPx: 30, cost: 6 }, { gapPx: LABEL_TYPE.leaderBeyondPx + REVEAL.keyName.farGap, cost: 8 }, { gapPx: 52, cost: 10 }],
  asidePx: 6,
  slideCost: 0.3,
  twoLinesCost: 2,
  /** 写成两行时的行高，字号的倍数：比单行紧，两行读成一个名字。 */
  twoLineHeight: 1.2,
  clearPx: 2,
  /** 箭头平时让开画出来的两倍；挤的时候只让到它的边（中心两侧的这一份）。 */
  arrowTight: 0.65,
  /** 留在上一帧那一处少算这么多，画面动时名字不来回跳。 */
  stayCost: 1.5,
  /** 近景里最多几颗一起排；更多（表外的大天区）照旧一个一个排。 */
  most: 12,
} as const

/** 线段朝自己的中点缩到 share。 */
const shortened = ({ x0, y0, x1, y1 }: Segment, share: number): Segment => {
  const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2]
  return { x0: mx + (x0 - mx) * share, y0: my + (y0 - my) * share, x1: mx + (x1 - mx) * share, y1: my + (y1 - my) * share }
}

/** Glyph sizes (px) over which the small cut gives way to the large (#134). */
const GLYPH_CUT_FADE: Ramp = [28, 32]
/**
 * The small cut is drawn bolder than the large (its star fills more of its
 * box), so swapping them at one size would shrink every glyph. From
 * `SMALL_CUT_EASE_FROM` px up to the swap it is drawn a little smaller, until
 * it is exactly the large cut's size there -- linearly over a range wide
 * enough (over twice its start) that a glyph still only ever grows as the zoom does.
 */
const SMALL_CUT_EASE_FROM = 12
// 卡 136：扁平星点两种切法比例相同，不再缩放。
const CUT_MATCH = 1
function smallCutScale(box: number): number {
  const t = Math.max(0, Math.min(1, (box - SMALL_CUT_EASE_FROM) / (SMALL_CUT_BELOW - SMALL_CUT_EASE_FROM)))
  return 1 - (1 - CUT_MATCH) * t
}

/**
 * A nebula's name sits by its rim, but never more than this far (px) from its
 * centre: zoomed in, the name stays with its stars instead of riding out on
 * a rim that has left the screen (#134).
 */
const NEBULA_NAME_RING = 160
/** How strongly the ring round the cluster under the mouse is drawn (#756): a hint, under the keyboard focus's full ring. */
const HOVER_RING_ALPHA = 0.55
/** Room between that ring and the cluster's outermost star glyph, px. */
const HOVER_RING_PAD = 8

/**
 * A cluster as drawn (#756): the centre and radius (px) of the box round its
 * stars on screen, or null when none is drawn. Not the cloud's disc, which
 * keeps room round the stars.
 */
export function clusterAsDrawn(
  nebula: number,
  of: ArrayLike<number>,
  x: ArrayLike<number>,
  y: ArrayLike<number>,
  alpha: ArrayLike<number>,
  count: number,
): { x: number; y: number; r: number } | null {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (let i = 0; i < count; i += 1) {
    if (of[i] !== nebula || alpha[i] < DRAW_THRESHOLD) continue
    x0 = Math.min(x0, x[i])
    y0 = Math.min(y0, y[i])
    x1 = Math.max(x1, x[i])
    y1 = Math.max(y1, y[i])
  }
  if (x0 > x1) return null
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  let r = 0
  for (let i = 0; i < count; i += 1) {
    if (of[i] !== nebula || alpha[i] < DRAW_THRESHOLD) continue
    r = Math.max(r, Math.hypot(x[i] - cx, y[i] - cy))
  }
  return { x: cx, y: cy, r }
}

/**
 * Narrower than this, a nebula's name (a star cluster's, #747) is set a size
 * smaller and wraps to two lines: four clusters side by side on a phone have
 * no room for "NUMBERS AND OPERATIONS" in one line, and each name that found
 * no place was simply left out.
 */
export const NEBULA_NAME_NARROW = { below: 560, px: 12, letterSpacing: '1px', lineHeight: 14, maxWidth: 120 } as const

/**
 * 卡 136：星座天空的天区名块，CSS px。锚在天区正下方，离星的外缘与星名 gapPx，左右至少留 sidePx；
 * 第二行写星座名与点亮数，再下是进度细条。
 */
export const REGION_NAME = {
  gapPx: 20,
  sidePx: 16,
  wideMaxPx: 260,
  /** 卡 137：区名用标题字；桌面 15/20，手机 14/18。卡 138 B：整词放不下时缩一级到 small。 */
  wide: { px: 15, line: 20, small: { px: 13, line: 17 } },
  phone: { px: 14, line: 18, small: { px: 12, line: 16 } },
  /** 区名最窄折到多宽；离相邻天区至少多远；名字所在的带子多高（判相邻用）。 */
  minWidthPx: 72,
  maxLines: 3,
  /** 名字在画面上下之外还排几屏：手机全景竖着滚，名字要早在位。 */
  reachScreens: 4,
  neighbourPx: 8,
  bandPx: 80,
  lineGapPx: 3,
  secondPx: 12,
  secondLinePx: 14,
  barGapPx: 4,
  barPx: 3,
  barMinPx: 48,
  barMaxPx: 120,
} as const

/** `text` in at most two lines no wider than `max` where it can be: broken at the space nearest its middle. */
export function wrapNebulaName(text: string, max: number, measure: (line: string) => number): string[] {
  if (measure(text) <= max) return [text]
  const spaces = [...text.matchAll(/ /g)].map((match) => match.index!)
  if (spaces.length === 0) return [text]
  const middle = text.length / 2
  const at = spaces.reduce((best, i) => (Math.abs(i - middle) < Math.abs(best - middle) ? i : best), spaces[0])
  return [text.slice(0, at), text.slice(at + 1)]
}

/** At most this many star names at once. */
const STAR_NAMES_AT_MOST = REVEAL.starNamesAtMost

/** 卡 137：未开始星座的起点引导：虚线、字号与间距。 */
/** 卡 137：星座名与星保持的距离，px。 */
export const FIGURE_NAME = { starPadPx: 3 } as const

/** 卡 139 补：比这窄（CSS px）的舞台上，第 3 级选中星的相连星至多写最近的 `NARROW_LINKED_NAMES` 颗。 */
export const NARROW_STAGE_PX = 600
export const NARROW_LINKED_NAMES = 3

/** 卡 143：星座天空星名按状态区分：学习中的名字下有进度细线。CSS px。 */
export const STAR_LABEL = { underline: 2, underlineGap: 2 } as const

/** 卡 137：星座天空的星框下限，px。 */
export const STAR_BOX = { min: 14 } as const

type Sprite = { canvas: HTMLCanvasElement; /** Half the sprite's side, in cut units. */ extent: number }

export type Canvas2DOptions = {
  /** Where offscreen canvases come from (sprites, tiles, the crossfade snapshot). */
  createCanvas?: (width: number, height: number) => HTMLCanvasElement
}

export { withAlpha }

function defaultCreateCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

function ring(ctx: CanvasRenderingContext2D, r: number, width: number, color: string, alpha: number) {
  ctx.strokeStyle = withAlpha(color, alpha)
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.stroke()
}

/** 卡 136：一个硬边圆，填色或描边。 */
function flatCircle(ctx: CanvasRenderingContext2D, r: number, fill: string | null, stroke: string | null = null, width = 0, alpha = 1) {
  ctx.globalAlpha = alpha
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke && width > 0) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

/** 卡 136 扁平星点（FLAT_GLYPH），以字形框边长为单位画在原点。 */
function drawStateGlyph(ctx: CanvasRenderingContext2D, cut: GlyphCut, state: number, theme: StarMapTheme) {
  const ink = theme.flat ?? FLAT_INK
  const u = cut.box
  if (state === STATE_LIT) {
    flatCircle(ctx, FLAT_GLYPH.lit.disc * u, ink.litDisc)
    flatCircle(ctx, FLAT_GLYPH.lit.core * u, ink.litCore)
  } else if (state === STATE_IN_PROGRESS) {
    const g = FLAT_GLYPH.inProgress
    // 只画底环，进度弧每帧另画。
    flatCircle(ctx, g.ring * u, null, theme.lit, g.width * u, g.track)
    flatCircle(ctx, g.core * u, theme.lit)
  } else if (state === STATE_READY) {
    flatCircle(ctx, FLAT_GLYPH.ready.ring * u, ink.starFill, ink.starRing, FLAT_GLYPH.ready.width * u)
  } else if (state === STATE_WAITING) {
    flatCircle(ctx, FLAT_GLYPH.waiting.ring * u, ink.starFill, ink.starRing, FLAT_GLYPH.waiting.width * u, WAITING_RING_ALPHA / 0.85)
  }
}

function extentOf(cut: GlyphCut, state: number): number {
  const u = cut.box
  if (state === STATE_LIT) return FLAT_GLYPH.lit.disc * u + 1
  if (state === STATE_IN_PROGRESS) return (FLAT_GLYPH.inProgress.ring + FLAT_GLYPH.inProgress.width / 2) * u + 1
  if (state === STATE_READY) return (FLAT_GLYPH.ready.ring + FLAT_GLYPH.ready.width / 2) * u + 1
  return (FLAT_GLYPH.waiting.ring + FLAT_GLYPH.waiting.width / 2) * u + 1
}

/** Largest on-screen box each cut is drawn at, CSS px, before breathing. */
const LARGEST_BOX = { small: SMALL_CUT_BELOW, large: 64 } as const

/** How a star shows as a dot (in a tile, and on the whole map): colour and alpha by state. */
const DOT: Record<number, { lit: boolean; alpha: number; radius: number; glow: boolean }> = {
  [STATE_LIT]: { lit: true, alpha: 1, radius: 1, glow: true },
  [STATE_IN_PROGRESS]: { lit: true, alpha: 0.9, radius: 0.95, glow: true },
  [STATE_READY]: { lit: false, alpha: 0.88, radius: 0.85, glow: false },
  // 55% white keeps a waiting star well past 3:1 (see WAITING_RING_ALPHA).
  [STATE_WAITING]: { lit: false, alpha: WAITING_RING_ALPHA, radius: 0.8, glow: false },
}

/**
 * The ink a dot's mark is drawn at, as the `--starmap-dot-*` sky tokens
 * define it (`src/styles/brand-tokens.css`; a test keeps them equal). The
 * colour is the theme's (`lit` or `text`), the alpha is here.
 */
export const DOT_ALPHA = {
  [STATE_LIT]: 1,
  [STATE_IN_PROGRESS]: 0.95,
  [STATE_READY]: 0.95,
  [STATE_WAITING]: 0.78,
  review: 0.92,
} as const

/** How far a state's dot mark reaches from its centre, `DotCut` box units. */
export function dotExtent(cut: DotCut, state: number): number {
  const u = cut.box
  if (state === STATE_LIT) return FLAT_DOT.lit.disc * u
  if (state === STATE_IN_PROGRESS) return (FLAT_DOT.inProgress.ring + FLAT_DOT.inProgress.width / 2) * u
  if (state === STATE_READY) return (FLAT_DOT.ready.ring + FLAT_DOT.ready.width / 2) * u
  return (FLAT_DOT.waiting.ring + FLAT_DOT.waiting.width / 2) * u
}

/**
 * One dot's mark, in `DotCut` box units around the origin (卡 136: flat, `FLAT_DOT`). `part`
 * is kept for the panorama's crossfade: a flat dot has no glow, so `'glow'` draws nothing.
 */
export function drawDotMark(ctx: CanvasRenderingContext2D, cut: DotCut, state: number, theme: StarMapTheme, part: 'both' | 'glow' | 'core' = 'both') {
  if (part === 'glow') return
  const ink = theme.flat ?? FLAT_INK
  const u = cut.box
  if (state === STATE_LIT) {
    flatCircle(ctx, FLAT_DOT.lit.disc * u, theme.lit, null, 0, DOT_ALPHA[STATE_LIT] * 0.35)
    flatCircle(ctx, FLAT_DOT.lit.core * u, theme.lit, null, 0, DOT_ALPHA[STATE_LIT])
  } else if (state === STATE_IN_PROGRESS) {
    const g = FLAT_DOT.inProgress
    flatCircle(ctx, g.ring * u, null, theme.lit, g.width * u, DOT_ALPHA[STATE_IN_PROGRESS])
    flatCircle(ctx, g.core * u, theme.lit, null, 0, DOT_ALPHA[STATE_IN_PROGRESS])
  } else if (state === STATE_READY) {
    flatCircle(ctx, FLAT_DOT.ready.ring * u, ink.starFill, theme.text, FLAT_DOT.ready.width * u, DOT_ALPHA[STATE_READY])
  } else {
    flatCircle(ctx, FLAT_DOT.waiting.ring * u, null, theme.text, FLAT_DOT.waiting.width * u, DOT_ALPHA[STATE_WAITING])
  }
}

/*
 * What the canvas draws in text and lines, and at what strength. The contrast
 * of each is checked in starmapContrast.test.ts against the sky tokens.
 */
export const INK = {
  /** Nebula names: body white, over a sky-coloured outline so neighbouring haze never lowers them. */
  nebulaName: { alpha: 1, outline: 3 },
} as const

/** How far past the viewport the cached light of one sky reaches, as a share of the longer side. */
const LIGHT_MARGIN = 0.25
/** The most pixels that cached light may hold (about 48 MB). */
const LIGHT_PIXELS = 12_000_000

/** A nebula's haze: the atmosphere token at its core, warming with the lit share up to 9% gold. */
export const HAZE = { core: 0.5, mid: 0.3, warmthBase: 0.03, warmthLit: 0.06 } as const

/**
 * An extension small star on the canvas (#501), against a core one: dark, a
 * ring this much smaller and fainter; lit, the same gold dot with a glow of
 * this reach (in dot radii) around it.
 */
export const EXTENSION_DOT = { darkScale: 0.75, darkAlpha: 0.35, glow: 2, glowBlur: 1.2, glowAlpha: 0.7 } as const

/** 卡 139 补：星座名在星座下方占的高（间距 10 + 两行 32），去向名让开。 */
const FIGURE_NAME_ROOM = 42

export function createCanvas2DRenderer(canvas: HTMLCanvasElement, options: Canvas2DOptions = {}): StarMapRenderer | null {
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) return null
  const ctx: CanvasRenderingContext2D = context
  const makeCanvas = options.createCanvas ?? defaultCreateCanvas

  let viewport: Viewport = { width: 0, height: 0 }
  let dpr = 1
  let theme: StarMapTheme | null = null
  let data: SceneData | null = null
  let sprites: { small: Sprite[]; large: Sprite[]; dots: HTMLCanvasElement[]; quietDots: HTMLCanvasElement[]; dotGlows: HTMLCanvasElement[] } | null = null
  let snapshotCanvas: HTMLCanvasElement | null = null
  /** 底色、背景星与地平线，单独一份：一幅换另一幅时盖在画上，画淡，它们不淡（`frame.handover`）。 */
  let floorCanvas: HTMLCanvasElement | null = null
  let planets: HorizonPlanets = []
  let planetsBefore: HorizonPlanets = []
  let handoverTurn = -1
  let skyCanvas: HTMLCanvasElement | null = null
  /** One sky: each galaxy's haze, painted once per sky and theme. */
  let galaxyHazes: HTMLCanvasElement[] = []
  let hazesFor = ''
  let stateKeys: string[] = []
  let stateKeysJoined = ''
  /** One sky: galaxy haze and nebula clouds as one image, while the zoom holds still. */
  const lightCache: { canvas: HTMLCanvasElement | null; key: string; ox: number; oy: number; margin: number } = {
    canvas: null,
    key: '',
    ox: 0,
    oy: 0,
    margin: 0,
  }
  let lastLightKey = ''
  /** Names on screen and fading, by `s<star>` / `n<nebula>` (#134). */
  const labelFades = new Map<string, LabelFade>()
  /** 上一帧给谁让的位：换了，各个名字从原来的地方过去。 */
  let namedFor = -1
  /** 上一帧星座正在转；转之前停着的是哪座（它的名字不重排）。 */
  let travelled = false
  let stoodAt = -1
  /** 手机星座近景的名字上一次一起排的结果：星、线、面板都没动就不重排（光流让画布每帧都画）。 */
  let zoneLayout: { key: string; spots: Map<number, ZoneSpot> } = { key: '', spots: new Map() }
  /** The stars named first (#138 B2: recommended, in progress, on the gold path), 1 each, per data. */
  let keyStar: Uint8Array = new Uint8Array(0)
  /** 卡 139 补：星座近景里写名字的关键星（下一步那颗与在学的，每座至多两颗），per data. */
  let regionKey: Uint8Array = new Uint8Array(0)
  /** A hovered star's name: how far it is in (0..1), fading in and out with `labelFadeMs` (#138 B2). */
  const hoverFades = new Map<number, number>()
  /** The glow between galaxies, dithered once per ink (#138). */
  const glowSprites = new Map<string, HTMLCanvasElement>()
  const glowSprite = (ink: string) => {
    let sprite = glowSprites.get(ink)
    if (!sprite) {
      sprite = makeCanvas(1, 1)
      paintGlowSprite(sprite, ink)
      glowSprites.set(ink, sprite)
    }
    return sprite
  }
  let lastLabelTime: number | null = null
  let labelFrame = 0
  /** A found path's step badges (#489): which spot round its star each took last frame, by star. */
  const stepSlots = new Map<number, number>()
  /** 卡 139 补：量过的标签字宽，CSS px，按字型与文字；字体、主题、数据或屏宽变了就作废。 */
  const labelWidths = new Map<string, number>()
  /** The label font's `epoch` the widths above were measured in (`SceneFrame.labelFont`). */
  let labelEpoch = -1
  /** Each nebula name as drawn, wide or narrow (`NEBULA_NAME_NARROW`): its lines and its width. */
  type NameForm = { lines: string[]; width: number; height: number }
  /** Each nebula's name as set: one line (on a phone already wrapped), and on a wide screen also in two lines. */
  let nebulaNameWidths: ({ forms: NameForm[]; narrow: boolean } | undefined)[] = []
  const stats: RenderStats = { frames: 0, starDraws: 0, tileDraws: 0, tilePaints: 0, highlightNebula: -1 }
  /** 卡 138 A：转盘单独画的天区用的离屏图，按这一帧画的顺序复用。 */
  const carouselCanvases: HTMLCanvasElement[] = []

  const buildSprites = (cut: GlyphCut, largestBox: number): Sprite[] => {
    const pixelsPerUnit = (largestBox * Math.max(2, dpr) * 1.14) / cut.box
    return [STATE_LIT, STATE_IN_PROGRESS, STATE_READY, STATE_WAITING].map((state) => {
      const extent = extentOf(cut, state)
      const size = Math.max(4, Math.ceil(extent * 2 * pixelsPerUnit))
      const sprite = makeCanvas(size, size)
      const s = sprite.getContext('2d')
      if (s && theme) {
        s.translate(size / 2, size / 2)
        s.scale(size / (extent * 2), size / (extent * 2))
        drawStateGlyph(s, cut, state, theme)
      }
      return { canvas: sprite, extent }
    })
  }

  /**
   * A dot sprite per state: the dot cut's figure (`drawDotMark`), or only its
   * glow (`'glow'`) or only its figure (`'core'`), which the panorama
   * crossfades (#137: lit dots lose their glow far out). The sprite spans the
   * dot's whole box, so every state is drawn at one size and tells itself
   * apart by its figure.
   */
  const buildDots = (part: 'both' | 'glow' | 'core' = 'both'): HTMLCanvasElement[] => {
    const size = 64
    return [STATE_LIT, STATE_IN_PROGRESS, STATE_READY, STATE_WAITING].map((state) => {
      const sprite = makeCanvas(size, size)
      const s = sprite.getContext('2d')
      if (s && theme) {
        s.translate(size / 2, size / 2)
        s.scale(size / DOT_CUT.box, size / DOT_CUT.box)
        drawDotMark(s, DOT_CUT, state, theme, part)
      }
      return sprite
    })
  }

  /**
   * One nebula's tiles: its haze, which warms as the nebula lights up, and
   * its stars as dots painted at half of the tile's side and scaled up
   * -- the downsample is the blur.
   */
  const paintTile = (index: number, size: number) => {
    const hazeCanvas = makeCanvas(size, size)
    const starsCanvas = makeCanvas(size, size)
    const small = makeCanvas(size / 2, size / 2)
    const h = hazeCanvas.getContext('2d')
    const t = starsCanvas.getContext('2d')
    const s = small.getContext('2d')
    if (!h || !t || !s || !data || !theme) return { haze: hazeCanvas, stars: starsCanvas, size }
    const nebula = data.nebulae[index]
    const reach = nebula.r * (data.galaxy ? CLOUD_REACH : TILE_REACH)
    const litShare = nebula.total > 0 ? nebula.lit / nebula.total : 0

    // One sky: the haze is the nebula's cloud, in its own tint, shaped by its stars.
    if (data.figures?.length) {
      // 卡 136：扁平星座没有星云底色。
    } else if (data.galaxy) {
      paintNebulaCloud(h, size, data, index, theme, makeCanvas)
    } else {
      const haze = h.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
      haze.addColorStop(0, withAlpha(theme.atmosphere, HAZE.core))
      haze.addColorStop(0.45, withAlpha(theme.atmosphere, HAZE.mid))
      haze.addColorStop(1, withAlpha(theme.atmosphere, 0))
      h.fillStyle = haze
      h.fillRect(0, 0, size, size)
      const warmth = h.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size * 0.4)
      warmth.addColorStop(0, withAlpha(theme.lit, HAZE.warmthBase + HAZE.warmthLit * litShare))
      warmth.addColorStop(1, withAlpha(theme.lit, 0))
      h.fillStyle = warmth
      h.fillRect(0, 0, size, size)
    }

    const q = size / 2
    const crisp = Boolean(data.figures?.length)
    const toTile = (value: number, centre: number) => ((value - centre) / reach) * (q / 2) + q / 2
    const target = crisp ? t : s
    const up = crisp ? 2 : 1
    // A crowded nebula must not burn out to white: fainter dots the more there are.
    const crowd = Math.min(1, 24 / Math.max(1, nebula.total))
    for (let i = 0; i < data.count; i += 1) {
      if (data.nebula[i] !== index) continue
      const dot = DOT[data.state[i]]
      target.fillStyle = withAlpha(dot.lit ? theme.lit : theme.text, dot.alpha * (0.35 + 0.65 * crowd))
      target.beginPath()
      target.arc(toTile(data.mapX[i], nebula.x) * up, toTile(data.mapY[i], nebula.y) * up, dot.radius * 0.85 * up, 0, Math.PI * 2)
      target.fill()
    }
    if (!crisp) {
      t.imageSmoothingEnabled = true
      t.imageSmoothingQuality = 'high'
      t.drawImage(small, 0, 0, size, size)
    }
    return { haze: hazeCanvas, stars: starsCanvas, size }
  }

  const tiles: TileCache = createTileCache(paintTile)
  const galaxyNames = createGalaxyNames(makeCanvas)
  // The galaxies whose names a cluster name took the place of in the last frame (#764): left out of this one.
  let galaxyNamesLeftOut: ReadonlySet<number> = new Set()
  let tilesFor = ''

  const rebuild = () => {
    if (!theme) return
    sprites = {
      small: buildSprites(GLYPH_SMALL, LARGEST_BOX.small),
      large: buildSprites(GLYPH_LARGE, LARGEST_BOX.large),
      dots: buildDots(),
      quietDots: buildDots('core'),
      dotGlows: buildDots('glow'),
    }
    tiles.clear()
  }

  const paintSky = () => {
    if (!theme || viewport.width <= 0 || viewport.height <= 0) return
    skyCanvas = makeCanvas(canvas.width, canvas.height)
    const sky = skyCanvas.getContext('2d')
    if (!sky) return
    sky.scale(dpr, dpr)
    paintGalaxy(sky, viewport.width, viewport.height, theme, Boolean(data?.galaxy))
  }

  /** Each galaxy's haze, 1024 px across its box; only the sky's layout and the theme change it. */
  const paintHazes = () => {
    const key = data?.galaxy ? data.mapKey : ''
    if (key === hazesFor && galaxyHazes.length > 0) return
    hazesFor = key
    galaxyHazes = []
    if (!data?.galaxy || !theme) return
    for (let g = 0; g < (data.galaxies?.length ?? 0); g += 1) {
      const box = galaxyHazeBox(data.galaxies![g])
      const width = 1024
      const height = Math.max(16, Math.round((width * (box.y1 - box.y0)) / (box.x1 - box.x0)))
      const haze = makeCanvas(width, height)
      const h = haze.getContext('2d')
      if (h) paintGalaxyHaze(h, width, data, g, theme, makeCanvas)
      galaxyHazes.push(haze)
    }
  }

  const setFont = (px: number, weight: number) => {
    ctx.font = `${weight} ${px}px ${theme?.fontFamily ?? 'sans-serif'}`
  }

  const setFontFamily = (px: number, weight: number, family: string) => {
    ctx.font = `${weight} ${px}px ${family}`
  }

  const setLetterSpacing = (value: string) => {
    // Chrome 99+, Safari 18+; elsewhere the labels just sit a little tighter.
    if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = value
  }

  /** Text with a sky-coloured outline, so whatever glows behind it, the text stays on sky. */
  const outlinedText = (text: string, x: number, y: number, fill: string, outline: string, width: number) => {
    ctx.lineJoin = 'round'
    ctx.lineWidth = width
    ctx.strokeStyle = outline
    ctx.strokeText(text, x, y)
    ctx.fillStyle = fill
    ctx.fillText(text, x, y)
  }

  return {
    kind: 'canvas2d',
    stats,

    resize(next, nextDpr) {
      viewport = next
      const dprChanged = nextDpr !== dpr
      dpr = nextDpr
      // A star name's cut depends on the screen's width (#144).
      labelWidths.clear()
      // Setting either clears the canvas, even to the size it has, and the screen shows it empty until
      // the next frame is drawn: a card closing or the header changing only moves the bands (#873).
      const [w, h] = [Math.max(1, Math.round(next.width * dpr)), Math.max(1, Math.round(next.height * dpr))]
      if (canvas.width !== w) canvas.width = w
      if (canvas.height !== h) canvas.height = h
      if (dprChanged || !sprites) rebuild()
      paintSky()
    },

    setTheme(next) {
      // 卡 136：扁平星座的墨色，主题没带时从画布所在的 sky 面读 token。
      theme = { ...next, flat: next.flat ?? flatInkOf(canvas), fonts: next.fonts ?? fontsOf(canvas, next.fontFamily) }
      galaxyNames.clear()
      galaxyNamesLeftOut = new Set()
      labelWidths.clear()
      nebulaNameWidths = []
      rebuild()
      paintSky()
      hazesFor = ''
      paintHazes()
    },

    setData(next) {
      // Another map (subject, orientation, layout): none of its tiles may
      // come from the last one. The same map with a star lit: the tile keys
      // repaint exactly the nebulae whose stars changed state.
      // The same map keeps its names up too: a star lit is no reason for every name to come in again.
      if (next.mapKey !== tilesFor) {
        tiles.clear()
        labelFades.clear()
      }
      tilesFor = next.mapKey
      const sparse = Boolean(data?.galaxy)
      data = next
      labelWidths.clear()
      nebulaNameWidths = []
      hoverFades.clear()
      keyStar = keyStars(next, STATE_IN_PROGRESS)
      regionKey = regionKeyStars(next, STATE_IN_PROGRESS)
      stateKeys = nebulaStateKeys(next.state, next.nebula, next.nebulae.length)
      stateKeysJoined = stateKeys.join('|')
      if (Boolean(next.galaxy) !== sparse) paintSky()
      paintHazes()
    },

    snapshot() {
      if (canvas.width === 0 || canvas.height === 0) return
      snapshotCanvas ??= makeCanvas(canvas.width, canvas.height)
      snapshotCanvas.width = canvas.width
      snapshotCanvas.height = canvas.height
      snapshotCanvas.getContext('2d')?.drawImage(canvas, 0, 0)
    },

    draw(frame) {
      if (!theme || !data || !sprites) return
      const colours: StarMapTheme = theme
      const scene: SceneData = data
      const set = sprites
      stats.frames += 1
      // 卡 139 补：标签的网络字体到位之前不写标签；每到一种字重，量过的字宽作废。
      const labelsReady = frame.labelFont?.ready ?? true
      const epoch = frame.labelFont?.epoch ?? 0
      if (epoch !== labelEpoch) {
        labelEpoch = epoch
        labelWidths.clear()
        nebulaNameWidths = []
        galaxyNames.clear()
      }
      stats.starDraws = 0
      stats.tileDraws = 0
      const { width, height } = viewport
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
      ctx.fillStyle = colours.sky
      ctx.fillRect(0, 0, width, height)
      if (skyCanvas) ctx.drawImage(skyCanvas, 0, 0, width, height)

      const { nebulaX, nebulaY, nebulaR, sharpness, x, y, starAlpha } = frame
      // The panorama's light (#137): 1 at the farthest zoom of one sky, 0 once past it.
      const look = frame.pastPanorama === undefined ? 0 : panoramaLook(frame.pastPanorama, frame.starPx)
      const { state, count } = scene
      const nebulaCount = scene.nebulae.length
      const onScreen = (px: number, py: number, r: number) => px + r > 0 && py + r > 0 && px - r < width && py - r < height
      // Around a chosen nebula the others step back; `chosenAmount` and `nebulaLift` ease it in and out (#134).
      const chosenAmount = frame.chosenAmount ?? (frame.chosenNebula >= 0 ? 1 : 0)
      // #873：矮屏上路线在页头旁边的一小块里（panels.aside），旁边的星座会压到页头和路线上：进了星座就让它们退掉。
      const besides = (n: number) => viewport.panels?.aside !== undefined && (frame.attention?.flow?.focus ?? -1) >= 0 && n !== frame.attention!.flow!.focus
      const nebulaDim = (n: number) => {
        const lift = frame.nebulaLift ? frame.nebulaLift[n] ?? 0 : n === frame.chosenNebula ? 1 : 0
        return (1 - (1 - Math.max(frame.dim, 0.6)) * chosenAmount * (1 - lift)) * (besides(n) ? 1 - (frame.levelAmount ?? 0) : 1)
      }
      const tileOf = (n: number, reach: number) => {
        const nebula = scene.nebulae[n]
        return tiles.get(n, `${tileKey(scene.mapKey, nebula.topicId, nebula.lit, nebula.total)}:${stateKeys[n]}`, tileSizeFor(reach * 2, dpr, scene.galaxy ? 512 : 256))
      }

      // One sky: the galaxies' haze, then each nebula's cloud, brighter with
      // its lit share (#117), core first: lit stars warm it from within.
      // `(dx, dy)` shifts it, `margin` widens what counts as in view. In view is
      // judged before the shift, on screen coordinates: judged after it, the
      // cache would leave out the right and bottom margins (#123).
      const paintLight = (target: CanvasRenderingContext2D, dx: number, dy: number, margin: number) => {
        target.imageSmoothingEnabled = true
        const inView = (px: number, py: number, r: number) =>
          px + r > -margin && py + r > -margin && px - r < width + margin && py - r < height + margin
        scene.galaxies?.forEach((galaxy, g) => {
          const haze = galaxyHazes[g]
          if (!haze) return
          const box = galaxyHazeBox(galaxy)
          // On the ring, at the galaxy's copy nearest the view, like its nebulae and stars (#120).
          const turn = frame.galaxyShift?.[g] ?? 0
          const x0 = frame.ox + (box.x0 + turn) * frame.scale + dx
          const x1 = frame.ox + (box.x1 + turn) * frame.scale + dx
          if (x1 - dx < -margin || x0 - dx > width + margin) return
          target.globalAlpha = galaxyHazeAlpha(look) * galaxy.dim
          target.drawImage(haze, x0, frame.oy + box.y0 * frame.scale + dy, x1 - x0, (box.y1 - box.y0) * frame.scale)
        })
        for (let n = 0; n < nebulaCount; n += 1) {
          const reach = nebulaR[n] * CLOUD_REACH
          if (!inView(nebulaX[n], nebulaY[n], reach)) continue
          const nebula = scene.nebulae[n]
          const litShare = nebula.total > 0 ? nebula.lit / nebula.total : 0
          target.globalAlpha = nebulaGlowAlpha(litShare, look) * (nebula.dim ?? 1) * nebulaDim(n)
          target.drawImage(tileOf(n, reach).haze, nebulaX[n] - reach + dx, nebulaY[n] - reach + dy, reach * 2, reach * 2)
        }
        target.globalAlpha = 1
      }

      const flatInk = colours.flat ?? FLAT_INK
      const figured = Boolean(scene.figures?.length)
      if (figured) stats.galaxyNames = 0
      if (scene.galaxy && !figured) {
        // While the zoom holds still (a pan, a glide, breathing), the light is
        // one cached image moved with the map; it is repainted when the zoom
        // changes, a star changes state, or the pan runs past its margin.
        // A galaxy moving to its other copy on the ring (#120) is a new picture too.
        const turns = frame.galaxyShift ? Array.prototype.join.call(frame.galaxyShift, ',') : ''
        const key = `${scene.mapKey}|${stateKeysJoined}|${frame.scale}|${frame.chosenNebula}|${frame.dim}|${frame.emphasisKey ?? ''}|${width}x${height}@${dpr}|${turns}`
        const shiftX = frame.ox - lightCache.ox
        const shiftY = frame.oy - lightCache.oy
        const margin = Math.round(Math.max(width, height) * LIGHT_MARGIN)
        const covered = lightCache.canvas && lightCache.key === key && Math.abs(shiftX) <= lightCache.margin && Math.abs(shiftY) <= lightCache.margin
        if (!covered && key === lastLightKey) {
          // A second frame at this zoom: worth caching.
          const pixels = Math.min(dpr, Math.sqrt(LIGHT_PIXELS / ((width + 2 * margin) * (height + 2 * margin))))
          const canvasWidth = Math.max(1, Math.round((width + 2 * margin) * pixels))
          const canvasHeight = Math.max(1, Math.round((height + 2 * margin) * pixels))
          lightCache.canvas ??= makeCanvas(canvasWidth, canvasHeight)
          lightCache.canvas.width = canvasWidth
          lightCache.canvas.height = canvasHeight
          const light = lightCache.canvas.getContext('2d')
          if (light) {
            light.setTransform(pixels, 0, 0, pixels, 0, 0)
            paintLight(light, margin, margin, margin)
            Object.assign(lightCache, { key, ox: frame.ox, oy: frame.oy, margin })
          }
        }
        if (lightCache.canvas && lightCache.key === key && Math.abs(frame.ox - lightCache.ox) <= lightCache.margin && Math.abs(frame.oy - lightCache.oy) <= lightCache.margin) {
          ctx.globalAlpha = 1
          ctx.imageSmoothingEnabled = true
          const m = lightCache.margin
          ctx.drawImage(lightCache.canvas, frame.ox - lightCache.ox - m, frame.oy - lightCache.oy - m, width + 2 * m, height + 2 * m)
        } else {
          paintLight(ctx, 0, 0, 0)
        }
        lastLightKey = key
        // Far out, each galaxy's name, very faint, under its stars (#137 A3).
        stats.galaxyNames = labelsReady ? galaxyNames.draw(ctx, scene, frame, colours, dpr, galaxyNamesLeftOut) : 0
      }

      // Haze under every nebula (one sky: its cloud, above), and the blurred stars of those outside the focus.
      ctx.imageSmoothingEnabled = true
      for (let n = 0; n < nebulaCount; n += 1) {
        const reach = nebulaR[n] * (scene.galaxy ? CLOUD_REACH : TILE_REACH)
        if (!onScreen(nebulaX[n], nebulaY[n], reach)) continue
        const tile = tileOf(n, reach)
        const box = [nebulaX[n] - reach, nebulaY[n] - reach, reach * 2, reach * 2] as const
        if (!scene.galaxy) {
          ctx.globalAlpha = nebulaDim(n)
          ctx.drawImage(tile.haze, ...box)
        }
        const blurred = 1 - sharpness[n]
        if (blurred > 0.01) {
          ctx.globalAlpha = blurred * nebulaDim(n) * (scene.nebulae[n].dim ?? 1)
          ctx.drawImage(tile.stars, ...box)
        }
        stats.tileDraws += 1
      }
      stats.tilePaints = tiles.paints

      // 卡 136：学科视图底部的行星地平线。
      if (frame.handover && frame.handover.turn !== handoverTurn) {
        handoverTurn = frame.handover.turn
        planetsBefore = planets
      }
      const horizon = drawHorizon(ctx, scene, frame, flatInk, planetsBefore)
      stats.horizon = horizon.body
      planets = horizon.planets

      // The nebula whose link has keyboard focus: a ring in the focus colour.
      if (frame.highlightNebula >= 0 && frame.highlightNebula < nebulaCount) {
        const n = frame.highlightNebula
        ctx.globalAlpha = 1
        ctx.strokeStyle = colours.lit
        ctx.lineWidth = 2
        ctx.setLineDash([])
        ctx.beginPath()
        ctx.arc(nebulaX[n], nebulaY[n], nebulaR[n] * 1.05 + 4, 0, Math.PI * 2)
        ctx.stroke()
        stats.highlightNebula = n
      } else {
        stats.highlightNebula = -1
        // The cluster under the mouse from far out (#756): the same ring, thinner and fainter, so the whole cluster answers the pointer.
        const ring = frame.hoverRing ?? -1
        const around = ring >= 0 && ring < nebulaCount ? clusterAsDrawn(ring, scene.nebula, x, y, starAlpha, count) : null
        if (around) {
          // Round the stars as drawn, not the cloud's disc: the disc keeps room round them the eye does not see as the cluster.
          ctx.globalAlpha = HOVER_RING_ALPHA
          ctx.strokeStyle = colours.lit
          ctx.lineWidth = 1.5
          ctx.setLineDash([])
          ctx.beginPath()
          ctx.arc(around.x, around.y, around.r + Math.max(frame.glyphSize * 0.5, frame.dotRadius * 2) + HOVER_RING_PAD, 0, Math.PI * 2)
          ctx.stroke()
          ctx.globalAlpha = 1
        }
      }

      // The cluster a newcomer's first landing points at (#769): a soft ring of light round its stars as drawn.
      const mark = frame.markCluster ?? -1
      const marked = mark >= 0 && mark < nebulaCount ? clusterAsDrawn(mark, scene.nebula, x, y, starAlpha, count) : null
      stats.markCluster = marked ? mark : -1
      if (marked) {
        const r = marked.r + Math.max(frame.glyphSize * 0.5, frame.dotRadius * 2) + LANDING_MARK.pad
        const strength = LANDING_MARK.alpha * Math.max(0, Math.min(1, frame.markAlpha ?? 1))
        ctx.strokeStyle = colours.lit
        ctx.setLineDash([])
        // 卡 136：只画一圈实线，不再垫宽的发光描边。
        ctx.globalAlpha = strength
        ctx.lineWidth = LANDING_MARK.width
        ctx.beginPath()
        ctx.arc(marked.x, marked.y, r, 0, Math.PI * 2)
        ctx.stroke()
        ctx.globalAlpha = 1
      }

      // A recommended star is always a full glyph, at least 12 px: the way in.
      const beacons = new Set(scene.recommendations ?? (scene.recommended >= 0 ? [scene.recommended] : []))
      const isBeacon = (i: number) => beacons.has(i)
      // Grows with the zoom like every glyph, never under 12 px: no jump as dots turn to glyphs (#134).
      const beaconSize = Math.max(12, Math.min(frame.glyphSize, 32))
      const drag = frame.drag
      const glyphR = Math.max(frame.glyphSize * 0.42, frame.dotRadius * 2)
      // 卡 137：星座天空的星按六种状态画形状，框不小于 STAR_BOX.min。
      const box137 = Math.max(STAR_BOX.min, frame.glyphSize)
      // 正在点亮的星：从进度环在原位变成四芒星，画它、量它都按这一刻的样子。
      const igniting = ignitionLooks(frame)
      const radiusOf = (i: number) => (figured ? (igniting.has(i) ? ignitionReach(igniting.get(i)!, box137) : starReach(box137, state[i], isBeacon(i))) : isBeacon(i) ? beaconSize * 0.45 : glyphR)
      /**
       * The stars whose names insist (#144): the key stars (#138 B2), the star
       * in focus, and while a star is dragged (B8) its linked stars. Their
       * names find a place over other stars if they must, and the names at
       * the screen's edge keep clear of them.
       */
      const insists = (i: number) => keyStar[i] === 1 || i === frame.focusStar || Boolean(drag && drag.amount > 0.01 && drag.related[i] === 1)

      /** How far star `i` is picked out as the chosen (or focused) one, 0..1: it goes over from the last to the next (`frame.choice`). */
      const picked = (i: number) => (frame.choice ? (frame.choice.shares.get(i) ?? 0) : i === frame.focusStar ? 1 : 0)

      const fadeStep = !(frame.labelFadeMs && frame.labelFadeMs > 0) || frame.time === undefined || lastLabelTime === null
        ? 1
        : Math.max(0, frame.time - lastLabelTime) / frame.labelFadeMs
      lastLabelTime = frame.time ?? null
      labelFrame += 1
      let settling = false

      // A hovered star's name fades in, and out once the pointer leaves it (#138 B2); so do its
      // side branches on a found path (#489, `drawPath` below), so this comes before the lines.
      const hovered = frame.hoveredStar ?? -1
      if (hovered >= 0 && !hoverFades.has(hovered)) hoverFades.set(hovered, 0)
      for (const [i, amount] of hoverFades) {
        const next = i === hovered ? Math.min(1, amount + fadeStep) : Math.max(0, amount - fadeStep)
        if (next <= 0 && i !== hovered) hoverFades.delete(i)
        else hoverFades.set(i, next)
        if (next > 0 && next < 1) settling = true
      }

      // Connection lines (#121): by layer and tier, in their own module. Names keep clear of what it lists.
      const segments: Segment[] = []
      const cores: Circle[] = []
      for (let n = 0; n < nebulaCount; n += 1) cores.push({ x: nebulaX[n], y: nebulaY[n], r: nebulaR[n] * 0.9 })
      const placed: Box[] = []
      // The phone's zoom buttons (#76, #144): no name goes under them. With a star
      // chosen they move up into the top band, and the sheet has the bottom.
      // A constellation has none (#873); what stands over it is in `keepOut`.
      if (viewport.sheet !== undefined && !figured && !((frame.starFocus ?? 0) > 0)) {
        const corner = REVEAL.phoneZoomCorner
        const inset = Math.max(0, viewport.sheet - sheetBand(0))
        placed.push({ x0: width - corner.width, y0: height - inset - corner.height, x1: width, y1: height })
      }
      // 卡 137：页面盖在画布上的面板，名字一律不进。
      for (const b of frame.keepOut ?? []) placed.push(b)
      // The stars a name at the edge keeps clear of (#144 B4): gathered only once one is placed.
      let edgeStars: EdgeStars | null = null
      const starsForEdges = (): EdgeStars => {
        if (edgeStars) return edgeStars
        const key: Circle[] = []
        const other: Circle[] = []
        const pad = REVEAL.edgeLabel.keyStarPad
        for (let i = 0; i < count; i += 1) {
          if (starAlpha[i] < DRAW_THRESHOLD) continue
          const r = radiusOf(i)
          if (!onScreen(x[i], y[i], r + pad)) continue
          if (insists(i)) key.push({ x: x[i], y: y[i], r: r + pad })
          else other.push({ x: x[i], y: y[i], r })
        }
        edgeStars = { key, other }
        return edgeStars
      }
      // Names at the edge are placed with the lines, so star names keep clear
      // of them, but painted last, over the stars (#138 D5: `drawEdgeLabels` below).
      const edgeLabels: EdgeLabel[] = []
      // The ring (#120) is on whenever the engine shifts galaxies; lines then take the shorter side.
      // 卡 136：星座连线就是学习路线；前置关系的线只在选中、拖动、寻路时出现。
      // 星座线单独收集：星名与星座名避开它，天区名不必（全景上它们细而密，天区名有描边）。
      const figureSegments: Segment[] = []
      // 卡 138 B：连线按星框缩放、对齐设备像素，在星外留缝。
      // 卡 139 补：鼠标悬停的星座提亮（引擎已缓动）。
      const glowOf = (n: number) => (frame.figureGlow ? frame.figureGlow[n] ?? 0 : 0)
      // #872：光到了点亮的星（四芒，没有环）：里面透出一层冷白，金色仍在底下。
      const sparkle = (c: CanvasRenderingContext2D, i: number, energy: number) => {
        c.globalAlpha = energy * 0.75
        c.fillStyle = flatInk.flow
        sparklePath(c, x[i], y[i], STATE_GLYPH.lit.tip * box137 * (0.62 + 0.5 * energy), STATE_GLYPH.lit.waist * 0.8)
        c.fill()
      }
      const lineLook = { box: box137, dpr, reach: radiusOf, glow: glowOf, sparkle }
      // 卡 138 A：转盘单独画的天区：连线与星画进离屏图，分辨率随虚化降低，放大贴回即是虚化（不靠 ctx.filter，Safari 也一样）。
      const drawCarousel = (car: NonNullable<SceneFrame['carousel']>, box: number, dimOf: (n: number) => number) => {
        const drawn: NonNullable<RenderStats['carousel']> = []
        const lines: FigureStats = { figures: 0, segments: 0, litSegments: 0, dots: 0, tethers: 0 }
        for (let n = 0; n < nebulaCount; n += 1) {
          if (car.shown[n] !== 1 || car.alpha[n] < 0.01) continue
          const k = car.scale[n]
          // 光流不在转盘的离屏图上走（那里的坐标不是画面的）。
          const regionFrame: SceneFrame = { ...frame, attention: frame.attention && { ...frame.attention, flow: undefined }, ox: car.ox[n], oy: car.oy[n], scale: frame.scale * k, glyphSize: frame.glyphSize * k }
          const own = scene.figures!.filter((f) => f.nebula === n)
          const members: number[] = []
          for (let i = 0; i < count; i += 1) if (scene.nebula[i] === n) members.push(i)
          const reach = box * k
          let bx0 = Infinity
          let by0 = Infinity
          let bx1 = -Infinity
          let by1 = -Infinity
          for (const f of own) {
            const b = figureBox(f, regionFrame)
            bx0 = Math.min(bx0, b.x0)
            by0 = Math.min(by0, b.y0)
            bx1 = Math.max(bx1, b.x1)
            by1 = Math.max(by1, b.y1)
          }
          for (const i of members) {
            bx0 = Math.min(bx0, x[i])
            by0 = Math.min(by0, y[i])
            bx1 = Math.max(bx1, x[i])
            by1 = Math.max(by1, y[i])
          }
          const pad = reach + 4 + car.blur[n] * 2
          bx0 = Math.max(-pad, Math.floor(bx0 - pad))
          by0 = Math.max(-pad, Math.floor(by0 - pad))
          bx1 = Math.min(width + pad, Math.ceil(bx1 + pad))
          by1 = Math.min(height + pad, Math.ceil(by1 + pad))
          if (!(bx1 > bx0 && by1 > by0)) continue
          const resolution = dpr / (1 + car.blur[n] * 0.8)
          const w = Math.max(1, Math.ceil((bx1 - bx0) * resolution))
          const h = Math.max(1, Math.ceil((by1 - by0) * resolution))
          const off = (carouselCanvases[drawn.length] ??= makeCanvas(w, h))
          if (off.width !== w || off.height !== h) {
            off.width = w
            off.height = h
          }
          const o = off.getContext('2d')
          if (!o) continue
          o.setTransform(1, 0, 0, 1, 0, 0)
          o.clearRect(0, 0, w, h)
          o.setTransform(resolution, 0, 0, resolution, -bx0 * resolution, -by0 * resolution)
          const inner = dimOf(n)
          const part = drawFigures(o, { ...scene, figures: own }, regionFrame, flatInk, () => inner, undefined, { box: reach, dpr: resolution, reach: (s: number) => radiusOf(s) * k, glow: glowOf })
          for (const key of Object.keys(lines) as (keyof FigureStats)[]) lines[key] += part[key]
          const starInk = Math.min(1, inner * (1 + FIGURE_HOVER.alpha * glowOf(n)))
          for (const i of members) {
            const look = igniting.get(i)
            if (!look) {
              drawStar(o, x[i], y[i], reach, state[i], scene.reviewDue[i] === 1, starInk, colours, flatInk)
              continue
            }
            // 光晕画在主画布上：离屏图只比星座大一圈，会把它裁成方的。
            drawIgnitionGlow(ctx, x[i], y[i], reach, look, starInk * car.alpha[n], colours)
            drawIgnition(o, x[i], y[i], reach, look, scene.reviewDue[i] === 1, starInk, colours, flatInk)
          }
          ctx.globalAlpha = car.alpha[n]
          ctx.imageSmoothingEnabled = true
          ctx.drawImage(off, 0, 0, w, h, bx0, by0, w / resolution, h / resolution)
          drawn.push({ nebula: n, resolution, alpha: car.alpha[n] })
        }
        ctx.globalAlpha = 1
        return { drawn, lines }
      }
      const carousel = figured ? frame.carousel : undefined
      const aside = carousel ? drawCarousel(carousel, box137, nebulaDim) : null
      stats.carousel = aside?.drawn
      // 卡 138 A：单独画过的与藏起的天区不再画一遍。
      const steady = carousel ? { ...scene, figures: scene.figures!.filter((f) => carousel.shown[f.nebula] !== 1 && carousel.alpha[f.nebula] > 0.005) } : scene
      stats.figures = drawFigures(ctx, steady, frame, flatInk, nebulaDim, figureSegments, lineLook)
      if (aside) for (const key of Object.keys(aside.lines) as (keyof FigureStats)[]) stats.figures[key] += aside.lines[key]
      // 卡 137：刚点亮的星所在星座、收集完成的星座，金线描一遍。
      if (figured) {
        const k = lineScale(box137)
        drawLineDraws(ctx, scene, frame, colours, () => crispWidth(LINE_LOOK.lit * k, dpr), (i) => (i >= 0 ? radiusOf(i) : 0) + LINE_LOOK.gap * k, k)
        // 卡 137 补：解锁的金线，从刚点亮的星描向它解锁的星。
        drawUnlockLines(ctx, scene, frame, colours, crispWidth(LINE_LOOK.lit * k, dpr), (i) => radiusOf(i) + LINE_LOOK.gap * k, { width, height }, k)
      }
      const linkFrame = figured ? { ...frame, lineReveal: { bridges: 0, tiers: frame.lineReveal.tiers.map(() => 0) } } : frame
      // 卡 136：选中星的环与它下方的星名，去向名让开。
      const focusKeep: Box[] = []
      const focused = frame.focusStar
      if (focused >= 0 && starAlpha[focused] >= DRAW_THRESHOLD) {
        const rr = radiusOf(focused) * CHOSEN.ring.gap + CHOSEN.ring.pad
        const fx = x[focused]
        const fy = y[focused]
        focusKeep.push(
          { x0: fx - rr, y0: fy - rr, x1: fx + rr, y1: fy + rr },
          { x0: fx - FOCUS_KEEP.nameHalfPx, y0: fy, x1: fx + FOCUS_KEEP.nameHalfPx, y1: fy + rr + FOCUS_KEEP.nameBelowPx },
        )
      }
      // 卡 139 补：去向名排在屏幕边上，让开对准的星座的名字要落的地方（星座屏内部分的正下方）。
      if (figured && frame.chosenNebula >= 0) {
        for (const figure of scene.figures ?? []) {
          if (figure.nebula !== frame.chosenNebula) continue
          const own = figureDrawnBox(figure, frame)
          if (own.x1 < 0 || own.x0 > width || own.y1 < 0 || own.y0 > height) continue
          const below = own.y1 + starReach(box137, STATE_READY, true)
          focusKeep.push({ x0: Math.max(0, own.x0), y0: below, x1: Math.min(width, own.x1), y1: below + FIGURE_NAME_ROOM })
        }
      }
      const leadSegments: Segment[] = []
      stats.links = drawLinks(ctx, scene, linkFrame, colours, { segments, boxes: placed, labels: edgeLabels, stars: starsForEdges, keep: focusKeep, curves: leadSegments }, {
        wrap: frame.galaxyShift !== undefined,
        glowSprite,
        look: figured ? { ...lineLook, ink: flatInk } : undefined,
        ownNames: width < NARROW_STAGE_PX ? NARROW_LINKED_NAMES : Infinity,
      })
      // A path found (#489): its own layer over the lines, under the stars.
      const chainSegments: Segment[] = []
      // Its side branches only for the star in focus, or under the pointer as far as it is lifted.
      stats.path = drawPath(ctx, scene, frame, colours, { segments, chain: chainSegments }, {
        wrap: frame.galaxyShift !== undefined,
        reveal: (i) => (i >= 0 ? Math.max(picked(i), hoverFades.get(i) ?? 0) : 0),
      })
      // Where the edge names went this frame, for the page's own overlays (#145 keeps its labels clear of them).
      stats.edgeLabels = edgeLabels.map(({ text, box, alpha }) => ({ text, x0: box.x0, y0: box.y0, x1: box.x1, y1: box.y1, alpha }))

      const breath = frame.breath
      const glyphs = 1 - frame.dotBlend
      // The glyph's two cuts (#134): as a glyph grows past SMALL_CUT_BELOW the
      // bolder small cut gives way to the large one over GLYPH_CUT_FADE -- the
      // large fades in, then the small fades out, and the marks' geometry is
      // blended between the two -- so a continuous zoom never swaps one look
      // for the other in a single frame.
      const largeIn = (box: number) => ramp(box, [GLYPH_CUT_FADE[0], SMALL_CUT_BELOW])
      const smallOut = (box: number) => 1 - ramp(box, [SMALL_CUT_BELOW, GLYPH_CUT_FADE[1]])
      const margin = Math.max(frame.glyphSize, 16) * 2
      const visible = (i: number) => {
        const px = x[i]
        const py = y[i]
        return !(px < -margin || py < -margin || px > width + margin || py > height + margin)
      }
      // How much of itself a star keeps: the focus star all, the rest `frame.dim`;
      // while a star is dragged (#136) it and its linked stars all, the rest fade further.
      const dragDim = drag ? 1 - (1 - DRAG.dimStars) * drag.amount : 1
      const kept = (i: number) => (drag && drag.related[i] === 1 ? 1 : (frame.dim + (1 - frame.dim) * picked(i)) * dragDim)
      /** The dragged star grows a little while it is held. */
      const grown = (i: number) => (drag && drag.star === i ? drag.grow : 1)
      const pressedStar = frame.pressedStar ?? -1
      const sunk = (i: number) => (i === pressedStar ? PRESS.scale : 1)

      /** How far star `i` is lifted by the pointer, 0..1. */
      const lifted = (i: number) => hoverFades.get(i) ?? 0
      const lift = (i: number) => 1 + (HOVER.scale - 1) * lifted(i)
      /** A ring of light around a star, in screen px: a wide faint pass under the fine line, whole or from `from` to `to`. */
      const starRing = (i: number, radius: number, width: number, colour: string, alpha: number, from = 0, to = Math.PI * 2) => {
        if (alpha < 0.01) return
        ctx.save()
        ctx.strokeStyle = colour
        ctx.lineCap = 'round'
        ctx.globalAlpha = Math.min(1, alpha)
        ctx.lineWidth = width
        ctx.beginPath()
        ctx.arc(x[i], y[i], radius, from, to)
        ctx.stroke()
        ctx.restore()
      }

      // 选中的那一圈：停在哪颗星上、在哪条路上。
      const ringed = chosenRings(frame.choice?.marks ?? [], (i) => chosenLook(box137 * grown(i) * sunk(i) * lift(i), state[i], isBeacon(i), dpr), frame)
      const chosenShare = (i: number) => (frame.choice ? (ringed.chosen.get(i) ?? 0) : i === frame.focusStar ? 1 : 0)

      const dotLooks = [STATE_LIT, STATE_IN_PROGRESS, STATE_READY, STATE_WAITING].map((st) => panoramaDot(DOT[st].lit, look))
      // A dot's box: the engine's, grown toward the glyph box where the map is sparse enough to have room.
      const dotBox = dotBoxFor(frame.dotRadius, frame.glyphSize)
      // Stars in focus: dots on the whole map, glyphs zoomed in, crossfading between.
      // A dragged star is drawn last, over the stars it passes.
      const lastStar = drag ? drag.star : count - 1
      // 卡 137 补：解锁的星亮起来之前仍是等待中的小点，亮起来时从小放大到原样。
      const unlocking = figured ? unlockLooks(frame) : null
      for (let j = 0; j < count; j += 1) {
        const i = j < lastStar ? j : j === count - 1 ? lastStar : j + 1
        const a = starAlpha[i]
        if (a < DRAW_THRESHOLD || !visible(i)) continue
        const focus = kept(i) * (scene.nebulae[scene.nebula[i]]?.dim ?? 1)
        const beacon = isBeacon(i)
        const breathing = breath && breath.index === i
        if (figured) {
          const glow = 1 + FIGURE_HOVER.alpha * glowOf(scene.nebula[i])
          const alpha = a * focus * glow * (i === pressedStar ? PRESS.alpha : 1) * (1 + (HOVER.alpha - 1) * lifted(i))
          const unlock = unlocking?.get(i)
          const drawn = unlock?.waiting ? STATE_WAITING : state[i]
          // 卡 139 补：悬停、选中落在星自己的那一圈上，不另加圆。
          const mark = { hover: lifted(i), chosen: chosenShare(i), recommended: beacon }
          const box = box137 * grown(i) * sunk(i) * lift(i) * (unlock?.grow ?? 1)
          const look = igniting.get(i)
          if (look) {
            drawIgnitionGlow(ctx, x[i], y[i], box, look, alpha, colours)
            drawIgnition(ctx, x[i], y[i], box, look, scene.reviewDue[i] === 1, alpha, colours, flatInk, dpr, mark)
          } else drawStar(ctx, x[i], y[i], box, drawn, scene.reviewDue[i] === 1, alpha, colours, flatInk, scene.progress[i], dpr, mark)
        } else if (glyphs > 0.01 || beacon) {
          const box = beacon ? beaconSize : frame.glyphSize
          const alpha = Math.min(1, a * (beacon ? 1 : glyphs) * (breathing ? breath.alpha : 1) * focus * (i === pressedStar ? PRESS.alpha : 1) * (1 + (HOVER.alpha - 1) * lifted(i)))
          const grow = (breathing ? breath.scale : 1) * grown(i) * sunk(i) * lift(i)
          for (const [sprites, cut, share] of [[set.small, GLYPH_SMALL, smallOut(box)], [set.large, GLYPH_LARGE, largeIn(box)]] as const) {
            if (share < 0.01) continue
            const sprite = sprites[state[i]]
            const size = (box * grow * sprite.extent * 2 * (cut === GLYPH_SMALL ? smallCutScale(box) : 1)) / cut.box
            ctx.globalAlpha = alpha * share
            ctx.drawImage(sprite.canvas, x[i] - size / 2, y[i] - size / 2, size, size)
          }
        }
        if (!figured && frame.dotBlend > 0.01 && !beacon) {
          // On the panorama a lit star is a small, dim dot without its glow: the light is its nebula's (#137 A2).
          const quiet = dotLooks[state[i]]
          const size = dotBox * quiet.radius * sunk(i) * lift(i)
          const alpha = Math.min(1, a * frame.dotBlend * focus * quiet.alpha * (i === pressedStar ? PRESS.alpha : 1) * (1 + (HOVER.alpha - 1) * lifted(i)))
          const at = [x[i] - size / 2, y[i] - size / 2, size, size] as const
          if (quiet.glow >= 0.99 || !DOT[state[i]].glow) {
            ctx.globalAlpha = alpha
            ctx.drawImage(set.dots[state[i]], ...at)
          } else {
            if (quiet.glow > 0.01) {
              ctx.globalAlpha = alpha * quiet.glow
              ctx.drawImage(set.dotGlows[state[i]], ...at)
            }
            ctx.globalAlpha = alpha
            ctx.drawImage(set.quietDots[state[i]], ...at)
          }
          // Due for review: the glyph's pip at dot scale, so the sixth state is told apart far out too.
          if (scene.reviewDue[i] === 1) {
            const unit = (size / DOT_CUT.box) * quiet.radius
            const off = (DOT_CUT.review.offset * unit) / Math.SQRT2
            ctx.globalAlpha = alpha
            ctx.fillStyle = colours.sky
            ctx.beginPath()
            ctx.arc(x[i] + off, y[i] - off, (DOT_CUT.review.radius + DOT_CUT.review.outline) * unit, 0, Math.PI * 2)
            ctx.fill()
            ctx.fillStyle = withAlpha(colours.text, DOT_ALPHA.review)
            ctx.beginPath()
            ctx.arc(x[i] + off, y[i] - off, DOT_CUT.review.radius * unit, 0, Math.PI * 2)
            ctx.fill()
          }
        }
        // The pointer's ring, and the open card's: a star says "this one" on
        // the star itself, not only by a name set down somewhere beside it.
        const up = figured ? 0 : lifted(i)
        const r = radiusOf(i)
        if (up > 0.01) {
          const ring = HOVER.ring
          starRing(i, r * ring.gap + ring.pad, ring.width, colours.ice ?? STAR_INK.ice, ring.alpha * up * focus * a)
        }
        if (!figured && chosenShare(i) > 0.01) {
          // A lock-on: four arcs of gold light, and a faint ring inside them (the constellation sky marks the star's own ring instead, card 139 follow-up).
          const ring = CHOSEN.ring
          const radius = r * ring.gap + ring.pad
          const span = (Math.PI * 2) / CHOSEN.arcs
          for (let k = 0; k < CHOSEN.arcs; k += 1) {
            const from = CHOSEN.turn + k * span + CHOSEN.gap / 2
            starRing(i, radius, ring.width, colours.lit, ring.alpha * a * chosenShare(i), from, from + span - CHOSEN.gap)
          }
          starRing(i, radius * CHOSEN.inner.at, CHOSEN.inner.width, colours.lit, CHOSEN.inner.alpha * a * chosenShare(i))
        }
        stats.starDraws += 1
      }

      if (figured) drawChosenRings(ctx, ringed.rings, colours)

      // 卡 137：常驻提醒（对准的星座里该去的那一颗呼吸、推荐的虚线环、第 1 级起点信标）与解锁的星亮起来。
      if (figured) {
        const live = { breathe: [] as number[], recommended: [] as number[], beacons: [] as number[] }
        const shown = (i: number) => i >= 0 && i < count && starAlpha[i] >= DRAW_THRESHOLD && visible(i)
        const breathing = frame.attention?.breathe ?? -1
        if (shown(breathing) && !unlocking?.get(breathing)?.waiting) live.breathe.push(breathing)
        for (const i of beacons) if (shown(i)) live.recommended.push(i)
        const startShare = 1 - (frame.levelAmount ?? 0)
        if (startShare > 0.01 && scene.regionStart && scene.regionState) {
          for (let n = 0; n < scene.regionStart.length; n += 1) {
            const i = scene.regionStart[n]
            if (scene.regionState[n] === REGION_UNTOUCHED && shown(i) && !beacons.has(i)) live.beacons.push(i)
          }
        }
        drawLiveMarks(ctx, frame, colours, live, (i) => box137 * grown(i) * lift(i), (i) => starAlpha[i] * kept(i) * (i === breathing ? frame.attention?.breatheShare ?? 1 : 1), startShare, (i) => markAmount({ hover: lifted(i), chosen: chosenShare(i), recommended: true }), (i) => (unlocking?.get(i)?.waiting ? STATE_WAITING : state[i]))
        drawUnlockIgnites(ctx, frame, colours, () => box137)
        for (const light of frame.attention?.flow?.lights.values() ?? []) light.draw(ctx, { ink: { core: flatInk.flow, glow: colours.ice ?? STAR_INK.ice }, scale: lineScale(box137) })
      }
      // Live marks (progress arcs, the recommendation, review pips, skills):
      // glyphs only; the recommended star has its ring at every zoom.
      for (let i = 0; i < count; i += 1) {
        if (figured) break
        const a = starAlpha[i]
        if (a < DRAW_THRESHOLD || !visible(i)) continue
        const beacon = isBeacon(i)
        const show = beacon ? 1 : glyphs
        if (show < 0.01) continue
        const inProgress = state[i] === STATE_IN_PROGRESS
        const review = scene.reviewDue[i] === 1
        const skills = frame.showSkills > 0.01 ? scene.skills[i] : undefined
        if (!beacon && !inProgress && !review && !skills?.length) continue
        const px = x[i]
        const py = y[i]
        const box = beacon ? beaconSize : frame.glyphSize
        const grow = (breath && breath.index === i ? breath.scale : 1) * grown(i)
        const fade = a * show * kept(i)
        if (glyphs > 0.01 && inProgress && scene.progress[i] > 0) {
          // 进度弧：底环上的一段实心金弧。
          ctx.save()
          ctx.strokeStyle = colours.lit
          ctx.lineCap = 'butt'
          ctx.globalAlpha = fade
          ctx.lineWidth = FLAT_GLYPH.inProgress.width * box * grow
          ctx.beginPath()
          ctx.arc(px, py, FLAT_GLYPH.inProgress.ring * box * grow, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, scene.progress[i]))
          ctx.stroke()
          ctx.restore()
        }
        if (beacon) {
          // 推荐的星：一圈金色虚线硬边环，不再有光晕。
          const rec = FLAT_GLYPH.recommended
          ctx.globalAlpha = fade
          ctx.save()
          ctx.translate(px, py)
          ctx.setLineDash([Math.max(2, rec.dash[0] * box) * grow, Math.max(2, rec.dash[1] * box) * grow])
          ring(ctx, rec.ring * box * grow, Math.max(1.2, rec.width * box) * grow, colours.lit, 0.9)
          ctx.restore()
        }
        if (glyphs > 0.01 && review) {
          const offset = (FLAT_GLYPH.review.offset * box) / Math.SQRT2
          const radius = Math.max(1.6, FLAT_GLYPH.review.radius * box)
          ctx.globalAlpha = fade
          ctx.fillStyle = colours.sky
          ctx.beginPath()
          ctx.arc(px + offset, py - offset, radius + Math.max(1, FLAT_GLYPH.review.outline * box), 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = colours.text
          ctx.beginPath()
          ctx.arc(px + offset, py - offset, radius, 0, Math.PI * 2)
          ctx.fill()
        }
        if (skills?.length) {
          // Skill points: small dots on an arc over the star, clear of its name (#72 point 1).
          // An extension small star (#501) is a smaller, fainter ring while dark (the dot is
          // two pixels or less: dashes would blur into a ring), and lit it carries a glow.
          const radius = frame.glyphSize * 0.62
          const dot = Math.max(1.6, frame.glyphSize * 0.045)
          const extension = scene.skillExtension?.[i]
          skills.forEach((lit, k) => {
            const angle = Math.PI * (7 / 6 + ((2 / 3) * (k + 0.5)) / skills.length)
            const sx = px + Math.cos(angle) * radius
            const sy = py + Math.sin(angle) * radius
            const extra = extension?.[k] === true
            ctx.globalAlpha = fade * Math.min(1, frame.showSkills)
            if (extra && lit) {
              // 卡 136：点亮的拓展小星外加一圈淡金色块，不再是光晕。
              ctx.save()
              ctx.translate(sx, sy)
              flatCircle(ctx, dot * EXTENSION_DOT.glow, colours.lit, null, 0, EXTENSION_DOT.glowAlpha * 0.4 * ctx.globalAlpha)
              ctx.restore()
            }
            ctx.beginPath()
            ctx.arc(sx, sy, extra && !lit ? dot * EXTENSION_DOT.darkScale : dot, 0, Math.PI * 2)
            if (lit) {
              ctx.fillStyle = colours.lit
              ctx.fill()
            } else if (extra) {
              ctx.strokeStyle = withAlpha(colours.text, EXTENSION_DOT.darkAlpha)
              ctx.lineWidth = 1
              ctx.stroke()
            } else {
              ctx.strokeStyle = withAlpha(colours.text, 0.55)
              ctx.lineWidth = 1
              ctx.stroke()
            }
          })
        }
      }

      // Names (#134: by zoom). Each stays by its own nebula or star; a name
      // with no free place is left out, and one whose nebula is off screen is
      // not drawn. Names stay out of the bands the page keeps for its own
      // controls: the placer only considers spots inside this area. A name
      // that gains or loses its place fades in or out (`labelFadeMs`) instead
      // of blinking, and keeps its place and side while it can.
      // #873：矮屏上路线在页头旁边，名字也只在那一块里。
      const asideArea = viewport.panels?.aside
      const labelArea: Box = asideArea ? { x0: asideArea.left, y0: asideArea.top, x1: asideArea.right, y1: asideArea.bottom } : { x0: 0, y0: viewport.top ?? 0, x1: width, y1: height - (viewport.bottom ?? 0) }
      // The galaxy names' letters, while clearly drawn: a name keeps off them if it has
      // anywhere else to go, and sits on its dark backing if it must sit there.
      const galaxyCovers: readonly Box[] = scene.galaxy ? galaxyNames.boxes : []
      stats.galaxyNameBoxes = galaxyCovers
      const onGalaxyName = (b: Box) => galaxyCovers.length > 0 && coversAny(b, galaxyCovers)
      // A nebula (cluster) name is what the student taps (#747): it never sits on a galaxy name's
      // letters, backed or not. Where it has no other place, that galaxy name is left out instead
      // (#764; the page's heading says it too). So it keeps off the letters of names left out as well.
      const galaxyLetters = scene.galaxy ? galaxyNames.letters : []
      const letterCovers = galaxyLetters.map((letters) => letters.box)
      const crowded = new Set<number>()
      const names = { stars: 0, nebulae: 0 }
      const fadeOf = (key: string): LabelFade => {
        let entry = labelFades.get(key)
        if (!entry) {
          entry = { alpha: 0, slot: -1, placed: false, seen: 0, backed: false }
          labelFades.set(key, entry)
        }
        entry.seen = labelFrame
        return entry
      }
      const settle = (entry: LabelFade, placed: boolean) => {
        entry.alpha = placed ? Math.min(1, entry.alpha + fadeStep) : Math.max(0, entry.alpha - fadeStep)
        entry.placed = placed
        if (entry.alpha > 0 && entry.alpha < 1) settling = true
      }
      /** The candidate boxes with the side the name had last frame first: a name does not hop sides. */
      const preferring = (boxes: Box[], slot: number) => (slot > 0 && slot < boxes.length ? [boxes[slot], ...boxes.filter((_, k) => k !== slot)] : boxes)

      // 卡 136：进入天区后在每个星座下方写主题名与星座名（与星名一起避让）。
      const nameLines = figureSegments.length > 0 ? [...segments, ...figureSegments] : segments
      // 卡 139 补：去向弯线让星名让开；星座名的位置（星座正下方）去向名与弯线已经让开，不再按弯线挪。
      const starLines = leadSegments.length > 0 ? [...nameLines, ...leadSegments] : nameLines
      // 卡 137：星座名与第 1 级的区名互补，随级别交替。
      const titled = figured ? frame.titledNebula ?? -1 : -1
      // 卡 139 补：第 3 级选中星所在的星座不在画布上写名字（面包屑与星卡已经写了），随选中淡出。
      const focusNebula = figured && frame.focusStar >= 0 ? scene.nebula[frame.focusStar] : -1
      const focusQuiet = (n: number) => (n === focusNebula ? 1 - Math.min(1, frame.starFocus ?? 1) : 1)
      const figureNames = figured && labelsReady ? figureNameAlpha(frame) * (frame.levelAmount ?? 1) : 0
      let figureLabels = 0
      const figureNameBoxes: { figure: number; x0: number; y0: number; x1: number; y1: number }[] = []
      // 名字不压星：屏上每颗星连同它的环。
      const starDiscs: (Circle & { i: number })[] = []
      if (figured) {
        for (let i = 0; i < count; i += 1) {
          if (starAlpha[i] < DRAW_THRESHOLD || !visible(i) || !onScreen(x[i], y[i], radiusOf(i))) continue
          starDiscs.push({ i, x: x[i], y: y[i], r: radiusOf(i) + FIGURE_NAME.starPadPx })
        }
      }
      if (figureNames > 0.01) {
        ctx.textAlign = 'left'
        ctx.textBaseline = 'top'
        // 手机选中星时底部是星卡，名字留在它上方。
        const area: Box =
          viewport.sheet !== undefined && (frame.starFocus ?? 0) > 0 ? { ...labelArea, y1: Math.min(labelArea.y1, height - viewport.sheet) } : labelArea
        for (const [f, figure] of scene.figures!.entries()) {
          // 卡 139 补：页面标题写着的那座（第 1 级转盘正中），画布不再写它的名字；
          // 卡 140：进到哪一座（第 2、3 级），页头已写它的名字，画布上也不重复。
          if (figure.nebula === titled || figure.nebula === frame.chosenNebula || besides(figure.nebula)) continue
          // 锚在星座的实际星位上；放大到星座出了画面时只看画面里的那部分星。
          const whole = figureDrawnBox(figure, frame)
          if (whole.x1 < 0 || whole.x0 > width || whole.y1 < area.y0 || whole.y0 > area.y1) continue
          const box = figureDrawnBox(figure, frame, area)
          const lit = (() => {
            let on = 0
            let all = 0
            for (const k of figure.star) {
              if (k < 0) continue
              all += 1
              if (state[k] === STATE_LIT) on += 1
            }
            return `${on} / ${all}`
          })()
          const second = figure.name ? `${figure.name} · ${lit}` : lit
          setFont(13, 700)
          const w1 = ctx.measureText(figure.topicName).width
          setFont(LABEL_TYPE.minPx, 500)
          const w2 = ctx.measureText(second).width
          const w = Math.max(w1, w2) + 4
          const h = 32
          const gap = 10
          // 名字锚在星座屏内部分的下方：居中、左齐、右齐；下沿出了屏就贴在屏内部分的下沿以内。
          const left = Math.max(box.x0, area.x0 + gap)
          const right = Math.min(box.x1, area.x1 - gap)
          const mid = (left + right) / 2
          const xs = [mid - w / 2, left, right - w].map((x) => Math.max(area.x0 + gap, Math.min(area.x1 - gap - w, x)))
          // 框是星心连成的：上下再让出一颗星画出来的半径。
          const reach = starReach(box137, STATE_READY, true)
          const below = box.y1 + reach + gap
          const inside = Math.min(box.y1 + reach, area.y1) - gap - h
          const above = box.y0 - reach - gap - h
          const around: Box[] = [below, inside, above].flatMap((y0) => xs.map((x0) => ({ x0, y0, x1: x0 + w, y1: y0 + h })))
          // 星座出了画面：外框的角上可能一颗星都没有，先挨着画面里它自己的星放，最下面的星优先。
          const clipped = box.x0 > whole.x0 + 1 || box.x1 < whole.x1 - 1 || box.y0 > whole.y0 + 1 || box.y1 < whole.y1 - 1
          const near: Box[] = []
          if (clipped) {
            const own: { x: number; y: number }[] = []
            for (const k of figure.star) {
              if (k < 0 || x[k] < area.x0 || x[k] > area.x1 || y[k] < area.y0 || y[k] > area.y1) continue
              own.push({ x: x[k], y: y[k] })
            }
            own.sort((a, b) => b.y - a.y)
            for (const p of own) {
              const clamp = (x0: number) => Math.max(area.x0 + gap, Math.min(area.x1 - gap - w, x0))
              for (const y0 of [p.y + reach + gap, p.y - reach - gap - h]) for (const x0 of [p.x - w / 2, p.x - reach, p.x + reach - w]) near.push({ x0: clamp(x0), y0, x1: clamp(x0) + w, y1: y0 + h })
            }
          }
          const spots: Box[] = [...near, ...around]
          const entry = fadeOf(`f${figure.topicName}:${figure.nebula}`)
          const found =
            placeLabel(preferring(spots, entry.slot), { boxes: placed, circles: starDiscs, segments: nameLines }, area) ??
            placeLabel(preferring(spots, entry.slot), { boxes: placed, circles: starDiscs, segments: [] }, area) ??
            placeLabel(preferring(spots, entry.slot), { boxes: placed, circles: [], segments: [] }, area) ??
            spots.find((spot) => spot.y1 <= area.y1) ??
            null
          settle(entry, found !== null)
          // 悬停的星座写大字名（下面的天区名），这一份让位：不占地方，随悬停淡出。
          const hovered = frame.figureGlowNames ? glowOf(figure.nebula) : 0
          if (found) {
            if (hovered < 0.01) placed.push(found)
            entry.slot = spots.indexOf(found)
          }
          const at = found ?? (entry.slot >= 0 ? spots[entry.slot] : null)
          if (!at || entry.alpha <= 0.001) continue
          ctx.globalAlpha = Math.min(1, figureNames * entry.alpha * nebulaDim(figure.nebula) * focusQuiet(figure.nebula) * (1 - Math.min(1, hovered)))
          if (ctx.globalAlpha <= 0.001) continue
          setFont(13, 700)
          outlinedText(figure.topicName, at.x0 + 2, at.y0, colours.text, colours.sky, 3)
          setFont(LABEL_TYPE.minPx, 500)
          outlinedText(second, at.x0 + 2, at.y0 + 17, flatInk.constellationName, colours.sky, 3)
          figureLabels += 1
          figureNameBoxes.push({ figure: f, ...at })
        }
      }
      stats.figureNames = figureLabels
      stats.figureNameBoxes = figureNameBoxes

      // Star names: nearest the focus point first, more as the zoom grows --
      // at first only the key stars', the rest further in or on hover (#138 B2).
      // While a star is held (#144 B8: a finger's long press, or the mouse) it and its linked
      // stars are named at any zoom a star can be grabbed at, before the other names come in.
      const grabbed = (i: number) => (drag && (drag.star === i || drag.related[i] === 1) ? drag.amount : 0)
      // Where each star name went, for the pointer (#755: hovering a name lifts its star).
      const starNameBoxes: StarNameBox[] = []
      stats.starNames = starNameBoxes
      // 卡 139 补：该去的那颗（第 1、2 级）写名字，第 1 级别的星不写名字时也写。它由光晕标出，名字旁不加字。
      const nextAlpha = frame.nextName && frame.nextName.star >= 0 && frame.nextName.star < count ? frame.nextName.alpha : 0
      const nextI = nextAlpha > 0.01 ? frame.nextName!.star : -1
      if ((frame.starLabelAlpha > 0.01 || (drag && drag.amount > 0.01) || nextI >= 0) && labelsReady) {
        // 卡 139 补：星名的字型一处定（labelType.ts）：在学的、选中的、推荐与下一步的 13/700（卡 143），其余 13/500；一行，不写状态行
        // （状态由星形说，星卡与可访问名里有）。字下一圈 3 px 的天空色描边，穿过的线在字处断开。
        const fonts137 = colours.fonts ?? { heading: colours.fontFamily, body: colours.fontFamily, number: colours.fontFamily }
        // 卡 143：星座天空每颗星都写短名（不写序号，先后看路线），样式按状态：点亮金字、学习中加粗白字带进度线、推荐（与下一步那颗）
        // 加粗白字、可学浅白、未解锁暗字。字型、挖空描边、对比度、截断与排位仍按 labelType.ts。
        const family = figured ? fonts137.body : colours.fontFamily
        const recommendedStars = new Set(scene.recommendations ?? [])
        type Look = 'lit' | 'progress' | 'next' | 'ready' | 'waiting'
        const lookOf = (i: number): Look =>
          i === nextI || (figured && recommendedStars.has(i)) ? 'next' : state[i] === STATE_LIT ? 'lit' : state[i] === STATE_IN_PROGRESS ? 'progress' : state[i] === STATE_READY ? 'ready' : 'waiting'
        const faceOf = (i: number) => (i === frame.focusStar || lookOf(i) === 'next' || lookOf(i) === 'progress' ? LABEL_TYPE.strong : LABEL_TYPE.name)
        const fontFor = (face: LabelFace) => labelFont(face, family)
        const halo = haloInk(colours.sky)
        ctx.textBaseline = 'middle'
        const nameKeep = REVEAL.keyName
        // A phone's stage (it has a sheet band) is narrow: a name is cut sooner there.
        const narrow = viewport.sheet !== undefined
        // 转到旁边一座时，它的名字按停下时的画面排（星位、星的大小、连线都用那时的），再画到自己的星旁边。
        const travel = figured ? frame.travel : undefined
        const [drawnX, drawnY] = [frame.x, frame.y]
        const [x, y] = travel ? [travel.x, travel.y] : [drawnX, drawnY]
        const seatBox = travel ? Math.max(STAR_BOX.min, travel.glyphSize) : 0
        const drawnRadius = radiusOf
        const starRadius = travel ? (i: number) => (igniting.has(i) ? drawnRadius(i) : starReach(seatBox, state[i], isBeacon(i))) : drawnRadius
        const nameLinesOff: readonly Segment[] = travel
          ? scene.figures!.filter((figure) => figure.nebula === travel.nebula).flatMap((figure) => figureLines(figure, travel, seatBox, starRadius))
          : starLines
        // 手机的星座近景里，名字离左右两边至少和页面别的内容一样远（#876）。
        const zoneNames = figured && (narrow || asideArea !== undefined)
        const nameArea: Box = zoneNames ? { ...labelArea, x0: Math.max(labelArea.x0, CLUSTER_FRAME.phone.edgePx), x1: Math.min(labelArea.x1, width - CLUSTER_FRAME.phone.edgePx) }
          // 宽屏放大后，星会落在上下两条控件带里：带里的浮层都量在 keepOut 里，名字只避开它们，不必让出整条带。
          : figured && (frame.level ?? 1) >= 3 && frame.keepOut?.length ? { x0: 0, y0: 0, x1: width, y1: height - (viewport.panels?.inset ?? 0) } : labelArea
        const widthOf = (text: string, font: string) => {
          const key = `${font}|${text}`
          let w = labelWidths.get(key)
          if (w === undefined) {
            ctx.font = font
            w = ctx.measureText(text).width
            labelWidths.set(key, w)
          }
          return w
        }
        // The stars on screen, in a grid, so a name only checks its neighbours.
        const cell = 64
        const grid = new Map<number, number[]>()
        const cellKey = (cx: number, cy: number) => (cx + 1024) * 4096 + (cy + 1024)
        const listed: number[] = []
        for (let i = 0; i < count; i += 1) {
          if (travel ? scene.nebula[i] !== travel.nebula : starAlpha[i] < DRAW_THRESHOLD || !visible(i)) continue
          listed.push(i)
          const k = cellKey(Math.floor(x[i] / cell), Math.floor(y[i] / cell))
          const bucket = grid.get(k)
          if (bucket) bucket.push(i)
          else grid.set(k, [i])
        }
        const reachR = Math.max(glyphR, beaconSize * 0.45)
        /** The stars around `box` but `own`: all of them, and split into those whose names insist and the rest. */
        const near = (box: Box, own: number): { all: Circle[]; keys: Circle[]; others: Circle[] } => {
          const all: Circle[] = []
          const keys: Circle[] = []
          const others: Circle[] = []
          for (let cx = Math.floor((box.x0 - reachR) / cell); cx <= Math.floor((box.x1 + reachR) / cell); cx += 1) {
            for (let cy = Math.floor((box.y0 - reachR) / cell); cy <= Math.floor((box.y1 + reachR) / cell); cy += 1) {
              for (const j of grid.get(cellKey(cx, cy)) ?? []) {
                if (j === own) continue
                // 卡 139 补：选中的星按它的锁定环算，别的名字不压上去。
                const circle = { x: x[j], y: y[j], r: j === frame.focusStar ? starRadius(j) * CHOSEN.ring.gap + CHOSEN.ring.pad : starRadius(j) }
                all.push(circle)
                if (insists(j)) keys.push(circle)
                else others.push(circle)
              }
            }
          }
          return { all, keys, others }
        }
        const reach = frame.starNameReach
        const rest = frame.restStarNames ?? 1
        const focus = frame.focusStar
        const candidates: { i: number; base: number; d: number; was: boolean; key: boolean; insist: boolean }[] = []
        for (const i of listed) {
          if (x[i] < 0 || y[i] < 0 || x[i] > width || y[i] > height) continue
          const d = reach ? Math.hypot(x[i] - reach.x, y[i] - reach.y) : 0
          // The dragged star keeps its name wherever the hand takes it (#136).
          const held = Boolean(drag && drag.star === i)
          // 卡 139 补：星座天空里的关键星只有下一步那颗与在学的（每座至多两颗）。
          const key = (figured ? regionKey[i] === 1 : keyStar[i] === 1) || i === frame.focusStar
          // A key star by zoom; any other only as far as `restStarNames` lets it, while hovered,
          // or while linked to a dragged star (its names say what it connects to).
          const asked = Math.max(hoverFades.get(i) ?? 0, drag && drag.related[i] === 1 ? drag.amount : 0)
          // 卡 143：星座天空里别的星也写短名（restStarNames 为 1）。
          const keyShare = key ? 1 : rest
          const share = held ? 1 : Math.max(keyShare * (reach ? reachFade(d, reach) : 1), asked)
          const base = Math.max(frame.starLabelAlpha * share, grabbed(i), i === nextI ? nextAlpha : 0)
          const known = labelFades.get(`s${i}`)
          if (base < 0.01 && !(known && known.alpha > 0)) continue
          candidates.push({ i, base, d, was: known?.placed ?? false, key: key || asked > 0 || i === nextI, insist: insists(i) })
        }
        // 正在离开的那座：名字照停着时排好的样子跟着星走；出了画面也记着，拖回来还是它。
        const leaving: number[] = []
        if (travel) {
          for (let i = 0; i < count; i += 1) {
            const known = scene.nebula[i] !== travel.nebula ? labelFades.get(`s${i}`) : undefined
            if (known?.hold) leaving.push(i)
          }
        }
        // The dragged star first, the focused and hovered stars next, then the key stars,
        // then the names already up (they keep their place), then by distance.
        const first = (i: number) => (drag && drag.star === i ? -2 : i === frame.focusStar || i === hovered || i === nextI ? -1 : 0)
        // 挤不下时先留下一步（呼吸的那颗）、在学的，再是点亮的。
        const breathing = frame.attention?.breathe ?? -1
        const relevance = (i: number) => (i === breathing ? 0 : state[i] === STATE_IN_PROGRESS ? 1 : state[i] === STATE_LIT ? 2 : 3)
        candidates.sort((a, b) =>
          first(a.i) - first(b.i) || Number(b.key) - Number(a.key) || relevance(a.i) - relevance(b.i) || Number(b.was) - Number(a.was) || a.d - b.d)
        // 手机的星座近景：几颗星的名字一起排，放不下一行就写两行，不压线、不压星、不相交（#872 之后 320 宽上还会压）。
        let together = new Map<number, ZoneSpot>()
        if (zoneNames && !drag && !(travel && travel.nebula === stoodAt)) {
          const asked = candidates.filter((c) => c.base >= 0.01)
          if (asked.length <= ZONE_NAME.most) {
            const px = (v: number) => Math.round(v * 4)
            const key = [
              scene.mapKey, frame.labelFont?.epoch, focus, px(nameArea.x0), px(nameArea.y0), px(nameArea.x1), px(nameArea.y1),
              ...listed.flatMap((i) => [i, scene.names[i], px(x[i]), px(y[i]), px(starRadius(i)), faceOf(i).weight]),
              ...asked.map(({ i }) => i),
              ...[...placed, ...nameLinesOff].flatMap((b) => [px(b.x0), px(b.y0), px(b.x1), px(b.y1)]),
            ].join()
            if (zoneLayout.key === key) together = zoneLayout.spots
            else {
              let found = placeTogether(asked.map(({ i }) => zoneSpots(i, ZONE_NAME.clearPx)))
              // 有一颗没处放：贴着线、贴着减弱动效时的小箭头也行，只是不压上去。
              if (found.includes(null)) {
                const lines = nameLinesOff.map((s) => (s.arrow ? shortened(s, ZONE_NAME.arrowTight) : s))
                found = placeTogether(asked.map(({ i }) => zoneSpots(i, 0, lines)))
              }
              found.forEach((spot, k) => spot && together.set(asked[k].i, spot))
              zoneLayout = { key, spots: together }
            }
            // 没排进去的照旧逐个找空位，先让开排好的这些。
            for (const spot of together.values()) placed.push(spot.box)
          }
        }
        /** 这颗星的名字能放的每一处：不出 `nameArea`，不碰面板、已放好的名字、别的星和连线。 */
        function zoneSpots(i: number, c: number, keepOff: readonly Segment[] = nameLinesOff): ZoneSpot[] {
          const name = scene!.names[i] ?? ''
          const face = faceOf(i)
          const font = fontFor(face)
          const row = labelLineHeight(face)
          const r = i === focus ? starRadius(i) * CHOSEN.ring.gap + CHOSEN.ring.pad : starRadius(i)
          const own = { x: x[i], y: y[i] }
          const last = labelFades.get(`s${i}`)?.spot
          const spots: ZoneSpot[] = []
          let index = 0
          const two = wrapNebulaName(name, 0, (text) => widthOf(text, font))
          for (const lines of two.length > 1 ? [[name], two] : [[name]]) {
            const w = Math.max(...lines.map((line) => widthOf(line, font))) + 4
            const h = lines.length > 1 ? ZONE_NAME.twoLineHeight * face.px * lines.length : row
            const slid = (x0: number) => Math.max(nameArea.x0, Math.min(nameArea.x1 - w, x0))
            for (const ring of ZONE_NAME.rings) {
              const g = r + ring.gapPx
              const across = [own.x - w / 2, own.x + ZONE_NAME.asidePx, own.x - ZONE_NAME.asidePx - w, own.x - r, own.x + r - w, own.x - w / 4, own.x - (3 * w) / 4]
              const at = [
                { x0: own.x + g, y0: own.y - h / 2, cost: 0 },
                { x0: own.x - g - w, y0: own.y - h / 2, cost: 0.5 },
                ...across.map((x0, k) => ({ x0: slid(x0), y0: own.y - g - h, cost: 1 + (k > 0 ? ZONE_NAME.slideCost : 0) })),
                ...across.map((x0, k) => ({ x0: slid(x0), y0: own.y + g, cost: 1.5 + (k > 0 ? ZONE_NAME.slideCost : 0) })),
              ]
              for (const { x0, y0, cost } of at) {
                const box = { x0, y0, x1: x0 + w, y1: y0 + h }
                const here = index
                index += 1
                if (box.x0 < nameArea.x0 || box.x1 > nameArea.x1 || box.y0 < nameArea.y0 || box.y1 > nameArea.y1) continue
                if (placed.some((other) => boxesOverlap(box, other))) continue
                const circles = near(box, i).all
                if (circles.some((circle) => boxHitsCircle(box, circle))) continue
                const roomy = { x0: box.x0 - c, y0: box.y0 - c, x1: box.x1 + c, y1: box.y1 + c }
                if (keepOff.some((s) => boxHitsSegment(roomy, s))) continue
                const around = listed.flatMap((j) => (j === i ? [] : [{ x: x[j], y: y[j], r: starRadius(j) }]))
                spots.push({
                  box,
                  lines,
                  index: here,
                  far: ring.gapPx > LABEL_TYPE.leaderBeyondPx,
                  cost:
                    ring.cost + cost + (lines.length > 1 ? ZONE_NAME.twoLinesCost : 0) +
                    nearerStars(box, own, around) * nameKeep.nearerStarCost +
                    (ownerUnclear(box, own, around, REVEAL.nameLeader.nearRatio) ? nameKeep.unclearCost : 0) -
                    (here === last ? ZONE_NAME.stayCost : 0),
                })
              }
            }
          }
          return spots
        }
        let placedNames = 0
        const gap = LABEL_TYPE.gapPx
        const follow = frame.choice && (frame.labelFadeMs ?? 0) > 0 ? frame.choice.follow : 1
        const choiceMoved = namedFor !== focus || travel !== undefined || travelled
        namedFor = focus
        for (const { i, base, insist } of [...candidates, ...leaving.map((i) => ({ i, base: frame.starLabelAlpha, insist: false }))]) {
          const entry = fadeOf(`s${i}`)
          const face = faceOf(i)
          const font = fontFor(face)
          const isNext = i === nextI
          const fullName = scene.names[i] ?? ''
          // Hovered, focused or held: the whole name, never cut.
          const asked = i === hovered || i === frame.focusStar || Boolean(drag && drag.star === i)
          const look = lookOf(i)
          const partsOf = (name: string) => ({ name, width: widthOf(name, font) })
          const nameH = labelLineHeight(face)
          const r = i === frame.focusStar ? starRadius(i) * CHOSEN.ring.gap + CHOSEN.ring.pad : starRadius(i)
          /**
           * Spots for a label `w` wide: right of the star, then left (both centred on it, `gap` from its rim),
           * then above and below, then the four corners; then the same further out, where it gets a leader.
           */
          const spotsFor = (w: number) => {
            // 手机的星座近景：上下两处的名字放不下时沿横向挪进画面，不贴边也不出边（#876）。
            const mid = zoneNames ? Math.max(nameArea.x0, Math.min(nameArea.x1 - w, x[i] - w / 2)) : x[i] - w / 2
            const ring = (g: number) => {
              const d = (r + g) * Math.SQRT1_2
              return [
                { x0: x[i] + r + g, y0: y[i] - nameH / 2, x1: x[i] + r + g + w, y1: y[i] + nameH / 2 },
                { x0: x[i] - r - g - w, y0: y[i] - nameH / 2, x1: x[i] - r - g, y1: y[i] + nameH / 2 },
                { x0: mid, y0: y[i] - r - g - nameH, x1: mid + w, y1: y[i] - r - g },
                { x0: mid, y0: y[i] + r + g, x1: mid + w, y1: y[i] + r + g + nameH },
                { x0: x[i] + d, y0: y[i] + d, x1: x[i] + d + w, y1: y[i] + d + nameH },
                { x0: x[i] - d - w, y0: y[i] + d, x1: x[i] - d, y1: y[i] + d + nameH },
                { x0: x[i] + d, y0: y[i] - d - nameH, x1: x[i] + d + w, y1: y[i] - d },
                { x0: x[i] - d - w, y0: y[i] - d - nameH, x1: x[i] - d, y1: y[i] - d },
              ]
            }
            return [...ring(gap), ...ring(LABEL_TYPE.leaderBeyondPx + nameKeep.farGap)]
          }
          // On a phone any star's name may insist, though never over a key star (#755).
          const insistsHere = insist || (narrow && nameKeep.narrowRestInsist)
          /** Place a label `w` wide among the others; its box and whether it is backed, or null. */
          const place = (w: number): { box: Box; boxes: Box[]; backed: boolean } | null => {
            const boxes = spotsFor(w)
            const reachY = r + LABEL_TYPE.leaderBeyondPx + nameKeep.farGap + nameH
            const region: Box = { x0: x[i] - w - reachY, y0: y[i] - reachY, x1: x[i] + w + reachY, y1: y[i] + reachY }
            const around = near(region, i)
            const circles = around.all
            // Only the lines through the spots around this star can cross its name.
            const lines = nameLinesOff.filter((s) => Math.max(s.x0, s.x1) > region.x0 && Math.min(s.x0, s.x1) < region.x1 && Math.max(s.y0, s.y1) > region.y0 && Math.min(s.y0, s.y1) < region.y1)
            // The dragged star is held over the others, which step back, and its own lines
            // leave it every way: its name goes where it is least in the way (#136). A
            // hovered star's name was asked for: it may cross a line or a star too (#138 B2).
            const held = Boolean(drag && drag.star === i) || i === hovered
            const preferred = preferring(boxes, entry.slot)
            // A name keeps to the side of its own star: nearer it than any other (#144 B5).
            const own = { x: x[i], y: y[i] }
            const theirs = (b: Box) =>
              nearerStars(b, own, circles) * nameKeep.nearerStarCost +
              (boxes.indexOf(b) < 8 && ownerUnclear(b, own, circles, REVEAL.nameLeader.nearRatio) ? nameKeep.unclearCost : 0)
            // A held name may sit on a galaxy name too (on its backing), but rather not.
            const heldCost = (b: Box) => theirs(b) + (onGalaxyName(b) ? nameKeep.galaxyNameCost : 0)
            // First the spots free of stars, lines and galaxy names...
            const free = () => placeLabel(preferred, { boxes: placed, circles, segments: lines, covers: galaxyCovers }, nameArea, theirs)
            const over = () => placeLabel(preferred, { boxes: placed, circles, segments: [] }, nameArea, heldCost)
            // #872：星座天空里悬停的星（刚点开的，指针还在上面）也先让开线，没有空位才压。
            const found = held ? ((figured && !(drag && drag.star === i) ? free() : null) ?? over()) : free()
            // A star's name may not sit on another star at all...
            const box = found && (held || !circles.some((c) => boxHitsCircle(found, c))) ? found : null
            if (box) return { box, boxes, backed: held && (circles.some((c) => boxHitsCircle(box, c)) || onGalaxyName(box)) }
            // 卡 137：星座近景里每颗星都要有名字：没有空位时可以压线（字下的描边断开它），但不压别的星。
            if (figured) {
              // 卡 139 补：只在不碰别的星（及选中星的锁定环）的位置里挑。
              const clear = preferred.filter((b) => !circles.some((c) => boxHitsCircle(b, c)))
              const crossing = placeLabel(clear, { boxes: placed, circles, segments: [] }, nameArea, theirs)
              if (crossing) return { box: crossing, boxes, backed: false }
            }
            if (insistsHere) {
              // ...unless it insists (#144 B5, B8): then over other stars or on a galaxy name, on the opaque backing.
              // An ordinary star's name on a phone never over a key star.
              const at = placeInsisting(preferred, placed, around.others, around.keys, lines, nameArea, theirs, galaxyCovers)
              // 卡 139 补：不压选中星的锁定环。
              const ring = focus >= 0 && focus !== i ? { x: x[focus], y: y[focus], r: starRadius(focus) * CHOSEN.ring.gap + CHOSEN.ring.pad } : null
              if (at && ring && boxHitsCircle(at, ring)) return null
              if (at && (insist || !around.keys.some((c) => boxHitsCircle(at, c)))) return { box: at, boxes, backed: circles.some((c) => boxHitsCircle(at, c)) || onGalaxyName(at) }
            }
            return null
          }
          let parts = partsOf(fullName)
          let boxes = spotsFor(parts.width + 4)
          let box: Box | null = null
          const hold = travel && (scene.nebula[i] !== travel.nebula || travel.nebula === stoodAt) ? entry.hold : undefined
          const zone = together.get(i)
          if (!hold) entry.spot = zone?.index
          const lines = hold?.lines ?? zone?.lines ?? [fullName]
          const lineStep = ZONE_NAME.twoLineHeight * face.px
          if (!hold) entry.backed = false
          if (hold) {
            box = shifted(hold.box, x[i], y[i])
            boxes = []
            parts = { name: hold.name, width: hold.width }
          } else if (zone) {
            box = zone.box
            boxes = [zone.box]
            parts = { name: fullName, width: Math.max(...lines.map((line) => widthOf(line, font))) }
          } else if (base >= 0.01 && placedNames < STAR_NAMES_AT_MOST) {
            let got = place(parts.width + 4)
            // 卡 139 补：放不下时，名字截到 22 个字符再试一次（悬停、聚焦时写全）。
            const cut = truncateLabel(fullName)
            if (!got && !asked && cut !== fullName) {
              const shorter = partsOf(cut)
              const again = place(shorter.width + 4)
              if (again) {
                got = again
                parts = shorter
              }
            }
            if (got) {
              box = got.box
              boxes = got.boxes
              entry.backed = got.backed
            }
          }
          settle(entry, box !== null)
          if (box) {
            // A backed name keeps the others off its whole backing, not only its letters.
            if (!zone) placed.push(entry.backed ? backingBox(box, nameKeep.backingPadPx) : box)
            placedNames += 1
            if (!hold) {
              entry.slot = boxes.indexOf(box)
              entry.hold = { box: shifted(box, -x[i], -y[i]), lines, name: parts.name, width: parts.width, far: zone ? zone.far : entry.slot >= 8 }
            }
          } else entry.hold = undefined
          const spot = box ?? (entry.slot >= 0 && entry.slot < boxes.length ? boxes[entry.slot] : null)
          if (!spot || entry.alpha <= 0.001) continue
          // 排好了：从这里起按星此刻画在哪。
          const own = { x: drawnX[i], y: drawnY[i] }
          const at = shifted(spot, own.x - x[i], own.y - y[i])
          // 卡 143：字色按状态（星座天空：点亮金、在学与推荐白、可学浅白、未解锁暗）。
          // 卡 139 补：字色不透明；星退后时向天空靠，但对天空的对比度不低于 4.5:1。透明度只用于淡入淡出。
          const dim = colours.textMuted ?? colours.textCaption
          const tone = figured
            ? look === 'lit' ? colours.lit : look === 'progress' || look === 'next' ? colours.text : look === 'ready' ? colours.textBody : dim
            : state[i] === STATE_LIT || state[i] === STATE_IN_PROGRESS || look === 'next' ? colours.text : state[i] === STATE_READY ? colours.textBody : colours.textCaption
          // 选中的换了：名字从原来的地方滑过去，不跳。
          const [offX, offY] = [at.x0 - own.x, at.y0 - own.y]
          if (choiceMoved && follow < 1 && entry.drawn && entry.alpha > 0) {
            const [dx, dy] = [entry.drawn.x - offX, entry.drawn.y - offY]
            const far = Math.hypot(dx, dy) > NAME_SLIDE_MOST
            entry.slide = far ? undefined : { x: dx, y: dy }
            if (far) {
              entry.alpha = Math.min(1, fadeStep)
              settling = true
            }
          }
          if (entry.slide) {
            entry.slide = { x: entry.slide.x * (1 - follow), y: entry.slide.y * (1 - follow) }
            if (Math.hypot(entry.slide.x, entry.slide.y) < 0.1) entry.slide = undefined
            else settling = true
          }
          const slide = entry.slide ?? { x: 0, y: 0 }
          entry.drawn = { x: offX + slide.x, y: offY + slide.y }
          const color = readableInk(tone, colours.sky, kept(i))
          const muted = readableInk(dim, colours.sky, kept(i))
          const alpha = Math.min(1, base * entry.alpha)
          // 卡 139 补：引线只在名字被挪到外圈（离星缘超过 24 px）时画。
          const far = hold ? hold.far : zone ? zone.far : entry.slot >= 8
          const leader = far ? leaderLine(at, { ...own, r: radiusOf(i) }, [], true, REVEAL.nameLeader.gapPx, REVEAL.nameLeader.minLengthPx) : null
          if (leader) {
            ctx.globalAlpha = alpha * REVEAL.nameLeader.alpha
            ctx.strokeStyle = color
            ctx.lineWidth = REVEAL.nameLeader.widthPx
            ctx.lineCap = 'round'
            ctx.beginPath()
            ctx.moveTo(leader.x0, leader.y0)
            ctx.lineTo(leader.x1, leader.y1)
            ctx.stroke()
          }
          if (entry.backed) {
            // An opaque backing (#755): the name reads over the star under it.
            const back = backingBox(at, nameKeep.backingPadPx)
            ctx.globalAlpha = alpha * nameKeep.backing
            ctx.fillStyle = colours.sky
            ctx.beginPath()
            if (typeof ctx.roundRect === 'function') ctx.roundRect(back.x0, back.y0, back.x1 - back.x0, back.y1 - back.y0, nameKeep.backingRadiusPx)
            else ctx.rect(back.x0, back.y0, back.x1 - back.x0, back.y1 - back.y0)
            ctx.fill()
          }
          ctx.globalAlpha = alpha
          // 左齐（名字在星右）、右齐（在星左），在星上下时居中；垂直居中。
          const midY = (at.y0 + at.y1) / 2 + slide.y
          // 选中的字更粗：换的时候一点点变粗、变细（Nunito 是可变字重），排位按变完的算。
          const plain = lookOf(i) === 'next' || lookOf(i) === 'progress' ? LABEL_TYPE.strong : LABEL_TYPE.name
          const weight = plain.weight + Math.round(((LABEL_TYPE.strong.weight - plain.weight) * picked(i)) / 20) * 20
          const drawnFont = weight === face.weight ? font : fontFor({ px: face.px, weight })
          const textW = drawnFont === font ? parts.width : widthOf(parts.name, drawnFont)
          const startFor = (w: number) => (at.x0 >= own.x ? at.x0 + 2 : at.x1 <= own.x ? at.x1 - 2 - w : (at.x0 + at.x1 - w) / 2) + slide.x
          const startX = startFor(textW)
          ctx.textAlign = 'left'
          const ink = (text: string, tx: number, ty: number, f: string, fill: string) => {
            ctx.font = f
            ctx.lineJoin = 'round'
            if (!entry.backed) {
              ctx.lineWidth = LABEL_TYPE.halo.widthPx
              ctx.strokeStyle = halo
              ctx.strokeText(text, tx, ty)
            }
            ctx.fillStyle = fill
            ctx.fillText(text, tx, ty)
          }
          if (figured && look === 'progress') {
            // 卡 143：学习中：字下一条细线，金色段按进度。
            const uy = midY + ((lines.length - 1) * lineStep) / 2 + face.px / 2 + STAR_LABEL.underlineGap
            ctx.fillStyle = muted
            ctx.fillRect(startX, uy, parts.width, STAR_LABEL.underline)
            ctx.fillStyle = colours.lit
            ctx.fillRect(startX, uy, parts.width * Math.max(0, Math.min(1, scene.progress[i] ?? 0)), STAR_LABEL.underline)
          }
          if (lines.length > 1) lines.forEach((line, k) => ink(line, startFor(widthOf(line, drawnFont)), midY + (k - (lines.length - 1) / 2) * lineStep, drawnFont, color))
          else ink(parts.name, startX, midY, drawnFont, color)
          starNameBoxes.push({ star: i, x0: at.x0, y0: at.y0, x1: at.x1, y1: at.y1, alpha, leader: leader !== null, backed: entry.backed, ...(isNext ? { next: true } : {}), ...(parts.name !== fullName ? { cut: true } : {}) })
          names.stars += 1
        }
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
      }
      travelled = figured && frame.travel !== undefined
      if (!travelled) stoodAt = frame.attention?.flow?.focus ?? -1

      // A found path's step numbers (#489): placed after the star names, clear of them, of each
      // other, of the lines and of the other stars, and painted at once, over the lines and stars.
      // The nebula names below keep clear of them.
      const steps = frame.path && (frame.path.amount ?? 0) > 0.001 ? chainSteps(frame.path.edges, frame.path.target) : []
      stats.stepBadges = []
      if (steps.length === 0) stepSlots.clear()
      else {
        const stars: Circle[] = []
        const index: number[] = []
        for (let i = 0; i < count; i += 1) {
          if (starAlpha[i] < DRAW_THRESHOLD || !onScreen(x[i], y[i], radiusOf(i))) continue
          stars.push({ x: x[i], y: y[i], r: radiusOf(i) })
          index.push(i)
        }
        const badges = placeStepBadges(ctx, colours, steps, x, y, {
          boxes: placed,
          segments,
          chain: chainSegments,
          covers: galaxyCovers,
          area: labelArea,
          radius: radiusOf,
          slots: stepSlots,
          starsNear: (box, own) => stars.filter((c, k) => index[k] !== own && c.x + c.r > box.x0 && c.x - c.r < box.x1 && c.y + c.r > box.y0 && c.y - c.r < box.y1),
        })
        const painted = paintStepBadges(ctx, badges, colours, (colours.links ?? LINK_INK).recommended, Math.min(1, frame.path!.amount))
        if (stats.path) stats.path.steps = painted
        stats.stepBadges = badges.map(({ star, step, box, leader }) => ({ star, step, x0: box.x0, y0: box.y0, x1: box.x1, y1: box.y1, leader: leader !== null }))
      }

      // Nebula names, by their own nebula: by its size on screen (#134), and
      // the one hovered or in keyboard focus wherever nebula names are drawn.
      // Each one drawn is handed back in `stats.nebulaNames`, so a tap on the
      // name opens that nebula (#125).
      const nebulaNameBoxes: NebulaNameBox[] = []
      if (labelsReady && frame.nebulaLabelAlpha > 0.01) {
        const narrowNames = width < NEBULA_NAME_NARROW.below
        if (narrowNames) {
          setFont(NEBULA_NAME_NARROW.px, 600)
          setLetterSpacing(NEBULA_NAME_NARROW.letterSpacing)
        } else {
          setFont(12, 600)
          setLetterSpacing('1.5px')
        }
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        const priority = frame.highlightNebula >= 0 ? frame.highlightNebula : frame.hoveredNebula ?? -1
        const wholeMap = frame.wholeMap ?? frame.chosenNebula < 0
        const limit = width < 768 && frame.chosenNebula < 0 && !figured ? 4 : nebulaCount
        const nameOf = (n: number) => (frame.nebulaNames ? frame.nebulaNames[n] ?? 0 : 1)
        const order: { n: number; base: number; was: boolean; d: number }[] = []
        for (let n = 0; n < nebulaCount; n += 1) {
          if (n === frame.chosenNebula) continue
          // 卡 139 补：页面标题写着的那座不写区名、星座名与进度条：标题已经写了。
          if (n === titled) {
            labelFades.delete(`n${n}`)
            continue
          }
          // 卡 137：星座天空上下各多看一屏，手机全景竖着滚时名字已经在位。
          const reachY = figured ? REGION_NAME.reachScreens * height : 0
          if (nebulaX[n] < 0 || nebulaY[n] < -reachY || nebulaX[n] > width || nebulaY[n] > height + reachY) continue
          // 卡 139 补：鼠标悬停的星座，名字原来藏着也写出来（转盘上不写：页面已经写了）。
          const hover = figured && frame.figureGlowNames ? glowOf(n) : 0
          // 转到旁边一座的途中不写区名：离开的那座不再是选中的，不然它会在线下面冒一下。
          const base = frame.travel ? 0 : Math.max(hover, n === priority ? Math.max(nameOf(n), frame.priorityNameAlpha ?? 1) : nameOf(n))
          const known = labelFades.get(`n${n}`)
          if (base < 0.01 && !(known && known.alpha > 0)) continue
          order.push({ n, base, was: known?.placed ?? false, d: Math.hypot(nebulaX[n] - width / 2, nebulaY[n] - height / 2) })
        }
        order.sort((a, b) => (a.n === priority ? -1 : 0) - (b.n === priority ? -1 : 0) || Number(b.was) - Number(a.was) || a.d - b.d)
        let labelled = 0
        // 卡 136：每个天区在屏幕上的包围盒，即它的星座外框之并。
        const regionBoxes: (Box | undefined)[] = []
        if (figured) {
          for (const figure of scene.figures!) {
            const b = figureDrawnBox(figure, frame)
            const known = regionBoxes[figure.nebula]
            regionBoxes[figure.nebula] = known
              ? { x0: Math.min(known.x0, b.x0), y0: Math.min(known.y0, b.y0), x1: Math.max(known.x1, b.x1), y1: Math.max(known.y1, b.y1) }
              : b
          }
        }
        const R = REGION_NAME
        const fonts = colours.fonts ?? { heading: colours.fontFamily, body: colours.fontFamily, number: colours.fontFamily }
        const nameType = narrowNames ? R.phone : R.wide
        type RegionBlock = { lines: string[]; px: number; second: string; width: number; height: number; lineHeight: number; share: number }
        /**
         * 卡 137：区名能占多宽：以区的中线为轴，到左右相邻天区（竖向与名字所在的带子重叠）的距离，
         * 再夹进屏幕安全边；这样名字按格宽折行，不压邻区，也不互相压。
         */
        const roomFor = (n: number, own: Box) => {
          const mid = (own.x0 + own.x1) / 2
          const cy = (own.y0 + own.y1) / 2
          // 屏幕边：名字可以贴边，宽度按到边距离的两倍算。
          let half = Math.min(mid - R.sidePx, width - R.sidePx - mid)
          regionBoxes.forEach((other, m) => {
            if (!other || m === n || other.y1 < own.y0 - R.bandPx || other.y0 > own.y1 + R.bandPx) return
            // 同一行的邻区：两个名字各占一半间距。
            if (Math.abs((other.y0 + other.y1) / 2 - cy) > (own.y1 - own.y0) / 2 + R.bandPx / 2) return
            const d = Math.abs((other.x0 + other.x1) / 2 - mid)
            if (d > 1) half = Math.min(half, d / 2 - R.neighbourPx / 2)
          })
          return Math.max(R.minWidthPx, Math.min(R.wideMaxPx, 2 * half))
        }
        const regionNameBlock = (n: number, own: Box): RegionBlock => {
          const nebula = scene.nebulae[n]
          const max = roomFor(n, own)
          setLetterSpacing('0px')
          // 卡 138 B：只在词间折行；整词放不下先缩一级字号，再放不下才截断。
          const measureAt = (px: number) => {
            setFontFamily(px, 600, fonts.heading)
            return (line: string) => ctx.measureText(line).width
          }
          const { lines, px } = wrapWholeWords(nebula.name, measureAt, [nameType.px, nameType.small.px], max, R.maxLines)
          const lineHeight = px === nameType.px ? nameType.line : nameType.small.line
          setFontFamily(px, 600, fonts.heading)
          const nameWidth = Math.max(...lines.map((line) => ctx.measureText(line).width))
          const regionState = scene.regionState?.[n]
          const word = regionState === REGION_DONE ? frame.text?.collected : undefined
          const count = `${nebula.lit} / ${nebula.total}${word ? ` · ${word}` : ''}`
          const constellations = scene.figures!.filter((f) => f.nebula === n && f.name).map((f) => f.name!)
          setFontFamily(R.secondPx, 500, fonts.body)
          const fits = (text: string) => ctx.measureText(text).width <= Math.max(max, nameWidth)
          const joined = constellations.length ? `${constellations.join(', ')} · ${count}` : count
          const second = fits(joined) ? joined : count
          const secondWidth = ctx.measureText(second).width
          const blockWidth = Math.max(nameWidth, secondWidth, R.barMinPx) + 8
          const height = lines.length * lineHeight + R.lineGapPx + R.secondLinePx + R.barGapPx + R.barPx
          return { lines, px, second, width: blockWidth, height, lineHeight, share: nebula.total > 0 ? nebula.lit / nebula.total : 0 }
        }
        // 星座框是星心连成的：上下让出星画出来的半径，和写在最外面那排星旁边的名字。
        const regionReach = figured ? starReach(box137, STATE_READY, true) : 0
        const drawnExtent = (n: number, own: Box): Box => {
          const names = starNameBoxes.filter((name) => scene.nebula[name.star] === n)
          return {
            ...own,
            y0: Math.min(own.y0 - regionReach, ...names.map((name) => name.y0)),
            y1: Math.max(own.y1 + regionReach, ...names.map((name) => name.y1)),
          }
        }
        /** slot 0：正下方；1：正上方。左右夹进安全边。 */
        const regionNameSpot = (own: Box, block: RegionBlock, slot: number): Box => {
          const mid = (own.x0 + own.x1) / 2
          const x0 = Math.max(R.sidePx, Math.min(width - R.sidePx - block.width, mid - block.width / 2))
          const y0 = slot === 0 ? own.y1 + R.gapPx : own.y0 - R.gapPx - block.height
          return { x0, y0, x1: x0 + block.width, y1: y0 + block.height }
        }
        const placeRegionName = (n: number, own: Box, block: RegionBlock): Box | null => {
          const spots = preferring([0, 1].map((slot) => regionNameSpot(own, block, slot)), labelFades.get(`n${n}`)?.slot ?? -1)
          // 卡 137：名字可以在画面上下之外（手机全景竖着滚），左右仍在安全边以内。
          const area = { x0: R.sidePx, y0: -R.reachScreens * height, x1: width - R.sidePx, y1: (1 + R.reachScreens) * height }
          const others = regionBoxes.filter((b, m): b is Box => b !== undefined && m !== n)
          return (
            placeLabel(spots, { boxes: [...placed, ...others], circles: [], segments: [] }, area) ??
            placeLabel(spots, { boxes: placed, circles: [], segments: [] }, area) ??
            spots[0]
          )
        }
        const paintRegionName = (n: number, at: Box, block: RegionBlock, alpha: number) => {
          const mid = (at.x0 + at.x1) / 2
          const regionState = scene.regionState?.[n]
          const nameInk = regionState === REGION_DONE ? flatInk.litCore : colours.text
          ctx.textAlign = 'center'
          ctx.globalAlpha = alpha * INK.nebulaName.alpha
          setLetterSpacing('0px')
          setFontFamily(block.px, 600, fonts.heading)
          block.lines.forEach((line, i) => outlinedText(line, mid, at.y0 + 2 + i * block.lineHeight, nameInk, colours.sky, INK.nebulaName.outline))
          const top = at.y0 + block.lines.length * block.lineHeight + R.lineGapPx
          setFontFamily(R.secondPx, 500, fonts.body)
          ctx.globalAlpha = alpha
          outlinedText(block.second, mid, top, flatInk.constellationName, colours.sky, 3)
          const barW = Math.max(R.barMinPx, Math.min(R.barMaxPx, block.width - 8))
          const barX = mid - barW / 2
          const barY = top + R.secondLinePx + R.barGapPx
          ctx.fillStyle = flatInk.progressTrack
          ctx.fillRect(barX, barY, barW, R.barPx)
          ctx.fillStyle = flatInk.progressFill
          ctx.fillRect(barX, barY, barW * block.share, R.barPx)
        }
        for (const { n, base } of order) {
          const entry = fadeOf(`n${n}`)
          if (figured) {
            // 卡 136：天区名锚在天区包围盒正下方，下一行写星座名与点亮数，再下是进度细条。
            const own = regionBoxes[n]
            if (!own) continue
            const block = regionNameBlock(n, own)
            const extent = drawnExtent(n, own)
            const box = base >= 0.01 && (labelled < limit || n === priority) ? placeRegionName(n, extent, block) : null
            settle(entry, box !== null)
            if (box) {
              labelled += 1
              placed.push(box)
              entry.slot = box.y0 >= extent.y1 ? 0 : 1
            }
            const at = box ?? (entry.slot >= 0 ? regionNameSpot(extent, block, entry.slot) : null)
            if (!at || entry.alpha <= 0.001) continue
            const hovered = frame.figureGlowNames && !frame.travel ? glowOf(n) : 0
            const nameAlpha = Math.min(1, Math.max(frame.nebulaLabelAlpha * base, hovered) * entry.alpha * nebulaDim(n) * focusQuiet(n))
            if (nameAlpha <= 0.001) continue
            paintRegionName(n, at, block, nameAlpha)
            nebulaNameBoxes.push({ nebula: n, x0: at.x0, y0: at.y0, x1: at.x1, y1: at.y1, alpha: nameAlpha })
            names.nebulae += 1
            continue
          }
          const text = scene.nebulae[n].name.toLocaleUpperCase()
          let measured = nebulaNameWidths[n]
          const lineHeight = narrowNames ? NEBULA_NAME_NARROW.lineHeight : 16
          if (!measured || measured.narrow !== narrowNames) {
            const width = (line: string) => ctx.measureText(line).width
            const form = (lines: string[]): NameForm => ({
              lines,
              width: Math.max(...lines.map(width)) + 8,
              height: lines.length === 1 ? 16 : lines.length * lineHeight + 2,
            })
            const first = form(narrowNames ? wrapNebulaName(text, NEBULA_NAME_NARROW.maxWidth, width) : [text])
            // A wide screen sets the name in one line; where that finds no place, in two, broken at the middle (#747).
            const second = narrowNames ? null : form(wrapNebulaName(text, 0, width))
            measured = { forms: second && second.lines.length > 1 ? [first, second] : [first], narrow: narrowNames }
            nebulaNameWidths[n] = measured
          }
          const own = { x: nebulaX[n], y: nebulaY[n], r: nebulaR[n] }
          const others = cores.filter((_, m) => m !== n)
          // Its four sides, then the four corners (#764: a cluster in the sky's bottom row has the
          // galaxy name below it and its neighbours either side, but often a corner free).
          const ringOf = (form: NameForm) => {
            const ring = aroundDiscWide(own.x, own.y, Math.min(own.r * 0.95, NEBULA_NAME_RING), form.width, form.height, 6)
            if (!figured) return ring
            // 卡 136：天区靠屏幕边时，名字可以沿边挪进屏幕，仍在自己的天区旁。
            const shift = (b: Box) => Math.max(labelArea.x0 - b.x0, Math.min(0, labelArea.x1 - b.x1))
            return [...ring, ...ring.filter((b) => shift(b) !== 0).map((b) => ({ ...b, x0: b.x0 + shift(b), x1: b.x1 + shift(b) }))]
          }
          // The form it was drawn in last, until another is placed: so a name fading out keeps its shape.
          let shown = measured.forms[Math.min(entry.form ?? 0, measured.forms.length - 1)]
          let candidates = ringOf(shown)
          let box: Box | null = null
          if (base >= 0.01 && (labelled < limit || n === priority)) {
            // Off every galaxy name's letters (a name left out too) in any form if it can be;
            // else on them, and that galaxy's name is left out (#764): never half under this one.
            for (const covers of letterCovers.length > 0 ? [letterCovers, []] : [[]]) {
              for (const [f, form] of measured.forms.entries()) {
                const ring = ringOf(form)
                const preferred = preferring(ring, entry.form === f ? entry.slot : -1)
                const obstacles = { boxes: placed, circles: others, segments, covers }
                box =
                  placeLabel(preferred, obstacles, labelArea,
                    (candidate) => belongsTo(candidate, own, others) && !others.some((c) => boxHitsCircle(candidate, c)) ? 0 : Infinity) ??
                  // The hovered or focused name far out on one sky: a nebula packed
                  // among others has no side nearer itself than its neighbours, so
                  // there being nearer is a preference, not a rule -- the pointer says whose name it is.
                  (scene.galaxy && wholeMap && n === priority ? placeLabel(preferred, obstacles, labelArea, (candidate) => (belongsTo(candidate, own, others) ? 0 : 20)) : null)
                if (box) {
                  if (entry.form !== f) entry.slot = -1
                  entry.form = f
                  shown = form
                  candidates = ring
                  break
                }
              }
              if (box) break
            }
          }
          settle(entry, box !== null)
          if (box) {
            labelled += 1
            placed.push(box)
            entry.slot = candidates.indexOf(box)
          }
          const at = box ?? (entry.slot >= 0 ? candidates[entry.slot] : null)
          if (!at || entry.alpha <= 0.001) continue
          // A name on a galaxy name's letters (placed there, or fading out where it was) keeps that
          // name left out; while it is still drawn, this name waits a frame rather than cover it (#764).
          const under = galaxyLetters.filter((letters) => boxesOverlap(at, letters.box)).map((letters) => letters.galaxy)
          for (const g of under) crowded.add(g)
          if (under.some((g) => !galaxyNamesLeftOut.has(g))) {
            settling = true
            continue
          }
          const nameAlpha = Math.min(1, frame.nebulaLabelAlpha * base * entry.alpha * INK.nebulaName.alpha * nebulaDim(n))
          ctx.globalAlpha = nameAlpha
          shown.lines.forEach((line, i) => outlinedText(line, (at.x0 + at.x1) / 2, at.y0 + 2 + i * lineHeight, colours.textBody, colours.sky, INK.nebulaName.outline))
          nebulaNameBoxes.push({ nebula: n, x0: at.x0, y0: at.y0, x1: at.x1, y1: at.y1, alpha: nameAlpha })
          names.nebulae += 1
        }
        setLetterSpacing('0px')
      }
      stats.nebulaNames = nebulaNameBoxes

      // The galaxy names the nebula names need the place of are left out of the next frame; the rest come back.
      if (crowded.size !== galaxyNamesLeftOut.size || [...crowded].some((g) => !galaxyNamesLeftOut.has(g))) settling = true
      galaxyNamesLeftOut = crowded
      stats.galaxyNamesLeftOut = [...crowded]
      // Names no longer in play are forgotten (they had faded with the zoom).
      for (const [key, entry] of labelFades) if (entry.seen !== labelFrame) labelFades.delete(key)
      stats.names = names
      // A galaxy name stepping back for a hovered or focused nebula (#143) wants frames too.
      stats.settling = settling || (scene.galaxy === true && galaxyNames.settling)

      // Where lines and bridges lead, named at the screen's edge: the topmost
      // layer, over every star and name (#138 D5). The renderer's second call
      // into render/links.ts; the names were placed by `drawLinks` above.
      if (labelsReady) drawEdgeLabels(ctx, edgeLabels, colours)

      // One picture making way for another: what lies under it, laid over it by as much as it is not seen, so that alone does not dim.
      if (frame.handover && frame.handover.seen < 1) {
        floorCanvas ??= makeCanvas(canvas.width, canvas.height)
        if (floorCanvas.width !== canvas.width) floorCanvas.width = canvas.width
        if (floorCanvas.height !== canvas.height) floorCanvas.height = canvas.height
        const floor = floorCanvas.getContext('2d')
        if (floor) {
          floor.setTransform(dpr, 0, 0, dpr, 0, 0)
          floor.globalAlpha = 1
          floor.fillStyle = colours.sky
          floor.fillRect(0, 0, width, height)
          if (skyCanvas) floor.drawImage(skyCanvas, 0, 0, width, height)
          drawHorizon(floor, scene, frame, flatInk, planetsBefore)
          ctx.setTransform(1, 0, 0, 1, 0, 0)
          ctx.globalAlpha = 1 - frame.handover.seen
          ctx.drawImage(floorCanvas, 0, 0)
        }
      } else if (!frame.handover) floorCanvas = null

      // The frame before a layer change, fading out over this one.
      if (frame.crossfade > 0 && snapshotCanvas) {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalAlpha = frame.crossfade
        ctx.drawImage(snapshotCanvas, 0, 0)
      }
      ctx.globalAlpha = 1
    },

    destroy() {
      sprites = null
      snapshotCanvas = null
      floorCanvas = null
      skyCanvas = null
      galaxyHazes = []
      lightCache.canvas = null
      data = null
      tiles.clear()
    },
  }
}

