/*
 * Semantic zoom (#134): the star map zooms continuously, with no stops, and
 * what it shows follows how far in it is. "Panorama", "nebula" and "star" are
 * no longer layers the camera snaps to; they only name rough bands of one
 * zoom (`zoomBand`). Every reveal below is a continuous, monotone function of
 * the zoom -- a smoothstep between two thresholds -- so nothing pops in or out
 * at a band's edge.
 *
 * The zoom is measured as `starPx`: the size, in CSS px, a star's glyph would
 * be drawn at (the drawn glyph is the same number clamped to 9..40). It does
 * not depend on the screen, so a threshold reads the same on a phone and on a
 * desktop.
 *
 * The numbers are a first set for the user to tune in the design preview
 * (#134 Z4): every one is here, in `ZOOM` (how the camera moves) and `REVEAL`
 * (what appears when). Nothing else in the star map hard-codes them.
 */
import { baseScale, clampView, transformOf, type Bounds, type View, type Viewport } from '@/features/starmap/view/camera'

/** A pair of thresholds: below the first, 0; above the second, 1; a smoothstep between. */
export type Ramp = readonly [from: number, to: number]

/** How the camera moves. */
export const ZOOM = {
  /** Wheel and trackpad: log2 of zoom per px of `deltaY`; 卡 137：一格（100 px）×1.15。 */
  wheelPerPx: Math.log2(1.15) / 100,
  /** A wheel line (Firefox's `deltaMode` 1), and a page, in px. */
  wheelLinePx: 33,
  wheelPagePx: 800,
  /** A trackpad pinch arrives as ctrl+wheel with small deltas: this many times the wheel's rate. */
  pinchWheelBoost: 10,
  /** The wheel, the buttons and a double tap glide to their zoom with this time constant, ms（卡 137：120 毫秒缓出）. */
  glideMs: 120,
  /**
   * The wheel's and buttons' glide never zooms faster than this, log2 per
   * second (×64 a second: the panorama to the closest zoom in about half a
   * second), so a hard flick still crosses every fade over several frames.
   */
  maxRate: 6,
  /** After a pinch is let go, its zoom carries on and slows with this time constant, ms. */
  pinchDecayMs: 200,
  /** Below this zoom speed (log2 per ms) a released pinch has stopped. */
  pinchRestSpeed: 0.0004,
  /** One press of + or - (or the keys): ×1.5, in or out. */
  buttonStep: 1.5,
  /** A double tap or double click: ×2 around it. */
  doubleTapStep: 2,
  /** Two taps this close in time (ms) and space (px) are a double tap. */
  doubleTapMs: 320,
  doubleTapPx: 30,
  /** The closest zoom: a star's glyph this many px. The farthest is the panorama (and #120's `ringSafeZoom`). */
  maxGlyph: 40,
  /**
   * The least the closest zoom may be, as a factor of the farthest.
   *
   * `maxGlyph` is a target for a sky with enough stars in it. A subject with
   * ten knowledge points has nebulae that are large for the few stars they
   * hold, so a 40 px glyph is already reached at the panorama: the closest
   * zoom lands on the farthest, both zoom buttons are disabled at once, and
   * the reader is held at the one zoom the design deliberately shows least at
   * — stars as dots and almost no names. There is always a way in.
   */
  leastRange: 2.5,
  /** A flight to a chosen nebula or star, ms (the switcher's longer flight is the motion policy's). */
  flightMs: 600,
  /** Choosing a nebula flies in until its stars are full glyphs this big (px): the four states tell apart. */
  nebulaGlyph: 28,
  /** Choosing a star flies in until its glyph is this big (px), never out. */
  starGlyph: 34,
  /**
   * Back on the map from a lighting (#140): the star's nebula is seen whole,
   * all its stars within this share of the band between the page's controls...
   */
  wholeNebulaFill: 0.9,
  /** The first reveal: the star just lit and the next one within this share of the band, room left for Murmi. */
  revealFill: 0.55,
  /**
   * ...with its glyphs within this range (px): never closer than choosing the
   * nebula, and never so far out that stars turn to dots, where in progress
   * and lit look alike -- a nebula too big for that keeps its star in view...
   */
  wholeNebulaGlyph: [22, 28] as Ramp,
  /** The star is kept within this share of the nebula's room around its middle, so its flare has space on every side. */
  wholeNebulaKeep: 0.55,
} as const

/**
 * 卡 137：星座天空的三级缩放。倍率以「当前对准的星座整幅贴合画面」为 100%：
 * 第 1 级全景（整个学科），第 2 级一个星座占屏，第 3 级细看到 400%。
 * 进入某级的门槛见 enter，退回时按 hysteresis 打折，文字不在临界处闪。
 */
export const LEVELS = {
  /** 进入第 2、3 级的倍率。 */
  enter: { 2: 0.75, 3: 1.5 },
  /** 回差：倍率低于门槛的 (1 - hysteresis) 才退回上一级。 */
  hysteresis: 0.1,
  /** 最近能放到贴合的几倍。 */
  max: 4,
  /** 双击一颗星飞到的倍率与时长。 */
  doubleTap: 2,
  flyMs: 420,
  /** 星名、序号随级别淡入淡出的时间常数，ms。 */
  labelMs: 120,
  /** 第 1 级横向拖动超过画面宽度的这个份额（且不少于 minPx）就换学科。 */
  swipe: { share: 0.18, minPx: 64, rubber: 0.35 },
  /** 触控板横滑：累计 deltaX 超过这么多 px 换学科，安静这么久算一次手势结束。 */
  wheelSwipe: { px: 120, quietMs: 260 },
  /** 滚轮放大时光标离最近的星座超过这么多 px，就朝那个星座放大。 */
  wheelSnap: { nearPx: 24 },
  /** 倍率不超过取景处的这么多倍，就算整座看得全：拖动是换星座或归位，不是平移。 */
  whole: 1.1,
  /** 放大后拖动，那座星座至少留在离画面边这么远之内，CSS px。 */
  keepPx: 48,
  /** 选中一颗星飞到的倍率：第 3 级，比门槛多留一点回差。 */
  star: 1.6,
  /** 放大停下时有星被浮层或画布边遮住一部分，就把画面挪开至多 most px 让出来；按 step px 试，星外再留 pad px。 */
  clear: { most: 160, step: 8, pad: 4 },
} as const

export type ZoomLevel = 1 | 2 | 3

/**
 * 卡 139：星座近景（第 2、3 级）的取景。可用区域扣掉页头、两侧栏或星卡、星座导航与输入框，
 * 再向里留出星名、星座名的余量；整座星座按外接框等比缩放，居中在可用区域里。单位 CSS px。
 */
export const CLUSTER_FRAME = {
  wide: {
    /** 外接框外留给星名与星座名的余量。 */
    padX: 96,
    padTop: 28,
    padBottom: 56,
    /** 星座导航连同它上方的缩放提示，不含页面底部的输入框。 */
    navPx: 134,
    /** 侧栏、星卡与星座之间再空出的距离。 */
    sideGapPx: 16,
  },
  phone: {
    /** 含选中星的锁定环。 */
    padX: 40,
    /** 星名离画面左右边至少这么远，同页头与底部控件的边距。 */
    edgePx: 16,
    padTop: 20,
    padBottom: 40,
    navPx: 134,
    /** 顶部控件下的路径行，第 2 级再加星座页头。 */
    crumbPx: 36,
    headingPx: 80,
    /** #873：量到页头下沿时，第一行的星在它下面这么远，星名写在星上方也不碰页头。 */
    headPadPx: 44,
    /** #873：路线占满页头与星座导航之间，行距最多拉到这么高，两行的路线才还读得出是一条。 */
    rowPx: 240,
    /**
     * 页头与底部之间只剩 tight[0] px 时，上下只留 tightTop、tightBottom（名字改写在星的另一侧）；到 tight[1] px 留足 headPadPx 与 padBottom。
     */
    tight: [180, 280] as Ramp,
    tightTop: 30,
    tightBottom: 42,
    /** 高不够时行距最多压到布局的这一份，不靠缩窄整座来省高：横向窄了名字更没处放。 */
    leastRow: 0.7,
    /** #787：Murmi 的引导气泡停靠时，离页头、星卡或输入框这么远。 */
    guideGapPx: 10,
    /** 画布比这矮：三行排不开，改成两行、每行最多四颗（`compactConstellationSky`）。 */
    compactBelowPx: 640,
  },
  /** 星座最长边在屏上最多 basePx + perStarPx × 星数：两三颗星的小星座也读得出是星座，不是几个散点。 */
  span: { basePx: 260, perStarPx: 48 },
  /** #873：舞台比这矮（手机横放）就用页头旁边那一块，四边各让出 pad。 */
  aside: { belowPx: 440, padX: 48, padTop: 32, padBottom: 24 },
  /** 可用区域再挤也至少留这么宽、高。 */
  leastPx: 120,
} as const

/**
 * 卡 138 A：学科第 1 级是单座转盘。正中一座完整显示，左右按到正中的距离（以座计）缩小、下沉、变淡、虚化，
 * 再远不画。表里依次是距离 0、1、2、3 座时的值，中间线性插值；x、sink 以正中星座框的宽、高为单位。
 */
export const CAROUSEL = {
  wide: { widthShare: 0.3, maxWidth: 460 },
  phone: { widthShare: 0.78, maxWidth: 340 },
  /** 信息卡还没量到时按这么高留位，以及星座框与上下的间距，CSS px。 */
  cardPx: 236,
  gapPx: 16,
  slots: {
    wide: { x: [0, 1.1, 1.625, 2.1], sink: [0, 0.235, 0.44, 0.55], scale: [1, 0.52, 0.34, 0.26], alpha: [1, 0.5, 0.22, 0], blur: [0, 1.5, 3, 4] },
    phone: { x: [0, 0.667, 1, 1.3], sink: [0, 0.12, 0.2, 0.25], scale: [1, 0.45, 0.3, 0.25], alpha: [1, 0.45, 0, 0], blur: [0, 1.5, 3, 3] },
  },
  /** 转一座的时长 ms，缓出曲线。 */
  turnMs: 500,
  turnEase: [0.3, 0.7, 0.2, 1] as readonly [number, number, number, number],
  /** 拉近到转盘倍率的这一段里，两侧星座退场。 */
  fade: [1.02, 1.3] as Ramp,
  /** 倍率不到转盘的这么多倍一律算第 1 级；退回时按 LEVELS.hysteresis 打折。 */
  levelOut: 1.2,
  /** 隔着超过这么多座的跳转直接换过去，不从中间飞过。 */
  jumpSlots: 4.5,
  /** 拖动超过一座间距的这个份额就转到下一座。 */
  dragShare: 0.15,
} as const

/** titleTop：正中星座上方标题块的顶边（卡 138 补：标题从信息卡挪到星座上方），舞台 CSS px。 */
export type CarouselSlot = { cx: number; cy: number; w: number; h: number; titleTop: number }

/** 卡 139 L：贴边的气泡要让出的上下两段，舞台 CSS px；top 是气泡底边，bottom 是气泡顶到舞台底。 */
export type CarouselKeepout = { top: number; bottom: number }

/** 卡 139 L：贴边气泡的框换成星座框要让出的上下两段：在星座框中线以上的让顶部，否则让底部。 */
export function bubbleKeepout(viewport: Viewport, cardRoom: number, bubble: { y0: number; y1: number } | null): CarouselKeepout {
  if (!bubble) return { top: 0, bottom: 0 }
  const slot = carouselSlot(viewport, cardRoom)
  return (bubble.y0 + bubble.y1) / 2 < slot.cy ? { top: bubble.y1, bottom: 0 } : { top: 0, bottom: viewport.height - bubble.y0 }
}

/**
 * 卡 138 A：正中星座的框，舞台 CSS px。cardRoom 是信息卡顶到舞台底的高度；keepout 是贴边气泡要让出的两段（卡 139 L）；
 * titleRoom 是星座上方标题块（星座区名、星座名与进度）的高度：标题块从顶栏（或贴在上边的气泡）下沿起，框从它下面起。
 */
export function carouselSlot(viewport: Viewport, cardRoom: number = CAROUSEL.cardPx, keepout: CarouselKeepout = { top: 0, bottom: 0 }, titleRoom = 0): CarouselSlot {
  const phone = viewport.sheet !== undefined
  const fit = phone ? CAROUSEL.phone : CAROUSEL.wide
  const titleTop = Math.max(viewport.top ?? 0, keepout.top)
  const top = titleTop + Math.max(0, titleRoom) + CAROUSEL.gapPx
  cardRoom = Math.max(cardRoom, keepout.bottom)
  const bottom = Math.max(top + 80, viewport.height - cardRoom - CAROUSEL.gapPx)
  const w = Math.min(fit.maxWidth, viewport.width * fit.widthShare)
  return { cx: viewport.width / 2, cy: (top + bottom) / 2, w, h: bottom - top, titleTop }
}

/** 卡 138 A：离正中 s 座（可带小数、正负）时的位移、缩放、透明度与虚化，位移已换成 CSS px。 */
export function carouselLook(s: number, slot: CarouselSlot, phone: boolean): { dx: number; dy: number; scale: number; alpha: number; blur: number } {
  const table = phone ? CAROUSEL.slots.phone : CAROUSEL.slots.wide
  const a = Math.abs(s)
  const at = (values: readonly number[]) => {
    const last = values.length - 1
    if (a >= last) return values[last] + (a - last) * (values[last] - values[last - 1])
    const i = Math.floor(a)
    return values[i] + (values[i + 1] - values[i]) * (a - i)
  }
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
  return {
    dx: Math.sign(s) * at(table.x) * slot.w,
    dy: at(table.sink) * slot.h,
    scale: Math.max(0.05, at(table.scale)),
    alpha: clamp01(at(table.alpha)),
    blur: Math.max(0, at(table.blur)),
  }
}

/** 卡 138 A：三次贝塞尔缓动，x1 y1 x2 y2 同 CSS。 */
export function cubicBezier([x1, y1, x2, y2]: readonly [number, number, number, number]): (t: number) => number {
  const bx = (u: number) => 3 * x1 * u * (1 - u) ** 2 + 3 * x2 * u * u * (1 - u) + u ** 3
  const by = (u: number) => 3 * y1 * u * (1 - u) ** 2 + 3 * y2 * u * u * (1 - u) + u ** 3
  return (t) => {
    if (t <= 0) return 0
    if (t >= 1) return 1
    let lo = 0
    let hi = 1
    for (let i = 0; i < 24; i += 1) {
      const mid = (lo + hi) / 2
      if (bx(mid) < t) lo = mid
      else hi = mid
    }
    return by((lo + hi) / 2)
  }
}

/** 倍率 pct（1 = 贴合）在上一级 previous 下属于第几级，带回差。 */
export function zoomLevelFor(pct: number, previous: ZoomLevel): ZoomLevel {
  const keep = 1 - LEVELS.hysteresis
  const at = (level: 2 | 3) => pct >= LEVELS.enter[level] * (previous >= level ? keep : 1)
  return at(3) ? 3 : at(2) ? 2 : 1
}

/** What appears when, by zoom. Each `Ramp` is a fade from 0 to 1 between its two values. */
export const REVEAL = {
  /**
   * A nebula's name fades in as its disc's radius on screen grows over this
   * range (px), once the zoom is this far past the panorama (a factor of the
   * farthest zoom: far out only the nebula under the pointer is named, #123)...
   */
  nebulaNameIn: [150, 230] as Ramp,
  nebulaNamePastPanorama: [1.15, 1.45] as Ramp,
  /**
   * On the whole view every star cluster is named (#747), whatever its size
   * on screen; past it the names hand over to the rule above over this range
   * (a factor of the farthest zoom, from `panoramaBand` on).
   */
  clusterNamesUntil: [1.25, 1.5] as Ramp,
  /** ...and out again as star names take over, by `starPx`. */
  nebulaNameOut: [18, 24] as Ramp,
  /**
   * Star names fade in as the glyph grows over this range (px) -- at first
   * only the stars that matter now (#138 B2): the recommended stars, the
   * stars in progress, and the stars the gold path (tier 1) runs through.
   */
  starNameIn: [14, 18] as Ramp,
  /**
   * Every other star's name fades in over this range (px), after the key
   * stars' (#138 B2: further out only they are named, and the gold path
   * reads clearly); a hovered star is named from `starNameIn` on.
   *
   * It ends at the zoom a chosen nebula opens at (`ZOOM.nebulaGlyph`, 28;
   * #755): a nebula flown into shows each star with its name where there is
   * room for it, not a scatter of unnamed hollow rings. (Until #755 it was
   * [31, 37], past that zoom. The other way, flying in closer, is one
   * number: `ZOOM.nebulaGlyph` at 34 with this ramp kept.)
   */
  starNamesRest: [22, 28] as Ramp,
  /** From this glyph size (px) a tap picks a star (and stars on screen are Tab stops); below it, its nebula. The recommended star can always be picked. */
  starsPickableFrom: 14,
  /**
   * Which stars get a name: those within a radius of the view's focus point,
   * a share of the viewport's shorter side growing from `from` to `to` as the
   * glyph grows over `glyph` -- the nearest few first, more as it grows. A
   * name fades out over the last `feather` (share of the shorter side).
   */
  starNameReach: { from: 0.18, to: 1.2, glyph: [14, 32] as Ramp, feather: 0.12 },
  /** At most this many star names at once. */
  starNamesAtMost: 80,
  /** Lines (#121) tiers 1 and 2 (recommended, in progress) fade in as a nebula becomes readable; the panorama's bridges fade out over the same range. */
  linesNear: [8, 12] as Ramp,
  /** Tier 3 (the path walked). */
  linesWalked: [12, 18] as Ramp,
  /**
   * Tier 4 (waiting, dashed): only the lines of the star in focus (keyboard
   * focus, or chosen) and of a dragged star (#138 D1), fading in over this
   * range (px) -- never every star's.
   */
  linesLocked: [12, 18] as Ramp,
  /**
   * A relation across subjects (#138 D2), whatever its tier, keeps at least
   * this share of its ink once tiers 1-2 are in (`linesNear`): a faint
   * direction from its star, and the edge names the other subject.
   */
  crossSubjectLine: 0.7,
  /** With a star chosen (its card open): the map behind it dims and only its own lines stay, over this range. */
  starFocus: [12, 20] as Ramp,
  /**
   * Far out the stars are dots, however few there are (#109): dots give way to
   * glyphs by glyph size, and on the panorama they stay dots until the zoom is
   * past it by this factor.
   */
  dotsPastPanorama: [1, 1.5] as Ramp,
  /** Skill dots beside the stars. */
  skills: [28, 32] as Ramp,
  /** Zoomed out until the chosen star's glyph is under this (px), its card closes. */
  cardClosesBelow: 12,
  /** Zoomed out to within this factor of the farthest zoom, a chosen nebula is let go. */
  panoramaBand: 1.25,
  /** A name that gains or loses its place fades over this long (ms): placement never blinks. */
  labelFadeMs: 180,
  /**
   * Names at the screen's edge (#144 B4: off-screen destinations, other
   * subjects, a dragged star's far links) keep clear of the key stars: from
   * where their direction meets the edge they slide along it up to
   * `slideSteps` steps either way, `slideX` px apart along the top or bottom
   * and `slideY` px up and down a side. A spot over a key star (padded by
   * `keyStarPad` px) costs `keyStarCost`, over another star `starCost` --
   * more than the farthest slide (0.5 a spot), so any free spot wins, then
   * one over other stars only, and over a key star only if every spot is.
   */
  edgeLabel: { slideSteps: 10, slideX: 36, slideY: 26, keyStarCost: 1000, starCost: 12, keyStarPad: 6 },
  /**
   * A key star's name with no free place (#144 B5) still gets one: over
   * other stars (`starCost` each) or across lines (`lineCost` each), on a
   * backing of the sky's colour at `backing`, never over a placed name, and
   * over another key star only if nothing else is left. Its spots are the
   * eight around it, then the same eight `farGap` px further out; a spot
   * whose middle is nearer another star than its own costs `nearerStarCost`
   * for each such star, so it is not read as theirs. A drag's
   * linked stars (B8) insist the same way. A name is never put on a galaxy
   * name's letters while a spot off them is free; one that insists may sit
   * there (`galaxyNameCost` a galaxy name, more than a line, so a free spot
   * further out wins) on the same backing.
   *
   * The backing is opaque (#755: at 0.78 it hardly showed, and a line read
   * straight through the letters), round-cornered `backingRadiusPx`, with
   * `backingPadPx` px of it round the text, so a line under the name breaks
   * off at it.
   *
   * 卡 139 补：星名只写一行（字型见 render/labelType.ts）；放不下时截到 22 个字符加省略号，
   * 悬停、聚焦时写全。
   *
   * Every star's name tries the eight spots beside its star, then the same
   * eight further out (#755), past `labelType`'s `leaderBeyondPx` by `farGap`. A spot beside the star that could
   * be read as another star's (`nameLeader.nearRatio`) costs `unclearCost`,
   * more than any spot on the far ring, so a free one there wins -- and a
   * name on the far ring always has its leader.
   *
   * On a narrow stage (a phone: the viewport has a `sheet` band), with
   * `narrowRestInsist` every star's name, not only a
   * key star's, may sit over other stars or lines on the backing when no spot
   * is free -- never over another name or a key star.
   */
  keyName: {
    keyStarCost: 1000,
    starCost: 3,
    lineCost: 8,
    galaxyNameCost: 12,
    nearerStarCost: 4,
    backing: 1,
    backingPadPx: 4,
    backingRadiusPx: 6,
    farGap: 14,
    unclearCost: 8,
    narrowRestInsist: false,
  },
  /**
   * A thin leader from a star to its name (#755) where the name might be read
   * as another star's: it sits on the far ring (`keyName.farGap`), or its
   * middle is nearer another star than its own, or another star is about as
   * near the name: within `nearRatio` times its own star's distance from the
   * name's box. `widthPx` wide, at `alpha` of the name's ink, from `gapPx`
   * past the star's rim; none shorter than `minLengthPx` (a name that close
   * reads as its star's).
   */
  nameLeader: { alpha: 0.55, widthPx: 1, gapPx: 2, minLengthPx: 6, nearRatio: 1.3 },
  /**
   * The phone's zoom buttons, bottom right over the map (StarMapView: 16 px
   * from the right and above the bottom inset, a frame 40 wide and 74 tall
   * around two 32 px buttons): no name is
   * placed in this corner, `width` x `height` px up from the bottom inset,
   * while the stage is narrow (the viewport has a `sheet` band) and no star
   * is chosen (then the buttons sit in the top band).
   */
  phoneZoomCorner: { width: 62, height: 94 },
} as const

/**
 * Dragging a star (#136): the grabbed star follows the hand exactly; the stars
 * it is directly linked to (its prerequisites and successors, one hop, across
 * subjects too) are pulled after it by springs, and everything springs back
 * when it is let go. Nothing is kept: the layout stays the backend's. The
 * springs are damped oscillators, `stiffness` in 1/s^2 and `damping` as a
 * ratio of critical (1 = no overshoot; lower wobbles more). The numbers are a
 * first set for the user to tune by hand in the design preview.
 */
export const DRAG = {
  /** A linked star moves this share of the grabbed star's displacement. */
  followRatio: 0.6,
  /** While held: how a linked star chases its share -- a little behind, settling with a small wobble. */
  follow: { stiffness: 260, damping: 0.42 },
  /** Let go: every moved star (the grabbed one too) springs back to its place with a little overshoot. */
  release: { stiffness: 220, damping: 0.55 },
  /**
   * Linked stars further from the grabbed one lag a little more: the follow
   * stiffness falls by up to this share with their distance on screen (up to
   * `lagReachPx`), so the web does not move as one rigid piece.
   */
  lagSpread: 0.35,
  lagReachPx: 600,
  /** Touch: hold a star this long (ms), without moving more than the tap slop, to grab it; a swipe before that pans. */
  longPressMs: 300,
  /** Stars can be grabbed from this glyph size (px) up: where single stars are hittable (`REVEAL.starsPickableFrom`). */
  grabFromGlyph: 14,
  /** Within this share of the glyph (and at least `grabMinPx`) of a star's centre a press grabs it; touch reaches further. */
  grabReach: 0.5,
  grabMinPx: 10,
  touchGrabReach: 0.7,
  touchGrabMinPx: 18,
  /** The grabbed star grows to this share of its size, easing over `growMs`. */
  grow: 1.22,
  growMs: 90,
  /** While dragging, other stars and names fade to this, other lines to `dimLines`; eased in and out over `emphasisMs`. */
  dimStars: 0.4,
  dimLines: 0.2,
  emphasisMs: 140,
  /** Let go: the emphasis eases out over this long (ms), with the springs. */
  emphasisOutMs: 260,
  /** Below this displacement (px) and speed (px/s) a star has settled and the drag is over. */
  restPx: 0.05,
  restSpeed: 2,
} as const

/**
 * Arrow keys by position (#141, `view/keyboardOrder.ts`): from a star (or,
 * up and down, a nebula) to the nearest one in the arrow's direction. Map
 * units for distances; the cone is a ratio, sideways over ahead. With
 * nothing inside the cone, the nearest one anywhere ahead (the half-plane
 * that way) is taken instead (#146), so an arrow only stays put at an edge.
 */
export const KEYS = {
  /** A candidate inside this cone is preferred: sideways up to this many times its distance ahead (2 ≈ 63°). */
  coneSlope: 2,
  /** Sideways distance weighs this many times ahead, so the one straight ahead wins over a nearer one off to the side. */
  offAxisWeight: 2,
  /** Less than this ahead (map units) is level with the start, not ahead of it. */
  minAhead: 1e-6,
} as const

/**
 * The phone's star card is a sheet (#139, round two E2 of #123): collapsed
 * along the bottom it shows only the star's name and its main action, so the
 * map keeps most of the screen; pulled up or tapped it opens to the details,
 * at most `expandedMax` of the map's height. A chosen star is framed in the
 * map above the collapsed sheet. px unless said otherwise.
 */
export const SHEET = {
  /** Collapsed height: the grabber and one row (the star's glyph, name and state, its action). */
  collapsedPx: 76,
  /** From the stage's sides, and above the page's bottom inset. */
  marginPx: 12,
  /** Room kept clear between the area a chosen star is framed in and the collapsed sheet's top. */
  clearancePx: 16,
  /** Expanded: at most this share of the stage's height. */
  expandedMax: 0.55,
} as const

/**
 * The flight first (#139, round two B6 of #123): a star chosen on the map is
 * flown to at once, and the route -- with it the card or sheet and the
 * parallel DOM, a long frame of React's -- follows this many frames into the
 * flight, so the first frames of the flight are on screen within a frame of
 * the tap.
 */
export const CHOICE = {
  routeAfterFrames: 2,
} as const

/**
 * The cluster a newcomer's first landing points at (#769): a soft ring of
 * light round its stars as drawn, while Murmi's bubble is up, so "this
 * cluster" is the one ringed even when the bubble docks away from it on a
 * phone. Drawn in the lit colour like the pointer's ring (#756), but wider
 * and stronger than it, and with a faint glow under the line. It pulses
 * gently with the recommended star's breath (`BREATHE`), and is still under
 * reduced motion (`pulseFrom` unused: the ring holds at full strength).
 */
export const LANDING_MARK = {
  /** The fine line's alpha at its strongest. */
  alpha: 0.9,
  /** The fine line's width, CSS px. */
  width: 2,
  /** The glow under it: this many times as wide, at this share of the line's alpha. */
  glowWide: 5,
  glowAlpha: 0.22,
  /** Room between the ring and the cluster's outermost star glyph, CSS px (the pointer's ring keeps 8). */
  pad: 12,
  /** At the pulse's faintest, this share of `alpha`. */
  pulseFrom: 0.55,
} as const

/**
 * The lighting moment's labels beside the star (#145, round three C14 of
 * #142): the flare's title and, with reduced motion, the still label. They
 * go below the star, else above, right or left of it, else slid along
 * below or above it -- the first place clear of the names at the screen's
 * edge ("Optics · Physics") -- and stay where they are while it stays clear.
 */
export const LIGHTING = {
  /** Room kept between a label and a name at the screen's edge, px. */
  edgeLabelClearancePx: 6,
  /** Room kept between a label and the layer's sides and top, px. */
  insetPx: 8,
  /** A label's top never comes lower than this far above the layer's bottom (the docked composer), px. */
  bottomReservePx: 48,
} as const

/**
 * The panorama's light (#137, round two A2 / A3 / A4 / C4 of #123). Far out
 * the sky should read as glowing nebulae grouped into galaxies, not as a
 * scatter of gold grains: lit stars there are small, dim dots, and the light
 * comes from each nebula's cloud -- brighter the larger its lit share (#117) --
 * and from each galaxy's haze, under one very faint, large name. All of it is
 * one continuous function of `pastPanorama` (the zoom over the farthest zoom):
 * the panorama look is whole at the farthest zoom and gives way as the zoom
 * passes it, so nothing pops. The numbers are a first set for the user to
 * tune in round three (#142).
 */
export const PANORAMA = {
  /** The panorama look is whole up to the first factor past the farthest zoom and gone by the second. */
  look: [1.02, 1.3] as Ramp,
  /**
   * A lit or in-progress star's dot on the panorama, as shares of its dot
   * zoomed in: smaller and dimmer, and without its glow, so the gold of a
   * lit nebula is its cloud's, not its grains'. The recommended star stays a
   * full glyph at every zoom.
   */
  litDot: { radius: 0.75, alpha: 0.7, glow: 0 },
  /** A ready or waiting star's dot on the panorama: a little quieter too, so the cloud carries the picture. */
  otherDot: { radius: 1, alpha: 0.95 },
  /**
   * Each nebula's cloud on the panorama: `base`, plus `lit` times its lit
   * share (zoomed in it is `NEBULA_GLOW`, render/galaxy.ts). A fully lit
   * nebula glows several times as bright as an unlit one.
   */
  nebulaGlow: { base: 0.16, lit: 0.34 },
  /** A galaxy's base tint (its haze under its nebulae) on the panorama: strong enough that a galaxy reads as one whole (zoomed in it is `GALAXY_HAZE_ALPHA`, 0.04). */
  galaxyHaze: 0.22,
  /**
   * The galaxy's name, very faint and large under its stars (A3), in the
   * subject's own name (the read model's, in the student's language). It is
   * whole on the panorama and fades out as the zoom passes it by `out`.
   * Its letters are `size` times the galaxy's width on screen (within
   * `minPx`..`maxPx`), spaced `tracking` ems apart, its middle `below` ems
   * under the galaxy's lowest star. A neighbour's name fades out as its
   * middle moves away from the view's (`aside`: its distance from the view's
   * centre as a share of the screen's width), so its cut-off letters never
   * linger at an edge. While a name is drawn at `keepClear` of its full ink
   * or more (its visibility, aside share and dimming; not its step back for
   * a hovered nebula, so a hover never moves other names), star and nebula
   * names keep off its letters: a box `inkHeight` ems tall around its
   * middle, `pad` px wider each side (`galaxyNameBoxes`).
   */
  galaxyName: {
    out: [1.1, 1.8] as Ramp,
    size: 0.085,
    minPx: 26,
    maxPx: 96,
    tracking: 0.42,
    weight: 300,
    below: 0.9,
    aside: [0.28, 0.5] as Ramp,
    keepClear: 0.35,
    inkHeight: 0.8,
    pad: 4,
  },
  /**
   * While a nebula is hovered or keyboard-focused (or chosen), its galaxy's
   * name steps back to `to` of its alpha (#143, round three A3 of #142), so
   * the big faint letters never compete with the focus ring and the nebula's
   * name pill; it eases there and back over `ms` (a hover that comes and
   * goes never blinks the name).
   */
  galaxyNameYield: { to: 0.3, ms: 260 },
  /**
   * A phone held upright (A4): the panorama starts one zoom step (`ZOOM.buttonStep`)
   * further out than a three-quarter view of the widest galaxy, so the whole
   * galaxy in view is on screen; its stars span at most this share of the width.
   * A landscape screen is unchanged.
   */
  portraitFit: 1.3 / ZOOM.buttonStep,
  /**
   * The galaxy haze is dithered (C4): drawn this faint, its whole gradient
   * spans only a dozen 8-bit alpha levels, which showed as vertical bands
   * between galaxies. Each pixel of the haze gets triangular noise of up to
   * ±`dither` of those drawn levels (painted once per sky, so it costs no frame).
   */
  dither: 1.5,
} as const

/** An sRGB colour, 0..255 per channel. */
export type Rgb = readonly [r: number, g: number, b: number]

/**
 * Each galaxy's base colour (#143, round three A5 of #142): a subject can be
 * told by hue alone -- mathematics blue-violet, physics cyan-blue, chemistry
 * warm amber -- all three muted, mid-light, inside the sky's blue-violet ..
 * silver .. gold range (#117 B2: no rainbow, no neon). The galaxy's haze, its
 * nebulae's clouds (each a small shift round it, `nebulaShade`) and its name
 * all take it. `name` is the name's ink, the base lifted towards white so the
 * letters read as light, drawn at the `--starmap-galaxy-name` alpha.
 *
 * Mirrors the `--starmap-galaxy-*` sky tokens (src/styles/brand-tokens.css;
 * a test keeps them equal). A subject not listed takes the next colour in
 * this order by its place on the band.
 */
export const GALAXY_COLOURS = {
  // 卡 136：学科色即它的行星色，base 为 --planet-<body>-base，name 为 --planet-<body>-light。
  math: { base: [214, 190, 142] as Rgb, name: [234, 219, 182] as Rgb },
  physics: { base: [207, 160, 119] as Rgb, name: [230, 205, 175] as Rgb },
  chemistry: { base: [217, 192, 140] as Rgb, name: [235, 221, 184] as Rgb },
  english: { base: [76, 125, 184] as Rgb, name: [134, 174, 218] as Rgb },
  german: { base: [192, 105, 74] as Rgb, name: [219, 150, 118] as Rgb },
} as const

/**
 * How far a nebula's own shade strays from its galaxy's base (#117 B2: each
 * nebula its own shade; #143: never so far that its subject is in doubt):
 * up to ±`hue` degrees of hue and ±`light` of lightness (0..1).
 */
export const NEBULA_SHADE = { hue: 9, light: 0.06 } as const

/**
 * How much of the panorama look is on: 1 at the farthest zoom, 0 once past
 * it (`PANORAMA.look`) -- and always gone where the knowledge lines come in
 * (`REVEAL.linesNear`, by `starPx`): a very wide screen's farthest zoom is
 * already that close, and lines, names and glyph rings are only ever drawn
 * on the zoomed-in light the contrast checks bound.
 */
export function panoramaLook(pastPanorama: number, starPx = 0): number {
  return (1 - ramp(pastPanorama, PANORAMA.look)) * (1 - ramp(starPx, REVEAL.linesNear))
}

/** A star's dot at `look` (0..1): its radius and alpha as shares of its dot zoomed in, and its glow. */
export function panoramaDot(lit: boolean, look: number): { radius: number; alpha: number; glow: number } {
  const quiet = lit ? PANORAMA.litDot : { ...PANORAMA.otherDot, glow: 1 }
  const mix = (to: number) => 1 + (to - 1) * look
  return { radius: mix(quiet.radius), alpha: mix(quiet.alpha), glow: mix(quiet.glow) }
}

/** A galaxy name's visibility, 0..1, by `pastPanorama`: whole far out, fading continuously as the zoom closes in. */
export function galaxyNameAlpha(pastPanorama: number): number {
  return 1 - ramp(pastPanorama, PANORAMA.galaxyName.out)
}

/** A smoothstep from 0 (at or below `from`) to 1 (at or above `to`): continuous, monotone, flat at both ends. */
export function ramp(value: number, [from, to]: Ramp): number {
  if (!(value > from)) return 0
  if (value >= to) return 1
  const t = (value - from) / (to - from)
  return t * t * (3 - 2 * t)
}

/** The glyph a star would be drawn at, unclamped (CSS px): the zoom as every reveal reads it. */
export function starPxFor(scale: number, spacing: number): number {
  return scale * spacing * 0.55
}

/** The zoom `k` at which a star's glyph is `glyph` px. */
export function kForGlyph(glyph: number, viewport: Viewport, bounds: Bounds, spacing: number): number {
  return glyph / (0.55 * baseScale(viewport, bounds) * Math.max(1e-9, spacing))
}

/**
 * How strongly a nebula's name is drawn: in by its radius on screen once past
 * the panorama (`pastPanorama`: the zoom over the farthest zoom), out as star
 * names take over.
 */
export function nebulaNameAlpha(radiusPx: number, starPx: number, pastPanorama: number): number {
  return ramp(radiusPx, REVEAL.nebulaNameIn) * ramp(pastPanorama, REVEAL.nebulaNamePastPanorama) * (1 - ramp(starPx, REVEAL.nebulaNameOut))
}

/** How strongly star names are drawn (the key stars'; the rest also by `restStarNameAlpha`). */
export function starNameAlpha(starPx: number): number {
  return ramp(starPx, REVEAL.starNameIn)
}

/** The share of its name an ordinary star (not a key star, not hovered) gets at this zoom (#138 B2). */
export function restStarNameAlpha(starPx: number): number {
  return ramp(starPx, REVEAL.starNamesRest)
}

/** Where star names reach: within `radius` px of the focus point, fading out over the last `feather` px. */
export function starNameReach(starPx: number, shorterSide: number): { radius: number; feather: number } {
  const { from, to, glyph, feather } = REVEAL.starNameReach
  return { radius: shorterSide * (from + (to - from) * ramp(starPx, glyph)), feather: shorterSide * feather }
}

/** A star name's share of its alpha at `distance` px from the focus point. */
export function reachFade(distance: number, reach: { radius: number; feather: number }): number {
  if (distance <= reach.radius - reach.feather) return 1
  if (distance >= reach.radius) return 0
  return (reach.radius - distance) / reach.feather
}

/**
 * The lines by zoom (#121's tiers, crossfaded instead of switched by layer):
 * `bridges` for the panorama's soft bridges between nebulae, `tiers[n]` for
 * tier n's star-to-star lines (index 0 unused).
 */
export function lineReveal(starPx: number): { bridges: number; tiers: [number, number, number, number, number] } {
  const near = ramp(starPx, REVEAL.linesNear)
  return { bridges: 1 - near, tiers: [0, near, near, ramp(starPx, REVEAL.linesWalked), ramp(starPx, REVEAL.linesLocked)] }
}

/** With a star chosen, how far the map has given way to it (dim behind, its own lines only). */
export function starFocusAmount(starPx: number): number {
  return ramp(starPx, REVEAL.starFocus)
}

export function skillAlpha(starPx: number): number {
  return ramp(starPx, REVEAL.skills)
}

export type ZoomBand = 'panorama' | 'nebula' | 'star'

/**
 * Which rough band the zoom is in -- a description only (the stage's
 * `data-zoom-band`, the docs), never a stop: under the near lines'
 * threshold the panorama, under star names' the nebula band, beyond the star band.
 */
export function zoomBand(starPx: number): ZoomBand {
  if (starPx < REVEAL.linesNear[0]) return 'panorama'
  if (starPx < REVEAL.starNameIn[0]) return 'nebula'
  return 'star'
}

/**
 * The view zoomed to `k` around the screen point `(x, y)`: the map point
 * under it stays under it. `y` is bounded as by a pan; on a ring `x` is not.
 */
export function zoomAround(view: View, k: number, x: number, y: number, viewport: Viewport, bounds: Bounds, wrap = 0): View {
  const before = transformOf(view, viewport, bounds)
  const mx = (x - before.ox) / before.scale
  const my = (y - before.oy) / before.scale
  return anchorAt(view, k, mx, my, x, y, viewport, bounds, wrap)
}

/** The view at zoom `k` that puts the map point `(mx, my)` at the screen point `(x, y)` (a pinch: zoom and pan at once). */
export function anchorAt(view: View, k: number, mx: number, my: number, x: number, y: number, viewport: Viewport, bounds: Bounds, wrap = 0): View {
  const scale = baseScale(viewport, bounds) * k
  return clampView(
    { ...view, k, cx: mx - (x - viewport.width * view.fx) / scale, cy: my - (y - viewport.height * view.fy) / scale },
    bounds,
    wrap,
  )
}
