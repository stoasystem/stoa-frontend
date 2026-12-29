/*
 * The renderer seam (#11 point 1, kept by #72). The engine works out
 * everything a frame shows -- where each star and nebula is on screen, how
 * sharp each nebula is, which star breathes, what is dimmed or named -- and a
 * renderer only turns that into pixels. Canvas 2D sprites and nebula tiles
 * are the one implementation; a WebGL `gl.POINTS` renderer can take the same
 * frame if the phones in #44 miss the budget (degrade order: breathing, then
 * glow, then WebGL).
 */
import type { RouteMark } from '@/motion'
import type { LightFlow } from '@/motion'
import type { Viewport } from '@/features/starmap/view/camera'
import type { Rgb } from '@/features/starmap/view/semanticZoom'

export type RendererKind = 'canvas2d' | 'webgl'

/** How stars are drawn, as small integers in `STAR_LOOKS` order. */
export const STATE_LIT = 0
export const STATE_IN_PROGRESS = 1
export const STATE_READY = 2
export const STATE_WAITING = 3

/** 卡 137：星座的状态，按 regions.ts 的 RegionState。 */
export const REGION_DONE = 0
export const REGION_ACTIVE = 1
export const REGION_STARTED = 2
export const REGION_UNTOUCHED = 3

/** 卡 137：画布上的文字，四语，由页面从 starmap:canvas137 传入。 */
export type CanvasText = {
  collected: string
}

/** The connection lines' inks (#121), from the `--starmap-link-*` and `--starmap-bridge` sky tokens. */
export type LinkInk = {
  /** Tier 1: a line into the recommended star. */
  recommended: string
  /** Tier 2: an in-progress star to its prerequisites. */
  inProgress: string
  /** Tier 3: both ends lit, the path walked. */
  walked: string
  /** Tier 4: into a waiting star (star layer only, dashed). */
  waiting: string
  /** The panorama's soft bridges between nebulae, and the glow between galaxies. */
  bridge: string
}

/** Colours read from the sky tokens (`data-surface="sky"`). */
export type StarMapTheme = {
  sky: string
  atmosphere: string
  lit: string
  litCore: string
  text: string
  textBody: string
  textCaption: string
  /** 卡 143：未解锁星的名字，--on-sky-text-muted；缺省时用 textCaption。 */
  textMuted?: string
  fontFamily: string
  /** The connection lines (#121); `LINK_INK` (render/links.ts) when absent. */
  links?: LinkInk
  /** A galaxy's name on the panorama (#137), the `--starmap-galaxy-name` sky token; `GALAXY_NAME_INK` (render/galaxyNames.ts) when absent. */
  galaxyName?: string
  /** The violet rim round a glowing star, `--starmap-rim`; `STAR_INK.rim` (render/glyph.ts) when absent. */
  rim?: string
  /** The cool tint of a ready star, `--starmap-ice`; `STAR_INK.ice` when absent. */
  ice?: string
  /** 卡 136 扁平星座的墨色（--starmap-* token）；缺省时由渲染器从画布所在的 sky 面读。 */
  flat?: FlatInk
  /** 卡 137：标题、正文、数字三种字族（--font-heading / --font-body / --font-number）；缺省时渲染器从画布读。 */
  fonts?: { heading: string; body: string; number: string }
}

/** 卡 136 扁平星座的墨色，全部来自 --starmap-* 与 --planet-* token。 */
export type FlatInk = {
  /** 未点亮星的描边、内填。 */
  starRing: string
  starFill: string
  /** 点亮星的芯与外圈色块。 */
  litCore: string
  litDisc: string
  /** 连线：未点亮、点亮。 */
  line: string
  lineLit: string
  /** 非知识点连线星、未点亮借星。 */
  figureDot: string
  fieldRing: string
  /** 背景小星点。 */
  dust: string
  /** 天区名、星座名。 */
  regionName: string
  constellationName: string
  /** 天区进度细条：底与金色份额。 */
  progressTrack: string
  progressFill: string
  /** 卡 137：未解锁的星、弱色字。 */
  starLocked: string
  labelDim: string
  /** 卡 138 B：星座连线按状态的墨色与底层描边（--line-*）。 */
  lineWalked: string
  lineProgress: string
  lineReady: string
  lineLocked: string
  lineHalo: string
  /** 沿学习路线走的光（光头，冷白）；它的尾巴用 --starmap-ice。经过金线也不变色：金色只说学过（#872）。 */
  flow: string
  /** 每个学科的行星色：base, light, dark, band。 */
  planets: Record<string, { base: string; light: string; dark: string; band: string }>
}

/** What stays the same from frame to frame: the map's data, in arrays. */
export type SceneData = {
  /**
   * Which map this is: subject, orientation and layout. Tiles painted for one
   * map are never shown on another, even where nebula indices and lit counts
   * happen to match.
   */
  mapKey: string
  count: number
  /**
   * One sky (#119): nebulae drawn as clouds in their own tint, galaxies as a
   * faint haze of their base tint with dark sky between them; topic discs
   * are navigation bounds only.
   */
  galaxy?: boolean
  /** The sky's galaxies, left to right (one sky only; absent otherwise). */
  galaxies?: readonly {
    subjectId: string
    name: string
    /** The box round its stars, map units. */
    x0: number
    x1: number
    y0: number
    y1: number
    /** Its base colour (haze, clouds) and its name's ink, by subject (#143: `GALAXY_COLOURS`). */
    colour: { readonly base: Rgb; readonly name: Rgb }
    /** 1, or less for a subject the student does not take. */
    dim: number
    /** Its nebulae, by index. */
    nebulae: readonly number[]
  }[]
  /** Map position of every star, map units. */
  mapX: Float32Array
  mapY: Float32Array
  state: Uint8Array
  progress: Float32Array
  reviewDue: Uint8Array
  /** Index of the recommended star (in the galaxy in focus, on one sky), or -1. */
  recommended: number
  /**
   * Every recommended star -- one per subject the student takes, on one sky
   * -- drawn as a full glyph at every zoom: the way in. Absent: just `recommended`.
   */
  recommendations?: readonly number[]
  /** Nebula index of every star. */
  nebula: Uint16Array
  /** Each star's label as drawn: its short name where it has one, else its name (`starLabel`). */
  names: readonly string[]
  /** Each star's skills, lit or not (#9 point 10; `[]` until stoa-backend#58). */
  skills: readonly (readonly boolean[])[]
  /** Beside `skills`: which are extension small stars (#501). Absent: none is. */
  skillExtension?: readonly (readonly boolean[])[]
  nebulae: readonly {
    topicId: string
    name: string
    /** Map disc. */
    x: number
    y: number
    r: number
    lit: number
    total: number
    /** Its own shade, near its galaxy's base colour (one sky only; #143: `nebulaShade`). */
    colour?: Rgb
    /** 1, or less in a galaxy the student does not take (one sky only). */
    dim?: number
  }[]
  /** Lines between nebulae, aggregated from prerequisites (#72 point 2). */
  links: readonly { a: number; b: number; count: number }[]
  /** Every prerequisite as star index pairs, across nebulae and subjects (#121; drawn by tier in `render/links.ts`). */
  starLinks: readonly { from: number; to: number }[]
  /**
   * Each star's route chapter as an index, -1 for none, on a sky of star clusters (#747); absent
   * elsewhere. With it, a line between two chapters or two nebulae is drawn for a star in focus only.
   */
  routeChapter?: Int32Array
  /** 卡 136：每个主题的真实星座图（render/constellations.ts 画）；没有则按旧样子。 */
  figures?: readonly SceneFigure[]
  /** 卡 137：每个天区的星座状态（REGION_*）。 */
  regionState?: Uint8Array
  /** 卡 137：每个天区的下一颗的下标，还没开始的星座在第 1 级用它作起点信标；没有为 -1。 */
  regionStart?: Int32Array
  /** 卡 137：每颗星在所属星座里的星序，从 1 起，即学习顺序；没有为 0。不画出来，只给描金定方向。 */
  starNumber?: Uint16Array
  /** 卡 137 补：每个天区眼下该去的那颗星的下标（regions.ts 的 nextStarOf）；没有为 -1。对准它时只有这颗呼吸。 */
  regionNext?: Int32Array
}

/** 一个星座图在场景里的样子：点的坐标是地图单位。 */
export type SceneFigure = {
  /** 所在天区（nebula 下标）与学科（galaxy 下标，没有为 -1）。 */
  nebula: number
  galaxy: number
  mapX: Float32Array
  mapY: Float32Array
  /** 占用该点的星下标，非知识点为 -1。 */
  star: Int32Array
  mag: Float32Array
  /** 0 连线星，1 界内暗星，2 兜底散点。 */
  kind: Uint8Array
  /** 连线与借星细线，点下标两两一组。 */
  segments: Uint16Array
  /** 卡 140：每段连线的种类：0 推荐路线，1 图形，2 装饰。 */
  segKind?: Uint8Array
  tethers: Uint16Array
  topicName: string
  name: string | null
  latin: string | null
  /** 外框，地图单位。 */
  x0: number
  y0: number
  x1: number
  y1: number
}

export type SceneFrame = {
  viewport: Viewport
  /** screen = (ox, oy) + map * scale. */
  scale: number
  ox: number
  oy: number
  /** Screen position of every star (on one sky's ring, of its drawn copy). */
  x: Float32Array
  y: Float32Array
  /**
   * One sky's ring (#120): map units added to each galaxy's x this frame,
   * whole turns of the ring, so it is drawn at its copy nearest the view.
   * `x`, `y` and the nebula positions already include it; only what the
   * renderer places from map units (a galaxy's haze) needs it. Absent: none.
   */
  galaxyShift?: ArrayLike<number>
  /**
   * How strongly each star is drawn on its own, 0..1. Zero means it is left
   * to its nebula's tile: stars outside the focus are never drawn one by one.
   */
  starAlpha: Float32Array
  /** Each nebula's disc on screen, and how sharp it is (0 = tile only). */
  nebulaX: Float32Array
  nebulaY: Float32Array
  nebulaR: Float32Array
  sharpness: Float32Array
  /** A star's drawn box, CSS px. */
  glyphSize: number
  /**
   * 1: stars in focus are small dots (the whole map, where a full glyph per
   * star would pack a nebula solid); 0: full glyphs (zoomed in); between, a
   * crossfade. The recommended star is always a glyph.
   */
  dotBlend: number
  /** A dot's radius, CSS px. */
  dotRadius: number
  /**
   * One sky: the zoom over the farthest zoom (1 on the panorama). The
   * panorama's light (#137: quiet dots, brighter clouds, galaxy names) is a
   * continuous function of it (`PANORAMA`, view/semanticZoom.ts). Absent: zoomed in.
   */
  pastPanorama?: number
  /** The zoom as every reveal reads it: the glyph a star would be drawn at, unclamped (px, `starPxFor`). */
  starPx?: number
  /** The recommended star's breath, when it breathes. */
  breath: { index: number; scale: number; alpha: number } | null
  /** Star names, by zoom (#134: `starNameAlpha`); 0 far out. */
  starLabelAlpha: number
  /**
   * Which stars get a name (#134): those within `radius` px of the view's
   * focus point, fading out over the last `feather` px -- the nearest few
   * first, more as the zoom grows. Absent: every star on screen.
   */
  starNameReach?: { x: number; y: number; radius: number; feather: number }
  /**
   * How far the names of stars other than the key ones (recommended, in
   * progress, on the gold path) are in, 0..1 (#138 B2: `restStarNameAlpha`).
   * Absent: 1, every star named alike.
   */
  restStarNames?: number
  /** The star under the mouse, or -1 / absent: its name shows wherever star names can (#138 B2). */
  hoveredStar?: number
  /** The star being pressed, or -1 / absent: it sinks while the press is held. */
  pressedStar?: number
  /** Nebula names, all of them (a multiplier on `nebulaNames`). */
  nebulaLabelAlpha: number
  /** Each nebula's name by zoom (#134: `nebulaNameAlpha`); absent: 1 for every nebula. */
  nebulaNames?: ArrayLike<number>
  /** The hovered or keyboard-focused nebula's name: shown far out too, until star names take over. Absent: 1. */
  priorityNameAlpha?: number
  /** The lines by zoom (#121's tiers crossfaded by zoom, #134): the panorama's bridges, and each tier's star lines (index = tier). */
  lineReveal: { bridges: number; tiers: readonly number[] }
  /** With a star chosen, 0..1: how far the map has given way to it -- its own lines, every tier; the rest fade (#121, #134). */
  starFocus?: number
  /**
   * The chosen nebula, or -1: the one the route opens (or the chosen star's);
   * with nothing chosen, the one with keyboard focus, or the focused star's.
   */
  chosenNebula: number
  /**
   * Nothing is chosen (the route is the galaxy's). One sky then names a
   * nebula far out only when hovered or keyboard-focused; a focused
   * nebula's name is its link's pill. Absent: read from `chosenNebula < 0`.
   */
  wholeMap?: boolean
  /** The star picked out (keyboard focus, the star layer), or -1. */
  focusStar: number
  /**
   * While `focusStar` is the chosen star (its card open, or just closed): how the choice goes over from the last one,
   * by star index. `marks`: the ring round it, on its way or at rest; `shares`: how far each star is picked out from the
   * dimmed ones; `follow`: how much of what is left the names go in this frame. Absent: `focusStar` is picked out whole.
   */
  choice?: { marks: readonly RouteMark<number>[]; shares: ReadonlyMap<number, number>; follow: number }
  /**
   * 一座星座正被拖着、归位或转到旁边一座：`nebula` 是要停的那座，其余是它停下时的画面（星位、比例），星名按那时排好，
   * 跟着自己的星走。这期间不写区名。没有在转时不给。
   */
  travel?: { nebula: number; x: Float32Array; y: Float32Array; ox: number; oy: number; scale: number; glyphSize: number }
  /**
   * 卡 139 补：第 1 级（转盘正中的星座）与第 2 级（对准的星座）里眼下该去的那颗星（regions.ts 的 nextStarOf），
   * 名字写成「下一步：名字」，以及它有多显；没有为 undefined。
   */
  nextName?: { star: number; alpha: number }
  /**
   * 卡 139 补：标签的网络字体（labelType.ts 的 watchLabelFont）：没到位（`ready` false）时不写标签；
   * `epoch` 每变一次，量过的字宽作废。没有时当已到位。
   */
  labelFont?: { ready: boolean; epoch: number }
  /**
   * 卡 139 补：页面标题（星图上方的转盘标题）写着的那座的下标，没有为 -1 或不给：画布不写它的区名、
   * 星座名与进度条。和页面显示标题的条件同源（引擎的第 1 级 + 转盘正中）。
   */
  titledNebula?: number
  /** 卡 139 补：每个天区的悬停提亮（0..1，已缓动），只在星座天空里给。 */
  figureGlow?: ArrayLike<number>
  /** 卡 139 补：悬停提亮的星座名字是否也写出来（转盘上页面已经写了，不写）。 */
  figureGlowNames?: boolean
  /** The nebula whose link has keyboard focus, drawn with a ring, or -1. */
  highlightNebula: number
  hoveredNebula?: number
  /**
   * The cluster a mouse click would go into, lit whole while stars are too
   * small to pick one by one (#756), or -1 / absent. Softer than the keyboard
   * focus's ring, and not drawn over it.
   */
  hoverRing?: number
  /**
   * The cluster a newcomer's first landing points at (#769), ringed with
   * `LANDING_MARK`, and how strongly this frame (its pulse, 0..1); -1 / absent: none.
   */
  markCluster?: number
  markAlpha?: number
  /** Everything but the focus star fades to this (a chosen star, zoomed in to it). */
  dim: number
  /**
   * How far the other nebulae have stepped back from a chosen one, 0..1, and
   * how far each nebula is lifted out of that (1: the chosen one): eased, so
   * choosing or letting go never dims the sky in one frame (#134). Absent:
   * read from `chosenNebula`.
   */
  chosenAmount?: number
  nebulaLift?: ArrayLike<number>
  /** Changes whenever `chosenAmount` or `nebulaLift` do: the light cache's key. */
  emphasisKey?: string
  /**
   * A star being dragged (#136), or absent. `x` / `y` already include every
   * displacement; `offsetX` / `offsetY` say how far each star is from its
   * place (px, 0 for most), so a line can be drawn between moved stars the
   * shorter way round the ring. `related` is 1 for the grabbed star and the
   * stars linked to it. `amount` (0..1, eased) lights the grabbed star's lines
   * and dims everything else; `grow` is the grabbed star's size factor.
   */
  drag?: {
    star: number
    related: Uint8Array
    offsetX: Float32Array
    offsetY: Float32Array
    amount: number
    grow: number
  }
  /** Skill dots beside the stars, 0..1 by zoom (large enough glyphs only). */
  showSkills: number
  /**
   * A path to a star found from Ask (#489), by star index, or absent: the
   * prerequisites from the missing stars into each other and into the
   * target, drawn over every line in the recommended gold, all the way, at
   * any zoom -- the chain from the first missing star to the target (`main`)
   * brightest, arrowed and its steps numbered, the side branches only for
   * the star in focus or under the pointer; a line between two nebulae bundled with the others between them
   * (`render/pathShapes.ts`); a glow round each missing star. `amount`
   * (0..1, eased) draws it
   * in and lets every other line step back, as around a chosen star.
   */
  path?: {
    target: number
    missing: readonly number[]
    edges: readonly { from: number; to: number; main: boolean }[]
    amount: number
  }
  /** The frame's time, ms, and how long a name takes to fade when it gains or loses its place (0: at once). */
  time?: number
  labelFadeMs?: number
  /** Alpha of the frame before a crossfade, laid over this one; 0 = none. */
  crossfade: number
  /**
   * 转盘隔得远的跳转，一幅换另一幅：这一幅（底色、背景星与地平线除外）显出几分；地平线的行星从上一刻的样子往这一幅的变了几分，
   * `leavingFor` 是还没换过去时要去的那科（galaxy 下标，换过去了为 -1）；`turn` 变了就是又一次。
   */
  handover?: { seen: number; under: number; turn: number; leavingFor: number }
  /** 卡 137：缩放级别；星名与序号的显出量（第 2 级起），细看的显出量（第 3 级）。 */
  level?: 1 | 2 | 3
  levelAmount?: number
  detailAmount?: number
  /** 卡 137：提醒动效。time 毫秒；still 为减少动态效果，全部画成静态加粗环。 */
  attention?: {
    time: number
    still: boolean
    /** 正在点亮的星（render/ignition.ts）：ms 为开始后的毫秒数（还没开始为负），from 是点亮前的真实进度，started：点亮前画成学习中（通到它的线可能已有一截金色）。 */
    ignitions?: readonly { star: number; ms: number; from: number; started?: boolean }[]
    /** 星座收集完成，连线按星序逐段描金；ms 为开始后的毫秒数（等那颗星点亮完，之前为负）。 */
    draws: readonly { nebula: number; ms: number }[]
    /**
     * 卡 137 补：点亮一颗星后解锁的星：from 是点亮的那颗（没有为 -1），star 是解锁的那颗，ms 为开始后的毫秒数。
     * 时间轴见 ATTN.unlock：亮起来之前它照旧画成等待中。
     */
    unlocks?: readonly { from: number; star: number; ms: number }[]
    /** 卡 137 补：慢慢呼吸的那一颗（对准的星座眼下该去的星）；没有为 -1。 */
    breathe?: number
    /** 呼吸的光晕此刻亮几成（0..1），不给为 1：点亮时它从刚点亮的星让给下一颗，不是跳过去。 */
    breatheShare?: number
    /** #872：学习路线上的光，按天区下标；画线时把路线交给它（lay），画完星再画它。focus 是对准的那座，没有为 -1。 */
    flow?: { focus: number; lights: ReadonlyMap<number, LightFlow> }
    /** 卡 137：这一帧在动的常驻动效种类（constellation137.ts 的 liveKinds，限额 ATTN_MAX_LIVE）；其余画成静态。 */
    live?: readonly ('breathe' | 'flow' | 'guide' | 'mark')[]
  }
  text?: CanvasText
  /** 卡 137：页面盖在画布上的面板（星座导航、提示），CSS px；名字不进这些框。 */
  keepOut?: readonly { x0: number; y0: number; x1: number; y1: number }[]
  /**
   * 卡 138 A：第 1 级转盘，按天区下标。shown 为 1 的天区不走常规画法（引擎已把它的星的 starAlpha 置 0），
   * 由渲染器单独画：scale 缩放、alpha 透明度、blur 虚化半径 px；它的星座点按 ox、oy 与 frame.scale * scale 换算，
   * 星的 x、y 已是挪好后的位置。
   */
  carousel?: { shown: Uint8Array; scale: Float32Array; alpha: Float32Array; blur: Float32Array; ox: Float32Array; oy: Float32Array }
}

/** What a renderer did, for tests and the frame-rate readings. */
export type RenderStats = {
  frames: number
  /** Stars drawn one by one in the last frame. */
  starDraws: number
  /** Nebula tiles drawn in the last frame. */
  tileDraws: number
  /** Tiles (re)painted since the renderer was made. */
  tilePaints: number
  /** The nebula drawn with a focus ring in the last frame, or -1. */
  highlightNebula: number
  /** 卡 138 A：上一帧转盘单独画的天区：下标、离屏图的每 CSS px 像素数、透明度。 */
  carousel?: { nebula: number; resolution: number; alpha: number }[]
  /** The cluster ringed for a newcomer's first landing in the last frame (#769), or -1 / absent. */
  markCluster?: number
  /** Connection lines drawn in the last frame (#121). */
  links?: {
    bridges: number
    hints: number
    lines: number
    labels: number
    dragLabels?: number
    bridgeLabels?: number
    flows?: number
    /** 卡 139 补：选中（或拖着）的星的关系弯线：哪几颗星、解锁还是先学、名字与它的框。 */
    relations?: readonly { key: string; unlock: boolean; stars: readonly number[]; text: string | null; box: { x0: number; y0: number; x1: number; y1: number } | null }[]
  }
  /**
   * A path found (#489), as drawn in the last frame: its lines (`curves` of
   * them bundled between nebulae, `sides` of them side branches shown for
   * the star in focus or under the pointer), the glows round its missing
   * stars, and the step badges numbered on its main chain.
   */
  path?: { lines: number; glows: number; curves?: number; sides?: number; steps?: number }
  /** The step badges of a found path's main chain drawn in the last frame (#489): whose, which step, its box in CSS px, whether a leader ties it to its star. */
  stepBadges?: readonly { star: number; step: number; x0: number; y0: number; x1: number; y1: number; leader: boolean }[]
  /** 卡 136：上一帧画的星座（连线段、点亮段、非知识点星点、借星细线）、星座名个数与地平线的行星。 */
  figures?: { figures: number; segments: number; litSegments: number; dots: number; tethers: number }
  figureNames?: number
  /** 卡 136：上一帧每个星座名的框与它所属星座的序号，CSS px。 */
  figureNameBoxes?: readonly { figure: number; x0: number; y0: number; x1: number; y1: number }[]
  horizon?: string | null
  /** Galaxy names drawn in the last frame (#137; one sky, far out). */
  galaxyNames?: number
  /** Where star and nebula names kept off the galaxy names' letters in the last frame (CSS px; `galaxyNameBoxes`). */
  galaxyNameBoxes?: readonly { x0: number; y0: number; x1: number; y1: number }[]
  /** The galaxies whose names a cluster name needs the place of, left out of the next frame (#764). */
  galaxyNamesLeftOut?: readonly number[]
  /** Names drawn in the last frame, star and nebula (#134). */
  names?: { stars: number; nebulae: number }
  /** A name is still fading in or out: the renderer wants another frame. */
  settling?: boolean
  /**
   * The names at the screen's edge drawn in the last frame (#144, so the
   * page's own overlays -- #145's lighting labels -- can keep clear of
   * them): off-screen destinations, other subjects, a focused nebula's
   * bridges to other galaxies, a dragged star's far links. Each its text,
   * its box in CSS px of the stage, and the alpha it was drawn at. A new
   * array every frame; empty when there are none.
   */
  edgeLabels?: readonly EdgeLabelBox[]
  /**
   * The nebula names drawn in the last frame, so a tap can land on one
   * (#125: on screen the name is what a student reads as the nebula, and it
   * used to be nothing at all to the pointer). Where a name goes is decided
   * while it is drawn -- it is placed around its own disc, clear of the
   * others -- so the engine cannot work it out; the renderer hands it back.
   * A new array every frame; empty when no name was drawn.
   */
  nebulaNames?: readonly NebulaNameBox[]
  /**
   * The star names drawn in the last frame (#755), so the pointer over a
   * name lifts its star as the pointer over the star does. A new array every
   * frame; empty when no star name was drawn.
   */
  starNames?: readonly StarNameBox[]
}

/**
 * A star's name as drawn (`RenderStats.starNames`): which star, its box in CSS
 * px of the stage (both lines of a name in two), its alpha, whether a leader
 * ties it to its star and whether it sits on the opaque backing (#755).
 */
export type StarNameBox = {
  star: number
  x0: number
  y0: number
  x1: number
  y1: number
  alpha: number
  leader: boolean
  backed: boolean
  /** 卡 139 补：放不下全名，截到 22 个字符加省略号（悬停、聚焦时写全）。 */
  cut?: boolean
  /** 卡 139 补：写成「下一步：名字」的那一个；点它和点它的星一样。 */
  next?: boolean
}

/** A name at the screen's edge as drawn (`RenderStats.edgeLabels`): its text, its box in CSS px of the stage, its alpha. */
export type EdgeLabelBox = { text: string; x0: number; y0: number; x1: number; y1: number; alpha: number }

/** A nebula's name as drawn (`RenderStats.nebulaNames`): which nebula, its box in CSS px of the stage, its alpha. */
export type NebulaNameBox = { nebula: number; x0: number; y0: number; x1: number; y1: number; alpha: number }

export interface StarMapRenderer {
  readonly kind: RendererKind
  readonly stats: RenderStats
  resize(viewport: Viewport, dpr: number): void
  setTheme(theme: StarMapTheme): void
  setData(data: SceneData): void
  draw(frame: SceneFrame): void
  /** Keep what is on screen now, for a crossfade to fade out. */
  snapshot(): void
  destroy(): void
}

export type RendererFactory = (canvas: HTMLCanvasElement) => StarMapRenderer | null
