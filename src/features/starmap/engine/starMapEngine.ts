/*
 * The star map's engine (#47, #72): one object that owns the camera, what is
 * chosen, gestures, the glides after a pan or a zoom, foveation and the one
 * breathing star, and hands each frame to a renderer. React never renders per
 * frame; it tells the engine what the route has chosen and gets back the
 * stars on screen, for the parallel DOM, when the map comes to rest.
 *
 * Semantic zoom (#134): the zoom is continuous. The wheel and a trackpad zoom
 * by how far they scroll, around the pointer; a pinch around the midpoint of
 * the two fingers, with a glide after it is let go; the + and - buttons and
 * keys by ×1.5, a double tap by ×2, each gliding there. Nothing snaps: what
 * the map shows -- names, lines, dimming -- is a continuous function of the
 * zoom (`view/semanticZoom.ts`). The route follows what is chosen, never the
 * zoom: a tap on a nebula or a star asks for its route and flies there; the
 * engine only asks for a route by itself to let a choice go, when zoomed out
 * past it (a star's card closes once its glyph is too small to read, a
 * nebula is let go back on the panorama).
 *
 * The engine asks for animation frames only while something moves: a pan, a
 * glide, a flight, a name fading, or the recommended star breathing. A still
 * map under reduced motion, or while the map is paused (hidden tab, `inert`
 * page area), asks for none.
 *
 * One sky is a ring (#120): the view's `cx` runs on round it without bound,
 * and every frame places each galaxy at its copy nearest the centre of the
 * view (see `view/sky.ts`). Screen positions -- `x`, `y`, `nebulaX` -- are
 * always those of the drawn copy, so taps, keyboard focus, the parallel DOM
 * and `starOnScreen` never meet a star twice or the wrong copy.
 *
 * A star can be dragged (#136): pressed with a mouse once stars are big
 * enough to pick one by one, or held for `DRAG.longPressMs` on a touch
 * screen. It follows the hand; the stars linked to it are pulled after it by
 * springs and everything springs back when it is let go (`view/starDrag.ts`).
 * The displacements are added to the screen positions each frame and never
 * to the layout. A press on empty space, or a swipe before the hold, still
 * pans; a drag is never a tap.
 */
import { nebulaLinks, routeChapterIndices, starLinkIndices } from '@/features/starmap/model/links'
import { orderedNebulae, orderedStars, STAR_LOOKS, starLabel, starLook, subjectOfNebula, type Star, type StarLook, type StarMap } from '@/features/starmap/model/starMap'
import { BREATHE, breathAt, easeStandard, motionPolicy, type MotionPolicy } from '@/features/starmap/motion/motionPolicy'
import {
  REGION_ACTIVE,
  REGION_DONE,
  REGION_STARTED,
  REGION_UNTOUCHED,
  STATE_IN_PROGRESS,
  STATE_LIT,
  STATE_WAITING,
  type CanvasText,
  type EdgeLabelBox,
  type SceneData,
  type SceneFigure,
  type SceneFrame,
  type StarMapRenderer,
  type StarMapTheme,
} from '@/features/starmap/render/types'
import { nextStarOf, regionById, regionProgress, subjectRegionProgress, type RegionState } from '@/features/starmap/constellation/regions'
import { ATTN } from '@/lib/attention'
import { createHandover, createLightFlow, createPull, createRouteMark, IGNITE_ROLES, igniteAt, igniteMs, type LightFlow, type PullSides, type RouteGeometry } from '@/motion'
import { liveKinds, starReach, unlockMs, type LiveKind } from '@/features/starmap/render/constellation137'
import { unlockedBy } from '@/features/starmap/lighting/unlocked'
import {
  baseScale,
  clampView,
  nearestCopy,
  overviewView,
  panBy,
  transformOf,
  usableHeight,
  type Bounds,
  type ClusterPanels,
  type View,
  type Viewport,
} from '@/features/starmap/view/camera'
import { DRAW_THRESHOLD, FOVEATE_ABOVE, focusBand, sharpnessOf } from '@/features/starmap/view/foveation'
import { cloudSpacing, mapBounds, nebulaDiscs, typicalSpacing, type NebulaDisc } from '@/features/starmap/view/geometry'
import {
  galaxyAt,
  galaxyReach,
  galaxyTurns,
  galaxyView,
  NOT_ENROLLED_DIM,
  panoramaZoom,
  ringNeighbour,
  ringSafeZoom,
  SKY_WRAP,
  skyBounds,
  skyGalaxies,
  type SkyGalaxy,
} from '@/features/starmap/view/sky'
import { CAROUSEL_SKY, carouselConstellationSky, carouselHome, compactConstellationSky } from '@/features/starmap/constellation/layoutConstellationSky'
import type { ConstellationFigure } from '@/features/starmap/constellation/constellationTypes'
import { createInertia, type Inertia } from '@/features/starmap/view/inertia'
import { createStarDrag, linkedStars, stepStarDrag, type StarDrag } from '@/features/starmap/view/starDrag'
import { shortestDx } from '@/features/starmap/render/links'
import type { FindStarPath } from '@/features/starmap/model/missingStars'
import { nebulaShade } from '@/features/starmap/render/galaxy'
import { watchLabelFont } from '@/features/starmap/render/labelType'
import { STAR_BOX } from '@/features/starmap/render/canvas2d'
import { FIGURE_HOVER, figurePoint, lineScale, routeLeg, routeWay } from '@/features/starmap/render/constellations'
import { clusterRoom, compactRoutes, constellationView, framedView, hitsNebulaName, interpolateView, sameTarget, shiftClear, starPickRadius, viewForTarget, wholeNebulaView, type LayerTarget } from '@/features/starmap/view/layers'
import {
  anchorAt,
  bubbleKeepout,
  CAROUSEL,
  carouselLook,
  carouselSlot,
  cubicBezier,
  kForGlyph,
  lineReveal,
  nebulaNameAlpha,
  ramp,
  LANDING_MARK,
  CLUSTER_FRAME,
  REVEAL,
  skillAlpha,
  starFocusAmount,
  starNameAlpha,
  starNameReach,
  restStarNameAlpha,
  starPxFor,
  DRAG,
  LEVELS,
  ZOOM,
  zoomAround,
  zoomBand,
  zoomLevelFor,
  type ZoomBand,
  type ZoomLevel,
} from '@/features/starmap/view/semanticZoom'

export type FrameScheduler = {
  request(callback: (now: number) => void): number
  cancel(handle: number): void
  /** The clock the frame timestamps come from; `performance.now` for animation frames. */
  now?: () => number
}

export const animationFrameScheduler: FrameScheduler = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => cancelAnimationFrame(handle),
  now: () => performance.now(),
}

/** A star on screen now, for the parallel DOM. `index` is its keyboard position. */
export type VisibleStar = { index: number; x: number; y: number }

/** A nebula's disc on screen now, CSS px, for placing its link's focus indicator. */
export type NebulaDiscOnScreen = { x: number; y: number; r: number }

/** Where one star is drawn in the last frame, CSS px, and the glyph size (#51's lighting layer). */
export type StarOnScreen = {
  x: number
  y: number
  size: number
  /** The names at the screen's edge in the same frame, CSS px: a label laid beside the star keeps clear of them (#145 C14). */
  keepClear?: readonly { x0: number; y0: number; x1: number; y1: number }[]
  /** A cluster's own name as drawn in the same frame, CSS px (#769): a bubble beside it never covers it. */
  name?: { x0: number; y0: number; x1: number; y1: number }
  /** There, but not to be seen: its planet on the constellation tree scrolled away, or under a card. */
  hidden?: boolean
}

/** How a star and its name were drawn (`drawWithout`), CSS px: what draws it from there sets out from the same look. */
export type StarDrawn = {
  x: number
  y: number
  /** The glyph's box. */
  size: number
  look: StarLook
  progress: number
  recommended: boolean
  reviewDue: boolean
  /** Its card is open: its ring is thicker. */
  chosen: boolean
  /** The light breathes round it: it is where to go on. `still`: held as it is. */
  breathes: boolean
  still: boolean
  /** The subject's planet stands at the bottom of the same picture. */
  horizon: boolean
  name: { text: string; x0: number; y0: number; x1: number; y1: number; cut: boolean; next: boolean } | null
}

/**
 * How far in the map is (#134): the glyph size every reveal reads, its rough
 * band, whether a limit is reached, and whether stars can be picked one by
 * one (a tap, a Tab stop): big enough, and no longer the panorama's dots.
 */
export type ZoomState = {
  starPx: number
  band: ZoomBand
  atMin: boolean
  atMax: boolean
  pickable: boolean
  /**
   * Within `REVEAL.panoramaBand` of the farthest zoom: the whole view, where a
   * chosen nebula is let go back to the map, no star is named and a cluster
   * chosen opens its route scene (#747). Unlike `band` it does not depend on
   * how large a sparse map's glyphs are at that zoom.
   */
  wholeView: boolean
  /** 卡 137：三级缩放的级别与倍率（1 = 当前对准的星座贴合画面）；没有星座图的天空恒为 1 级、倍率 0。 */
  level: ZoomLevel
  percent: number
  /** #873：放大离开了整座星座，又没有开着星卡：页面给出「回到整座」。 */
  beyond: boolean
}

/**
 * How the camera answers a new choice: `fly` there (a tap on a nebula or a
 * star, a link, the keys), or `stay` where it is (a choice let go: the card
 * closed, zoomed out past it).
 */
export type ChoiceMotion = 'fly' | 'stay' | 'carry'

/** A path to a star found from Ask (#489, `model/missingStars.ts`): drawn over the lines while it is set. */
export type FoundPath = Pick<FindStarPath, 'target' | 'missing' | 'edges'>

export type StarMapEngineOptions = {
  renderer: StarMapRenderer
  theme: StarMapTheme
  reducedMotion: boolean
  /**
   * Foveated rendering, on unless set false. Off draws every nebula star by
   * star, which only the phone bench asks for (#44), to see what it saves.
   */
  foveate?: boolean
  /**
   * One sky (#119): the map holds every galaxy along a band; the panorama is
   * a window on the galaxy in focus, nebulae are drawn as clouds, and a
   * portrait screen sees a narrower window instead of a turned map.
   */
  galaxy?: boolean
  /** At rest with nothing chosen, the galaxy at the centre of the view changed (the header follows it). */
  onCentreGalaxy?: (subjectId: string) => void
  scheduler?: FrameScheduler
  now?: () => number
  /** The student chose something, or let a choice go: a tap, a tap on empty space, zooming out past it. */
  onRequestTarget?: (target: LayerTarget) => void
  /** The stars on screen changed, how big they are drawn, and how far in the map is; sent when the map is at rest. */
  onVisibleChange?: (stars: VisibleStar[], glyphSize: number, nebulae: NebulaDiscOnScreen[], zoom: ZoomState) => void
  /** The first frame with the map on it has been drawn. */
  onFirstFrame?: () => void
  /**
   * A star cluster chosen on the whole view (#747, ADR 0007): a tap on a
   * cluster, its name or a star in it. True when the page opened it (its
   * route scene); false, or absent, the map flies there as before.
   */
  onOpenCluster?: (nebulaId: string) => boolean
  /** 卡 137：缩放级别变了。 */
  onZoomLevelChange?: (level: ZoomLevel) => void
  /** 卡 137：第 2、3 级对准的星座区变了；回到第 1 级为 null。 */
  onRegionFocus?: (regionId: string | null) => void
  /** 卡 138 A：第 1 级转盘停在（或正转向）哪座，以及带子上它前后的两座；没有星座图为 null。 */
  onCarousel?: (state: CarouselState | null) => void
}

/** 卡 138 A：转盘的当前座与前后两座（沿带子，首尾相接，可能是别的学科的）。 */
export type CarouselState = {
  regionId: string
  prevId: string | null
  nextId: string | null
  /** 从上一座转到这一座是往哪边：1 往右（下一座那边），-1 往左，0 隔得远直接换过来，或还没转过。 */
  way: CarouselWay
}
export type CarouselWay = 1 | -1 | 0

const CAROUSEL_EASE = cubicBezier(CAROUSEL.turnEase)

const REGION_STATE_INDEX: Record<RegionState, number> = { done: REGION_DONE, active: REGION_ACTIVE, started: REGION_STARTED, untouched: REGION_UNTOUCHED }

type Transition =
  | {
      kind: 'zoom'
      startedAt: number
      durationMs: number
      flight: (t: number) => View
      ease?: (t: number) => number
      /** Where a flight to a route's choice lands, asked again if the page area changes on the way (`setViewport`). */
      aim?: () => View
    }
  | { kind: 'crossfade'; startedAt: number; durationMs: number; aim?: () => View }
  /** 转盘隔得远的跳转：眼前这一幅还在退，退完（`handover.leaving` 过去）就换到 `to`。 */
  | { kind: 'jump'; to: View }

type Pointer = { x: number; y: number }

/** What a pointer is: a mouse (or pen) grabs a star by pressing and moving; a finger by holding first (#136). */
export type PointerKind = 'mouse' | 'touch' | 'pen'

/** A star's box, CSS px: a little over half the gap to its neighbours, 9 to 40. */
export function glyphSizeFor(scale: number, spacing: number): number {
  return Math.max(9, Math.min(40, starPxFor(scale, spacing)))
}

/**
 * Dots on the whole map, glyphs zoomed in: a full glyph per star packs a
 * dense nebula solid, so below 18 px stars are dots, from 26 px glyphs.
 */
export function dotBlendFor(glyphSize: number): number {
  return Math.max(0, Math.min(1, (26 - glyphSize) / 8))
}

export type Orientation = 'landscape' | 'portrait'

export function orientationFor(width: number, height: number): Orientation {
  return height > width * 1.15 ? 'portrait' : 'landscape'
}

/**
 * The map for a viewport. The layout is landscape; on a portrait screen it is
 * turned a quarter clockwise, (x, y) -> (1 - y, x), which keeps it inside
 * [0, 1] and keeps it the same map every time.
 */
export function orient(map: StarMap, orientation: Orientation, compact = false): StarMap {
  // 卡 136：真实星座不能转歪，带星座图的天空不旋转。卡 138 A：横竖屏都排成转盘的一条带子。
  if (map.figures?.length) return carouselConstellationSky(compact ? compactConstellationSky(map) : map)
  if (orientation === 'landscape') return map
  return { ...map, stars: map.stars.map((star) => ({ ...star, x: 1 - star.y, y: star.x })) }
}

const FIGURE_KIND = { line: 0, field: 1, loose: 2 } as const

/** How far the star at `i` is as the scene draws it, and whether it is drawn in progress at all. */
function progressIn(scene: SceneData | null, i: number | undefined): { from: number; started: boolean } {
  const started = i !== undefined && scene?.state[i] === STATE_IN_PROGRESS
  return { from: started ? scene.progress[i] : 0, started }
}

/** 卡 136：整幅取景时星的字形不小于 leastGlyph，CSS px。卡 139：取景边距改在 `CLUSTER_FRAME`。 */
export const FIGURED_NEBULA = { leastGlyph: 22 } as const

/** 卡 136：地图的星座图转成场景数组；没有星座图时 undefined。 */
function sceneFigures(map: StarMap, nebulaIndex: ReadonlyMap<string, number>, nebulaGalaxy: Int16Array, starIndex: ReadonlyMap<string, number>): SceneFigure[] | undefined {
  if (!map.figures?.length) return undefined
  return map.figures.flatMap((figure) => {
    const nebula = nebulaIndex.get(figure.nebulaId)
    if (nebula === undefined) return []
    const n = figure.points.length
    return [{
      nebula,
      galaxy: nebulaGalaxy[nebula] ?? -1,
      mapX: Float32Array.from(figure.points, (p) => p.x),
      mapY: Float32Array.from(figure.points, (p) => p.y),
      star: Int32Array.from(figure.points, (p) => (p.unitId ? (starIndex.get(p.unitId) ?? -1) : -1)),
      mag: Float32Array.from(figure.points, (p) => p.mag),
      kind: Uint8Array.from(figure.points, (p) => FIGURE_KIND[p.kind]),
      segments: Uint16Array.from(figure.segments.flat().filter((i) => i < n)),
      segKind: figure.kinds ? Uint8Array.from(figure.kinds) : undefined,
      tethers: Uint16Array.from(figure.tethers.flat().filter((i) => i < n)),
      topicName: figure.topicName,
      name: figure.name,
      latin: figure.latin,
      ...figure.box,
    }]
  })
}

/** A short fingerprint of where the stars are, so tiles of one layout are never reused for another. */
function layoutChecksum(map: StarMap): string {
  let sum = 0
  for (const star of map.stars) sum = (sum * 31 + Math.round(star.x * 1e5) * 7 + Math.round(star.y * 1e5)) % 2147483647
  return sum.toString(36)
}

/**
 * What makes two maps one sky (#123): the same galaxies, nebulae and stars at
 * the same places. Learning states, names and prerequisites may differ (a
 * star lit); the array objects may too -- the backend, a star-count tier or
 * the preview's override hands over a new map on every render.
 */
const skyKeys = new WeakMap<StarMap, string>()
export function skyLayoutKey(map: StarMap): string {
  const known = skyKeys.get(map)
  if (known !== undefined) return known
  let sum = 0
  const mix = (value: string) => {
    for (let i = 0; i < value.length; i += 1) sum = (Math.imul(sum, 31) + value.charCodeAt(i)) | 0
  }
  for (const nebula of map.nebulae) mix(`${nebula.topicId}@${nebula.subjectId ?? ''};`)
  for (const star of map.stars) mix(`${star.unitId}@${star.nebulaId}:${Math.round(star.x * 1e5)},${Math.round(star.y * 1e5)};`)
  const key = `${map.nebulae.length}:${map.stars.length}:${(sum >>> 0).toString(36)}`
  skyKeys.set(map, key)
  return key
}

/** A nebula's name at full strength: the alpha its contrast is checked at (names fade in to it, #134). */
export const NEBULA_NAME_ALPHA = 1

const TAP_SLOP = 5
/** Behind a chosen star, zoomed in to it, the rest of the map fades to this. */
const STAR_FOCUS_DIM = 0.35
/** A flight to another galaxy lasts this many layer changes. */
const GALAXY_FLIGHT = 1.8
/** Choosing or letting go eases the sky's emphasis in or out with this time constant, ms (at once under reduced motion). */
const EMPHASIS_MS = 140
/** A pinch's zoom speed is averaged over this long, ms, so one jittery move does not decide the glide. */
const PINCH_SMOOTHING_MS = 40
/** A pinch held still this long before it is let go glides no further, ms. */
const PINCH_HOLD_MS = 100

/**
 * How a star is drawn (`starLook`) as the renderer's small integer. A state
 * this front end does not know (a newer backend's) is drawn as ready, as its
 * card offers it, not as lit: `indexOf`'s -1 clamped to 0 painted it gold (#368).
 */
function stateIndex(star: Star): number {
  const index = (STAR_LOOKS as readonly string[]).indexOf(starLook(star))
  return index < 0 ? STAR_LOOKS.indexOf('ready') : index
}

/**
 * Whether `next` only lets a choice of `previous` go: back to the galaxy, or
 * the card closed on its own nebula. On the galaxy, a framing let go (a path
 * found and waved away, #489) leaves the camera where it is too; only one
 * asked to fly (`fly`) moves it.
 */
function letsGo(previous: LayerTarget, next: LayerTarget): boolean {
  if (next.layer === 'map') return previous.layer !== 'map' || !next.fly
  return next.layer === 'nebula' && previous.layer === 'star' && previous.nebulaId === next.nebulaId
}

export class StarMapEngine {
  private readonly renderer: StarMapRenderer
  private readonly scheduler: FrameScheduler
  private readonly now: () => number
  private readonly options: StarMapEngineOptions
  private readonly inertia: Inertia = createInertia()
  private readonly foveate: boolean

  private policy: MotionPolicy
  /** The map as the read model sent it, and as drawn (turned for a portrait viewport). */
  private source: StarMap | null = null
  private orientation: Orientation = 'landscape'
  /** 画布太矮，三行的路线改排成两行（`compactRoutes`）。 */
  private compact = false
  private map: StarMap | null = null
  private stars: Star[] = []
  /** Each star's index in `stars`, by unit id. */
  private starIndex = new Map<string, number>()
  private nebulaIndex = new Map<string, number>()
  private nebulaIds: string[] = []
  private discs = new Map<string, NebulaDisc>()
  /** The recommended star of each subject (one sky has one per subject the student takes). */
  private recommendedBy = new Map<string, number>()
  private bounds: Bounds = { minX: 0, minY: 0, maxX: 1, maxY: 1 }
  private spacing = 0.05
  /** The even-spread spacing, which sizes the dots of the whole map (1.15 to 2.1 px, #110). */
  private dotSpacing = 0.05
  /** One sky: the option is on and the map says which galaxy each nebula is in. */
  private sky = false
  private skyGalaxies: SkyGalaxy[] = []
  /** The galaxy the header names: the route's, then whichever is at the centre of the view at rest. */
  private centred = ''
  private scene: SceneData | null = null
  /** The ring's circumference (one sky of two galaxies or more), else 0: nothing wraps. */
  private wrap = 0
  /** The widest reach of any galaxy from its middle, map units (sets the least zoom on the ring). */
  private ringReach = 0
  /** Each nebula's galaxy index, or -1. */
  private nebulaGalaxy = new Int16Array(0)
  /** Turns of the ring added to each galaxy this frame, times `wrap`: map units, for the renderer. */
  private galaxyShift = new Float64Array(0)

  private x = new Float32Array(0)
  private y = new Float32Array(0)
  private starAlpha = new Float32Array(0)
  private nebulaX = new Float32Array(0)
  private nebulaY = new Float32Array(0)
  private nebulaR = new Float32Array(0)
  private nebulaNames = new Float32Array(0)
  /** Eased emphasis (#134): each nebula's lift out of the dimming around a chosen one, how far that dimming is in, and a chosen star's. */
  private nebulaLift = new Float32Array(0)
  private chosenAmount = 0
  private starAmount = 0
  /** The star chosen last: while its emphasis eases out after the card closes, it stays the one picked out. */
  private lastChosenStar = -1
  private sharpness = new Float32Array(0)
  /** The ring round the chosen star: it goes along the drawn route from the last one to the next. By unit id, for a new load numbers the stars anew. */
  private readonly ring = createRouteMark<string>('choice')
  /** Each star's constellation and its place in it. */
  private onFigure = new Map<string, { figure: SceneFigure; point: number }>()

  private viewport: Viewport = { width: 0, height: 0 }
  private view: View = { cx: 0.5, cy: 0.5, k: 1, fx: 0.5, fy: 0.5 }
  /** What is chosen: the route's galaxy, nebula or star. */
  private target: LayerTarget = { layer: 'map' }
  private transition: Transition | null = null
  private handle: number | null = null
  private lastFrameAt: number | null = null
  private drewFirstFrame = false
  /** The stars' places are those of a frame: false from a new sky (`load`) until the next one. */
  private placed = false
  /** The next frame brings every reveal to where it is to be, instead of on its way there (`finishReveals`). */
  private atOnce = false
  private destroyed = false
  private paused = false

  private pointers = new Map<number, Pointer>()
  private press: { x: number; y: number; at: number; moved: boolean } | null = null
  private dragging: { x: number; y: number; at: number } | null = null
  /** Two fingers: the spread and zoom they started at, the map point they hold, and the zoom's speed (log2 per ms). */
  private pinch: { spread: number; k: number; mx: number; my: number; x: number; y: number; at: number; velocity: number; ended: boolean } | null = null
  /** A zoom still to come (log2 of k), around a screen point: the wheel's, a button's, a released pinch's glide. */
  private zoomGlide: { log: number; x: number; y: number; tauMs: number } | null = null
  private lastTap: { x: number; y: number; at: number; acted: boolean } | null = null
  /**
   * A press on a star that may become a drag of it (#136): `dragging` once it
   * has (the mouse moved past the tap slop, a finger held still long enough).
   * `(hx, hy)`: where the hand is; `(ax, ay)`: where it holds the star, from
   * the star's centre -- each frame the star is put there, so it stays under
   * the hand through a zoom too.
   */
  private grab: { id: number; star: number; kind: PointerKind; at: number; dragging: boolean; hx: number; hy: number; ax: number; ay: number } | null = null
  /** The star being dragged, or springing back after it was let go. */
  private drag: StarDrag | null = null
  /** Every star's displacement by the drag this frame, px (0 for most), and the grabbed star and its linked stars. */
  private dragX = new Float32Array(0)
  private dragY = new Float32Array(0)
  private dragRelated = new Uint8Array(0)
  /** The choice the engine itself asked for last, and how the camera should answer it when the route brings it. */
  private requested: { target: LayerTarget; motion: ChoiceMotion } | null = null
  /** A choice already let go by zooming out (asked once, until the route answers). */
  private released = ''
  private focusStar = -1
  /** A star Murmi points at from its bubble (#593), drawn as keyboard focus draws one: picked out and named. */
  private markedStar: string | null = null
  /** The cluster a newcomer's first landing points at (#769), ringed; null: none. */
  private markedCluster: string | null = null
  /** Its ring's strength this frame: the pulse, or 1 held still. */
  private markAlpha = 1
  private focusNebula = -1
  private hoveredNebula = -1
  /** The star under the mouse, where single stars can be picked (#138 B2: its name shows), or -1. */
  private hoveredStar = -1
  /** Where the mouse rests over the map, or null: for the ring round the cluster a click there goes into (#756). */
  private hoverPoint: Pointer | null = null
  /** That cluster, by index, or -1: drawn while stars are still too small to pick one by one. */
  private hoverRing = -1
  /** 卡 139 补：鼠标悬停的星座（天区下标），没有为 -1；一次只有一座。 */
  private hoverFigure = -1
  /** 每个天区悬停提亮走到哪（0..1，线性；画时缓动），150 ms 走完，减少动效时一步到位。 */
  private figureGlowAt = new Float32Array(0)
  private figureGlow = new Float32Array(0)
  private pressedStar = -1
  /** The path to a star found from Ask (#489), by unit id, and how far it is drawn in (eased); kept while it eases out. */
  private path: FoundPath | null = null
  private pathShown: FoundPath | null = null
  private pathAmount = 0

  private visibleKey = ''
  private emittedOnce = false
  private positionsStale = false
  /** What the last visible list was measured against: the same view, viewport and choice give the same list (#330 M9). */
  private emittedFor: { view: View; viewport: unknown; layer: LayerTarget['layer'] } | null = null

  /** 卡 137：三级缩放的级别、对准的星座区、文字显出量。 */
  private level: ZoomLevel = 1
  private focusRegionIndex = -1
  private keepOut: readonly { x0: number; y0: number; x1: number; y1: number }[] = []
  /** 卡 137：这次滚轮放大是朝最近的星座去的：停下时再看一眼画面里有没有星。 */
  private snapAfterGlide = false
  private glideEnded = false
  /** 卡 137：这次放大是朝最近的星座去的（光标下没有星座）。 */
  private snappedWheel = false
  /** 卡 137：这一帧在动的常驻动效种类。 */
  private live: LiveKind[] | null = null
  /** 卡 137：等地图与画面到了再对准的星座区。 */
  private pendingAim: string | null = null
  private levelAmount = 0
  private detailAmount = 0
  /** 每个天区的星座外框连同它的星，地图单位；没有星座图的为 null。 */
  private regionBoxes: ({ x0: number; y0: number; x1: number; y1: number } | null)[] = []
  /** 每个天区路线的行距，与首尾两行相隔多远，地图单位；只有一行（或没有路线）为 0。每颗星所在的行离首尾两行正中多远。 */
  private rowGap = new Float32Array(0)
  private rowSpan = new Float32Array(0)
  private rowOff = new Float32Array(0)
  /** #873：手机上每个天区的行距拉开几倍（一行之内的起伏不变），路线占满页头与星座导航之间；1 为布局原样。 */
  private stretch = new Float32Array(0)
  /** #872：学习路线上的光，按天区 id：换数据（点亮了一颗）不从头走，离开久了再回来才重走。 */
  private lights = new Map<string, LightFlow>()
  /** 每个天区贴合画面的 k，按视口缓存。 */
  private fitCache = new Map<number, number>()
  /** 卡 139：选中的星座区或星取景时的倍率，按选择缓存；与 fitCache 一同作废。 */
  private chosenFit: { target: LayerTarget; k: number } | null = null
  /** 卡 138 A：第 1 级拖动转盘：从哪座开始拖。 */
  private swipe: { from: number } | null = null
  /** 整座星座看得全时，被手或触控板拖着、松手后归位或转到旁边一座：偏离取景处多少在 `pull` 里，seat 是取景，region 是要停的那座。 */
  private readonly pull = createPull('neighbour')
  private pullOn: { seat: View; region: number; wheel: boolean } | null = null
  /** 从一座飞到另一座（底部导航）：要去的那座；飞行一停就不算。 */
  private passing = -1
  /** 要停的那座停下时的星位（`SceneFrame.travel`）。 */
  private seatX = new Float32Array(0)
  private seatY = new Float32Array(0)
  /** 放大后拖动时，画面里要留住的那座。 */
  private panRegion = -1
  /** 触控板横推：累计 deltaX、上一次的时间、本次手势是否已转过一座。 */
  private wheelSwipe = { dx: 0, at: -Infinity, fired: false }
  /** 卡 138 A：转盘。每个天区的中心（地图单位）、相邻两座的间距、信息卡占的高度、正转向的座、要停的座、上次告诉页面的状态。 */
  private regionCx = new Float64Array(0)
  private regionCy = new Float64Array(0)
  private carouselStep = 0
  private carouselRoom: number = CAROUSEL.cardPx
  private carouselKeepout = { top: 0, bottom: 0 }
  private carouselTitle = 0
  /** 跳转还没换过去时变了的框，换过去的那一刻才用（`resettleCarousel`）。 */
  private heldFrame = new Map<'room' | 'title' | 'bubble', () => void>()
  /** 卡 139 L：各座星的外接圆（落地金圈按它画）上下离格心最远多少，地图单位里取最大的一座。 */
  private carouselReach = 0
  private turnGoal = -1
  /** 隔得远的跳转，一幅换另一幅：和页面上标题、信息卡同一个角色，同一套节奏。 */
  private handover = createHandover('heading')
  private carouselWish: string | null = null
  /** 学生自己转过转盘（换学科时清掉）：之后等着点亮的星不再把它转走。 */
  private carouselTurned = false
  private carouselSent = ''
  /** 上次告诉页面的是第几座。 */
  private carouselSentAt = -1
  /** 这一帧的转盘效果（1 = 完整转盘，0 = 没有），以及按天区的样子，交给渲染器。 */
  private carouselAmount = 0
  private carousel = { shown: new Uint8Array(0), scale: new Float32Array(0), alpha: new Float32Array(0), blur: new Float32Array(0), ox: new Float32Array(0), oy: new Float32Array(0) }
  /** 双击的星：它的路由到达时飞到第 3 级。 */
  private l3Pending: string | null = null
  /** 正在点亮的星：开始的时间、点亮前的真实进度，以及开始时在呼吸的那颗。 */
  private ignitions: { unitId: string; at: number; from: number; started: boolean; breathed: string | null }[] = []
  /** 点亮途中页头变矮（「先学」胶囊收起），正中星座框跟着挪：离新位置还差多少 px，从何时起滑过去。 */
  private slotSlide: { dy: number; at: number } | null = null
  /** 卡 137 补：刚点亮的星解锁的星：from 点亮的那颗（没有为 -1），star 解锁的那颗，开始的时间。 */
  private unlocks: { from: number; star: number; at: number }[] = []
  private draws: { nebula: number; at: number }[] = []
  private canvasText: CanvasText | undefined

  constructor(options: StarMapEngineOptions) {
    this.options = options
    this.renderer = options.renderer
    this.foveate = options.foveate ?? true
    this.scheduler = options.scheduler ?? animationFrameScheduler
    // Transitions start on this clock and frames arrive on the scheduler's:
    // they must be one clock, or a flight never gets past its first frame.
    this.now = options.now ?? this.scheduler.now ?? (() => performance.now())
    this.policy = motionPolicy(options.reducedMotion)
    this.renderer.setTheme(options.theme)
    this.watchLabelFont(options.theme.fontFamily)
  }

  /** 卡 139 补：标签的网络字体：到位之前不写标签；每到一种字重，量过的字宽作废、重画。 */
  private labelFont = { family: '', ready: true, epoch: 0, stop: () => {} }

  private watchLabelFont(family: string): void {
    if (family === this.labelFont.family) return
    this.labelFont.stop()
    const font = { family, ready: true, epoch: this.labelFont.epoch, stop: () => {} }
    const watch = watchLabelFont(family, () => {
      if (this.labelFont !== font || this.destroyed) return
      font.ready = true
      font.epoch += 1
      this.invalidate()
    })
    font.ready = watch.ready
    font.stop = watch.stop
    this.labelFont = font
  }

  // ---- inputs from React ------------------------------------------------

  setData(map: StarMap, target: LayerTarget): void {
    const previous = this.source
    this.source = map
    // The same sky with another galaxy in focus (the switcher, or the header
    // following a pan): keep the camera, and fly there if the view is not
    // already on it. One sky is decided by its layout, never by whether the
    // arrays are the same objects (#123): a new but equal map is the same sky.
    if (this.sky && this.map && previous && skyLayoutKey(previous) === skyLayoutKey(map)) {
      const centred = this.centred
      if (previous.stars === map.stars && previous.nebulae === map.nebulae && previous.prerequisites === map.prerequisites) {
        this.map = map.figures?.length ? orient(map, this.orientation, this.compact) : map
      } else {
        // States, names or lines may have changed: draw them, but keep the view and any flight.
        const litBefore = this.litUnits()
        const waitingBefore = this.waitingUnits()
        const breathedBefore = this.stars[this.breathingStar()]?.unitId ?? null
        const [sceneBefore, indexBefore] = [this.scene, this.starIndex]
        this.load(this.target, true, true)
        this.centred = centred
        this.celebrate(litBefore, waitingBefore, breathedBefore, (unitId) => progressIn(sceneBefore, indexBefore.get(unitId)))
      }
      if (target.layer !== 'map') {
        // A nebula or star lives under its own galaxy's route: the header names that galaxy now.
        this.centred = map.subject.subjectId
      } else if (this.drewFirstFrame && map.subject.subjectId !== this.centred) {
        // The switcher: a longer flight than a choice, the sky passes by on the way.
        this.cancelGestures()
        this.target = target
        this.released = ''
        if (this.figured && !target.frame && this.viewport.width > 0) {
          // 卡 138 A：换到另一科的那座（跳转要的，否则它的推荐星座），转过去。
          this.centred = map.subject.subjectId
          this.carouselTurned = false
          this.turnTo(this.carouselRegionFor(map.subject.subjectId))
          this.invalidate()
          return
        }
        // A framing asked for (a path found in another galaxy, #489) takes as long as it says.
        this.panTo(this.viewFor(target), target.flightMs ?? this.policy.layerMs * GALAXY_FLIGHT)
        this.centred = map.subject.subjectId
      }
      this.invalidate()
      return
    }
    // New data for the same choice (a star lit, say) keeps the view where it is.
    const keepView = this.drewFirstFrame && sameTarget(target, this.target)
    // Another sky with another galaxy in focus (#123: a link that drops
    // `?points=`, an answer of another size): keeping the view would leave it
    // on the old galaxy, and at rest the route would be put back there. Fly.
    const refocus = keepView && this.sky && target.layer === 'map' && map.subject.subjectId !== this.centred
    this.load(target, keepView)
    if (refocus && this.sky && this.viewport.width > 0) {
      this.cancelGestures()
      this.panTo(this.viewFor(target), this.policy.layerMs * GALAXY_FLIGHT)
      this.invalidate()
    }
  }

  /** The galaxies along the band (one sky only), left to right. */
  get galaxies(): readonly SkyGalaxy[] {
    return this.skyGalaxies
  }

  private load(target: LayerTarget, keepView: boolean, keepTransition = false): void {
    const source = this.source
    if (!source) return
    const sky = this.options.galaxy === true && source.nebulae.some((nebula) => nebula.subjectId !== undefined)
    this.sky = sky
    // One sky is never turned: a portrait screen sees a narrower window of the same band.
    const map = sky && !source.figures?.length ? source : orient(source, this.orientation, this.compact)
    this.map = map
    this.stars = orderedStars(map)
    this.starIndex = new Map(this.stars.map((star, index) => [star.unitId, index]))
    const nebulae = orderedNebulae(map).filter((nebula) => map.stars.some((star) => star.nebulaId === nebula.topicId))
    const idsBefore = this.nebulaIds
    const goalBefore = idsBefore[this.turnGoal] ?? ''
    this.nebulaIds = nebulae.map((nebula) => nebula.topicId)
    this.nebulaIndex = new Map(this.nebulaIds.map((id, index) => [id, index]))
    this.discs = nebulaDiscs(map)
    this.skyGalaxies = sky ? skyGalaxies(map) : []
    this.bounds = sky && map.stars.length ? skyBounds(this.skyGalaxies) : mapBounds(this.discs)
    this.dotSpacing = typicalSpacing(map, this.discs)
    this.spacing = sky ? cloudSpacing(map, this.discs) : this.dotSpacing
    this.centred = map.subject.subjectId
    const galaxyIndex = new Map(this.skyGalaxies.map((galaxy, index) => [galaxy.subjectId, index]))
    this.nebulaGalaxy = Int16Array.from(nebulae, (nebula) => galaxyIndex.get(nebula.subjectId ?? '') ?? -1)
    this.galaxyShift = new Float64Array(this.skyGalaxies.length)
    this.ringReach = Math.max(
      0,
      ...this.skyGalaxies.map((galaxy) =>
        galaxyReach(galaxy, nebulae.flatMap((nebula) => (nebula.subjectId === galaxy.subjectId ? [this.discs.get(nebula.topicId)!] : []))),
      ),
    )
    // A ring needs room: with a single galaxy (or one wider than half the
    // band) its two copies would show at once, so such a sky stays a strip.
    this.wrap = sky && this.skyGalaxies.length >= 2 && this.ringReach < SKY_WRAP / 2 ? SKY_WRAP : 0

    const count = this.stars.length
    this.recommendedBy = new Map()
    const starIndex = new Map(this.stars.map((star, i) => [star.unitId, i]))
    const scene: SceneData = {
      mapKey: sky ? `sky:${count}:${layoutChecksum(map)}` : `${map.subject.subjectId}:${this.orientation}:${count}:${layoutChecksum(map)}`,
      count,
      galaxy: sky,
      galaxies: this.skyGalaxies.map((galaxy) => ({
        subjectId: galaxy.subjectId,
        name: galaxy.name,
        x0: galaxy.x0,
        x1: galaxy.x1,
        y0: galaxy.y0,
        y1: galaxy.y1,
        colour: galaxy.colour,
        // 卡 138 A：星座天空不再整片调暗未选修的学科，只在标题旁标出。
        dim: galaxy.enrolled || source.figures?.length ? 1 : NOT_ENROLLED_DIM,
        nebulae: nebulae.flatMap((nebula, n) => (nebula.subjectId === galaxy.subjectId ? [n] : [])),
      })),
      mapX: new Float32Array(count),
      mapY: new Float32Array(count),
      state: new Uint8Array(count),
      progress: new Float32Array(count),
      reviewDue: new Uint8Array(count),
      recommended: -1,
      recommendations: [],
      nebula: new Uint16Array(count),
      // The labels drawn on the canvas: a star's short name where it has one (the rest of the page says the full name).
      names: this.stars.map(starLabel),
      skills: this.stars.map((star) => star.skills.map((skill) => skill.lit)),
      skillExtension: this.stars.map((star) => star.skills.map((skill) => skill.extension === true)),
      nebulae: nebulae.map((nebula) => {
        const disc = this.discs.get(nebula.topicId)!
        const members = map.stars.filter((star) => star.nebulaId === nebula.topicId)
        return {
          topicId: nebula.topicId,
          name: nebula.name,
          x: disc.x,
          y: disc.y,
          r: disc.r,
          lit: members.filter((star) => star.state === 'lit').length,
          total: members.length,
          ...this.nebulaLook(nebula.topicId, galaxyIndex.get(nebula.subjectId ?? '')),
        }
      }),
      links: nebulaLinks(map)
        .map((link) => ({ a: this.nebulaIndex.get(link.a) ?? -1, b: this.nebulaIndex.get(link.b) ?? -1, count: link.count }))
        .filter((link) => link.a >= 0 && link.b >= 0),
      starLinks: starLinkIndices(map, starIndex),
      routeChapter: routeChapterIndices(this.stars),
      figures: sceneFigures(map, this.nebulaIndex, this.nebulaGalaxy, starIndex),
    }
    this.onFigure = new Map()
    for (const figure of scene.figures ?? []) figure.star.forEach((i, point) => i >= 0 && this.onFigure.set(this.stars[i].unitId, { figure, point }))
    this.stars.forEach((star, i) => {
      scene.mapX[i] = star.x
      scene.mapY[i] = star.y
      scene.state[i] = stateIndex(star)
      scene.progress[i] = star.progress
      scene.reviewDue[i] = star.reviewDue > 0 ? 1 : 0
      scene.nebula[i] = this.nebulaIndex.get(star.nebulaId) ?? 0
      if (star.recommendation) {
        ;(scene.recommendations as number[]).push(i)
        const subject = map.nebulae.find((nebula) => nebula.topicId === star.nebulaId)?.subjectId ?? map.subject.subjectId
        if (!this.recommendedBy.has(subject)) this.recommendedBy.set(subject, i)
      }
    })
    scene.recommended = this.recommendedBy.get(map.subject.subjectId) ?? scene.recommendations?.[0] ?? -1
    if (scene.figures?.length) this.regionScene(map, scene, starIndex)
    this.scene = scene
    this.placed = false
    this.x = new Float32Array(count)
    this.y = new Float32Array(count)
    this.starAlpha = new Float32Array(count)
    // Another sky: a drag of the old one's star is over.
    this.grab = null
    this.drag = null
    this.dragX = new Float32Array(count)
    this.dragY = new Float32Array(count)
    this.dragRelated = new Uint8Array(count)
    const nebulaCount = nebulae.length
    this.nebulaX = new Float32Array(nebulaCount)
    this.nebulaY = new Float32Array(nebulaCount)
    this.nebulaR = new Float32Array(nebulaCount)
    this.nebulaNames = new Float32Array(nebulaCount)
    this.nebulaLift = new Float32Array(nebulaCount)
    this.sharpness = new Float32Array(nebulaCount)
    this.renderer.setData(scene)
    this.visibleKey = ''
    this.emittedOnce = false
    this.fitCache.clear()
    this.chosenFit = null
    this.regionBoxes = nebulae.map((nebula) => {
      const own = (map.figures ?? []).filter((figure) => figure.nebulaId === nebula.topicId)
      if (own.length === 0) return null
      const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
      const grow = (x: number, y: number) => {
        box.x0 = Math.min(box.x0, x)
        box.y0 = Math.min(box.y0, y)
        box.x1 = Math.max(box.x1, x)
        box.y1 = Math.max(box.y1, y)
      }
      for (const figure of own) {
        grow(figure.box.x0, figure.box.y0)
        grow(figure.box.x1, figure.box.y1)
      }
      for (const star of map.stars) if (star.nebulaId === nebula.topicId) grow(star.x, star.y)
      return box
    })
    // 卡 138 A：转盘的格心与间距，同 carouselConstellationSky。
    this.regionCx = Float64Array.from(nebulae, (nebula, n) => {
      const box = this.regionBoxes[n]
      return box ? (box.x0 + box.x1) / 2 : (this.discs.get(nebula.topicId)?.x ?? 0)
    })
    this.regionCy = Float64Array.from(nebulae, (nebula, n) => {
      const box = this.regionBoxes[n]
      return box ? (box.y0 + box.y1) / 2 : (this.discs.get(nebula.topicId)?.y ?? 0.5)
    })
    this.rowGap = new Float32Array(nebulaCount)
    this.rowSpan = new Float32Array(nebulaCount)
    this.rowOff = new Float32Array(count)
    for (const route of scene.figures ?? []) {
      if (route.segKind === undefined) continue
      // 每颗星所在的行，按那一行第一颗的 y。
      let row = route.mapY[0]
      const rows = Array.from(route.mapY, (y, i) => (row = i > 0 && route.mapX[i] < route.mapX[i - 1] ? y : row))
      const last = rows[rows.length - 1]
      if (!(last > rows[0])) continue
      this.rowGap[route.nebula] = rows.find((y) => y > rows[0])! - rows[0]
      this.rowSpan[route.nebula] = last - rows[0]
      route.star.forEach((star, i) => {
        if (star >= 0) this.rowOff[star] = rows[i] - (rows[0] + last) / 2
      })
    }
    // 换数据（点亮了一颗）时不从头拉开。
    const stretched = new Map(idsBefore.map((id, n) => [id, this.stretch[n]]))
    this.stretch = Float32Array.from(this.nebulaIds, (id) => stretched.get(id) ?? 1)
    this.carouselReach = 0
    nebulae.forEach((nebula, n) => {
      const own = map.stars.filter((star) => star.nebulaId === nebula.topicId)
      if (own.length === 0) return
      const ys = own.map((star) => star.y)
      const xs = own.map((star) => star.x)
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2
      const r = Math.max(...own.map((star) => Math.hypot(star.x - cx, star.y - cy)))
      this.carouselReach = Math.max(this.carouselReach, Math.abs(cy - this.regionCy[n]) + r)
    })
    const subjectCount = new Set(nebulae.map((nebula) => nebula.subjectId ?? '')).size
    this.carouselStep = map.figures?.length && nebulae.length > 0 ? 1 / (nebulae.length + CAROUSEL_SKY.subjectGap * subjectCount) : 0
    this.carousel = {
      shown: new Uint8Array(nebulaCount),
      scale: new Float32Array(nebulaCount).fill(1),
      alpha: new Float32Array(nebulaCount).fill(1),
      blur: new Float32Array(nebulaCount),
      ox: new Float32Array(nebulaCount),
      oy: new Float32Array(nebulaCount),
    }
    // 跳转途中来了新数据（换到的那一科刚读到）：还是去那一座。
    const jump = keepTransition && this.transition?.kind === 'jump' ? this.transition : null
    this.turnGoal = jump ? (this.nebulaIndex.get(goalBefore) ?? -1) : -1
    this.carouselSent = ''

    this.target = target
    if (!keepView) {
      this.pullOn = null
      this.view = this.viewFor(target)
    }
    if (!keepTransition) this.transition = null
    if (jump && this.turnGoal >= 0) jump.to = this.carouselView(this.turnGoal)
    this.invalidate()
    if (this.pendingAim) this.aimRegion(this.pendingAim)
  }

  /**
   * A nebula's own shade, a small shift round its galaxy's base colour
   * (#117 B2, #143: `nebulaShade`), and its dimming.
   */
  private nebulaLook(topicId: string, galaxy: number | undefined): Pick<SceneData['nebulae'][number], 'colour' | 'dim'> {
    if (galaxy === undefined) return { dim: 1 }
    let hash = 2166136261
    for (let i = 0; i < topicId.length; i += 1) hash = Math.imul(hash ^ topicId.charCodeAt(i), 16777619) >>> 0
    const owner = this.skyGalaxies[galaxy]
    const shift = (at: number) => (((hash >>> at) % 1000) / 1000) * 2 - 1
    return { colour: nebulaShade(owner.colour.base, shift(0), shift(10)), dim: owner.enrolled || this.figured ? 1 : NOT_ENROLLED_DIM }
  }

  /** 卡 137：星座状态、起点、星序与分区，交给渲染器。 */
  private regionScene(map: StarMap, scene: SceneData, starIndex: ReadonlyMap<string, number>) {
    const count = scene.nebulae.length
    scene.regionState = new Uint8Array(count)
    scene.regionStart = new Int32Array(count).fill(-1)
    scene.starNumber = new Uint16Array(scene.count)
    scene.regionNext = new Int32Array(count).fill(-1)
    for (let n = 0; n < count; n += 1) {
      const nebula = scene.nebulae[n]
      if (regionById(nebula.topicId)) {
        const progress = regionProgress(map, nebula.topicId)
        scene.regionState[n] = REGION_STATE_INDEX[progress.state]
        scene.regionStart[n] = progress.nextUnitId ? (starIndex.get(progress.nextUnitId) ?? -1) : -1
      } else {
        scene.regionState[n] = nebula.lit === nebula.total && nebula.total > 0 ? REGION_DONE : nebula.lit > 0 ? REGION_STARTED : REGION_UNTOUCHED
      }
    }
    // 星序：重组表的星序在前，表外落到本区的按 order 接在后面（RegionShell 的 regionMembers）。不画出来：描金按它定方向，
    // 呼吸的那一颗（nextStarOf）按它挑。
    const byNebula = new Map<string, Star[]>()
    for (const star of map.stars) byNebula.set(star.nebulaId, [...(byNebula.get(star.nebulaId) ?? []), star])
    for (const [nebulaId, members] of byNebula) {
      const units = regionById(nebulaId)?.units ?? []
      const place = new Map(units.map((unitId, k) => [unitId, k]))
      const rank = (star: Star) => place.get(star.unitId) ?? units.length + star.order
      members.sort((a, b) => rank(a) - rank(b) || (a.unitId < b.unitId ? -1 : 1))
      members.forEach((star, k) => {
        const i = starIndex.get(star.unitId)
        if (i !== undefined) scene.starNumber![i] = k + 1
      })
      const n = this.nebulaIndex.get(nebulaId)
      const next = nextStarOf(members)
      if (n !== undefined && next) scene.regionNext[n] = starIndex.get(next.unitId) ?? -1
    }
  }

  /** 点亮的星，按 unitId。 */
  private litUnits(): Set<string> {
    const lit = new Set<string>()
    const state = this.scene?.state
    if (state) this.stars.forEach((star, i) => state[i] === STATE_LIT && lit.add(star.unitId))
    return lit
  }

  /** 画成等待中（前置未点亮）的星，按 unitId。 */
  private waitingUnits(): Set<string> {
    const waiting = new Set<string>()
    const state = this.scene?.state
    if (state) this.stars.forEach((star, i) => state[i] === STATE_WAITING && waiting.add(star.unitId))
    return waiting
  }

  /**
   * A star about to light up in its place (#51): its ring runs full from where it really is, closes into the core and
   * grows into the lit star, from `at` (this engine's clock; it may be ahead). The caller says it is lit (`setData`) at
   * the brightest moment, `IGNITE_ROLES.star.peak` in. `at` null: called off, the star is as it was.
   * Nothing for a star already drawn lit, nor under reduced motion.
   */
  ignite(unitId: string, at: number | null): void {
    this.ignitions = this.ignitions.filter((ignition) => ignition.unitId !== unitId)
    const i = this.starIndex.get(unitId)
    if (at !== null && i !== undefined && this.scene && this.scene.state[i] !== STATE_LIT && this.policy.breathing) {
      this.ignitions.push({ unitId, at, ...progressIn(this.scene, i), breathed: this.stars[this.breathingStar()]?.unitId ?? null })
    }
    this.invalidate()
  }

  /**
   * 同一张天空上新点亮的星：由点亮时刻带着走的（ignite）接着走；别处来的从最亮的那一刻起，与计数同时变金。
   * 整座收集完成时，等那颗星点亮完，再按星序逐段描金。
   * 卡 137 补：它解锁的星（先修因此全部点亮、刚才还画成等待中的）随后亮起来，金线从它描过去（ATTN.unlock）。
   * 每次点亮只播一次：下一次 setData 比的是这一次的状态。减少动态效果时都不播。
   */
  private celebrate(before: ReadonlySet<string>, waitingBefore: ReadonlySet<string> = new Set(), breathed: string | null = null, was: (unitId: string) => { from: number; started: boolean } = () => ({ from: 0, started: false })) {
    const scene = this.scene
    if (!scene?.figures?.length || !this.drewFirstFrame || !this.policy.breathing) return
    const now = this.now()
    /** 每个天区里最晚点亮的那颗何时点亮完。 */
    const nebulae = new Map<number, number>()
    const lit = new Set<string>()
    this.stars.forEach((star, i) => {
      if (scene.state[i] !== STATE_LIT || before.has(star.unitId)) return
      let ignition = this.ignitions.find((one) => one.unitId === star.unitId)
      if (!ignition) this.ignitions.push((ignition = { unitId: star.unitId, at: now - IGNITE_ROLES.star.peak, ...was(star.unitId), breathed }))
      nebulae.set(scene.nebula[i], Math.max(nebulae.get(scene.nebula[i]) ?? 0, ignition.at + igniteMs('star')))
      lit.add(star.unitId)
    })
    for (const [n, at] of nebulae) if (scene.regionState?.[n] === REGION_DONE) this.draws.push({ nebula: n, at })
    if (this.map) {
      for (const [unitId, by] of unlockedBy(this.map, lit)) {
        const i = this.starIndex.get(unitId)
        if (i === undefined || !waitingBefore.has(unitId) || scene.state[i] === STATE_WAITING) continue
        this.unlocks.push({ from: this.starIndex.get(by) ?? -1, star: i, at: now })
      }
    }
    if (nebulae.size > 0) this.invalidate()
  }

  /**
   * The route chose something else (#134 Z2). A new nebula or star: fly to
   * it (a crossfade under reduced motion), never zooming out to open a star.
   * A choice let go -- the card closed, back to the galaxy -- leaves the
   * camera where it is. The engine's own requests say which they are.
   */
  setTarget(target: LayerTarget): void {
    if (!this.map || sameTarget(target, this.target)) return
    const previous = this.target
    const seatedK = this.chosenK()
    this.target = target
    this.released = ''
    let asked = this.requested && sameTarget(this.requested.target, target) ? this.requested.motion : null
    this.requested = null
    // #873：手机上星卡收起，页头与导航回来了，画面要让给它们：回到整座；自己又放大过的不动。
    if (this.figured && this.phone() && previous.layer === 'star' && target.layer === 'nebula' && target.nebulaId === previous.nebulaId && this.view.k <= seatedK * 1.02) asked = 'fly'
    const motion: ChoiceMotion = asked ?? (letsGo(previous, target) ? 'stay' : 'fly')
    if (!this.drewFirstFrame || this.viewport.width === 0) {
      this.view = this.viewFor(target)
      this.transition = null
    } else if (motion === 'carry' && this.pullOn) {
      this.reseat(true)
    } else if (motion === 'stay') {
      this.reseat()
    } else {
      this.cancelGestures()
      const doubleTapped = target.layer === 'star' && this.l3Pending === target.unitId
      const aim = () => {
        let to = this.viewFor(target)
        // A star opens at least as close as the map already is.
        if (target.layer === 'star') to = this.limit(this.keepStar(to, target))
        // 卡 137：双击的星飞到第 3 级。
        if (doubleTapped) {
          const n = this.nebulaIndex.get(target.nebulaId)
          if (n !== undefined) to = this.limit({ ...to, k: Math.max(to.k, LEVELS.doubleTap * this.fitK(n)) })
        }
        return to
      }
      const flightMs = doubleTapped ? LEVELS.flyMs : target.layer === 'map' && target.flightMs ? target.flightMs : ZOOM.flightMs
      this.panTo(aim(), flightMs, aim)
      if (this.figured && this.level >= 2 && previous.layer !== 'map' && target.layer === 'nebula' && previous.nebulaId !== target.nebulaId) this.passing = this.nebulaIndex.get(target.nebulaId) ?? -1
    }
    this.l3Pending = null
    this.positionsStale = true
    this.invalidate()
  }

  /**
   * The next route change to `target` is answered with `motion` instead of
   * the default (the page's "Map" link flies back out to the galaxy).
   */
  expectTarget(target: LayerTarget, motion: ChoiceMotion): void {
    this.requested = { target, motion }
  }

  /** The page area's size (it narrows when Ask's panel opens, #49): the view keeps its place, within the zoom's limits. */
  setViewport(width: number, height: number, dpr: number, bands: { top?: number; bottom?: number; sheet?: number; panels?: ClusterPanels } = {}): void {
    const was = this.viewport.panels
    const guided = bands.panels?.guide?.top !== was?.guide?.top || bands.panels?.guide?.bottom !== was?.guide?.bottom
    const changed =
      guided ||
      width !== this.viewport.width ||
      height !== this.viewport.height ||
      bands.top !== this.viewport.top ||
      bands.bottom !== this.viewport.bottom ||
      bands.sheet !== this.viewport.sheet ||
      bands.panels?.card !== was?.card ||
      bands.panels?.inset !== was?.inset ||
      bands.panels?.head !== was?.head ||
      bands.panels?.nav !== was?.nav ||
      (['left', 'top', 'right', 'bottom'] as const).some((side) => bands.panels?.aside?.[side] !== was?.aside?.[side])
    // #873：手机上停在整座星座：页头、导航量出来了或变高了（「先学」胶囊换行），跟着重新取景。
    const seated = changed && this.drewFirstFrame && !this.transition && this.phone() && this.level === 2 && this.focusRegionIndex >= 0 && Math.abs(this.percentOf() - 1) < 0.02 ? this.focusRegionIndex : -1
    // 宽屏直接打开一座：先按没量出来的页头放好，量出来了跟着重新取景；画面大小变了、放大过或拖开了不动。
    const stood = changed && this.drewFirstFrame && !this.transition && !this.pullOn && !this.phone() && this.target.layer === 'nebula' && width === this.viewport.width && height === this.viewport.height && this.atSeat()
    const slotBefore = this.ignitions.length > 0 && this.carouselStep > 0 && width === this.viewport.width && height === this.viewport.height ? this.slotCy() : null
    this.viewport = { width, height, top: bands.top, bottom: bands.bottom, sheet: bands.sheet, panels: bands.panels }
    this.renderer.resize(this.viewport, dpr)
    if (changed) {
      this.fitCache.clear()
      this.chosenFit = null
    }
    // A star changing shape does not hop with its constellation: it slides.
    if (slotBefore !== null && slotBefore !== this.slot().cy) this.slotSlide = { dy: slotBefore - this.slot().cy, at: this.now() }
    // A portrait page area gets the map turned a quarter, so it fills the screen.
    const orientation = orientationFor(width, height)
    const compact = compactRoutes(this.viewport)
    if (orientation !== this.orientation || compact !== this.compact) {
      this.orientation = orientation
      this.compact = compact
      if (this.source && (!this.sky || this.source.figures?.length)) this.load(this.target, false)
    }
    // 飞行途中页面区域变了（宽屏星卡关上、右上一列回来，顶线变高）：落点按新的区域重算，余下的时间飞过去。
    // 不然落在旧区域的全景倍率上，新区域里那已比全景近，停在第 2 级，转盘不出来。
    const flight = this.transition
    if (changed && this.map && flight?.kind === 'zoom' && flight.aim && this.drewFirstFrame) {
      const left = flight.startedAt + flight.durationMs - this.now()
      if (left > 0) this.panTo(flight.aim(), left, flight.aim)
      else {
        this.transition = null
        this.view = flight.aim()
      }
    }
    // 减少动态效果时没有飞行，直接换到落点再交叉淡入：淡入途中页头量出来了，落点同样重算。
    if (changed && this.map && flight?.kind === 'crossfade' && flight.aim) {
      this.view = flight.aim()
    }
    if (changed && flight?.kind === 'jump' && this.turnGoal >= 0) flight.to = this.carouselView(this.turnGoal)
    if (changed && this.pullOn && !this.transition) this.reseat(this.pull.x !== 0)
    else if (stood && !this.transition) this.view = this.viewFor(this.target)
    else if (changed && this.map && !this.transition) {
      const carousel = this.drewFirstFrame && this.carouselStep > 0 && this.target.layer === 'map' && this.level === 1
      const n = carousel ? (this.turnGoal >= 0 ? this.turnGoal : this.nearestRegion()) : -1
      // 卡 138 A：转盘换了尺寸仍停在原来那座。
      this.view = n >= 0 ? this.carouselView(n) : this.drewFirstFrame ? this.limit(this.ringSafe(clampView(this.view, this.bounds, this.wrap))) : this.viewFor(this.target)
      if (seated >= 0 && this.phone()) this.focusRegion(this.nebulaIds[seated] ?? null)
    }
    // #787：引导气泡来了、换了地方或走了：整座星座滑到剩下的地方里，不跳。
    if (guided && this.map && this.drewFirstFrame && this.phone() && this.target.layer !== 'map' && (this.transition?.kind === 'jump' || !this.transition?.aim)) {
      const target = this.target
      const aim = () => (target.layer === 'star' ? this.limit(this.keepStar(this.viewFor(target), target)) : this.viewFor(target))
      this.panTo(aim(), ZOOM.flightMs, aim)
    }
    this.positionsStale = true
    this.invalidate()
    if (this.pendingAim) this.aimRegion(this.pendingAim)
  }

  setReducedMotion(reduced: boolean): void {
    this.policy = motionPolicy(reduced)
    if (reduced) this.lights.clear()
    if (!this.policy.inertia) {
      this.inertia.stop()
      // A zoom on its way arrives at once.
      const glide = this.zoomGlide
      this.zoomGlide = null
      if (glide) this.applyZoom(glide.log, glide.x, glide.y)
      if (this.pullOn && !this.pull.held) {
        this.view = this.pullOn.seat
        this.pullOn = null
        this.positionsStale = true
      }
    }
    if (reduced) {
      this.landJump()
      this.handover.settle()
    }
    if (this.transition?.kind === 'zoom' && reduced) {
      this.view = this.ringSafe(this.transition.flight(1))
      this.transition = null
    }
    this.invalidate()
  }

  /**
   * Hold everything that moves by itself -- the glide, breathing -- while the
   * map cannot be used: the page area is `inert` under the phone's Ask sheet
   * (#49), or the tab is hidden. Gestures still work.
   */
  setPaused(paused: boolean): void {
    if (paused === this.paused) return
    this.paused = paused
    if (paused) {
      this.inertia.stop()
      // A hidden page draws no frames: the lights are told here that nobody is looking.
      for (const light of this.lights.values()) light.step(this.now(), false)
    }
    this.invalidate()
  }

  get isPaused(): boolean {
    return this.paused
  }

  setTheme(theme: StarMapTheme): void {
    this.renderer.setTheme(theme)
    this.watchLabelFont(theme.fontFamily)
    this.invalidate()
  }

  /**
   * The path to a star found from Ask (#489), or null once it is gone: its
   * lines and the glow round each missing star, over every other line, which
   * steps back as a chosen star's surroundings do. Eased in and out.
   */
  setPath(path: FoundPath | null): void {
    if (path === this.path) return
    this.path = path
    if (path) this.pathShown = path
    this.invalidate()
  }

  /** Murmi points at this star from its bubble (#593), or at none: it is drawn as a focused star is, unless focus is on another. */
  setMarkedStar(unitId: string | null): void {
    if (unitId === this.markedStar) return
    this.markedStar = unitId
    this.invalidate()
  }

  /** Murmi's first landing points at this cluster (#769), or at none: a soft ring round its stars (`LANDING_MARK`). */
  setMarkedCluster(topicId: string | null): void {
    if (topicId === this.markedCluster) return
    this.markedCluster = topicId
    this.invalidate()
  }

  /** 卡 137：页面盖在画布上的面板，舞台坐标 CSS px：画布上的名字避开它们。 */
  setKeepOut(boxes: readonly { x0: number; y0: number; x1: number; y1: number }[]): void {
    const same = boxes.length === this.keepOut.length && boxes.every((b, i) => {
      const o = this.keepOut[i]
      return Math.abs(b.x0 - o.x0) < 0.5 && Math.abs(b.y0 - o.y0) < 0.5 && Math.abs(b.x1 - o.x1) < 0.5 && Math.abs(b.y1 - o.y1) < 0.5
    })
    if (same) return
    this.keepOut = boxes
    this.invalidate()
  }

  /** 卡 137：画布上的四语文字。 */
  setCanvasText(text: CanvasText | undefined): void {
    this.canvasText = text
    this.invalidate()
  }

  /** 卡 137：全景对准一个星座区（零进度学科的推荐星座），只平移不缩放；区已整个在画面里就不动。地图还没到时等它到了再对准。 */
  aimRegion(regionId: string | null): void {
    this.pendingAim = null
    if (!regionId) return
    if (!this.map || this.viewport.width === 0 || !this.figured) {
      this.pendingAim = regionId
      return
    }
    const n = this.nebulaIndex.get(regionId)
    const box = n === undefined ? null : this.regionBoxes[n]
    if (!box || this.target.layer !== 'map') return
    // 卡 138 A：转盘转到这座。
    if (this.carouselStep > 0) {
      if (this.level === 1) this.turnTo(n!)
      return
    }
    const view = this.transition?.kind === 'zoom' ? this.viewFor(this.target) : this.view
    const t = transformOf(view, this.viewport, this.bounds)
    const cx = nearestCopy((box.x0 + box.x1) / 2, view.cx, this.wrap)
    const half = (box.x1 - box.x0) / 2
    const [x0, y0] = [t.ox + (cx - half) * t.scale, t.oy + box.y0 * t.scale]
    const [x1, y1] = [t.ox + (cx + half) * t.scale, t.oy + box.y1 * t.scale]
    const top = this.viewport.top ?? 0
    const bottom = top + usableHeight(this.viewport)
    if (x0 >= 0 && x1 <= this.viewport.width && y0 >= top && y1 <= bottom) return
    // 把区心放到可用区域的中间：屏幕上差多少，地图上挪多少。
    const dx = ((x0 + x1) / 2 - this.viewport.width / 2) / t.scale
    const dy = ((y0 + y1) / 2 - (top + bottom) / 2) / t.scale
    this.cancelGestures()
    this.panTo(this.limit(clampView({ ...view, cx: view.cx + dx, cy: view.cy + dy }, this.bounds, this.wrap)), ZOOM.flightMs)
    this.invalidate()
  }

  /** 卡 137：飞到这个星座区的第 2 级（贴合画面）；null 不动。 */
  focusRegion(regionId: string | null): void {
    if (!regionId || !this.map || this.viewport.width === 0) return
    const n = this.nebulaIndex.get(regionId)
    if (n === undefined) return
    const aim = () => this.limit(this.onRing(this.figuredNebulaView(regionId, Infinity, 0) ?? this.view))
    this.cancelGestures()
    this.panTo(aim(), ZOOM.flightMs, aim)
    this.invalidate()
  }

  /** 卡 137：回到第 1 级全景（Esc）。 */
  toOverview(): void {
    if (!this.map || this.viewport.width === 0) return
    this.cancelGestures()
    this.panTo(this.viewFor({ layer: 'map' }), ZOOM.flightMs)
    this.invalidate()
  }

  /**
   * 卡 137：触控板横滑 deltaX px。卡 138 A：第 1 级累计过门槛转一座，一次手势只转一座；第 2、3 级横向平移。
   */
  swipeBy(deltaX: number): void {
    if (!this.map || this.viewport.width === 0 || !deltaX) return
    const now = this.now()
    const swipe = this.wheelSwipe
    const fresh = now - swipe.at > LEVELS.wheelSwipe.quietMs
    if (fresh) {
      swipe.dx = 0
      swipe.fired = false
    }
    swipe.at = now
    swipe.dx += deltaX
    if (!this.carouselOn()) {
      this.swipeRegion(deltaX, fresh)
      return
    }
    if (!swipe.fired && Math.abs(swipe.dx) >= LEVELS.wheelSwipe.px) {
      swipe.fired = true
      this.turn(swipe.dx > 0 ? 1 : -1)
    }
  }

  /** 卡 138 A：转盘转一座：1 往后，-1 往前；到学科头尾时转到相邻学科的第一座或最后一座。 */
  turn(dir: 1 | -1): void {
    if (!this.carouselOn()) return
    const from = this.turnGoal >= 0 ? this.turnGoal : this.nearestRegion()
    if (from < 0) return
    this.carouselTurned = true
    this.turnOver(ringNeighbour(Array.from(this.regionCx), from, dir))
  }

  /** 学生自己把转盘转到第 n 座：转进了另一科，起步时就告诉页面，页头与星座树和转盘一起走，不等它停下。 */
  private turnOver(n: number): void {
    this.turnTo(n)
    const subjectId = this.turnGoal === n ? this.skyGalaxies[this.nebulaGalaxy[n]]?.subjectId : undefined
    if (this.target.layer !== 'map' || subjectId === undefined || subjectId === this.centred) return
    this.centred = subjectId
    this.options.onCentreGalaxy?.(subjectId)
  }

  /** 卡 138 A：转盘转到这个星座区；不在当前天空里不动。在第 2、3 级时一并退回第 1 级。 */
  carouselTo(regionId: string): void {
    const n = this.nebulaIndex.get(regionId)
    if (n === undefined || this.carouselStep <= 0) return
    if (!this.drewFirstFrame || this.viewport.width === 0) {
      this.carouselWish = regionId
      // 卡 139：地图已到、还没画第一帧（首页行星带来的起点星座）：直接停在那座。
      if (this.map && this.viewport.width > 0 && this.target.layer === 'map' && !this.target.frame) this.view = this.viewFor(this.target)
      return
    }
    this.turnTo(n)
  }

  /** 转盘停到有星等着点亮的那座（#908）。covered：星座树盖着转盘，学生看不见它动；看得见、又自己转过的不动。 */
  standOnWaiting(regionId: string, covered: boolean): void {
    if ((this.carouselTurned && !covered) || (this.drewFirstFrame && this.carouselRegion === regionId)) return
    this.carouselTo(regionId)
  }

  /** 卡 138 A：信息卡顶到舞台底的高度，CSS px：正中星座框让出它。 */
  setCarouselRoom(px: number): void {
    const room = Math.max(0, Math.round(px))
    if (room === this.carouselRoom && !this.heldFrame.has('room')) return
    this.resettleCarousel('room', () => (this.carouselRoom = room))
  }

  /** 正中星座框要变：停着的转盘直接对到新框里；停没停按变之前的框算。 */
  private resettleCarousel(what: 'room' | 'title' | 'bubble', change: () => void): void {
    // 隔得远的跳转，标题和卡片已经是新那座的，画布上还是旧的在退：框等它退完再变，旧的不跟着挪。
    if (this.transition?.kind === 'jump') {
      this.heldFrame.set(what, change)
      return
    }
    const settled = this.map && this.drewFirstFrame && !this.transition && this.carouselOn() && this.carouselAmountNow() > 0.999
    // 卡 139：正飞向转盘（从星座近景回学科第 1 级）时框变了：改飞到新框，否则落在旧倍率上、停在第 2 级。
    const flight = this.transition?.kind === 'zoom' ? this.transition : null
    const toCarousel = Boolean(flight && this.map && this.carouselStep > 0 && this.target.layer === 'map' && !this.target.frame && Math.abs(flight.flight(1).k / this.carouselK() - 1) < 1e-6)
    // #787：转到一半框变了（手机上公告一出来，框就小一截）：眼前的倍率按同一比例跟着变。不然它一时比新框大出许多，
    // 被当成拉近到第 2 级，页面收起信息卡和公告，框又变回去，两级来回闪。
    const onCarousel = Boolean(this.map && this.drewFirstFrame && this.carouselStep > 0 && this.target.layer === 'map' && this.level === 1)
    const was = onCarousel ? this.carouselK() : 0
    const fading = onCarousel && this.transition?.kind === 'crossfade' && Math.abs(this.view.k / was - 1) < 1e-6
    change()
    // 卡 139：星座近景的倍率不低于转盘，转盘框变了一并重算。
    this.fitCache.clear()
    this.chosenFit = null
    if (settled || fading) {
      const n = this.turnGoal >= 0 ? this.turnGoal : this.nearestRegion()
      if (n >= 0) this.view = this.carouselView(n)
      this.positionsStale = true
    } else if (toCarousel && flight) {
      if (onCarousel && was > 0) this.view = { ...this.view, k: (this.view.k * this.carouselK()) / was }
      const n = this.turnGoal >= 0 ? this.turnGoal : this.nearestRegion(flight.flight(1))
      if (n >= 0) {
        const left = Math.max(1, flight.startedAt + flight.durationMs - this.now())
        const path = interpolateView(this.view, this.carouselView(n), Math.min(this.viewport.width, this.viewport.height), baseScale(this.viewport, this.bounds))
        this.transition = { ...flight, startedAt: this.now(), durationMs: left, flight: path }
      }
    }
    this.invalidate()
  }

  /** 卡 138 补：正中星座上方标题块的高度，CSS px：正中星座框从它下面起。 */
  setCarouselTitle(px: number): void {
    const room = Math.max(0, Math.round(px))
    if (room === this.carouselTitle && !this.heldFrame.has('title')) return
    this.resettleCarousel('title', () => (this.carouselTitle = room))
  }

  /** 卡 139 L：贴边的气泡（首次落地的公告）在舞台上的上下边，CSS px；正中星座框让出它，null 时收回。 */
  setCarouselBubble(bubble: { y0: number; y1: number } | null): void {
    const keepout = () => bubbleKeepout(this.viewport, this.carouselRoom, bubble && { y0: Math.round(bubble.y0), y1: Math.round(bubble.y1) })
    const next = keepout()
    if (next.top === this.carouselKeepout.top && next.bottom === this.carouselKeepout.bottom && !this.heldFrame.has('bubble')) return
    this.resettleCarousel('bubble', () => (this.carouselKeepout = keepout()))
  }

  /** 卡 138 A：转盘当前停的（或正转向的）星座区；不是转盘为 null。 */
  get carouselRegion(): string | null {
    if (this.carouselStep <= 0) return null
    const n = this.turnGoal >= 0 ? this.turnGoal : this.nearestRegion()
    return n >= 0 ? (this.nebulaIds[n] ?? null) : null
  }

  /** 卡 137：当前的缩放级别。 */
  get zoomLevel(): ZoomLevel {
    return this.level
  }

  /** The view is on a flight (or a crossfade in its place): over with the frame that draws its end, however late that comes. */
  get flying(): boolean {
    return this.transition !== null || this.handover.running
  }

  /** The star drawn as focused: keyboard focus, else the one Murmi points at. */
  private shownFocusStar(): number {
    return this.focusStar >= 0 ? this.focusStar : this.markedStar ? (this.starIndex.get(this.markedStar) ?? -1) : -1
  }

  /** Keyboard focus moved onto a star's link (or off, with -1). Its nebula comes into focus. */
  setFocusStar(index: number): void {
    if (index === this.focusStar) return
    this.focusStar = index
    this.invalidate()
  }

  /**
   * Keyboard focus moved onto a nebula's link (or off, with -1). The nebula
   * is picked out on the canvas and drawn sharp; if it is not already in the
   * focus region, the map pans to put it there (a crossfade under reduced
   * motion), so neither the nebula nor its link's focus indicator sits under
   * the page's controls (WCAG 2.4.11).
   */
  setFocusNebula(index: number): void {
    if (index === this.focusNebula) return
    this.focusNebula = index
    if (index >= 0 && this.carouselOn()) {
      // 卡 138 A：键盘落到一个星座区上，转盘转到它。
      this.carouselTurned = true
      if (index !== (this.turnGoal >= 0 ? this.turnGoal : this.nearestRegion())) this.turnOver(index)
    } else if (index >= 0 && this.scene && this.target.layer !== 'star' && this.viewport.width > 0) {
      const nebula = this.scene.nebulae[index]
      const t = transformOf(this.view, this.viewport, this.bounds)
      // On the ring, the copy nearest the view: the shorter way round.
      const x = nearestCopy(nebula.x, this.view.cx, this.wrap)
      const sx = t.ox + x * t.scale
      const sy = t.oy + nebula.y * t.scale
      const fx = this.viewport.width * this.view.fx
      const fy = this.viewport.height * this.view.fy
      const band = focusBand(this.viewport.width, this.viewport.height)
      if (Math.hypot(sx - fx, sy - fy) > band.inner) {
        const to = clampView({ ...this.view, cx: x, cy: nebula.y }, this.bounds, this.wrap)
        this.panTo(to)
      }
    }
    this.invalidate()
  }

  /** Move the view: a short flight, or a crossfade under reduced motion. */
  private panTo(to: View, flightMs = this.policy.layerMs, aim?: () => View): void {
    this.landJump()
    this.inertia.stop()
    this.zoomGlide = null
    this.pullOn = null
    this.passing = -1
    const now = this.now()
    if (!this.drewFirstFrame || this.policy.layerTransition === 'crossfade') {
      if (this.drewFirstFrame) {
        this.renderer.snapshot()
        this.transition = { kind: 'crossfade', startedAt: now, durationMs: this.policy.layerMs, aim }
      }
      this.view = to
    } else {
      const flight = interpolateView(this.view, to, Math.min(this.viewport.width, this.viewport.height), baseScale(this.viewport, this.bounds))
      this.transition = { kind: 'zoom', startedAt: now, durationMs: flightMs, flight, aim }
    }
    this.positionsStale = true
  }

  /**
   * Back to the chosen star after a pan (#132): it returns to its place
   * beside its card, at the zoom the map is at now, the shorter way round the
   * ring. With a nebula or nothing chosen, back to its view. A flight, or a
   * crossfade under reduced motion.
   */
  recentre(): void {
    if (!this.map || this.viewport.width === 0) return
    this.cancelGestures()
    const to = this.viewFor(this.target)
    // 卡 139：星座天空里回到整座星座的取景（keepStar）。
    if (this.target.layer === 'star' && this.figured) this.panTo(this.ringSafe(this.keepStar(to, this.target)))
    else this.panTo(this.target.layer === 'star' ? this.ringSafe({ ...to, k: this.view.k }) : to)
    this.invalidate()
  }

  // ---- gestures ---------------------------------------------------------

  pointerDown(id: number, x: number, y: number, kind: PointerKind = 'mouse'): void {
    this.pointers.set(id, { x, y })
    this.inertia.stop()
    if (this.pointers.size === 1) {
      // 归位或转到旁边一座的途中按住：停在手下，松手再走。
      if (this.pullOn) {
        this.pullOn.wheel = false
        this.pull.grab(this.sides(this.pullOn.region))
      }
      this.press = { x, y, at: this.now(), moved: false }
      this.dragging = null
      this.pinch = null
      // On a star big enough to pick: it may become a drag of it (#136).
      const star = this.grabbable(x, y, kind)
      this.grab = star >= 0 ? { id, star, kind, at: this.now(), dragging: false, hx: x, hy: y, ax: 0, ay: 0 } : null
      // Pressed, whatever happens next: the sky used to stay perfectly still
      // between the press and the page changing, which reads as a click that
      // did not land.
      this.setPressed(this.hoverable(x, y))
      // A finger is held before it grabs: the frames watch the clock.
      if (this.grab && kind === 'touch') this.invalidate()
    } else if (this.pointers.size === 2) {
      // Two fingers: from now on they zoom and pan together, around their midpoint.
      // A star held by one of them is let go (it springs back).
      this.letGo()
      this.pullOn = null
      this.press = null
      this.dragging = null
      this.zoomGlide = null
      this.landJump()
      if (this.transition?.kind === 'zoom') this.transition = null
      const [a, b] = [...this.pointers.values()]
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const t = transformOf(this.view, this.viewport, this.bounds)
      this.pinch = {
        spread: Math.max(1, this.pointerSpread()),
        k: this.view.k,
        mx: (mid.x - t.ox) / t.scale,
        my: (mid.y - t.oy) / t.scale,
        x: mid.x,
        y: mid.y,
        at: this.now(),
        velocity: 0,
        ended: false,
      }
    }
  }

  pointerMove(id: number, x: number, y: number): void {
    const pointer = this.pointers.get(id)
    if (!pointer) return
    // A press that has wandered off its star is a pan, not a press on it.
    if (this.pressedStar >= 0 && this.hoverable(x, y) !== this.pressedStar) this.setPressed(-1)
    pointer.x = x
    pointer.y = y
    const now = this.now()

    if (this.pinch) {
      const pinch = this.pinch
      if (pinch.ended || this.pointers.size < 2 || !this.map) return
      const [a, b] = [...this.pointers.values()]
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const { min, max } = this.zoomLimits()
      const before = this.view.k
      const k = Math.max(min, Math.min(max, (pinch.k * this.pointerSpread()) / pinch.spread))
      // The map point the fingers took hold of stays between them: zoom and pan in one.
      this.view = this.ringSafe(anchorAt(this.view, k, pinch.mx, pinch.my, mid.x, mid.y, this.viewport, this.bounds, this.wrap))
      const dt = Math.max(1, now - pinch.at)
      const rate = (Math.log2(this.view.k) - Math.log2(before)) / dt
      pinch.velocity += (rate - pinch.velocity) * (1 - Math.exp(-dt / PINCH_SMOOTHING_MS))
      pinch.at = now
      pinch.x = mid.x
      pinch.y = mid.y
      this.positionsStale = true
      this.afterUserZoom(this.view.k < before)
      this.invalidate()
      return
    }

    if (!this.press) return
    const grab = this.grab
    if (grab && grab.id === id) {
      if (grab.dragging && this.drag) {
        // The grabbed star follows the hand exactly; the springs do the rest each frame.
        grab.hx = x
        grab.hy = y
        this.press.moved = true
        this.invalidate()
        return
      }
      if (Math.hypot(x - this.press.x, y - this.press.y) >= TAP_SLOP) {
        if (grab.kind === 'touch') {
          // A swipe before the hold: the map pans, as always.
          this.grab = null
        } else {
          // A mouse moved off the press: the star is dragged, from where it was pressed.
          this.press.moved = true
          this.startDrag(grab, this.press.x, this.press.y)
          grab.hx = x
          grab.hy = y
          return
        }
      } else {
        return
      }
    }
    if (!this.press.moved && Math.hypot(x - this.press.x, y - this.press.y) < TAP_SLOP) return
    // 跳转换过去之前的几帧先等一等，换好了从按下的地方拖起。
    if (this.transition?.kind === 'jump') return
    if (!this.press.moved) {
      this.press.moved = true
      // The map pans at every zoom, a chosen star's too (#132): its card
      // stays open wherever the map is dragged, and the star's lines go with
      // it. Only a flight in progress holds the map.
      if (!this.transition) {
        this.dragging = { x: this.press.x, y: this.press.y, at: this.press.at }
        // 卡 138 A 的转盘自己有一套；别处整座看得全时，拖的是「这一座」，不是画面。
        if (!this.carouselOn()) this.beginPull(false)
        this.panRegion = this.chosenRegion()
      }
    }
    if (!this.dragging) return
    const dx = x - this.dragging.x
    const dy = y - this.dragging.y
    // 卡 138 A：第 1 级横向拖动是转转盘，正中附近手指下的星座跟着手走；竖向不动。
    if (this.carouselOn()) {
      this.carouselTurned = true
      this.swipe ??= { from: this.turnGoal >= 0 ? this.turnGoal : this.nearestRegion() }
      this.turnGoal = -1
      const slotPx = Math.max(1, carouselLook(1, this.slot(), this.phone()).dx)
      this.view = { ...this.view, cx: this.view.cx - (dx / slotPx) * this.carouselStep }
      this.dragging = { x, y, at: now }
      this.positionsStale = true
      this.invalidate()
      return
    }
    if (this.pullOn) {
      this.pull.move(dx, dy, this.sides(this.pullOn.region))
      this.view = this.pulledView()
    } else this.view = this.keepSome(panBy(this.view, dx, dy, this.viewport, this.bounds, this.wrap))
    this.inertia.sample(dx, dy, Math.max(1, now - this.dragging.at), now)
    this.dragging = { x, y, at: now }
    this.positionsStale = true
    this.invalidate()
  }

  pointerUp(id: number, x: number, y: number): void {
    const pinch = this.pinch
    this.setPressed(-1)
    this.pointers.delete(id)
    if (pinch) {
      if (!pinch.ended) {
        pinch.ended = true
        // Let go while still pinching: the zoom carries on and slows (none under reduced motion).
        const now = this.now()
        if (this.policy.inertia && !this.paused && now - pinch.at < PINCH_HOLD_MS && Math.abs(pinch.velocity) > ZOOM.pinchRestSpeed) {
          this.glideZoom(pinch.velocity * ZOOM.pinchDecayMs, pinch.x, pinch.y, ZOOM.pinchDecayMs)
        }
        // 松手就停的双指缩放没有后面的滑行，也算停下。
        if (!this.zoomGlide) this.glideEnded = true
      }
      if (this.pointers.size === 0) this.pinch = null
      this.invalidate()
      return
    }
    const press = this.press
    this.press = null
    const grab = this.grab
    this.grab = null
    if (this.pullOn && !this.dragging) {
      this.pull.letGo()
      this.invalidate()
    }
    if (!press) return
    if (grab?.dragging) {
      // A drag of a star is never a tap: let it go, it springs back.
      this.drag!.held = false
      this.invalidate()
      return
    }
    if (this.dragging) {
      this.dragging = null
      const swipe = this.swipe
      this.swipe = null
      if (swipe) {
        this.endSwipe(swipe)
        this.invalidate()
        return
      }
      if (this.pullOn) {
        this.inertia.release(this.now())
        const [vx, vy] = this.inertia.velocity
        this.inertia.stop()
        this.endPull(vx, vy)
        return
      }
      if (this.policy.inertia && !this.paused) this.inertia.release(this.now())
      else this.inertia.stop()
      this.invalidate()
      return
    }
    if (!press.moved) this.tap(x, y)
  }

  pointerCancel(id: number): void {
    this.setPressed(-1)
    this.pointers.delete(id)
    if (this.pointers.size === 0) this.cancelGestures()
  }

  /**
   * The cursor over `(x, y)` for a mouse (卡 139 补): `pointer` over anything a click opens (a star, a
   * constellation, "Next:", a cluster from far out) -- never a magnifier; `grab` over empty sky that can
   * be panned (or the carousel turned), `grabbing` while the sky or a star is dragged, else ''.
   */
  cursorAt(x: number, y: number): '' | 'pointer' | 'grab' | 'grabbing' {
    // 卡 139 补：拖着（星或天空）是 grabbing。
    if (this.grab?.dragging || (this.dragging && this.pointers.size > 0)) return 'grabbing'
    if (this.pointers.size > 0) return ''
    // 卡 139 补：能点的（星座、星、「下一步：」、星团）一律是手指，星图上不再用放大镜（zoom-in）。
    // 能拖动的星也是手指：按下拖开才是 grabbing。
    if (this.clickableAt(x, y)) return 'pointer'
    // 空的天空：能平移（或转转盘）才是 grab。
    return this.canPan() ? 'grab' : ''
  }

  /** 卡 139 补：`(x, y)` 上有能点的东西：一颗星、「下一步：」、转盘上的星座、远处的星团、星座或天区。 */
  private clickableAt(x: number, y: number): boolean {
    if (this.grabbable(x, y, 'mouse') >= 0 || this.nextNameAt(x, y)) return true
    if (this.carouselOn()) return this.carouselHit(x, y) >= 0
    if (this.hoverRingAt(x, y) >= 0 || this.figureHoverAt(x, y) >= 0) return true
    // Everything on this map is reached by clicking it, and the pointer never
    // said so: over a star or a nebula the cursor stayed the arrow, so the
    // whole sky read as a picture rather than something to open.
    // 空白处一点在星卡打开时是关掉它，那不算「能点的东西」：空白处照样是 grab。
    return this.wouldChoose(x, y) && !this.emptySkyAt(x, y)
  }

  /** 空白处：既不在星上，也不在天区、星座名上（`wouldChoose` 在星卡打开时也把这里算作能点）。 */
  private emptySkyAt(x: number, y: number): boolean {
    if (this.nextNameAt(x, y) || this.pickStar(x, y) || this.beaconAt(x, y) || this.nebulaNameAt(x, y)) return false
    return !(this.nebulaAt(x, y) ?? this.nearestStar(x, y, starPickRadius(this.glyphSize, this.zoom.pickable)))
  }

  /** 卡 139 补：拖动空白处会不会动：转盘上能转到别座，别处平移会改变视图（地图整张放得下时不会）。 */
  private canPan(): boolean {
    if (!this.map || this.viewport.width === 0 || this.transition) return false
    if (this.carouselOn()) return this.nebulaIds.length > 1
    const probe = 24
    const moved = (v: View) => Math.abs(v.cx - this.view.cx) > 1e-6 || Math.abs(v.cy - this.view.cy) > 1e-6
    return [
      [probe, 0],
      [-probe, 0],
      [0, probe],
      [0, -probe],
    ].some(([dx, dy]) => moved(panBy(this.view, dx, dy, this.viewport, this.bounds, this.wrap)))
  }

  /**
   * 卡 139 补：鼠标下的星座（天区下标），没有为 -1：星座天空里，指着它的星、连线或外框（留 28 px）时。
   * 转盘上是转盘的命中；一次只算一座，取外框中心最近的。
   */
  private figureHoverAt(x: number, y: number): number {
    if (!this.figured || !this.scene || this.pointers.size > 0) return -1
    if (this.carouselOn()) return this.carouselHit(x, y)
    const scene = this.scene
    const star = this.hoverable(x, y)
    if (star >= 0) return scene.nebula[star]
    const boxes = new Map<number, { x0: number; y0: number; x1: number; y1: number }>()
    for (let i = 0; i < scene.count; i += 1) {
      const n = scene.nebula[i]
      const b = boxes.get(n)
      if (!b) boxes.set(n, { x0: this.x[i], y0: this.y[i], x1: this.x[i], y1: this.y[i] })
      else boxes.set(n, { x0: Math.min(b.x0, this.x[i]), y0: Math.min(b.y0, this.y[i]), x1: Math.max(b.x1, this.x[i]), y1: Math.max(b.y1, this.y[i]) })
    }
    let best = -1
    let bestGap = Infinity
    for (const [n, b] of boxes) {
      const pad = 28
      if (x < b.x0 - pad || x > b.x1 + pad || y < b.y0 - pad || y > b.y1 + pad) continue
      const d = Math.hypot((b.x0 + b.x1) / 2 - x, (b.y0 + b.y1) / 2 - y)
      if (d < bestGap) {
        best = n
        bestGap = d
      }
    }
    return best
  }

  /** 卡 139 补：悬停提亮往目标走一帧；还在走就要下一帧。 */
  private stepFigureGlow(dt: number): boolean {
    const count = this.nebulaIds.length
    if (this.figureGlowAt.length !== count) {
      this.figureGlowAt = new Float32Array(count)
      this.figureGlow = new Float32Array(count)
    }
    const step = this.options.reducedMotion ? 1 : dt / FIGURE_HOVER.ms
    let moving = false
    for (let n = 0; n < count; n += 1) {
      const goal = n === this.hoverFigure ? 1 : 0
      const at = this.figureGlowAt[n]
      const next = goal > at ? Math.min(goal, at + step) : Math.max(goal, at - step)
      this.figureGlowAt[n] = next
      // ease-in-out
      this.figureGlow[n] = next * next * (3 - 2 * next)
      if (next !== goal) moving = true
    }
    return moving
  }

  /** 卡 139 补：当前悬停提亮的星座（测试用），没有为 -1。 */
  get hoveredFigure(): number {
    return this.hoverFigure
  }

  /**
   * The nebula a tap at `(x, y)` goes into -- its route scene on the whole
   * view (#747), else a flight to it -- or null: the tap opens a star, lets a
   * card go, or does nothing. The same order and reach `choose` uses.
   */
  private nebulaChoiceAt(x: number, y: number): string | null {
    if (!this.map || this.viewport.width === 0) return null
    const reach = starPickRadius(this.glyphSize, this.zoom.pickable)
    const hit = this.pickStar(x, y) ?? this.beaconAt(x, y)
    const target = this.target
    if (this.zoom.wholeView && this.options.onOpenCluster) {
      const cluster = hit?.nebulaId ?? this.nebulaNameAt(x, y) ?? this.nebulaAt(x, y) ?? this.nearestStar(x, y, reach)?.nebulaId ?? null
      if (cluster) return cluster
    }
    if (hit) return null
    const named = this.nebulaNameAt(x, y)
    if (named) return target.layer === 'nebula' && target.nebulaId === named ? null : named
    if (target.layer === 'star') return null
    const nebulaId = this.nebulaAt(x, y) ?? this.nearestStar(x, y, reach)?.nebulaId ?? null
    return !nebulaId || (target.layer === 'nebula' && target.nebulaId === nebulaId) ? null : nebulaId
  }

  /**
   * The cluster a mouse over `(x, y)` lights up whole (#756), by index, or -1:
   * the one a click there goes into, while stars are too small to pick one by
   * one. Once they can be, only the star under the pointer answers it.
   */
  private hoverRingAt(x: number, y: number): number {
    if (this.zoom.pickable || this.pointers.size > 0) return -1
    if (this.carouselOn()) {
      const n = this.carouselHit(x, y)
      return n >= 0 && n === (this.turnGoal >= 0 ? this.turnGoal : this.nearestRegion()) ? n : -1
    }
    const id = this.nebulaChoiceAt(x, y)
    return id ? this.nebulaIndex.get(id) ?? -1 : -1
  }

  /** Whether a tap here would open something. The same reach `choose` uses. */
  private wouldChoose(x: number, y: number): boolean {
    if (!this.map || this.viewport.width === 0) return false
    if (this.nextNameAt(x, y) || this.pickStar(x, y) || this.beaconAt(x, y)) return true
    const target = this.target
    const named = this.nebulaNameAt(x, y)
    if (named) return !(target.layer === 'nebula' && target.nebulaId === named)
    const nebulaId = this.nebulaAt(x, y) ?? this.nearestStar(x, y, starPickRadius(this.glyphSize, this.zoom.pickable))?.nebulaId ?? null
    if (!nebulaId) return target.layer === 'star'
    return !(target.layer === 'nebula' && target.nebulaId === nebulaId)
  }

  /** The star being pressed, or -1: it answers before the page does. */
  get pressedStarIndex(): number {
    return this.pressedStar
  }

  private setPressed(index: number): void {
    if (index === this.pressedStar) return
    this.pressedStar = index
    this.invalidate()
  }

  /** The star the pointer is on, or -1. Named wherever star names can be (#138 B2). */
  get hoveredStarIndex(): number {
    return this.hoveredStar
  }

  /** A star is held by the hand now (#136; a touch's long press then must not open a context menu). */
  get holdingStar(): boolean {
    return Boolean(this.grab?.dragging)
  }

  /**
   * The names at the screen's edge in the last frame drawn (#144): text and
   * box in CSS px of the stage. For the page's overlays to keep clear of
   * (#145); empty before the first frame or with a renderer that has none.
   */
  get edgeLabels(): readonly EdgeLabelBox[] {
    return this.renderer.stats.edgeLabels ?? []
  }

  /** A wheel or trackpad scroll of `deltaY` px (< 0 zooms in), around `(x, y)`: as far as it scrolled, at once. */
  wheelBy(deltaY: number, x: number, y: number): void {
    // 卡 137：星座天空上放大时，光标下没有星座就朝最近的星座放大，画面里不会只剩空天。
    // 卡 138 A：转盘上滚轮一律朝正中那座缩放。
    if (this.carouselOn()) {
      const slot = this.slot()
      this.snapAfterGlide = false
      this.zoomBy(-deltaY * ZOOM.wheelPerPx, slot.cx, slot.cy)
      return
    }
    const [ax, ay, n] = deltaY < 0 && this.figured ? this.regionAnchor(x, y) : [x, y, -1]
    this.snapAfterGlide = deltaY < 0 && this.figured
    // 正在看的那座不算「朝最近的放大」：两三颗星的路线很扁，光标常在它旁边，放大几格不能又弹回第 2 级。
    if ((ax !== x || ay !== y) && !(this.level >= 2 && n === this.nearestRegion())) this.snappedWheel = true
    this.zoomBy(-deltaY * ZOOM.wheelPerPx, ax, ay)
  }

  /** 卡 137：星座区的星在屏幕上（上一帧画的位置）的外框；没有星为 null。 */
  private regionOnScreen(n: number): { x0: number; y0: number; x1: number; y1: number } | null {
    const scene = this.scene
    if (!scene || !this.regionBoxes[n]) return null
    let box: { x0: number; y0: number; x1: number; y1: number } | null = null
    for (let i = 0; i < scene.count; i += 1) {
      if (scene.nebula[i] !== n) continue
      if (!box) box = { x0: this.x[i], y0: this.y[i], x1: this.x[i], y1: this.y[i] }
      else box = { x0: Math.min(box.x0, this.x[i]), y0: Math.min(box.y0, this.y[i]), x1: Math.max(box.x1, this.x[i]), y1: Math.max(box.y1, this.y[i]) }
    }
    return box
  }

  /**
   * 卡 137：滚轮放大的锚点：光标在某个星座上（或离它不到 LEVELS.wheelSnap.nearPx）就是光标；
   * 否则是离光标最近的星座的中心（夹进可用区域）。第三项是那座星座，没有为 -1。
   */
  private regionAnchor(x: number, y: number): [number, number, number] {
    if (!this.map || this.viewport.width === 0) return [x, y, -1]
    let best: { x0: number; y0: number; x1: number; y1: number } | null = null
    let bestN = -1
    let bestGap = Infinity
    for (let n = 0; n < this.regionBoxes.length; n += 1) {
      const box = this.regionOnScreen(n)
      if (!box) continue
      const gap = Math.hypot(Math.max(0, box.x0 - x, x - box.x1), Math.max(0, box.y0 - y, y - box.y1))
      if (gap < bestGap) {
        best = box
        bestN = n
        bestGap = gap
      }
    }
    if (!best || bestGap <= LEVELS.wheelSnap.nearPx) return [x, y, bestN]
    const top = this.viewport.top ?? 0
    const bottom = top + usableHeight(this.viewport)
    const cx = Math.max(0, Math.min(this.viewport.width, (best.x0 + best.x1) / 2))
    const cy = Math.max(top, Math.min(bottom, (best.y0 + best.y1) / 2))
    return [cx, cy, bestN]
  }

  /**
   * 卡 137：滚轮放大停下时画面里一颗星都没有，或是朝最近的星座放大的（光标下原本没有星座）
   * 而那座星座没整个在画面里：吸附到它，飞到它的第 2 级。
   */
  private keepRegionInView(): void {
    const snapped = this.snappedWheel
    this.snappedWheel = false
    if (!this.figured || this.level < 2 || this.target.layer !== 'map') return
    const { width } = this.viewport
    const top = this.viewport.top ?? 0
    const bottom = top + usableHeight(this.viewport)
    const n = this.nearestRegion()
    const box = n >= 0 ? this.regionOnScreen(n) : null
    if (!box) return
    const whole = box.x0 >= 0 && box.x1 <= width && box.y0 >= top && box.y1 <= bottom
    let empty = true
    for (let i = 0; i < this.stars.length && empty; i += 1) if (this.x[i] >= 0 && this.x[i] <= width && this.y[i] >= top && this.y[i] <= bottom) empty = false
    if (!empty && !(snapped && !whole)) return
    this.focusRegion(this.nebulaIds[n] ?? null)
  }

  /**
   * 放大停下时，这座星座里有星被浮层（右上角的胶囊、返回、导航、输入框……）或画布边遮住一截：
   * 挪开一点让出来（`shiftClear`）。用手拖到哪里就是哪里，不挪。
   */
  private keepClear(): void {
    const n = this.focusRegionIndex
    const scene = this.scene
    if (!this.figured || !scene || this.level < 2 || n < 0 || this.target.layer === 'star' || this.transition || this.pointers.size > 0) return
    const { width, height, panels } = this.viewport
    const stars: { x: number; y: number; r: number }[] = []
    for (let i = 0; i < scene.count; i += 1) if (scene.nebula[i] === n) stars.push({ x: this.x[i], y: this.y[i], r: starReach(this.glyphSize, scene.state[i], false) })
    const shift = shiftClear(stars, [...this.keepOut, { x0: 0, y0: height - (panels?.inset ?? 0), x1: width, y1: height }], { width, height })
    if (shift) this.panTo(panBy(this.view, shift.dx, shift.dy, this.viewport, this.bounds, this.wrap), LEVELS.flyMs)
  }

  /** The zoom buttons and keys: ×1.5 in or out around what is worth looking at. */
  step(direction: 'in' | 'out'): void {
    const log = Math.log2(ZOOM.buttonStep) * (direction === 'in' ? 1 : -1)
    const [x, y] = this.zoomAnchor()
    this.zoomBy(log, x, y)
  }

  /**
   * Where a button press zooms towards.
   *
   * The focus point is the middle of the viewport, and on a sky whose stars
   * sit off to one side zooming in walked away from them: two presses and the
   * content was at the edge. Zooming in goes to the stars — the chosen one, or
   * the recommended one, or the middle of what is on screen. Zooming out goes
   * to the focus point, so the view settles back the way it is framed.
   */
  private zoomAnchor(): [number, number] {
    const focus: [number, number] = [this.viewport.width * this.view.fx, this.viewport.height * this.view.fy]
    if (!this.map || this.viewport.width === 0) return focus
    if (this.carouselOn()) return [this.slot().cx, this.slot().cy]
    const target = this.target
    const chosen = target.layer === 'star' ? this.stars.findIndex((star) => star.unitId === target.unitId) : -1
    const beacon = this.scene?.recommendations?.[0]
    for (const index of [chosen, beacon]) {
      if (index !== undefined && index >= 0 && this.onScreen(index)) return [this.x[index], this.y[index]]
    }
    let sumX = 0
    let sumY = 0
    let seen = 0
    for (let i = 0; i < this.stars.length; i += 1) {
      if (!this.onScreen(i)) continue
      sumX += this.x[i]
      sumY += this.y[i]
      seen += 1
    }
    return seen > 0 ? [sumX / seen, sumY / seen] : focus
  }

  private onScreen(index: number): boolean {
    return (
      this.x[index] >= 0 &&
      this.x[index] <= this.viewport.width &&
      this.y[index] >= 0 &&
      this.y[index] <= this.viewport.height
    )
  }

  /**
   * Zoom by `log` (log2 of the factor) around the screen point `(x, y)`: a
   * glide there, or at once under reduced motion. A flight in progress gives
   * way to the hand.
   */
  zoomBy(log: number, x: number, y: number): void {
    if (!this.map || this.viewport.width === 0 || !log) return
    this.landJump()
    if (this.transition?.kind === 'zoom') this.transition = null
    this.pullOn = null
    if (!this.policy.inertia) {
      this.zoomGlide = null
      this.applyZoom(log, x, y)
      this.glideEnded = true
      this.invalidate()
      return
    }
    this.glideZoom(log, x, y, ZOOM.glideMs)
  }

  // ---- queries ----------------------------------------------------------

  /** What is chosen (the route's): the galaxy, a nebula, a star. */
  get layer(): LayerTarget['layer'] {
    return this.target.layer
  }

  get currentView(): View {
    return this.view
  }

  get motion(): MotionPolicy {
    return this.policy
  }

  /** The drawn glyph size now, CSS px. */
  get glyphSize(): number {
    return glyphSizeFor(transformOf(this.view, this.viewport, this.bounds).scale, this.spacing)
  }

  /** How far in the map is now (#134). */
  get zoom(): ZoomState {
    const starPx = this.starPx()
    const { min, max } = this.zoomLimits()
    const figured = this.figured
    const pickable = figured ? this.level >= 2 : starPx >= REVEAL.starsPickableFrom && ramp(this.view.k / min, REVEAL.dotsPastPanorama) >= 0.5
    const wholeView = figured ? this.level === 1 : this.view.k < min * REVEAL.panoramaBand
    return { starPx, band: zoomBand(starPx), atMin: this.view.k <= min * 1.001, atMax: this.view.k >= max * 0.999, pickable, wholeView, level: this.level, percent: this.percentOf(), beyond: this.beyondWhole() }
  }

  /** #873：放大到第 3 级，或倍率超过贴合且整座已不全在取景区里；星卡开着时不算（关卡就回来）。 */
  private beyondWhole(): boolean {
    if (!this.figured || this.level < 2 || this.target.layer === 'star' || this.focusRegionIndex < 0) return false
    if (this.level === 3) return true
    if (this.percentOf() < 1.02) return false
    const box = this.regionOnScreen(this.focusRegionIndex)
    const room = clusterRoom(this.viewport, 'nebula')
    const f = this.phone() ? CLUSTER_FRAME.phone : CLUSTER_FRAME.wide
    return box !== null && (box.x0 < room.left - f.padX / 2 || box.x1 > room.right + f.padX / 2 || box.y0 < room.top - f.padTop || box.y1 > room.bottom + f.padBottom)
  }

  /** The zoom's limits now: the panorama (and the ring's least zoom), and a star glyph of `ZOOM.maxGlyph` px. */
  get zoomRange(): { min: number; max: number } {
    return this.zoomLimits()
  }

  /** Where `unitId`'s star was drawn in the last frame; null before one (also after new data), or for a star not on this map (#51). */
  starOnScreen(unitId: string): StarOnScreen | null {
    const index = this.placed ? (this.starIndex.get(unitId) ?? -1) : -1
    return index < 0 ? null : { x: this.x[index], y: this.y[index], size: this.glyphSize, keepClear: this.renderer.stats.edgeLabels }
  }

  /** Where `topicId`'s nebula (a star cluster, #747) was drawn in the last frame, its disc as the size; null before one or for none. */
  nebulaOnScreen(topicId: string): StarOnScreen | null {
    const index = this.placed ? (this.nebulaIndex.get(topicId) ?? -1) : -1
    if (index < 0) return null
    // Its name as drawn, for a bubble beside it to keep clear of (#769).
    const drawn = (this.renderer.stats.nebulaNames ?? []).find((box) => box.nebula === index && box.alpha > 0.05)
    const name = drawn ? { x0: drawn.x0, y0: drawn.y0, x1: drawn.x1, y1: drawn.y1 } : undefined
    return { x: this.nebulaX[index], y: this.nebulaY[index], size: 2 * this.nebulaR[index], keepClear: this.renderer.stats.edgeLabels, name }
  }

  /** With a star chosen, where it was drawn in the last frame (it may be panned off screen, #132); else null. */
  get focusedStarOnScreen(): StarOnScreen | null {
    return this.target.layer === 'star' ? this.starOnScreen(this.target.unitId) : null
  }

  /** Nothing is on its way any more: no flight, and every reveal where it is to be. What only breathes or runs along the route does not count. */
  get settled(): boolean {
    const there = (value: number) => value === 0 || value === 1
    return (
      this.drewFirstFrame && !this.flying && !this.zoomGlide && !this.pullOn && !this.renderer.stats.settling &&
      !this.ring.moving &&
      [this.chosenAmount, this.starAmount, this.levelAmount, this.detailAmount].every(there) &&
      this.stretch.every((amount, n) => amount === Math.fround(this.stretchGoal(n)))
    )
  }

  /** For a map nobody sees yet: there at once, with nothing to wait for. */
  finishReveals(): void {
    if (this.settled) return
    this.atOnce = true
    this.invalidate()
  }

  /**
   * Draws the map as it is, but for `unitId`'s star, which someone else draws
   * from here (the way into its chapter): the star, the light round it and the
   * light on the route are left out, everything keeps its place. Says how the
   * star and its name were drawn. Null if it was not to be seen. The caller
   * takes its picture at once and asks for the map back with `redraw`.
   */
  drawWithout(unitId: string): StarDrawn | null {
    const index = this.drewFirstFrame ? (this.starIndex.get(unitId) ?? -1) : -1
    if (index < 0 || !this.scene || this.starAlpha[index] < DRAW_THRESHOLD) return null
    const { width, height } = this.viewport
    const [x, y] = [this.x[index], this.y[index]]
    if (x < 0 || y < 0 || x > width || y > height) return null
    const star = this.stars[index]
    const name = this.renderer.stats.starNames?.find((box) => box.star === index && box.alpha > 0.5 && !box.leader)
    const now = performance.now()
    // In a picture the ring is where it was going.
    if (this.ring.moving) this.ring.jump(this.ring.chosen)
    const t = transformOf(this.view, this.viewport, this.bounds)
    const chosen = this.target.layer === 'map' ? -1 : (this.nebulaIndex.get(this.target.nebulaId) ?? -1)
    const frame = this.frameState(t, 0, chosen, null, now)
    // Just seen by the renderer, so its name keeps its place and the others theirs; all but invisible.
    const starAlpha = Float32Array.from(this.starAlpha)
    starAlpha[index] = DRAW_THRESHOLD * 1.01
    const { attention } = frame
    const flow = attention?.flow && { ...attention.flow, lights: new Map() }
    this.renderer.draw({ ...frame, starAlpha, attention: attention && { ...attention, breathe: attention.breathe === index ? -1 : attention.breathe, flow } })
    const recommended = Boolean(this.scene.recommendations?.includes(index))
    return {
      x, y,
      size: this.glyphSize,
      look: STAR_LOOKS[this.scene.state[index]] ?? star.state,
      progress: star.progress,
      recommended,
      reviewDue: this.scene.reviewDue[index] === 1,
      chosen: this.target.layer === 'star' && this.target.unitId === unitId,
      breathes: attention?.breathe === index,
      still: (attention?.still ?? true) || !attention?.live?.includes('breathe'),
      horizon: Boolean(this.renderer.stats.horizon),
      name: name ? { text: star.name, x0: name.x0, y0: name.y0, x1: name.x1, y1: name.y1, cut: Boolean(name.cut), next: Boolean(name.next) } : null,
    }
  }

  /** The map whole again, in the next frame. */
  redraw(): void {
    this.invalidate()
  }

  /** Whether the engine has a frame on order. */
  get animating(): boolean {
    return this.handle !== null
  }

  destroy(): void {
    this.destroyed = true
    this.labelFont.stop()
    if (this.handle !== null) this.scheduler.cancel(this.handle)
    this.handle = null
    this.renderer.destroy()
  }

  // ---- internals --------------------------------------------------------

  /** 卡 136：带星座图的天空。 */
  private get figured(): boolean {
    return Boolean(this.map?.figures?.length)
  }

  /** 卡 137：天区 n 贴合画面的 k（第 2 级的 100%）。 */
  private fitK(n: number): number {
    const known = this.fitCache.get(n)
    if (known !== undefined) return known
    const id = this.nebulaIds[n]
    const k = (id && this.figuredNebulaView(id, Infinity, 0)?.k) || 1
    this.fitCache.set(n, k)
    return k
  }

  /**
   * 选中一颗星时不比现在远（#139 之前就有）。卡 139：星座天空里取景对准整座星座的中心；
   * 现在拉得比取景近时，改为这颗星落在取景区中间。
   */
  private keepStar(to: View, target: Extract<LayerTarget, { layer: 'star' }>): View {
    // #787：引导气泡在时要看得见整条路线。
    // 拉得近才算：飞行途中倍率差一点点（舍入）不算，否则连着换两颗星，整座会被挪到一边。
    if (this.view.k <= to.k * 1.001 || (this.phone() && this.viewport.panels?.guide)) return to
    const star = this.figured ? this.map?.stars.find((s) => s.unitId === target.unitId) : undefined
    return star ? { ...to, cx: nearestCopy(star.x, this.view.cx, this.wrap), cy: this.stretchedY(star.unitId, star.y), k: this.view.k } : { ...to, k: this.view.k }
  }

  /** #873：天区 n 此刻该竖向拉开几倍：手机进了星座，几行的路线占满取景区的高，行距不超过 rowPx。 */
  private stretchGoal(n: number, level = this.level): number {
    const box = this.regionBoxes[n]
    const [gap, span] = [this.rowGap[n], this.rowSpan[n]]
    if (!box || !(gap > 0) || level < 2 || !this.phone()) return 1
    const star = this.target.layer === 'star' && this.nebulaIds[n] === this.target.nebulaId
    const room = clusterRoom(this.viewport, star ? 'star' : 'nebula')
    const scale = baseScale(this.viewport, this.bounds) * (star ? this.chosenK() : this.fitK(n))
    const spare = room.bottom - room.top - (box.y1 - box.y0) * scale
    return Math.max(star && !this.viewport.panels?.guide ? 1 : CLUSTER_FRAME.phone.leastRow, Math.min(1 + spare / (span * scale), CLUSTER_FRAME.phone.rowPx / (gap * scale)))
  }

  /** 这颗星行距拉开后画在哪（地图单位的 y）。 */
  private stretchedY(unitId: string, y: number): number {
    const i = this.starIndex.get(unitId)
    return i === undefined || !this.scene ? y : y + this.rowOff[i] * (this.stretchGoal(this.scene.nebula[i]) - 1)
  }

  /** 卡 139：选中的星座区或星取景时的倍率；没有选中为 Infinity。 */
  private chosenK(): number {
    if (this.target.layer === 'map' || !this.map || this.viewport.width === 0) return Infinity
    if (!this.chosenFit || !sameTarget(this.chosenFit.target, this.target)) this.chosenFit = { target: this.target, k: this.viewFor(this.target).k }
    return this.chosenFit.k
  }

  /** 卡 137：视图中心离哪个天区的星座最近（环上取近的那一份）；没有星座图为 -1。 */
  private nearestRegion(view: View = this.view): number {
    // 拖着一座时，画面说的就是它，经过别座也不换。
    if (this.pullOn && view === this.view) return this.pullOn.region
    let best = -1
    let bestGap = Infinity
    for (let n = 0; n < this.regionBoxes.length; n += 1) {
      const box = this.regionBoxes[n]
      if (!box) continue
      const x = nearestCopy((box.x0 + box.x1) / 2, view.cx, this.wrap)
      const half = (box.x1 - box.x0) / 2
      const dx = Math.max(0, Math.abs(view.cx - x) - half)
      const dy = Math.max(0, view.cy < box.y0 ? box.y0 - view.cy : view.cy - box.y1)
      const gap = Math.hypot(dx, dy) + Math.hypot(view.cx - x, view.cy - (box.y0 + box.y1) / 2) * 1e-3
      if (gap < bestGap) {
        best = n
        bestGap = gap
      }
    }
    return best
  }

  /** 卡 137：视图相对中心最近的星座贴合时的倍率；没有星座图为 0。 */
  private percentOf(view: View = this.view): number {
    if (!this.figured) return 0
    const n = this.nearestRegion(view)
    return n < 0 ? 0 : view.k / this.fitK(n)
  }

  private starPx(view: View = this.view): number {
    return starPxFor(transformOf(view, this.viewport, this.bounds).scale, this.spacing)
  }

  /**
   * How far the zoom may go: out to the panorama (#134 Z3; on the ring never
   * past `ringSafeZoom`, #120), in until a star's glyph is `ZOOM.maxGlyph` px.
   */
  private zoomLimits(fx = this.view.fx): { min: number; max: number } {
    if (!this.map || this.viewport.width === 0) return { min: 1, max: 1 }
    // 卡 138 A：转盘的天空最远就是转盘。
    const far = this.carouselStep > 0 ? this.carouselK() : this.skyGalaxies.length > 0 ? panoramaZoom(this.skyGalaxies, this.bounds, this.viewport, this.figured) : 1
    const ring = this.wrap > 0 ? ringSafeZoom(this.ringReach, this.wrap, this.viewport, this.bounds, fx) : 0
    const min = Math.max(far, ring)
    // Never a single point: a sky too sparse for `maxGlyph` to sit past the
    // panorama would leave both zoom buttons dead and the reader stuck at the
    // farthest view (`ZOOM.leastRange`).
    // 卡 137：星座天空最近放到中心那个星座贴合时的 LEVELS.max 倍。
    const n = this.figured ? this.nearestRegion() : -1
    const glyph = n >= 0 ? LEVELS.max * this.fitK(n) : kForGlyph(ZOOM.maxGlyph, this.viewport, this.bounds, this.spacing)
    return { min, max: Math.max(min * ZOOM.leastRange, glyph) }
  }

  private limit(view: View): View {
    const { min, max } = this.zoomLimits(view.fx)
    return view.k < min ? { ...view, k: min } : view.k > max ? { ...view, k: max } : view
  }

  /** The view that shows what is chosen: the galaxy's panorama, a nebula's stars as full glyphs, a star beside its card. */
  private viewFor(target: LayerTarget): View {
    if (!this.map || this.viewport.width === 0) return overviewView(this.bounds, this.viewport)
    if (target.layer === 'map') {
      // 卡 138 A：学科第 1 级是转盘，停在这科该停的那座。
      if (this.carouselStep > 0 && !target.frame) return this.carouselView(this.carouselRegionFor(this.map.subject.subjectId))
      if (this.skyGalaxies.length === 0) return this.limit(overviewView(this.bounds, this.viewport))
      const galaxy = this.skyGalaxies.find((candidate) => candidate.subjectId === this.map!.subject.subjectId)
      if (target.frame && galaxy) {
        // The first reveal: the star just lit and the next one, between the galaxy and its nebulae.
        const glyphK = (glyph: number) => kForGlyph(glyph, this.viewport, this.bounds, this.spacing)
        const least = galaxyView(galaxy, this.skyGalaxies, this.bounds, this.viewport, this.figured).k
        const framed = framedView(target.frame, this.map.stars, this.viewport, this.bounds, [least, Math.max(least, glyphK(ZOOM.wholeNebulaGlyph[0]))])
        if (framed) return this.limit(this.onRing(framed))
      }
      // A subject with no galaxy on the band (no knowledge points, #329): once
      // the sky is drawn, stay where the student is looking rather than fly
      // to the first galaxy; at rest the route follows the galaxy in view.
      if (!galaxy && this.drewFirstFrame) return this.view
      return this.limit(this.onRing(galaxyView(galaxy ?? this.skyGalaxies[0], this.skyGalaxies, this.bounds, this.viewport, this.figured)))
    }
    const glyphK = (glyph: number) => kForGlyph(glyph, this.viewport, this.bounds, this.spacing)
    if (target.layer === 'nebula' && target.whole) {
      // Back from a lighting (#140): the nebula seen whole, its stars still glyphs.
      const zoom = [glyphK(ZOOM.wholeNebulaGlyph[0]), glyphK(ZOOM.wholeNebulaGlyph[1])] as const
      const whole = wholeNebulaView(target.nebulaId, target.whole.star, this.map.stars, this.viewport, this.bounds, zoom)
      if (whole) return this.limit(this.onRing(whole))
    }
    const view = viewForTarget(target, this.map, this.discs, this.bounds, this.viewport)
    // A cloud's rim reaches far past its core: zoom in until its stars are full
    // glyphs, so the four learning states can be told apart (#117).
    const k = target.layer === 'star' ? glyphK(ZOOM.starGlyph) : Math.max(view.k, glyphK(ZOOM.nebulaGlyph))
    if (target.layer === 'nebula' && this.figured) {
      // 卡 137：进入星座就是第 2 级，整座贴合画面。
      const fitted = this.figuredNebulaView(target.nebulaId, Infinity, glyphK(FIGURED_NEBULA.leastGlyph))
      if (fitted) return this.limit(this.onRing(fitted))
    }
    if (target.layer === 'star' && this.figured) {
      // 卡 137：选中一颗星就是第 3 级。卡 139：比第 2 级近一些，但整座星座仍在星卡旁的取景区里。
      const n = this.nebulaIndex.get(target.nebulaId)
      if (n !== undefined && this.regionBoxes[n]) {
        const whole = this.figuredNebulaView(target.nebulaId, LEVELS.star * this.fitK(n), glyphK(FIGURED_NEBULA.leastGlyph), 'star', target.unitId)
        if (whole) return this.limit(this.onRing(whole))
      }
    }
    return this.limit(this.onRing({ ...view, k }))
  }

  /**
   * 卡 136：星座天区整个放进屏幕；星仍是 least 以上的字形时整幅取景。
   * 放不下（手机上的多星座天区）就按星最多的那个星座连同学习中的星完整取景并居中，
   * 字形随之变小，最小到缩放下限。
   * 卡 139：取景区是 `clusterRoom`：扣掉盖在画布上的面板，小星座有最长边上限（`constellationView`）。
   * chosen 为 star 时扣星卡，放不下时取 keep 那颗星所在的星座。
   */
  private figuredNebulaView(nebulaId: string, k: number, least: number, chosen: 'nebula' | 'star' = 'nebula', keep?: string): View | null {
    const figures = (this.map!.figures ?? []).filter((figure) => figure.nebulaId === nebulaId)
    const room = clusterRoom(this.viewport, chosen)
    // 卡 139：比转盘上的正中星座近，否则进了星座反而更小。
    const floor = this.carouselStep > 0 ? this.carouselK() * CAROUSEL.levelOut : 0
    const own = this.map!.stars.filter((star) => star.nebulaId === nebulaId)
    const frame = (boxes: readonly ConstellationFigure[], stars: readonly { x: number; y: number }[], count: number): View | null => {
      const xs: number[] = stars.map((star) => star.x)
      const ys: number[] = stars.map((star) => star.y)
      for (const figure of boxes) {
        xs.push(figure.box.x0, figure.box.x1)
        ys.push(figure.box.y0, figure.box.y1)
      }
      if (xs.length === 0) return null
      const box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }
      // 手机上行距能压（stretchGoal）：先按压到底的高取景，不为高度把整座缩窄。
      const give = this.phone() && (chosen === 'nebula' || this.viewport.panels?.guide) ? (this.rowSpan[this.nebulaIndex.get(nebulaId) ?? -1] ?? 0) * (1 - CLUSTER_FRAME.phone.leastRow) : 0
      const view = constellationView({ ...box, y0: box.y0 + give / 2, y1: box.y1 - give / 2 }, count, room, this.viewport, this.bounds, floor)
      return { ...view, k: Math.min(k, view.k) }
    }
    const whole = frame(figures, own, own.length)
    if (!whole || whole.k >= least || figures.length < 2) return whole
    const stars = (figure: ConstellationFigure) => figure.points.filter((p) => p.unitId).length
    const holding = keep ? figures.find((figure) => figure.points.some((p) => p.unitId === keep)) : undefined
    const biggest = holding ?? figures.reduce((best, figure) => (stars(figure) > stars(best) ? figure : best))
    const kept = own.filter((star) => star.state === 'in_progress' || star.unitId === keep)
    return frame([biggest], kept, stars(biggest))
  }

  /**
   * A view on the ring: at the copy of its centre nearest the current view
   * (so a flight takes the shorter way round), and zoomed in at least far
   * enough that no galaxy is ever on screen twice (`ringSafeZoom`).
   */
  private onRing(view: View): View {
    if (this.wrap <= 0) return view
    return this.ringSafe({ ...view, cx: nearestCopy(view.cx, this.view.cx, this.wrap) })
  }

  private ringSafe(view: View): View {
    if (this.wrap <= 0) return view
    const least = ringSafeZoom(this.ringReach, this.wrap, this.viewport, this.bounds, view.fx)
    return view.k >= least ? view : { ...view, k: least }
  }

  private pointerSpread(): number {
    const [a, b] = [...this.pointers.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }

  /** 卡 138 A：第 1 级是转盘：有星座图，对准学科（没有选中星座或星），还没拉近到两侧星座退场。 */
  private carouselOn(): boolean {
    return this.carouselStep > 0 && this.level === 1 && this.target.layer === 'map' && this.viewport.width > 0 && this.carouselAmountNow() > 0.5
  }

  /** 卡 138 A：转盘效果有多少：转盘倍率时 1，拉近到 CAROUSEL.fade 的上端为 0。 */
  private carouselAmountNow(view: View = this.view): number {
    return this.carouselStep > 0 && this.viewport.width > 0 ? 1 - ramp(view.k / this.carouselK(), CAROUSEL.fade) : 0
  }

  private phone(): boolean {
    return this.viewport.sheet !== undefined
  }

  private slot() {
    return carouselSlot(this.viewport, this.carouselRoom, this.carouselKeepout, this.carouselTitle)
  }

  /** 正中星座框此刻画在哪（中心的 y），含还没滑完的那一段。 */
  private slotCy(): number {
    const slide = this.slotSlide
    return this.slot().cy + (slide ? slide.dy * (1 - easeStandard(Math.min(1, (this.now() - slide.at) / LEVELS.flyMs))) : 0)
  }

  /** 卡 138 A：转盘的倍率：一格（每座适配进的格子）正好放进正中星座框。 */
  private carouselK(): number {
    if (this.carouselStep <= 0 || this.viewport.width === 0) return 1
    const slot = this.slot()
    const base = baseScale(this.viewport, this.bounds)
    const cellW = this.carouselStep / CAROUSEL_SKY.step
    const cellH = cellW / CAROUSEL_SKY.cellAspect
    const fit = Math.min(slot.w / (cellW * base), slot.h / (cellH * base))
    // 卡 139 L：有贴边气泡让位时，连金圈一起放进框里，不只放格子。
    const keepout = this.carouselKeepout.top > 0 || this.carouselKeepout.bottom > 0
    const ring = slot.h / 2 - LANDING_MARK.pad - LANDING_MARK.width
    return keepout && this.carouselReach > 0 && ring > 0 ? Math.min(fit, ring / (this.carouselReach * base)) : fit
  }

  /** 卡 138 A：转盘停在第 n 座的视图：它的格心落在正中星座框的中心。 */
  private carouselView(n: number): View {
    const slot = this.slot()
    const { width, height } = this.viewport
    return this.ringSafe({ cx: nearestCopy(this.regionCx[n] ?? 0.5, this.view.cx, this.wrap), cy: this.regionCy[n] ?? 0.5, k: this.carouselK(), fx: slot.cx / width, fy: height > 0 ? slot.cy / height : 0.5 })
  }

  /** 卡 138 A：这个学科转盘该停哪座：跳转要的、镜头已在这科里的那座，否则下一步所在的那座。 */
  private carouselRegionFor(subjectId: string): number {
    const inSubject = (n: number) => n >= 0 && this.skyGalaxies[this.nebulaGalaxy[n]]?.subjectId === subjectId
    const wish = this.carouselWish !== null ? (this.nebulaIndex.get(this.carouselWish) ?? -1) : -1
    this.carouselWish = null
    if (wish >= 0 && (inSubject(wish) || this.skyGalaxies.length === 0)) return wish
    const near = this.drewFirstFrame ? this.nearestRegion() : -1
    if (near >= 0 && (inSubject(near) || this.skyGalaxies.length === 0)) return near
    const home = this.map ? carouselHome(this.map, subjectId) : null
    const n = home ? (this.nebulaIndex.get(home) ?? -1) : -1
    if (n >= 0) return n
    const first = this.nebulaIds.findIndex((_, m) => inSubject(m))
    return first >= 0 ? first : Math.max(0, near)
  }

  /** 一幅换另一幅的这一刻：眼前这幅显出几分，地平线的行星往哪一科变、变了几分。 */
  private handoverFrame(): NonNullable<SceneFrame['handover']> {
    const { seen, under, turn, leaving } = this.handover
    return { seen, under, turn, leavingFor: leaving && this.turnGoal >= 0 ? this.nebulaGalaxy[this.turnGoal] : -1 }
  }

  /** 从第 m 座转到第 n 座是往哪边：环上近的那边；隔得远直接换（`turnTo` 的 `jumpSlots`），没有方向。 */
  private wayBetween(m: number, n: number): CarouselWay {
    if (m < 0 || n < 0 || m === n || m >= this.regionCx.length || this.carouselStep <= 0) return 0
    const to = this.regionCx[n]
    const by = to - nearestCopy(this.regionCx[m], to, this.wrap)
    return Math.abs(by) > CAROUSEL.jumpSlots * this.carouselStep ? 0 : by > 0 ? 1 : -1
  }

  /** 地址换到这一科时，转盘会往哪边转过去（`setData`）；没有转盘为 null。 */
  wayTo(subjectId: string): CarouselWay | null {
    if (!this.map || this.carouselStep <= 0) return null
    const wish = this.carouselWish
    const n = this.carouselRegionFor(subjectId)
    this.carouselWish = wish
    return this.wayBetween(this.carouselCentre(), n)
  }

  /** 跳转途中变了、等着的框（`resettleCarousel`）现在用上；返回有没有。 */
  private takeHeldFrame(): boolean {
    if (this.heldFrame.size === 0) return false
    for (const change of this.heldFrame.values()) change()
    this.heldFrame.clear()
    this.fitCache.clear()
    this.chosenFit = null
    return true
  }

  /** 跳转不再等眼前这一幅退完，当场换到要去的那座；显出多少接着原来的。 */
  private landJump(there = false): void {
    if (this.transition?.kind !== 'jump') return
    const held = this.takeHeldFrame()
    this.view = held && this.turnGoal >= 0 ? this.carouselView(this.turnGoal) : this.transition.to
    this.transition = null
    this.turnGoal = -1
    this.handover.land()
    this.positionsStale = true
    // 停在那座上（不是接着飞往别处）：名字和它的星座一起显出来，不再各自淡入。
    if (there) this.atOnce = true
  }

  /** 卡 138 A：转到第 n 座。近处 0.5 秒缓出地转过去；隔得远一幅退完另一幅再来（`handover`）；减少动态效果时直接换。 */
  private turnTo(n: number): void {
    if (!this.map || n < 0 || n >= this.nebulaIds.length || this.viewport.width === 0) return
    this.cancelGestures()
    const to = this.carouselView(n)
    this.turnGoal = n
    if (!this.drewFirstFrame || !this.policy.inertia) {
      this.view = to
      this.transition = null
    } else if (this.transition?.kind === 'jump') {
      // 眼前这一幅还在退，又改去另一座（连着跳，或换到的那科有星等着点亮）：接着退，来的是这一座。
      this.handover.change(this.now())
      this.transition.to = to
    } else if (Math.abs(to.cx - this.view.cx) > CAROUSEL.jumpSlots * this.carouselStep) {
      this.handover.change(this.now())
      this.transition = { kind: 'jump', to }
      if (!this.handover.leaving) this.landJump(true)
    } else if (Math.abs(Math.log(to.k / this.view.k)) > 0.02) {
      this.panTo(to, ZOOM.flightMs)
    } else {
      const from = this.view
      const flight = (t: number): View => ({
        cx: from.cx + (to.cx - from.cx) * t,
        cy: from.cy + (to.cy - from.cy) * t,
        k: from.k + (to.k - from.k) * t,
        fx: from.fx + (to.fx - from.fx) * t,
        fy: from.fy + (to.fy - from.fy) * t,
      })
      this.zoomGlide = null
      this.transition = { kind: 'zoom', startedAt: this.now(), durationMs: CAROUSEL.turnMs, flight, ease: CAROUSEL_EASE }
    }
    this.positionsStale = true
    this.emitCarousel()
    this.invalidate()
  }

  /** 拖动转盘松手：拖过一座间距的 dragShare 就转到拖向的那座（拖得远就是离得最近的那座），否则回原座。 */
  private endSwipe(swipe: { from: number }) {
    const from = swipe.from
    if (from < 0) return
    const offset = (this.view.cx - nearestCopy(this.regionCx[from], this.view.cx, this.wrap)) / this.carouselStep
    if (Math.abs(offset) < CAROUSEL.dragShare) {
      this.turnTo(from)
      return
    }
    const near = this.nearestRegion()
    this.turnOver(near !== from ? near : ringNeighbour(Array.from(this.regionCx), from, offset > 0 ? 1 : -1))
  }

  /** 卡 138 A：转盘正中的那座（页面信息卡、标题写的就是它），没有为 -1。 */
  private carouselCentre(): number {
    return this.carouselStep > 0 ? (this.turnGoal >= 0 ? this.turnGoal : this.nearestRegion()) : -1
  }

  /**
   * 卡 139 补：页面在星图上方写着标题（DOM 的转盘标题，StarMapView 的 carouselUp）的那座，没有为 -1。
   * 和页面同一个条件：对准学科（第 1 级、没有选中星座或星）、有转盘正中的那座。画布不再写它的区名、
   * 星座名与进度条，免得一个名字写两遍；「下一步：」照写。
   */
  private titledRegion(): number {
    if (this.level !== 1 || this.target.layer !== 'map' || !this.figured) return -1
    // 隔得远的跳转，画布上还在退的是原来那座：它的星名跟着它退，不当场拿掉。
    return this.transition?.kind === 'jump' ? this.nearestRegion() : this.carouselCentre()
  }

  /** 卡 138 A：转盘的状态变了就告诉页面。 */
  private emitCarousel() {
    const listener = this.options.onCarousel
    if (!listener) return
    const n = this.carouselCentre()
    const xs = Array.from(this.regionCx)
    const state: CarouselState | null =
      n >= 0
        ? {
            regionId: this.nebulaIds[n],
            prevId: xs.length > 1 ? this.nebulaIds[ringNeighbour(xs, n, -1)] : null,
            nextId: xs.length > 1 ? this.nebulaIds[ringNeighbour(xs, n, 1)] : null,
            way: this.wayBetween(this.carouselSentAt, n),
          }
        : null
    const key = state ? `${state.regionId}|${state.prevId}|${state.nextId}` : ''
    if (key === this.carouselSent) return
    this.carouselSent = key
    this.carouselSentAt = n
    listener(state)
  }

  /**
   * 卡 138 A：按这一帧的镜头把每个天区挪到转盘上的位置：离正中 s 座的天区缩放、下沉、变淡、虚化（carouselLook），
   * 拉近时随 carouselAmount 退回原位。星的屏幕位置一并挪好，点按、读屏链接都按挪后的位置；
   * 要单独画的天区（缩放过、变淡或虚化）的星 starAlpha 置 0，由渲染器按 frame.carousel 画。
   */
  private applyCarousel(t: { scale: number; ox: number; oy: number }, shiftOf: (n: number) => number): void {
    const car = this.carousel
    const w = this.carouselAmount
    car.shown.fill(0)
    if (w <= 0.001 || this.carouselStep <= 0) return
    const scene = this.scene!
    const slot = { ...this.slot(), cy: this.slotCy() }
    const phone = this.phone()
    const count = scene.nebulae.length
    const px = new Float32Array(count)
    const py = new Float32Array(count)
    const cxs = new Float32Array(count)
    const cys = new Float32Array(count)
    for (let n = 0; n < count; n += 1) {
      const s = (this.regionCx[n] + shiftOf(n) - this.view.cx) / this.carouselStep
      const look = carouselLook(s, slot, phone)
      const cx = t.ox + (this.regionCx[n] + shiftOf(n)) * t.scale
      const cy = t.oy + this.regionCy[n] * t.scale
      const k = 1 + (look.scale - 1) * w
      const alpha = 1 + (look.alpha - 1) * w
      px[n] = cx + (slot.cx + look.dx - cx) * w
      py[n] = cy + (slot.cy + look.dy - cy) * w
      cxs[n] = cx
      cys[n] = cy
      car.scale[n] = k
      car.alpha[n] = alpha
      car.blur[n] = look.blur * w
      car.ox[n] = px[n] + (t.ox - cx) * k
      car.oy[n] = py[n] + (t.oy - cy) * k
      car.shown[n] = alpha > 0.005 && (k < 0.999 || alpha < 0.999 || car.blur[n] > 0.02) ? 1 : 0
      this.nebulaX[n] = px[n] + (this.nebulaX[n] - cx) * k
      this.nebulaY[n] = py[n] + (this.nebulaY[n] - cy) * k
      this.nebulaR[n] *= k
    }
    for (let i = 0; i < scene.count; i += 1) {
      const n = scene.nebula[i]
      const k = car.scale[n]
      this.x[i] = px[n] + (this.x[i] - cxs[n]) * k
      this.y[i] = py[n] + (this.y[i] - cys[n]) * k
      if (car.shown[n] === 1 || car.alpha[n] <= 0.005) this.starAlpha[i] = 0
    }
  }

  /** 卡 138 A：转盘上点中的天区：按挪后的星位外框（加点余量）找，正中那座优先；没有为 -1。 */
  private carouselHit(x: number, y: number): number {
    const scene = this.scene
    if (!scene) return -1
    const centre = this.turnGoal >= 0 ? this.turnGoal : this.nearestRegion()
    const boxes = new Map<number, { x0: number; y0: number; x1: number; y1: number }>()
    for (let i = 0; i < scene.count; i += 1) {
      const n = scene.nebula[i]
      if (this.carousel.alpha[n] < 0.05) continue
      const b = boxes.get(n)
      if (!b) boxes.set(n, { x0: this.x[i], y0: this.y[i], x1: this.x[i], y1: this.y[i] })
      else boxes.set(n, { x0: Math.min(b.x0, this.x[i]), y0: Math.min(b.y0, this.y[i]), x1: Math.max(b.x1, this.x[i]), y1: Math.max(b.y1, this.y[i]) })
    }
    let best = -1
    let bestGap = Infinity
    for (const [n, b] of boxes) {
      const pad = 28 * this.carousel.scale[n]
      const gap = Math.hypot(Math.max(0, b.x0 - pad - x, x - b.x1 - pad), Math.max(0, b.y0 - pad - y, y - b.y1 - pad))
      if (gap > 0) continue
      const d = Math.hypot((b.x0 + b.x1) / 2 - x, (b.y0 + b.y1) / 2 - y) - (n === centre ? 1e6 : 0)
      if (d < bestGap) {
        best = n
        bestGap = d
      }
    }
    return best
  }

  /** 学习顺序里它前后的那座，与底部导航同一个顺序（`ConstellationNav`）；没有为 -1。 */
  private neighbour(n: number, dir: -1 | 1): number {
    const id = this.nebulaIds[n]
    if (!this.map || !id) return -1
    const row = subjectRegionProgress(this.map, subjectOfNebula(this.map, id)).filter((p) => p.total > 0)
    const at = row.findIndex((p) => p.region.regionId === id)
    return at < 0 ? -1 : (this.nebulaIndex.get(row[at + dir]?.region.regionId ?? '') ?? -1)
  }

  /** 拖着第 n 座时，哪边还有下一座可去；星卡开着不换星座。 */
  private sides(n: number): PullSides {
    const free = this.target.layer !== 'star'
    return { before: free && this.neighbour(n, -1) >= 0, after: free && this.neighbour(n, 1) >= 0 }
  }

  /** 页面此刻讲的星座：选中的，没有选中就是对准的。 */
  private chosenRegion(): number {
    return this.target.layer === 'map' ? this.focusRegionIndex : (this.nebulaIndex.get(this.target.nebulaId) ?? -1)
  }

  /** 第 n 座整个看得全的取景（星卡开着时是星卡旁的）。 */
  private seatOf(n: number): View {
    const view = this.viewFor(this.target.layer === 'map' ? { layer: 'nebula', nebulaId: this.nebulaIds[n] } : this.target)
    return { ...view, cx: nearestCopy(view.cx, this.view.cx, this.wrap) }
  }

  /** 画面正停在选中那座的取景处。 */
  private atSeat(): boolean {
    const seat = this.map ? this.viewFor(this.target) : null
    return !!seat && Math.abs(seat.k / this.view.k - 1) < 0.001 && Math.abs(seat.cy - this.view.cy) < 1e-4 && Math.abs(nearestCopy(seat.cx, this.view.cx, this.wrap) - this.view.cx) < 1e-5
  }

  /** 整座看得全时，开始拖它；放大过了、在飞、不在星座里都不算，照旧自由平移。 */
  private beginPull(wheel: boolean): void {
    if (this.pullOn) {
      this.pullOn.wheel = wheel
      this.pull.grab(this.sides(this.pullOn.region))
      return
    }
    const region = this.chosenRegion()
    if (!this.figured || this.level < 2 || region < 0 || this.transition) return
    const seat = this.seatOf(region)
    if (this.view.k > seat.k * LEVELS.whole) return
    this.zoomGlide = null
    this.pull.reset()
    this.pullOn = { seat, region, wheel }
    this.aimPull()
    this.pull.grab(this.sides(region))
  }

  /** 画面离取景处差多少：横竖按屏幕 px，倍率按 log2。 */
  private aimPull(goesOn = false): void {
    const { seat } = this.pullOn!
    const { scale } = transformOf(this.view, this.viewport, this.bounds)
    const { width, height } = this.viewport
    this.pull.aim(
      (seat.cx - this.view.cx) * scale + (this.view.fx - seat.fx) * width,
      (seat.cy - this.view.cy) * scale + (this.view.fy - seat.fy) * height,
      Math.log2(this.view.k / seat.k),
      goesOn,
    )
  }

  private pulledView(): View {
    const { seat } = this.pullOn!
    const k = seat.k * 2 ** this.pull.zoom
    const { scale } = transformOf({ ...seat, k }, this.viewport, this.bounds)
    return { ...seat, k, cx: seat.cx - this.pull.x / scale, cy: seat.cy - this.pull.y / scale }
  }

  /** 选了旁边一座、页面区域变了、星卡关了：从此刻的画面、带着此刻的速度去新的取景处。 */
  private reseat(goesOn = false): void {
    if (!this.pullOn) return
    const region = this.chosenRegion()
    if (region < 0) {
      this.pullOn = null
      return
    }
    this.pullOn = { ...this.pullOn, region, seat: this.seatOf(region) }
    this.aimPull(goesOn)
    this.positionsStale = true
    this.invalidate()
  }

  /** 松手：转到旁边一座，走底部导航同一条路（地址、标题、播报都由页面换）；或回到原处。 */
  private endPull(vx = 0, vy = 0): void {
    const { region, seat } = this.pullOn!
    this.pullOn!.wheel = false
    const dir = this.pull.release(vx, vy, this.viewport.width, this.sides(region))
    this.positionsStale = true
    this.invalidate()
    if (!this.policy.inertia) {
      this.pullOn = null
      this.view = seat
    }
    if (dir === 0) return
    const to = this.neighbour(region, dir)
    this.request({ layer: 'nebula', nebulaId: this.nebulaIds[to] }, this.policy.inertia ? 'carry' : 'fly')
  }

  /** 触控板横滑：整座看得全时跟着走，过门槛转一座（一次手势一座），停下没过就回去；放大后是平移。 */
  private swipeRegion(deltaX: number, fresh: boolean): void {
    const swipe = this.wheelSwipe
    if (swipe.fired || this.pointers.size > 0 || this.transition) return
    this.inertia.stop()
    this.beginPull(true)
    if (!this.pullOn) {
      if (fresh) this.panRegion = this.chosenRegion()
      this.view = this.keepSome(panBy(this.view, -deltaX, 0, this.viewport, this.bounds, this.wrap))
      this.positionsStale = true
      this.invalidate()
      return
    }
    const { region } = this.pullOn
    const sides = this.sides(region)
    this.pull.move(-deltaX, 0, sides)
    this.view = this.pulledView()
    this.positionsStale = true
    this.invalidate()
    const dir = swipe.dx > 0 ? 1 : -1
    if (Math.abs(swipe.dx) < LEVELS.wheelSwipe.px || !(dir > 0 ? sides.after : sides.before)) return
    swipe.fired = true
    this.pullOn.wheel = false
    this.pull.letGo()
    if (!this.policy.inertia) this.pullOn = null
    this.request({ layer: 'nebula', nebulaId: this.nebulaIds[this.neighbour(region, dir)] }, this.policy.inertia ? 'carry' : 'fly')
  }

  /** 拖着的那座走一帧；还没到位就是 true。 */
  private stepPull(now: number, dt: number): boolean {
    const pull = this.pullOn
    if (!pull) return false
    // 触控板没有「松手」：安静下来就算。
    if (pull.wheel && now - this.wheelSwipe.at > LEVELS.wheelSwipe.quietMs) this.endSwipePull()
    if (!this.pullOn) return false
    if (this.pull.held) return pull.wheel
    const more = this.pull.step(dt)
    this.view = this.pulledView()
    this.positionsStale = true
    if (!more) this.pullOn = null
    return more
  }

  private endSwipePull(): void {
    const { seat } = this.pullOn!
    this.pullOn!.wheel = false
    this.pull.letGo()
    if (this.policy.inertia) return
    this.view = seat
    this.pullOn = null
    this.positionsStale = true
  }

  /**
   * 放大后随手拖（ADR 0008：用手拖到哪里就是哪里），只是那座星座至少留一点在画面里：
   * 它的星和连线都要出画面了，就停在边上。
   */
  private keepSome(view: View): View {
    const n = this.panRegion
    const scene = this.scene
    if (!this.figured || !scene || this.level < 2 || n < 0) return view
    const t = transformOf(view, this.viewport, this.bounds)
    const turn = this.wrap > 0 ? nearestCopy(this.regionCx[n], view.cx, this.wrap) - this.regionCx[n] : 0
    const x = Float32Array.from(scene.mapX, (at) => t.ox + (at + turn) * t.scale)
    const y = Float32Array.from(scene.mapY, (at, i) => t.oy + (at + (scene.nebula[i] === n ? this.rowOff[i] * (this.stretch[n] - 1) : 0)) * t.scale)
    const { width } = this.viewport
    const top = this.viewport.top ?? 0
    const keep = LEVELS.keepPx
    const area = { x0: keep, y0: top + keep, x1: width - keep, y1: top + usableHeight(this.viewport) - keep }
    let best: { dx: number; dy: number } | null = null
    const look = (px: number, py: number) => {
      const dx = Math.max(area.x0 - px, 0) + Math.min(area.x1 - px, 0)
      const dy = Math.max(area.y0 - py, 0) + Math.min(area.y1 - py, 0)
      if (!best || Math.hypot(dx, dy) < Math.hypot(best.dx, best.dy)) best = { dx, dy }
    }
    for (let i = 0; i < scene.count; i += 1) if (scene.nebula[i] === n) look(x[i], y[i])
    for (const figure of scene.figures ?? []) {
      if (figure.nebula !== n) continue
      const points = Array.from(figure.star, (_, k) => (figure.star[k] >= 0 ? [x[figure.star[k]], y[figure.star[k]]] : [t.ox + (figure.mapX[k] + turn) * t.scale, t.oy + figure.mapY[k] * t.scale]))
      const [px, py] = [points.map(([at]) => at), points.map(([, at]) => at)]
      for (let s = 0; s * 2 + 1 < figure.segments.length; s += 1) {
        if (figure.segKind?.[s] === 2) continue
        const line = routeLeg(figure, px, py, figure.segments[s * 2], figure.segments[s * 2 + 1], 0, 0, 1) ?? []
        for (let i = 1; i < line.length; i += 1) {
          const [a, b] = [line[i - 1], line[i]]
          const parts = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 24))
          for (let q = 0; q <= parts; q += 1) look(a.x + ((b.x - a.x) * q) / parts, a.y + ((b.y - a.y) * q) / parts)
        }
      }
    }
    const off = best as { dx: number; dy: number } | null
    return !off || (off.dx === 0 && off.dy === 0) ? view : panBy(view, off.dx, off.dy, this.viewport, this.bounds, this.wrap)
  }

  /** 缩放停下时：整座看得全却有星在画面外，回到取景处；放大着而那座已不在画面里，挪回来一点。 */
  private keepWhole(): void {
    const n = this.chosenRegion()
    if (!this.figured || this.level < 2 || n < 0 || this.transition || this.pointers.size > 0 || this.pullOn) return
    const { width } = this.viewport
    const top = this.viewport.top ?? 0
    const box = this.regionOnScreen(n)
    if (!box || (box.x0 >= 0 && box.x1 <= width && box.y0 >= top && box.y1 <= top + usableHeight(this.viewport))) return
    this.beginPull(false)
    if (this.pullOn) {
      this.endSwipePull()
      return
    }
    this.panRegion = n
    const to = this.keepSome(this.view)
    if (to !== this.view) this.panTo(to, LEVELS.flyMs)
  }

  private cancelGestures() {
    this.pull.letGo()
    this.swipe = null
    this.letGo()
    this.press = null
    this.dragging = null
    this.pinch = null
    this.zoomGlide = null
    this.inertia.stop()
  }

  /**
   * The star a press at `(x, y)` would grab (#136), or -1: only where single
   * stars can be picked (glyph at least `DRAG.grabFromGlyph` px, past the
   * panorama's dots), never during a flight, within the glyph's reach
   * (further for a finger).
   */
  /**
   * The star the pointer is on, by the same rule a click uses (#125): a star
   * that lights up under the pointer and then is not the one a click opens
   * is worse than no answer at all.
   */
  private hoverable(x: number, y: number): number {
    const grabbed = this.grabbable(x, y, 'mouse')
    if (grabbed >= 0) return grabbed
    const star = this.pickStar(x, y)
    return star ? this.stars.indexOf(star) : -1
  }

  private grabbable(x: number, y: number, kind: PointerKind): number {
    if (!this.map || this.viewport.width === 0 || this.transition?.kind === 'zoom') return -1
    if (!this.zoom.pickable || this.starPx() < DRAG.grabFromGlyph) return -1
    const glyph = this.glyphSize
    const reach = kind === 'touch' ? Math.max(DRAG.touchGrabMinPx, glyph * DRAG.touchGrabReach) : Math.max(DRAG.grabMinPx, glyph * DRAG.grabReach)
    let best = -1
    let bestDistance = reach
    for (let i = 0; i < this.stars.length; i += 1) {
      const distance = Math.hypot(this.x[i] - x, this.y[i] - y)
      if (distance < bestDistance) {
        best = i
        bestDistance = distance
      }
    }
    return best
  }

  /** The press `grab` becomes a drag of its star, held at the screen point `(x, y)`. */
  private startDrag(grab: NonNullable<StarMapEngine['grab']>, x: number, y: number): StarDrag {
    const scene = this.scene!
    const star = grab.star
    this.inertia.stop()
    let drag = this.drag
    if (!drag || drag.star !== star) {
      // Another star still springing back is put back at once: one drag at a time.
      if (drag) this.applyDrag(0, true)
      const t = transformOf(this.view, this.viewport, this.bounds)
      const distance = (i: number) =>
        Math.hypot(shortestDx(scene.mapX[star], scene.mapX[i]) * t.scale, (scene.mapY[i] - scene.mapY[star]) * t.scale)
      drag = createStarDrag(star, linkedStars(scene.starLinks, star), distance)
      this.drag = drag
    }
    drag.held = true
    grab.dragging = true
    grab.hx = x
    grab.hy = y
    grab.ax = x - this.x[star]
    grab.ay = y - this.y[star]
    this.invalidate()
    return drag
  }

  /** The held star is let go: it and its linked stars spring back (at once under reduced motion). */
  private letGo() {
    this.grab = null
    if (this.drag?.held) {
      this.drag.held = false
      this.invalidate()
    }
  }

  /** Glide by `log` more (log2 of k) around `(x, y)`, with time constant `tauMs`; never past the zoom's limits. */
  private glideZoom(log: number, x: number, y: number, tauMs: number) {
    const { min, max } = this.zoomLimits()
    const now = Math.log2(this.view.k)
    const goal = Math.max(Math.log2(min), Math.min(Math.log2(max), now + (this.zoomGlide?.log ?? 0) + log))
    const remaining = goal - now
    this.zoomGlide = Math.abs(remaining) < 1e-4 ? null : { log: remaining, x, y, tauMs }
    this.invalidate()
  }

  /** Zoom by `log` (log2 of k) around `(x, y)` now, within the limits. Whether the view changed. */
  private applyZoom(log: number, x: number, y: number): boolean {
    const { min, max } = this.zoomLimits()
    const k = Math.max(min, Math.min(max, this.view.k * 2 ** log))
    if (Math.abs(k - this.view.k) < 1e-9 * this.view.k) return false
    const out = k < this.view.k
    this.view = this.ringSafe(zoomAround(this.view, k, x, y, this.viewport, this.bounds, this.wrap))
    this.positionsStale = true
    this.afterUserZoom(out)
    return true
  }

  /**
   * Zoomed out by hand past a choice, let it go (#134 Z2): the chosen star's
   * card closes once its glyph is under `REVEAL.cardClosesBelow` px, a
   * chosen nebula is let go back within `REVEAL.panoramaBand` of the
   * panorama. Asked once; the camera stays where the hand put it.
   */
  private afterUserZoom(out: boolean) {
    if (!out || !this.map) return
    const target = this.target
    if (this.figured) {
      // 卡 137：星座天空按级别放手：选中的星退出第 3 级、对准的星座退回第 1 级。
      const level = this.levelNow()
      if (target.layer === 'star' && level < 3) this.release({ layer: 'nebula', nebulaId: target.nebulaId })
      else if (target.layer === 'nebula' && level < 2) this.release({ layer: 'map' })
      return
    }
    if (target.layer === 'star' && this.starPx() < REVEAL.cardClosesBelow) {
      this.release({ layer: 'nebula', nebulaId: target.nebulaId })
    } else if (target.layer === 'nebula' && this.view.k < this.zoomLimits().min * REVEAL.panoramaBand) {
      this.release({ layer: 'map' })
    }
  }

  private release(next: LayerTarget) {
    const key = next.layer === 'map' ? 'map' : `${next.layer}:${next.nebulaId}`
    if (this.released === key) return
    this.released = key
    this.request(next, 'stay')
  }

  private request(target: LayerTarget, motion: ChoiceMotion) {
    this.requested = { target, motion }
    this.options.onRequestTarget?.(target)
  }

  /** The star on screen nearest `(x, y)` within `radius` px. */
  private nearestStar(x: number, y: number, radius: number): Star | null {
    let best = -1
    let bestDistance = radius
    for (let i = 0; i < this.stars.length; i += 1) {
      const distance = Math.hypot(this.x[i] - x, this.y[i] - y)
      if (distance < bestDistance) {
        best = i
        bestDistance = distance
      }
    }
    return best >= 0 ? this.stars[best] : null
  }

  /**
   * The star a tap at `(x, y)` picks, or null.
   *
   * Once stars are big enough to pick (#134) the nearest within reach, as
   * before. Below that -- the panorama -- a tap used to pick a star only if
   * it was the recommended one, so a student aiming at any other star flew to
   * its nebula instead and read that as "nothing happened" (#125). It is now
   * picked wherever the tap is clearly on it: inside the box the parallel DOM
   * draws over its glyph (`starPickRadius`) and inside no other star's, so a
   * crowded sky of dots still flies to the nebula.
   */
  private pickStar(x: number, y: number): Star | null {
    if (!this.map || this.viewport.width === 0) return null
    const reach = starPickRadius(this.glyphSize, this.zoom.pickable)
    if (this.zoom.pickable) return this.nearestStar(x, y, reach)
    let only: Star | null = null
    for (let i = 0; i < this.stars.length; i += 1) {
      if (Math.hypot(this.x[i] - x, this.y[i] - y) > reach) continue
      if (only) return null
      only = this.stars[i]
    }
    return only
  }

  /**
   * The nebula whose name is drawn under `(x, y)`, or null (#125).
   *
   * On screen the name is what a student reads as the nebula, and it was
   * nothing at all to the pointer: its only element is the parallel DOM's
   * link, 1 px wide and clipped away until it has keyboard focus. Where the
   * renderer put each name this frame comes back in `stats.nebulaNames`; the
   * box is grown to a finger's height by `hitsNebulaName`.
   */
  private nebulaNameAt(x: number, y: number): string | null {
    for (const box of this.renderer.stats.nebulaNames ?? []) {
      if (box.alpha <= 0.05) continue
      if (hitsNebulaName(box, x, y)) return this.nebulaIds[box.nebula] ?? null
    }
    return null
  }

  /** 卡 139 补：「下一步：名字」画在 `(x, y)` 下的那颗星，或 null：点它打开那颗星的星卡，第 1 级也一样。 */
  private nextNameAt(x: number, y: number): Star | null {
    for (const box of this.renderer.stats.starNames ?? []) {
      if (box.next && box.alpha > 0.05 && x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1) return this.stars[box.star] ?? null
    }
    return null
  }

  /** The star whose name is drawn under `(x, y)`, or -1 (#755: hovering a name lifts its star). */
  private starNameAt(x: number, y: number): number {
    for (const box of this.renderer.stats.starNames ?? []) {
      if (box.alpha <= 0.05) continue
      if (x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1) return box.star
    }
    return -1
  }

  /**
   * The nebula the pointer is over, for naming it (#125). Not what a tap
   * chooses: naming is cosmetic, so it reaches further than `choose` does.
   *
   * Its own name first, then a star near the pointer, then -- on one sky,
   * where `nebulaAt` only knows a nebula by a star within 28 px of the
   * pointer -- the cloud the pointer is actually inside. A name is printed
   * out at the cloud's rim, well past every star in it, so a pointer
   * travelling from a star towards the name it just read left the 28 px
   * behind at once: the name faded before the pointer arrived, and there was
   * nothing left to click. The name is always drawn within the disc
   * (`aroundDisc` keeps it inside 0.95 of the radius), so the disc is what
   * has to hold it.
   */
  private hoveredNebulaAt(x: number, y: number): string | null {
    const named = this.nebulaNameAt(x, y) ?? this.nebulaAt(x, y)
    if (named || !this.sky) return named
    let best = -1
    let bestGap = 0
    for (let n = 0; n < this.nebulaIds.length; n += 1) {
      const gap = Math.hypot(this.nebulaX[n] - x, this.nebulaY[n] - y) - this.nebulaR[n]
      if (gap < bestGap) {
        best = n
        bestGap = gap
      }
    }
    return best >= 0 ? this.nebulaIds[best] : null
  }

  /** The recommended star under `(x, y)`: a full glyph at every zoom, so it can be picked from far out too. */
  private beaconAt(x: number, y: number): Star | null {
    const reach = Math.max(14, Math.min(this.glyphSize, 32) * 0.6)
    for (const i of this.scene?.recommendations ?? []) {
      if (Math.hypot(this.x[i] - x, this.y[i] - y) <= reach) return this.stars[i]
    }
    return null
  }

  /** The nebula under `(x, y)`; with `nearest`, the closest one if none is under it. */
  private nebulaAt(x: number, y: number, nearest = false): string | null {
    if (this.sky) return this.nearestStar(x, y, nearest ? Infinity : 28)?.nebulaId ?? null
    let best = -1
    let bestGap = nearest ? Number.POSITIVE_INFINITY : 0
    for (let n = 0; n < this.nebulaIds.length; n += 1) {
      const gap = Math.hypot(this.nebulaX[n] - x, this.nebulaY[n] - y) - this.nebulaR[n] * 1.1
      if (gap < bestGap) {
        best = n
        bestGap = gap
      }
    }
    return best >= 0 ? this.nebulaIds[best] : null
  }

  /** A tap; a second one close by, soon after a first that chose nothing, zooms in ×2 around it. */
  private tap(x: number, y: number) {
    if (!this.map) return
    // 卡 139 补：点「下一步：名字」打开那颗星的星卡（在转盘上也是，不只是进星座）。
    const next = this.nextNameAt(x, y)
    if (next) {
      this.lastTap = null
      const target = this.target
      if (target.layer === 'star' && target.unitId === next.unitId) this.recentre()
      else this.request({ layer: 'star', nebulaId: next.nebulaId, unitId: next.unitId }, 'fly')
      return
    }
    // 卡 138 A：转盘上点正中那座进第 2 级，点两侧的转过去；没有双击。
    if (this.carouselOn()) {
      this.lastTap = null
      const n = this.carouselHit(x, y)
      if (n < 0) return
      const centre = this.turnGoal >= 0 ? this.turnGoal : this.nearestRegion()
      this.carouselTurned = true
      if (n !== centre) this.turnOver(n)
      else if (!this.options.onOpenCluster?.(this.nebulaIds[n])) this.request({ layer: 'nebula', nebulaId: this.nebulaIds[n] }, 'fly')
      return
    }
    const now = this.now()
    const last = this.lastTap
    if (last && now - last.at < ZOOM.doubleTapMs && Math.hypot(x - last.x, y - last.y) < ZOOM.doubleTapPx) {
      this.lastTap = null
      // 卡 137：双击一颗星，飞到第 3 级并打开它的星卡。
      const star = this.figured ? (this.nearestStar(x, y, Math.max(ZOOM.doubleTapPx, starPickRadius(this.glyphSize, true))) ?? this.beaconAt(x, y)) : null
      if (star) {
        this.l3Pending = star.unitId
        const target = this.target
        if (target.layer === 'star' && target.unitId === star.unitId) {
          this.l3Pending = null
          const n = this.nebulaIndex.get(star.nebulaId) ?? -1
          const to = this.viewFor(target)
          this.cancelGestures()
          this.panTo(this.limit({ ...to, k: Math.max(this.view.k, n >= 0 ? LEVELS.doubleTap * this.fitK(n) : to.k) }), LEVELS.flyMs)
          this.invalidate()
        } else {
          const next: LayerTarget = { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }
          // 第一下已经要了这颗星的路由：等它到达时飞到第 3 级，不再要一次。
          if (!(this.requested && sameTarget(this.requested.target, next))) this.request(next, 'fly')
        }
        return
      }
      // After a first tap that chose something, the flight it started is the zoom in.
      if (!last.acted) this.zoomBy(Math.log2(ZOOM.doubleTapStep), x, y)
      return
    }
    this.lastTap = { x, y, at: now, acted: this.choose(x, y) }
  }

  /**
   * What a tap chooses (#134 Z2): a star once stars are big enough to pick
   * (the recommended star at any zoom); with a star's card open, a tap on no
   * star closes it; else the nebula under the tap. Whether it asked for a route.
   */
  private choose(x: number, y: number): boolean {
    const reach = starPickRadius(this.glyphSize, this.zoom.pickable)
    const hit = this.pickStar(x, y) ?? this.beaconAt(x, y)
    const target = this.target
    // On the whole view a cluster opens its route scene, by its name, a star in it or its cloud (#747).
    if (this.zoom.wholeView && this.options.onOpenCluster) {
      const cluster = hit?.nebulaId ?? this.nebulaNameAt(x, y) ?? this.nebulaAt(x, y) ?? this.nearestStar(x, y, reach)?.nebulaId ?? null
      if (cluster && this.options.onOpenCluster(cluster)) return true
    }
    if (hit) {
      // A tap on the star already open brings it back to its place beside the card.
      if (target.layer === 'star' && hit.unitId === target.unitId) this.recentre()
      else this.request({ layer: 'star', nebulaId: hit.nebulaId, unitId: hit.unitId }, 'fly')
      return true
    }
    // A tap on a nebula's name goes to that nebula, card open or not: the name
    // is a target of its own (#125), never "a tap on nothing" that closes a card.
    const named = this.nebulaNameAt(x, y)
    if (named) {
      if (target.layer === 'nebula' && target.nebulaId === named) return false
      this.request({ layer: 'nebula', nebulaId: named }, 'fly')
      return true
    }
    if (target.layer === 'star') {
      this.request({ layer: 'nebula', nebulaId: target.nebulaId }, 'stay')
      return true
    }
    const nebulaId = this.nebulaAt(x, y) ?? this.nearestStar(x, y, reach)?.nebulaId ?? null
    if (!nebulaId || (target.layer === 'nebula' && target.nebulaId === nebulaId)) return false
    this.request({ layer: 'nebula', nebulaId }, 'fly')
    return true
  }

  hoverAt(x: number | null, y = 0) {
    const id = x === null ? null : this.hoveredNebulaAt(x, y)
    const next = id ? this.nebulaIndex.get(id) ?? -1 : -1
    // The star under the pointer, not only one close enough to drag: on the
    // panorama nothing is draggable, so hovering a star did nothing at all
    // and the sky gave no answer to being pointed at.
    // Over a star's name, that star (#755): the name and its star are lifted together.
    const under = x === null ? -1 : this.hoverable(x, y)
    const star = under >= 0 || x === null ? under : this.starNameAt(x, y)
    this.hoverPoint = x === null ? null : { x, y }
    const ring = x === null ? -1 : this.hoverRingAt(x, y)
    const figure = x === null ? -1 : this.figureHoverAt(x, y)
    if (next === this.hoveredNebula && star === this.hoveredStar && ring === this.hoverRing && figure === this.hoverFigure) return
    this.hoveredNebula = next
    this.hoveredStar = star
    this.hoverRing = ring
    this.hoverFigure = figure
    this.invalidate()
  }

  private invalidate() {
    if (this.destroyed || this.handle !== null) return
    this.handle = this.scheduler.request((now) => this.frame(now))
  }

  private frame(now: number) {
    this.handle = null
    if (this.destroyed || !this.scene || !this.map || this.viewport.width === 0) return
    // After a pause in the frames (nothing moved), the first step is one frame long, not the whole pause.
    const dt = this.lastFrameAt === null ? 1000 / 60 : Math.max(0, Math.min(64, now - this.lastFrameAt))
    this.lastFrameAt = now
    let keepGoing = false
    let moving = this.dragging !== null || (this.pinch !== null && !this.pinch.ended)
    // A finger held on a star long enough grabs it (#136); until then, watch the clock.
    const grab = this.grab
    if (grab && grab.kind === 'touch' && !grab.dragging && this.press && !this.press.moved) {
      if (now - grab.at >= DRAG.longPressMs) this.startDrag(grab, this.press.x, this.press.y)
      else keepGoing = true
    }

    // A flight, else the glides after a pan and a zoom.
    let crossfade = 0
    if (this.handover.running) {
      this.handover.step(dt, now)
      // 退完了；或者途中被别的动作接了过去，没有要等的了。
      if (this.transition?.kind !== 'jump') {
        this.handover.land()
        this.takeHeldFrame()
      }
      else if (!this.handover.leaving) this.landJump(true)
      keepGoing = true
    }
    if (this.transition && this.transition.kind !== 'jump') {
      const t = Math.min(1, (now - this.transition.startedAt) / this.transition.durationMs)
      if (this.transition.kind === 'zoom') {
        // A long flight pulls back, but never so far that the ring shows a galaxy twice.
        this.view = this.ringSafe(this.transition.flight((this.transition.ease ?? easeStandard)(t)))
        // The flight's last frame is a frame at rest: the parallel DOM (and a
        // focused nebula's name pill) must get these final positions now,
        // since nothing else may ask for another frame.
        moving = t < 1
      } else {
        crossfade = 1 - t
      }
      if (t >= 1) {
        this.transition = null
        this.positionsStale = true
        this.turnGoal = -1
      } else {
        keepGoing = true
      }
    } else {
      if (this.inertia.moving && this.policy.inertia && !this.paused) {
        const step = this.inertia.advance(dt)
        if (step) {
          this.view = this.keepSome(panBy(this.view, step[0], step[1], this.viewport, this.bounds, this.wrap))
          moving = true
          keepGoing = true
        }
        this.positionsStale = true
      }
      if (this.stepPull(now, dt)) {
        moving = true
        keepGoing = true
      }
      const glide = this.zoomGlide
      if (glide) {
        // The rest of the zoom approaches exponentially: the wheel's notches
        // and the buttons' steps arrive as one smooth zoom, never as a jump.
        // No faster than `ZOOM.maxRate`: a hard flick still crosses each reveal over several frames.
        const most = (ZOOM.maxRate * dt) / 1000
        let step = Math.max(-most, Math.min(most, glide.log * (1 - Math.exp(-dt / glide.tauMs))))
        if (Math.abs(glide.log - step) < 0.002) step = glide.log
        glide.log -= step
        const changed = this.applyZoom(step, glide.x, glide.y)
        // The glide's last frame is a frame at rest, like a flight's.
        if (!changed || Math.abs(glide.log) < 1e-6) {
          this.zoomGlide = null
          this.glideEnded = true
        } else {
          keepGoing = true
          moving = true
        }
      }
    }

    if (this.slotSlide) {
      if (now - this.slotSlide.at >= LEVELS.flyMs) this.slotSlide = null
      this.positionsStale = true
      const sliding = this.slotSlide !== null
      moving ||= sliding
      keepGoing ||= sliding
    }

    // 卡 137：三级缩放的级别、对准的星座区，以及星名的淡入。
    if (this.figured) {
      this.updateLevel()
      const labelEase = 1 - Math.exp(-(this.atOnce ? Infinity : dt) / LEVELS.labelMs)
      const toward = (value: number, to: number) => (Math.abs(to - value) < 0.002 ? to : value + (to - value) * labelEase)
      this.levelAmount = toward(this.levelAmount, this.level >= 2 ? 1 : 0)
      this.detailAmount = toward(this.detailAmount, this.level >= 3 ? 1 : 0)
      if ((this.levelAmount > 0 && this.levelAmount < 1) || (this.detailAmount > 0 && this.detailAmount < 1)) keepGoing = true
    }

    // #873：手机上路线竖向拉开，进出星座、星卡开合时缓过去。
    if (this.figured) {
      const settle = this.drewFirstFrame && this.policy.inertia ? 1 - Math.exp(-(this.atOnce ? Infinity : dt) / EMPHASIS_MS) : 1
      for (let n = 0; n < this.stretch.length; n += 1) {
        const goal = Math.fround(this.stretchGoal(n)) // 与 Float32Array 里的值同精度，才停得下来
        if (this.stretch[n] === goal) continue
        const next = this.stretch[n] + (goal - this.stretch[n]) * settle
        this.stretch[n] = Math.abs(goal - next) < 0.002 ? goal : next
        this.positionsStale = true
        moving = true
        keepGoing = true
      }
      const n = this.focusRegionIndex
      const box = n >= 0 && this.stretch[n] > 1 ? this.regionBoxes[n] : null
      const half = box ? (box.y1 - box.y0 + this.rowSpan[n] * (this.stretch[n] - 1)) / 2 : 0
      this.bounds.reachY = box ? [Math.min(this.bounds.minY, this.regionCy[n] - half), Math.max(this.bounds.maxY, this.regionCy[n] + half)] : undefined
    }

    // Where everything is on screen, and what is in focus.
    const t = transformOf(this.view, this.viewport, this.bounds)
    const scene = this.scene
    const { width, height } = this.viewport
    const focusX = width * this.view.fx
    const focusY = height * this.view.fy
    const band = focusBand(width, height)
    const target = this.target
    const chosen =
      target.layer === 'map'
        ? this.focusNebula >= 0
          ? this.focusNebula
          : this.shownFocusStar() >= 0
            ? scene.nebula[this.shownFocusStar()]
            : -1
        : (this.nebulaIndex.get(target.nebulaId) ?? -1)
    // On the ring, each galaxy at its copy nearest the centre of the view.
    const shift = this.galaxyShift
    if (this.wrap > 0) {
      galaxyTurns(this.skyGalaxies, this.view.cx, this.wrap, shift)
      for (let g = 0; g < shift.length; g += 1) shift[g] *= this.wrap
    }
    const shiftOf = (n: number) => (this.wrap > 0 && this.nebulaGalaxy[n] >= 0 ? shift[this.nebulaGalaxy[n]] : 0)
    for (let n = 0; n < scene.nebulae.length; n += 1) {
      const nebula = scene.nebulae[n]
      this.nebulaX[n] = t.ox + (nebula.x + shiftOf(n)) * t.scale
      this.nebulaY[n] = t.oy + nebula.y * t.scale
      this.nebulaR[n] = nebula.r * t.scale
      this.sharpness[n] =
        !this.foveate || scene.count <= FOVEATE_ABOVE ? 1 : sharpnessOf(this.nebulaX[n], this.nebulaY[n], this.nebulaR[n], focusX, focusY, band, n === chosen)
    }
    for (let i = 0; i < scene.count; i += 1) {
      this.x[i] = t.ox + (scene.mapX[i] + shiftOf(scene.nebula[i])) * t.scale
      this.y[i] = t.oy + (scene.mapY[i] + this.rowOff[i] * (this.stretch[scene.nebula[i]] - 1)) * t.scale
      // 矮屏上只留对准的那座（canvas2d 的 besides）。
      this.starAlpha[i] = this.sharpness[scene.nebula[i]] * (this.viewport.panels?.aside && this.focusRegionIndex >= 0 && scene.nebula[i] !== this.focusRegionIndex ? 1 - this.levelAmount : 1)
    }
    // 卡 138 A：第 1 级转盘，按离正中的距离挪动每个天区。
    // 手机上整座星座的取景只比转盘近一点点，单看倍率转盘还没退场，左右两座会缩小了露在屏幕边上（#876）：
    // 进到第 2 级就让它随级别退完，画布上只剩这一座。宽屏进星座时倍率已经拉开，照旧。
    // 宽屏选中了星座或星也一样：星卡旁的取景比转盘近不了多少，拖动时整座会按转盘的样子缩小、变暗。
    const zoneAmount = this.phone() || target.layer !== 'map' ? this.levelAmount : 0
    this.carouselAmount = this.carouselAmountNow() * (1 - zoneAmount)
    // 退场途中星还在挪：停下来再把星位告诉页面。
    if (this.carouselAmount > 0 && zoneAmount > 0 && zoneAmount < 1) moving = true
    this.applyCarousel(t, shiftOf)
    // 卡 137：滚轮放大停下时，按这一帧的星位看画面里还有没有星。
    if (this.glideEnded) {
      this.glideEnded = false
      if (this.snapAfterGlide) {
        this.snapAfterGlide = false
        this.keepRegionInView()
      }
      this.keepClear()
      this.keepWhole()
      if (this.transition || this.pullOn) keepGoing = true
    }
    // The one exception: the recommended star is the student's way in, so it
    // is drawn, and breathes, even inside a blurred nebula -- one sprite.
    // 卡 138 A：转盘单独画或藏起的天区里的星除外。
    const own = (i: number) => this.carouselAmount <= 0.001 || (this.carousel.shown[scene.nebula[i]] !== 1 && this.carousel.alpha[scene.nebula[i]] > 0.005)
    for (const i of scene.recommendations ?? []) if (own(i)) this.starAlpha[i] = 1
    // So are the stars of a path found (#489): its lines lead to them.
    for (const unitId of this.pathStars()) {
      const i = this.starIndex.get(unitId)
      if (i !== undefined && own(i)) this.starAlpha[i] = 1
    }
    if (this.applyDrag(dt)) {
      moving = true
      keepGoing = true
    }

    // Choosing and letting go ease in and out.
    const ease = this.policy.inertia ? 1 - Math.exp(-(this.atOnce ? Infinity : dt) / EMPHASIS_MS) : 1
    const approach = (value: number, to: number) => (Math.abs(to - value) < 0.002 ? to : value + (to - value) * ease)
    this.chosenAmount = approach(this.chosenAmount, chosen >= 0 ? 1 : 0)
    this.starAmount = approach(this.starAmount, target.layer === 'star' ? 1 : 0)
    this.pathAmount = approach(this.pathAmount, this.path ? 1 : 0)
    if (this.pathAmount === 0 && !this.path) this.pathShown = null
    let easing =
      (this.chosenAmount > 0 && this.chosenAmount < 1) || (this.starAmount > 0 && this.starAmount < 1) || (this.pathAmount > 0 && this.pathAmount < 1)
    for (let n = 0; n < this.nebulaLift.length; n += 1) {
      this.nebulaLift[n] = approach(this.nebulaLift[n], n === chosen ? 1 : 0)
      if (this.nebulaLift[n] > 0 && this.nebulaLift[n] < 1) easing = true
    }
    if (easing) keepGoing = true
    if (this.figured && this.stepRing(dt)) keepGoing = true

    // Only the recommended star breathes (#72 point 6), and only when seen sharp.
    let breath: SceneFrame['breath'] = null
    // On one sky, the recommended star of the galaxy the header names.
    const rec = this.recommendedBy.get(this.centred) ?? scene.recommended
    if (
      !this.figured &&
      rec >= 0 &&
      this.policy.breathing &&
      !this.paused &&
      target.layer !== 'star' &&
      this.starAlpha[rec] >= DRAW_THRESHOLD &&
      this.x[rec] > 0 &&
      this.y[rec] > 0 &&
      this.x[rec] < width &&
      this.y[rec] < height
    ) {
      breath = { index: rec, ...breathAt(now) }
      keepGoing = true
    }

    // 卡 137：一屏常驻动效最多 ATTN_MAX_LIVE 类，超出的画成静态。
    this.live = this.figured ? this.liveNow() : null
    // The cluster a newcomer's first landing points at (#769): its ring pulses with the breath, held still under reduced motion.
    this.markAlpha = 1
    if (this.markedCluster && this.nebulaIndex.has(this.markedCluster) && this.policy.breathing && !this.paused && (!this.live || this.live.includes('mark'))) {
      const swell = (breathAt(now).alpha - BREATHE.alphaFrom) / (BREATHE.alphaTo - BREATHE.alphaFrom)
      this.markAlpha = LANDING_MARK.pulseFrom + (1 - LANDING_MARK.pulseFrom) * swell
      keepGoing = true
    }

    if (this.figured && this.stepLights(now)) keepGoing = true
    if (this.figured && this.attentionLive(now)) keepGoing = true
    if (this.stepFigureGlow(dt)) keepGoing = true

    this.renderer.draw(this.frameState(t, crossfade, chosen, breath, now))
    this.atOnce = false
    // A name still fading in or out wants the next frame too.
    if (this.renderer.stats.settling) keepGoing = true
    // 卡 139 补：屏内有去向线的虚线在流动（只在会动、页面看得见时画成流动的）。
    if ((this.renderer.stats.links?.flows ?? 0) > 0 && this.policy.breathing && !this.paused) keepGoing = true

    this.placed = true
    if (!this.drewFirstFrame) {
      this.drewFirstFrame = true
      this.options.onFirstFrame?.()
    }
    this.emitVisible(moving)
    const atRest = !moving && !this.flying && !this.zoomGlide && !(this.inertia.moving && this.policy.inertia && !this.paused)
    // 卡 138 A：转盘停下时正好停在一座上（拉远回来、拖到一半时归位）；状态变了告诉页面。
    if (atRest && this.pointers.size === 0 && this.carouselOn() && this.carouselAmount > 0.999) {
      const n = this.nearestRegion()
      const to = n >= 0 ? this.carouselView(n) : null
      const off = (a: number, b: number, tolerance: number) => Math.abs(a - b) > tolerance
      if (to && (off(to.cx, this.view.cx, this.carouselStep * 0.002) || off(to.cy, this.view.cy, this.carouselStep * 0.002) || off(to.fx, this.view.fx, 0.002) || off(to.fy, this.view.fy, 0.002) || off(to.k / this.view.k, 1, 0.002))) {
        this.turnTo(n)
        keepGoing = true
      }
    }
    if (this.carouselStep > 0) this.emitCarousel()
    // At rest with nothing chosen: the header names whichever galaxy is at the centre.
    if (atRest && target.layer === 'map' && this.skyGalaxies.length > 0) {
      const centre = galaxyAt(this.skyGalaxies, this.view.cx, this.wrap)
      if (centre && centre.subjectId !== this.centred) {
        this.centred = centre.subjectId
        this.options.onCentreGalaxy?.(centre.subjectId)
      }
    }
    // At rest, bring the view back to the first turn of the ring: nothing on
    // screen moves (every galaxy turns with it), the numbers just stay small.
    if (atRest && this.wrap > 0 && (this.view.cx < 0 || this.view.cx >= this.wrap)) {
      this.view = { ...this.view, cx: this.view.cx - Math.floor(this.view.cx / this.wrap) * this.wrap }
    }
    if (keepGoing) this.invalidate()
    else this.lastFrameAt = null
  }

  /**
   * 卡 137：这一刻的级别。最远（全景）一律是第 1 级：只有一个星座区的学科，全景也是它铺满的样子。
   * 卡 138 A：转盘上倍率不到转盘的 CAROUSEL.levelOut 倍也是第 1 级（手机上转盘的正中星座已接近贴合）。
   */
  private levelNow(): ZoomLevel {
    // 卡 139：取景为了整座星座都在可用区域里，倍率可能不到门槛：选中的星仍是第 3 级、选中的星座区仍是第 2 级，
    // 直到从取景处再拉远 LEVELS.hysteresis。
    // 卡 137 补 / 卡 143：先看这一条。星座区（大星座）的取景常常正是最远的倍率（转盘的倍率），以前先按「最远一律第 1 级」判掉，
    // 刚落在星座区上时画布还当第 1 级，星名不出来，呼吸的星也不呼吸。
    const chosen = this.target.layer === 'star' ? 3 : this.target.layer === 'nebula' ? 2 : 1
    const held = chosen > 1 && this.figured && this.view.k >= this.chosenK() * (1 - LEVELS.hysteresis)
    if (this.view.k <= this.zoomLimits().min * 1.001) return held ? chosen : 1
    let level = zoomLevelFor(this.percentOf(), this.level)
    if (level > 1 && this.carouselStep > 0 && this.view.k < this.carouselK() * CAROUSEL.levelOut * (this.level >= 2 ? 1 - LEVELS.hysteresis : 1)) level = 1
    if (level < chosen && held) return chosen
    return level
  }

  /** The ring round the chosen star goes on its way for `dt`; whether it wants another frame. */
  private stepRing(dt: number): boolean {
    const chosen = this.target.layer === 'star' ? this.target.unitId : null
    if (!this.policy.inertia || this.atOnce || !this.drewFirstFrame) {
      this.ring.jump(chosen)
      return false
    }
    this.ring.to(chosen, this.alongRoute)
    if (chosen === null && this.starAmount < 0.5) this.ring.forget()
    return this.ring.step(dt)
  }

  /** The drawn lines between the stars of one constellation, as they are on screen now. */
  private readonly alongRoute: RouteGeometry<string> = {
    way: (from, to) => {
      const [a, b] = [this.onFigure.get(from), this.onFigure.get(to)]
      if (!a || !b || a.figure !== b.figure) return null
      const points = routeWay(a.figure, a.point, b.point)
      return points && points.map((point) => this.stars[a.figure.star[point]].unitId)
    },
    leg: (from, to) => {
      const [a, b] = [this.onFigure.get(from), this.onFigure.get(to)]
      if (!a || !b || a.figure !== b.figure) return null
      const { figure } = a
      const at = { ...transformOf(this.view, this.viewport, this.bounds), x: this.x, y: this.y, galaxyShift: this.wrap > 0 ? this.galaxyShift : undefined }
      const points = Array.from(figure.star, (_, k) => figurePoint(figure, k, at))
      // The same line whichever way it is gone along.
      const line = routeLeg(figure, points.map(([x]) => x), points.map(([, y]) => y), Math.min(a.point, b.point), Math.max(a.point, b.point), 0, 0, lineScale(this.starBox()))
      return line && (a.point <= b.point ? line : [...line].reverse())
    },
  }

  /** How large a star is drawn in a constellation, CSS px. */
  private starBox(): number {
    return Math.max(STAR_BOX.min, this.glyphSize)
  }

  /** The choice as the renderer draws it, by star index. `focused`: with no star chosen, the one picked out by the keyboard or Murmi, or -1. */
  private choiceFrame(focused: number): SceneFrame['choice'] {
    const indexOf = (unitId: string) => this.starIndex.get(unitId) ?? -1
    const shares = new Map([...this.ring.shares].map(([unitId, share]) => [indexOf(unitId), share]))
    const marks = this.ring.marks(this.alongRoute).flatMap((mark) => {
      const goal = indexOf(mark.goal)
      if (goal < 0) return []
      const looks = new Map([...mark.looks].flatMap(([unitId, share]) => (indexOf(unitId) >= 0 ? [[indexOf(unitId), share] as const] : [])))
      return [{ ...mark, goal, looks, homes: new Set([...mark.homes].map(indexOf).filter((i) => i >= 0)) }]
    })
    if (focused >= 0) {
      shares.set(focused, 1)
      marks.push({ at: null, goal: focused, seen: 1, looks: new Map(), homes: new Set() })
    }
    return { marks, shares, follow: this.ring.follow }
  }

  /** 卡 137：按倍率与回差更新级别与对准的星座区，变了就告诉页面。 */
  private updateLevel() {
    // 最远（全景）一律是第 1 级：只有一个星座区的学科，全景也是它铺满的样子。
    const level = this.levelNow()
    if (level !== this.level) {
      this.level = level
      this.options.onZoomLevelChange?.(level)
    }
    const region = level >= 2 ? this.nearestRegion() : -1
    if (region !== this.focusRegionIndex) {
      this.focusRegionIndex = region
      this.options.onRegionFocus?.(region >= 0 ? (this.nebulaIds[region] ?? null) : null)
    }
  }

  /**
   * 卡 137：提醒动效要不要下一帧：一次性的点亮与描金没播完，或屏内有常驻的
   * （学习中的呼吸环、推荐的虚线环、第 1 级的起点信标）。减少动态效果、页面隐藏时常驻的不动。
   */
  private attentionLive(now: number): boolean {
    const scene = this.scene
    if (!scene) return false
    this.ignitions = this.ignitions.filter((ignition) => now - ignition.at < igniteMs('star'))
    this.draws = this.draws.filter((draw) => now - draw.at < this.drawMs(draw))
    this.unlocks = this.unlocks.filter((unlock) => now - unlock.at < unlockMs(unlock.from >= 0))
    if (this.ignitions.length > 0 || this.draws.length > 0 || this.unlocks.length > 0) return true
    if (!this.policy.breathing || this.paused) return false
    return (this.live ?? []).some((kind) => kind !== 'mark')
  }

  /** 卡 137：屏内有哪几类常驻动效（学习中的星、推荐星与第 1 级起点、圈住的星座），按限额留下在动的。 */
  private liveNow(): LiveKind[] {
    const scene = this.scene
    if (!scene) return []
    const { width, height } = this.viewport
    const seen = (i: number) => i >= 0 && this.x[i] > 0 && this.y[i] > 0 && this.x[i] < width && this.y[i] < height
    const breathe = seen(this.breathingStar())
    let guide = (scene.recommendations ?? []).some(seen)
    if (!guide && this.level === 1 && scene.regionStart && scene.regionState) {
      for (let n = 0; n < scene.regionStart.length && !guide; n += 1) if (scene.regionState[n] === REGION_UNTOUCHED && seen(scene.regionStart[n])) guide = true
    }
    const mark = Boolean(this.markedCluster && this.nebulaIndex.has(this.markedCluster))
    const flow = this.flowWanted() && !this.lights.get(this.nebulaIds[this.focusRegionIndex])?.finished
    return liveKinds({ breathe, flow, guide, mark })
  }

  /** #872：光这会儿该不该沿路线走：对准了一座，没有开星卡，画面没有在飞、在缩放，也不在演点亮。 */
  private flowWanted(): boolean {
    return (
      this.focusRegionIndex >= 0 &&
      this.level >= 2 &&
      this.target.layer !== 'star' &&
      this.policy.breathing &&
      !this.paused &&
      this.transition?.kind !== 'zoom' &&
      !this.zoomGlide &&
      !(this.pinch && !this.pinch.ended) &&
      // 点亮（连同收集完成的描金、解锁）先演完。
      this.ignitions.length + this.draws.length + this.unlocks.length === 0
    )
  }

  /** #872：对准的那座的光往前走一步，别的各自收到最近一站、淡出。要不要下一帧。 */
  private stepLights(now: number): boolean {
    if (!this.policy.breathing) return false
    const focus = this.level >= 2 ? this.nebulaIds[this.focusRegionIndex] : undefined
    if (focus !== undefined && !this.lights.has(focus)) this.lights.set(focus, createLightFlow('guide'))
    let going = false
    for (const [id, light] of this.lights) {
      const here = id === focus
      const wanted = here && this.flowWanted() && (light.finished || (this.live ?? []).includes('flow'))
      if (light.step(now, wanted, !here)) going = true
    }
    return going
  }

  /**
   * 卡 139 补：名字写成「下一步：…」的那颗：第 2 级是呼吸的那颗（对准的星座里该去的），第 1 级是转盘正中那座
   * 里该去的；选中一颗星（第 3 级）后不写，随第 3 级淡出。全点亮了就没有。
   */
  private nextName(): { star: number; alpha: number } | undefined {
    const next = this.scene?.regionNext
    if (!next || !this.figured || this.target.layer === 'star') return undefined
    if (this.level >= 2) {
      const star = this.breathingStar()
      return star >= 0 ? { star, alpha: this.levelAmount * (1 - this.detailAmount) } : undefined
    }
    // 第 1 级：页面标题写着的那座（转盘正中），转盘拉近了一点、还在第 1 级时也写。
    const n = this.titledRegion()
    const star = n >= 0 ? (next[n] ?? -1) : -1
    return star >= 0 ? { star, alpha: 1 - this.levelAmount } : undefined
  }

  /** 卡 137 补：慢慢呼吸的那一颗：对准的星座（第 2、3 级）里眼下该去的星；第 1 级与没有时为 -1。 */
  private breathingStar(): number {
    const next = this.scene?.regionNext
    if (!next || this.level < 2 || this.focusRegionIndex < 0) return -1
    return next[this.focusRegionIndex] ?? -1
  }

  /** 呼吸的光晕亮几成：点亮时从刚点亮的星身上退下（让给点亮的暖光），等线描到了再在下一颗身上亮起；没换人的不动。 */
  private breatheShare(now: number): number {
    const star = this.stars[this.breathingStar()]?.unitId
    let share = 1
    for (const { unitId, at, from, breathed } of this.ignitions) {
      const look = igniteAt('star', now - at, from)
      if (star === unitId) share = Math.min(share, 1 - look.lit)
      else if (star !== breathed) share = Math.min(share, look.line)
    }
    return share
  }

  /** 收集完成的描金要播多久：按星座的段数逐段。 */
  private drawMs(draw: { nebula: number }): number {
    const segments = (this.scene?.figures ?? []).filter((figure) => figure.nebula === draw.nebula).reduce((sum, figure) => sum + figure.segments.length / 2, 0)
    return segments * ATTN.collect.step + ATTN.flare.duration
  }

  /**
   * Step the drag's springs by `dt` and move the grabbed star and its linked
   * stars on screen by their displacements (#136); they are drawn one by one
   * even in a blurred nebula. Whether the drag goes on (false: none, or it
   * has just come to rest, every star back in its place). `end` drops it at once.
   */
  private applyDrag(dt: number, end = false): boolean {
    const drag = this.drag
    if (!drag) return false
    // Held: the star where the hand holds it, whatever the camera did since.
    const grab = this.grab
    if (drag.held && grab?.dragging && grab.star === drag.star) {
      drag.gx = grab.hx - grab.ax - this.x[drag.star]
      drag.gy = grab.hy - grab.ay - this.y[drag.star]
    }
    const alive = !end && stepStarDrag(drag, dt, !this.policy.inertia)
    if (!alive) {
      this.drag = null
      this.dragX.fill(0)
      this.dragY.fill(0)
      this.dragRelated.fill(0)
      this.positionsStale = true
      return false
    }
    const set = (i: number, dx: number, dy: number) => {
      this.dragX[i] = dx
      this.dragY[i] = dy
      this.dragRelated[i] = 1
      this.x[i] += dx
      this.y[i] += dy
      this.starAlpha[i] = 1
    }
    set(drag.star, drag.gx, drag.gy)
    for (let k = 0; k < drag.followers.length; k += 1) set(drag.followers[k], drag.fx[k], drag.fy[k])
    return true
  }

  /** The stars of the path drawn now (#489): the target and the missing ones. */
  private pathStars(): readonly string[] {
    const path = this.path ?? this.pathShown
    return path ? [path.target, ...path.missing] : []
  }

  /** The path drawn this frame, by star index (#489); absent once it has eased out, or with no star of it on this map. */
  private pathFrame(): SceneFrame['path'] {
    const path = this.path ?? this.pathShown
    if (!path || this.pathAmount <= 0) return undefined
    const target = this.starIndex.get(path.target)
    if (target === undefined) return undefined
    const missing = path.missing.flatMap((unitId) => this.starIndex.get(unitId) ?? [])
    const edges = path.edges.flatMap(({ from, to, main }) => {
      const a = this.starIndex.get(from)
      const b = this.starIndex.get(to)
      return a === undefined || b === undefined || a === b ? [] : [{ from: a, to: b, main }]
    })
    return { target, missing, edges, amount: this.pathAmount }
  }

  /** 拖着、归位、转到旁边一座时：要停的那座停下时的画面。 */
  private travelFrame(): SceneFrame['travel'] {
    const flight = this.transition
    const passing = this.passing >= 0 && flight?.kind === 'zoom'
    const nebula = this.pullOn ? this.pullOn.region : passing ? this.passing : -1
    const scene = this.scene
    if (nebula < 0 || !scene || !this.figured) return undefined
    const seat = this.pullOn ? this.pullOn.seat : this.ringSafe((flight as { flight: (t: number) => View }).flight(1))
    const t = transformOf(seat, this.viewport, this.bounds)
    const turn = this.wrap > 0 ? nearestCopy(this.regionCx[nebula], seat.cx, this.wrap) - this.regionCx[nebula] : 0
    const rows = this.stretchGoal(nebula, 2) - 1
    if (this.seatX.length !== scene.count) {
      this.seatX = new Float32Array(scene.count)
      this.seatY = new Float32Array(scene.count)
    }
    this.seatX.set(this.x)
    this.seatY.set(this.y)
    for (let i = 0; i < scene.count; i += 1) {
      if (scene.nebula[i] !== nebula) continue
      this.seatX[i] = t.ox + (scene.mapX[i] + turn) * t.scale
      this.seatY[i] = t.oy + (scene.mapY[i] + this.rowOff[i] * rows) * t.scale
    }
    return { nebula, x: this.seatX, y: this.seatY, ox: t.ox + turn * t.scale, oy: t.oy, scale: t.scale, glyphSize: glyphSizeFor(t.scale, this.spacing) }
  }

  /** What the renderer draws this frame: every reveal a continuous function of the zoom (#134). */
  private frameState(
    t: { scale: number; ox: number; oy: number },
    crossfade: number,
    chosen: number,
    breath: SceneFrame['breath'],
    now: number,
  ): SceneFrame {
    const target = this.target
    const starPx = starPxFor(t.scale, this.spacing)
    const glyphSize = glyphSizeFor(t.scale, this.spacing)
    if (target.layer === 'star') this.lastChosenStar = this.stars.findIndex((star) => star.unitId === target.unitId)
    const chosenStar = this.starAmount > 0 ? this.lastChosenStar : -1
    // With a star chosen, the map gives way to it as the zoom closes in (eased in as it is chosen, out as its card closes).
    const focus = chosenStar >= 0 ? starFocusAmount(starPx) * this.starAmount : 0
    const focusStar = chosenStar >= 0 ? chosenStar : this.shownFocusStar()
    // One sky names a nebula by its size on screen, past the panorama; a flat
    // map of one subject (no galaxies, tests and the bench's old maps) names every nebula.
    const giveWay = this.sky ? 1 - ramp(starPx, REVEAL.nebulaNameOut) : 1
    const pastPanorama = this.view.k / this.zoomLimits().min
    /**
     * The nebula under the pointer, or with keyboard focus, keeps its name on
     * the panorama whatever `giveWay` says (#125).
     *
     * `giveWay` hands the nebula names to the star names by `starPx`, and a
     * nebula is named by its disc's radius only once the zoom is past the
     * panorama (`nebulaNameAlpha`). On a sparse map the two never meet:
     * mathematics has ten stars in five clouds, so its farthest zoom already
     * draws glyphs past `REVEAL.nebulaNameOut` -- measured on production
     * 2026-10-11, not one of its five nebula names was ever drawn, at any
     * zoom, hovered or not, so there was nothing on screen to click. Star
     * names take over by how far in the map is, not by how large a sparse
     * map's glyphs happen to be at the one zoom that shows the whole map.
     */
    const priorityName = this.sky ? Math.max(giveWay, 1 - ramp(pastPanorama, REVEAL.nebulaNamePastPanorama)) : 1
    // Every star cluster is named on the whole view (#747); past it, by its size on screen.
    const clusterNames = this.figured ? 1 - this.levelAmount : 1 - ramp(pastPanorama, REVEAL.clusterNamesUntil)
    for (let n = 0; n < this.nebulaNames.length; n += 1) this.nebulaNames[n] = this.sky ? Math.max(clusterNames, nebulaNameAlpha(this.nebulaR[n], starPx, pastPanorama)) : 1
    // The whole view says what the clusters are, not what is in them: no star names, no star picked out by the pointer (#747).
    const figured = this.figured
    const wholeView = figured ? this.level === 1 && this.levelAmount < 0.01 : this.sky && pastPanorama < REVEAL.panoramaBand
    const { width, height } = this.viewport
    // The mouse at rest while the zoom moves under it (the wheel): its ring follows what a click there would do now (#756).
    if (this.hoverPoint) this.hoverRing = this.hoverRingAt(this.hoverPoint.x, this.hoverPoint.y)
    return {
      dotBlend: Math.max(dotBlendFor(glyphSize), 1 - ramp(pastPanorama, REVEAL.dotsPastPanorama)),
      dotRadius: Math.max(1.15, Math.min(2.1, t.scale * this.dotSpacing * 0.11)),
      pastPanorama: this.sky ? pastPanorama : undefined,
      starPx,
      viewport: this.viewport,
      scale: t.scale,
      ox: t.ox,
      oy: t.oy,
      x: this.x,
      y: this.y,
      galaxyShift: this.wrap > 0 ? this.galaxyShift : undefined,
      starAlpha: this.starAlpha,
      nebulaX: this.nebulaX,
      nebulaY: this.nebulaY,
      nebulaR: this.nebulaR,
      sharpness: this.sharpness,
      glyphSize,
      breath,
      starLabelAlpha: figured ? this.levelAmount : wholeView ? 0 : starNameAlpha(starPx),
      // 卡 143：星座天空每颗星都写短名（第 2 级起），取代卡 139 补「第 2 级只写关键星」；挤不下时按关键星、在学、点亮的先后让位。
      restStarNames: figured ? 1 : restStarNameAlpha(starPx),
      hoveredStar: wholeView ? -1 : this.hoveredStar,
      pressedStar: this.pressedStar,
      starNameReach: figured ? undefined : { x: width * this.view.fx, y: height * this.view.fy, ...starNameReach(starPx, Math.min(width, height)) },
      // 卡 138 A：转盘上不写区名（分区标题卡 138 补起不再画），名字在信息卡里（正中那座）与两侧箭头下（左右两座）。
      // 转盘效果过半（carouselOn 起算的那一半）就一个字都不写：镜头停在转盘倍率稍外一点时，
      // 1 - carouselAmount 会剩一层淡淡的「Trigonometry · 1 / 54」，正压在信息卡标题上面，像重影。
      nebulaLabelAlpha: carouselLabelAlpha(this.carouselAmount),
      nebulaNames: this.nebulaNames,
      priorityNameAlpha: priorityName,
      lineReveal: lineReveal(starPx),
      starFocus: focus,
      chosenNebula: chosen,
      wholeMap: target.layer === 'map',
      focusStar,
      choice: this.figured ? this.choiceFrame(chosenStar >= 0 ? -1 : focusStar) : undefined,
      travel: this.travelFrame(),
      nextName: this.nextName(),
      titledNebula: this.titledRegion(),
      labelFont: { ready: this.labelFont.ready, epoch: this.labelFont.epoch },
      hoveredNebula: this.hoveredNebula,
      hoverRing: this.hoverRing,
      figureGlow: this.figured ? this.figureGlow : undefined,
      // 转盘上两侧有页面的名字按钮、正中有标题：悬停不在画布上再写名字。
      figureGlowNames: this.figured && !this.carouselOn(),
      markCluster: this.markedCluster ? (this.nebulaIndex.get(this.markedCluster) ?? -1) : -1,
      markAlpha: this.markAlpha,
      highlightNebula: target.layer === 'star' ? -1 : this.focusNebula,
      dim: 1 - (1 - STAR_FOCUS_DIM) * focus,
      chosenAmount: this.chosenAmount,
      nebulaLift: this.nebulaLift,
      emphasisKey: `${this.chosenAmount.toFixed(3)}:${this.nebulaLift.reduce((sum, lift, n) => sum + lift * (n + 1), 0).toFixed(3)}`,
      drag: this.drag
        ? { star: this.drag.star, related: this.dragRelated, offsetX: this.dragX, offsetY: this.dragY, amount: this.drag.amount, grow: this.drag.grow }
        : undefined,
      showSkills: skillAlpha(starPx),
      path: this.pathFrame(),
      crossfade,
      ...(this.handover.running ? { handover: this.handoverFrame() } : {}),
      time: now,
      labelFadeMs: this.policy.inertia && !this.atOnce ? REVEAL.labelFadeMs : 0,
      ...(figured
        ? {
            level: this.level,
            levelAmount: this.levelAmount,
            detailAmount: this.detailAmount,
            attention: {
              time: now,
              still: !this.policy.breathing,
              ignitions: this.ignitions.map((ignition) => ({ star: this.starIndex.get(ignition.unitId) ?? -1, ms: now - ignition.at, from: ignition.from, started: ignition.started })),
              draws: this.draws.map((draw) => ({ nebula: draw.nebula, ms: now - draw.at })),
              unlocks: this.unlocks.map((unlock) => ({ from: unlock.from, star: unlock.star, ms: now - unlock.at })),
              breathe: this.breathingStar(),
              breatheShare: this.breatheShare(now),
              flow: { focus: this.level >= 2 ? this.focusRegionIndex : -1, lights: new Map([...this.lights].map(([id, light]) => [this.nebulaIndex.get(id) ?? -1, light])) },
              live: this.live ?? [],
            },
            text: this.canvasText,
            keepOut: this.keepOut,
            carousel: this.carouselAmount > 0.001 ? this.carousel : undefined,
          }
        : {}),
    }
  }

  /**
   * Tell React which stars are on screen: on the first frame, then each time
   * the map comes to rest. Nothing is sent while it moves -- re-rendering a
   * thousand links mid-pan costs a slow phone long frames, and the links are
   * invisible until focused. Every star on screen is listed, blurred or not:
   * the blur is visual only (#72 point 6).
   */
  private emitVisible(moving: boolean) {
    const listener = this.options.onVisibleChange
    if (!listener) return
    if (moving && this.emittedOnce) {
      this.positionsStale = true
      return
    }
    // At rest with nothing changed (the recommended star breathing, a name
    // fading): the list would be the same one. Not rebuilt every frame.
    const was = this.emittedFor
    if (this.emittedOnce && !this.positionsStale && was && was.view === this.view && was.viewport === this.viewport && was.layer === this.target.layer) return
    const margin = 8
    const list: VisibleStar[] = []
    const keys: number[] = []
    // A chosen star's DOM is its card; the map behind it has no links.
    if (this.target.layer !== 'star') {
      for (let i = 0; i < this.stars.length; i += 1) {
        const x = this.x[i]
        const y = this.y[i]
        if (x < -margin || y < -margin || x > this.viewport.width + margin || y > this.viewport.height + margin) continue
        list.push({ index: i, x, y })
        keys.push(i)
      }
    }
    const key = keys.join(',')
    if (this.emittedOnce && key === this.visibleKey && !this.positionsStale) {
      this.emittedFor = { view: this.view, viewport: this.viewport, layer: this.target.layer }
      return
    }
    this.emittedOnce = true
    this.visibleKey = key
    this.positionsStale = false
    this.emittedFor = { view: this.view, viewport: this.viewport, layer: this.target.layer }
    const nebulae: NebulaDiscOnScreen[] = []
    for (let n = 0; n < this.nebulaX.length; n += 1) nebulae.push({ x: this.nebulaX[n], y: this.nebulaY[n], r: this.nebulaR[n] })
    listener(list, this.glyphSize, nebulae, this.zoom)
  }
}

/**
 * 卡 138 A：区名随转盘淡出：转盘效果过半为 0（转盘上不写字），拉近到 0 时为 1，中间线性。
 * 以前是 1 - amount，停在转盘倍率稍外时还剩一层淡字。
 */
export function carouselLabelAlpha(amount: number): number {
  return Math.max(0, Math.min(1, 1 - 2 * amount))
}
