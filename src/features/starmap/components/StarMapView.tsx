/*
 * The star map on screen (#47, #72): a canvas the engine draws, the parallel
 * DOM a screen reader and a keyboard use instead of it, and the controls
 * around it -- the subject switcher, where you are, zoom, the help star that
 * explains the glyphs.
 *
 * The canvas is hidden from assistive technology. Every star on screen is an
 * `<a>` placed over its glyph, blurred or not (the blur is visual only), in
 * course order: galaxy, then nebula, then `unit.order`; its text is the
 * star's name, learning state, progress and markers (#11 point 5). Stars are
 * Tab stops once they are big enough to pick (#134: by zoom, the same
 * threshold as a tap), and in the chosen nebula. A chosen star's card is
 * plain HTML and SVG: beside the map on a wide screen, a sheet along the
 * bottom on a phone (#139).
 *
 * The flight first (#139): a star or nebula chosen on the map is handed to
 * the engine at once, so its flight starts in the next frame; the route --
 * and with it the card, the sheet and the parallel DOM, which take React a
 * long frame to build -- follows `CHOICE.routeAfterFrames` frames later.
 *
 * Two keyboard orders, one rule each (#141): Tab follows the course (the
 * DOM's order); the arrow keys follow the map -- left and right along the
 * ring between nebulae, otherwise to the nearest star or nebula in that
 * direction (`view/keyboardOrder.ts`).
 *
 * What the glyphs mean and how to move (#141 B7, E5): a small pale-gold star
 * button opens them in a dialog (#146, #643). Since card 136's follow-ups it
 * stands bottom left, the zoom pair's mirror, and no key stays on the map; the
 * status strip top right keeps the streak and what is due, the top left is the
 * trail back (galaxy, subject, nebula), and the subjects are planets beside it.
 *
 * The zoom is continuous (#134): the wheel and trackpad scroll by how far
 * they scroll, the + / - keys and the overview's bottom right buttons by ×1.5, a pinch
 * and a double tap in the engine. In a constellation (#873) there are no zoom
 * buttons: once zoomed in past the whole of it, one button goes back to it.
 * The route follows what is chosen, never the zoom.
 *
 * A constellation opened (levels 2 and 3) is not the canvas come closer but
 * the ground of its planet (#859, `regionSurface/RegionSurface.tsx`), laid
 * over it. The canvas rests on the whole view underneath, so the way out finds
 * the map as it was; zoomed in on a constellation, that one's ground opens.
 * The first time in from the map it is landed on (`landing`), and the star's
 * card and Murmi's bubbles wait for that.
 * Only a sky without constellations (a fixture's, a bench's) still comes closer
 * on the canvas.
 */
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowUp, ChevronLeft, Flame, GalleryHorizontal, Minimize2, Minus, Plus, RotateCcw, Sparkles, X } from 'lucide-react'
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { useTranslation, type UseTranslationResponse } from 'react-i18next'
import { createPortal } from 'react-dom'
import { Link, useLocation, type To } from 'react-router-dom'
import { TOUCH_REACH } from '@/components/base/Button'
import { formattingLocale } from '@/i18n/languages'
import { useTopBarSlot } from '@/layouts/topBarSlot'
import { Fraction } from '@/components/common/Numerals'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { SubjectFold, subjectPlanet } from '@/features/starmap/components/PlanetSwitcher'
import { STAR_CARD_PLACE, StarCard } from '@/features/starmap/components/StarCard'
import { ConstellationIndex } from '@/features/starmap/components/ConstellationIndex'
import { ConstellationSearch, FIND_BUTTON } from '@/features/starmap/components/ConstellationSearch'
import type { JumpTarget } from '@/features/starmap/search/searchIndex'
import { StarSheet } from '@/features/starmap/components/StarSheet'
import { StarGlyph } from '@/features/starmap/components/StarGlyph'
import { nextStarOf, progressInOrder } from '@/features/starmap/constellation/regions'
import { ConstellationNav } from '@/features/starmap/components/ConstellationNav'
import { RegionHeading, regionMembers, withoutStar, type ZoomLevel } from '@/features/starmap/components/RegionShell'
import { subjectStepOf, useSubjectArrows, useSubjectStep } from '@/features/starmap/components/SubjectStep'
import { Carousel } from '@/features/starmap/components/CarouselCard'
import { ConstellationTree, type TreeMoments } from '@/features/starmap/components/ConstellationTree'
import { withWholeSky } from '@/features/starmap/junior/wholeSky'
import { nebulaLabel, starLabel } from '@/features/starmap/components/labels'
import { chainSteps } from '@/features/starmap/model/missingStars'
import { nebulaLinks } from '@/features/starmap/model/links'
import { animationFrameScheduler, StarMapEngine, type CarouselState, type FoundPath, type FrameScheduler, type NebulaDiscOnScreen, type StarOnScreen, type VisibleStar, type ZoomState } from '@/features/starmap/engine/starMapEngine'
import { LEARNING_STATES, nebulaCounts, orderedNebulae, orderedStars, shortNameOf, subjectOfNebula, type StarMap } from '@/features/starmap/model/starMap'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { createRenderer } from '@/features/starmap/render/createRenderer'
import { canvasText, horizonReach, horizonReachAt } from '@/features/starmap/render/constellations'
import { GALAXY_NAME_INK } from '@/features/starmap/render/galaxyNames'
import { STAR_INK } from '@/features/starmap/render/glyph'
import { LINK_INK } from '@/features/starmap/render/links'
import type { StarMapRenderer, StarMapTheme } from '@/features/starmap/render/types'
import type { ClusterPanels } from '@/features/starmap/view/camera'
import { nebulaDiscs } from '@/features/starmap/view/geometry'
import { arrowDirection, courseNebulae, nearestInDirection } from '@/features/starmap/view/keyboardOrder'
import { setLiveMap } from '@/features/starmap/liveMap'
import { hasGround } from '@/features/starmap/regionSurface/regionPlaces'
import { RegionSurface, type RegionSurfaceHandle } from '@/features/starmap/regionSurface/RegionSurface'
import { SurfaceLegend } from '@/features/starmap/regionSurface/SurfaceLegend'
import { groundLayout, groundReserve } from '@/features/starmap/regionSurface/groundReserve'
import { MotionAside, MotionGlide, MotionSwap, orderOf, settledBox, useRoomMark, type RoomMark } from '@/motion'
import { compactRoutes, isWide, nebulaFocusSpot, NEBULA_FOCUS_HEIGHT, outerTarget, pathForTarget, sheetBand, starHintSpot, starLinkSize, type LayerTarget, type StarCardFocus } from '@/features/starmap/view/layers'
import { bubbleKeepout, CAROUSEL, carouselSlot, CHOICE, CLUSTER_FRAME, SHEET, ZOOM } from '@/features/starmap/view/semanticZoom'
import { ringNeighbour, SKY_WRAP } from '@/features/starmap/view/sky'
import { cn } from '@/lib/utils'
import '@/features/starmap/starmap.css'

const THEME_FALLBACK: StarMapTheme = {
  sky: '#0A1020',
  atmosphere: 'rgba(120, 160, 255, 0.16)',
  lit: '#F2C572',
  litCore: '#FFF8EA',
  text: '#FFFFFF',
  textBody: 'rgba(255, 255, 255, 0.75)',
  textCaption: 'rgba(255, 255, 255, 0.65)',
  fontFamily: 'system-ui, sans-serif',
  links: LINK_INK,
}

/** The sky tokens as the canvas needs them, read where `data-surface="sky"` defines them. */
export function readTheme(element: Element): StarMapTheme {
  const style = getComputedStyle(element)
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback
  return {
    sky: read('--sky', THEME_FALLBACK.sky),
    atmosphere: read('--atmosphere', THEME_FALLBACK.atmosphere),
    lit: read('--lit', THEME_FALLBACK.lit),
    litCore: read('--lit-core', THEME_FALLBACK.litCore),
    text: read('--on-sky-text', THEME_FALLBACK.text),
    textBody: read('--on-sky-text-body', THEME_FALLBACK.textBody),
    textCaption: read('--on-sky-text-caption', THEME_FALLBACK.textCaption),
    textMuted: read('--on-sky-text-muted', THEME_FALLBACK.textCaption),
    fontFamily: read('--font-system', THEME_FALLBACK.fontFamily),
    galaxyName: read('--starmap-galaxy-name', GALAXY_NAME_INK),
    rim: read('--starmap-rim', STAR_INK.rim),
    ice: read('--starmap-ice', STAR_INK.ice),
    links: {
      recommended: read('--starmap-link-recommended', LINK_INK.recommended),
      inProgress: read('--starmap-link-in-progress', LINK_INK.inProgress),
      walked: read('--starmap-link-walked', LINK_INK.walked),
      waiting: read('--starmap-link-waiting', LINK_INK.waiting),
      bridge: read('--starmap-bridge', LINK_INK.bridge),
    },
  }
}

export type StarMapViewProps = {
  map: StarMap
  /** Fixture-backed route: label sample progress and keep chapter actions local. */
  demo?: boolean
  target: LayerTarget
  /** A path to a star found from Ask (#489), drawn over the lines; null or absent: none. */
  path?: FoundPath | null
  /** A star Murmi points at from a bubble (#593): drawn as a focused star is, picked out and named; null or absent: none. */
  marked?: string | null
  /** The cluster a newcomer's first landing points at (#769): ringed while Murmi's bubble is up; null or absent: none. */
  markCluster?: string | null
  /** A bubble stands beside a star of the carousel: the constellation tree, which would cover both, steps aside. */
  treeAside?: boolean
  /** Go to another layer's route. */
  onNavigate: (target: LayerTarget) => void
  /** Where a choice made on the map lands, asked before its flight takes off (#145 C6: a star waiting for its lighting, its nebula seen whole). */
  land?: (next: LayerTarget) => LayerTarget
  /** The first frame with the map on it is on screen. */
  onFirstFrame?: () => void
  /** One sky: at rest on the whole map, another galaxy is at the centre of the view (the header follows it). */
  onCentreGalaxy?: (subjectId: string) => void
  /** Foveated rendering; the phone bench switches it off (#44). Read once, when the canvas mounts. */
  foveate?: boolean
  /** For tests: the frame clock and the renderer. */
  scheduler?: FrameScheduler
  createRendererFor?: (canvas: HTMLCanvasElement) => StarMapRenderer
  /**
   * A star cluster chosen on the whole view (#747, ADR 0007): a tap or click
   * on it, or its link taken from the keyboard. The page opens the cluster's
   * route scene instead of flying in; zoomed in past the whole view, nebulae
   * and stars are chosen as before. Absent, the map flies in at every zoom.
   */
  onOpenCluster?: (clusterId: string, unitId?: string) => void
  /** In the status strip, after the streak and the score (card 136): the review reminder, told whether the stage is wide. */
  status?: (wide: boolean) => ReactNode
  /** "Show the tips again" in the help star's dialog: forgets this account's one-time tips. The dialog closes after it. */
  onReplayTips?: () => void
  /** Drawn above the canvas, below the controls: the lighting layer (#51), told where a star -- or, by its id, a nebula -- is drawn, and the way to have a star light up in its place (the engine's `ignite`). With the constellation tree over the canvas (`treeUp`), a star's place is its planet's there. */
  overlay?: (locate: (unitId: string) => StarOnScreen | null, watch: (listener: () => void) => () => void, ignite: (unitId: string, at: number | null) => void, treeUp: boolean) => ReactNode
  /** 卡 137：非空时镜头飞到这个星座区的第 2 级。 */
  focusRegionId?: string | null
  /** 卡 137：缩放级别变了（1 全景、2 星座、3 细看）。 */
  onZoomLevelChange?: (level: 1 | 2 | 3) => void
  /** 卡 137：第 2、3 级对准的星座区变了；回到第 1 级为 null。 */
  onRegionFocus?: (regionId: string | null) => void
  /**
   * 卡 138：跳到一个星座区（D 包的搜索与星座列表调用）。只给 regionId：转盘转到那座，停在第 1 级；
   * 带 unitId：拉近到那座并选中那颗星。跨学科时先换到那一科。
   */
  /** 卡 137：全景时把这个星座区移进画面（零进度学科的推荐星座）。 */
  aimRegionId?: string | null
  /** 卡 138 D：搜索与星座列表选中一项，页面负责切科、转盘与镜头。 */
  onJump?: (target: JumpTarget) => void
  /** 卡 138 A：转盘转到这个星座区（onJump 的落点）；at 变了就再转一次。 */
  turnTo?: { regionId: string; at: number } | null
  /** The constellation of a star waiting for its lighting moment: the carousel stands on it, unless `turnTo` asks for another. */
  waitingRegionId?: string | null
  /** The constellation tree picks this one, come over from another subject (#868). */
  treePick?: { id: string | null; at: number } | null
  onTreePicked?: () => void
  /** From the tree to a constellation or horizon chapter of another subject. */
  onTreeAcross?: (subjectId: string, id?: string) => void
  /** Which constellation is picked on the tree, its card open. */
  onTreePickChange?: (id: string | null) => void
  /** Murmi's guide is up (#787): nothing opens by itself. `tree`: it talks about the tree, which is shown; `room`: what its bubble takes of a phone's constellation. */
  guided?: { tree: boolean; room?: GuideRoom | null } | null
  /** The guide's stages, in the help star's panel; `close` shuts it. */
  guideMenu?: (close: () => void) => ReactNode
  /** The primary tier's way back to its path of five (#904), in place of the way to the galaxy while the whole subject is in view. */
  pathBack?: { to: To; onClick: (event: MouseEvent) => void }
}

/**
 * The canvas's pixels per CSS pixel: the screen's, but never over 2. A 3x
 * phone would fill 2.25 times the pixels of 2x for detail nobody can see on
 * a map of soft glows, and pay for it in every frame.
 */
export const MAX_PIXEL_RATIO = 2

export function canvasPixelRatio(): number {
  return Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1)
}

/**
 * The bands the page keeps over the canvas for its own controls, CSS px: the
 * trail, the planets and the status strip above; Ask's docked composer
 * below. The whole map fits between them.
 *
 * Below: 110 on a wide stage and 68 on a phone, kept from #643; the help star
 * (bottom left, 48 tall) and the zoom pair (bottom right, 92, in its 48 px
 * lane) stand there again since card 136's follow-ups.
 *
 * Above, on a wide stage: 76, or 12 px under the top as drawn (`topLine`, its
 * bottom measured from the stage's top, `--starmap-top-line`) when that is
 * lower -- the trail and its heading, or the planets over the status strip,
 * whichever reaches further down. On a phone the trail back and the strip
 * share a row over the planets and the count (card 139): `PHONE_TOP_BAND`.
 */
export function controlBands(wide: boolean, bottomInset = 0, demo = false, topLine = 0): { top: number; bottom: number } {
  const noticeHeight = demo ? DEMO_NOTICE_HEIGHT : 0
  return wide
    ? { top: Math.max(76 + noticeHeight, topLine > 0 ? topLine + TOP_LINE_GAP : 0), bottom: 110 + bottomInset }
    : { top: PHONE_TOP_BAND + noticeHeight, bottom: 68 + bottomInset }
}

/**
 * 卡 139：星座近景的星卡与底部输入框占的地方，交给画布取景（`clusterRoom`）。
 * 宽度来自样式变量 --starmap-card-width，和星卡本身同一套。第 2 级两侧原有的侧栏已去掉（卡 139 补），星座用满宽。
 */
export function clusterPanels(wide: boolean, bottomInset: number, style: Pick<CSSStyleDeclaration, 'getPropertyValue'>): ClusterPanels {
  const px = (name: string) => parseFloat(style.getPropertyValue(name)) || 0
  const card = wide ? STAR_CARD_PLACE.right + px('--starmap-card-width') : 0
  return { card: Math.round(card), inset: Math.round(bottomInset) }
}

/**
 * #873：手机第 2 级的路线占满页头与底部之间，两边都从画出来的量：页头连同「先学」胶囊的下沿，
 * 星座导航与它上面那枚帮助钮的上沿（`ClusterPanels.head`、`nav`）。还没排版（jsdom、页头还是第 1 级的）时不给。
 * 舞台很矮（手机横放）时页头底下没有地方：给出页头旁边、第一行控件与导航之间的那一块（`aside`），宽屏的布局也一样。
 */
export function zoneBand(stage: HTMLElement, wide: boolean, headBottom: number): Pick<ClusterPanels, 'head' | 'nav' | 'aside'> {
  const origin = stage.getBoundingClientRect()
  const nav = stage.querySelector('[data-constellation-nav]')?.getBoundingClientRect()
  // 左边：宽屏是路径，手机是星座页头；右边：宽屏是右上那一叠，手机到画布边。
  const boxes = (selector: string) => [...stage.querySelectorAll(selector)].map(settledBox).filter((box): box is DOMRect => box !== null && box.width > 0 && box.height > 0)
  const before = boxes(wide ? '[data-starmap-top-where] [data-starmap-where]' : '[data-starmap-phone-top] [data-region-heading]')
  const after = wide ? boxes('[data-starmap-top-tools] > *') : []
  if (origin.height < CLUSTER_FRAME.aside.belowPx && nav && nav.height > 0 && before.length > 0) {
    const left = Math.max(...before.map((box) => box.right)) - origin.left
    const right = Math.min(origin.right, ...after.map((box) => box.left)) - origin.left
    return { aside: { left: Math.round(left), right: Math.round(right), top: 0, bottom: Math.round(nav.top - origin.top) } }
  }
  if (wide) return {}
  const head = headBottom > 0 && before.length > 0 ? headBottom : undefined
  if (!nav) return { head }
  if (nav.height === 0) return { head }
  // 帮助圆钮停在导航上方；星卡收起时它还在往下落，所以按停稳的位置算，不量它这一刻在哪。
  // 矮的竖屏上它在右上角（`helpUp`），不占底下。
  const help = Math.max(0, ...boxes('[data-starmap-help-corner]:not([data-help-up])').map((box) => box.height + ZOOM_FLOOR_GAP))
  return { head, nav: Math.ceil(origin.bottom - nav.top + help) }
}

/** Where Murmi's guide bubble is docked in a phone's constellation (#787), and how tall it is. */
export type GuideRoom = { at: 'header' | 'composer' | 'sheet' | 'help'; height: number }

/**
 * #787：引导气泡算页头或底部控件的一份。给出它留下的上沿（从舞台顶量）与下沿（从舞台底量），和它自己占的那一条。
 */
export function guideBand(stage: HTMLElement, room: GuideRoom, bottomInset: number, headBottom: number): { guide: { top: number; bottom: number }; own: { y0: number; y1: number } } {
  const origin = stage.getBoundingClientRect()
  const gap = CLUSTER_FRAME.phone.guideGapPx
  const nav = stage.querySelector('[data-constellation-nav]')?.getBoundingClientRect()
  const sheet = sheetBand(bottomInset) - SHEET.clearancePx
  const corner = stage.querySelector('[data-starmap-help-corner]:not([data-help-up])')?.getBoundingClientRect()
  if (room.at === 'header' || (room.at === 'help' && !corner)) {
    const top = headBottom + gap
    return { guide: { top: top + room.height, bottom: Math.ceil(nav && nav.height > 0 ? origin.bottom - nav.top : sheet) }, own: { y0: top, y1: top + room.height } }
  }
  const under = room.at === 'sheet' ? sheet : room.at === 'help' && corner ? origin.bottom - corner.top : bottomInset
  const bottom = Math.ceil(under + gap + room.height)
  return { guide: { top: headBottom, bottom }, own: { y0: origin.height - bottom, y1: origin.height - bottom + room.height } }
}

/**
 * The two bottom corners' controls, the help star bottom left and the zoom pair bottom right
 * (card 136 follow-ups), and what can cover their corners: the phone's carousel card (full
 * width), the constellation bar of a close-up, the phone's star sheet and its open lighthouse
 * drawer (not the wide panel, which grows out of those very buttons; put aside, the drawer is gone
 * at once for them too, as focus goes back to its button: its copy on the way out is no floor; nor is
 * the tree of the subject just left). Whichever of
 * them reaches into a control's lane, the control stands 8 px over the highest; none does, it
 * keeps its place over the docked composer. Set on the element, not in state: it follows the
 * sheet and the card as they move, measured with the canvas keep-outs.
 */
const ZOOM_FLOORS = '[data-carousel-card], [data-constellation-nav], [data-star-sheet], [data-star-sheet] > *, [data-starmap-overlay]:not([data-constellation-tree]) > [data-motion-copy]:not([data-lighthouse-guide]), [data-lighthouse-drawer]:not([data-motion-copy])'
const ZOOM_FLOOR_GAP = 8
/** The onboarding cards over the map, and the stage width under which one reaches the pair's lane (`CARD_BAND`). */
const ONBOARDING_CARDS = '[data-about-you], [data-first-question]'
const CARD_REACHES_CORNER = 560

/** 卡 139 补：角上按钮、底部轮播卡离行星地平线（它们底下那段弧）至少这么远，CSS px；轮播卡用同值的 --space-12。 */
export const HORIZON_GAP = 12

/**
 * `horizon`：画布上画着行星地平线（全景，第 1 级）时为真，按钮还要停在它们正下方那段弧之上 `HORIZON_GAP`。
 * 弧正中最高、往两边低：量按钮靠舞台中间那一边底下的弧高（`horizonReachAt`，与画地平线同一个圆）。
 */
export function placeCornerControl(stage: HTMLElement, pair: HTMLElement | null, horizon = false) {
  if (!pair) return
  pair.style.bottom = ''
  pair.style.visibility = ''
  const origin = stage.getBoundingClientRect()
  const lane = pair.getBoundingClientRect()
  if (!(lane.width > 0)) return
  // An onboarding card on a narrow stage reaches across the corner (`CARD_BAND`): the control steps
  // aside while it is up rather than squeeze the card into the room over it (a pinch still zooms).
  if (origin.width < CARD_REACHES_CORNER && stage.querySelector(ONBOARDING_CARDS)) {
    pair.style.visibility = 'hidden'
    return
  }
  let floor = 0
  for (const element of stage.querySelectorAll<HTMLElement>(ZOOM_FLOORS)) {
    // In what only fades any more (the carousel, left): no floor. The sheet's copy, straight in its overlay, still is.
    const copy = element.closest('[data-motion-copy]')
    if (copy && !copy.parentElement?.matches('[data-starmap-overlay]')) continue
    const box = element.getBoundingClientRect()
    // A floor rises from the bottom: one that reaches the stage's top is not one (nor are boxes not laid out).
    if (box.top <= origin.top) continue
    if (box.width > 0 && box.height > 0 && box.left < lane.right && box.right > lane.left && box.bottom > lane.top) floor = Math.max(floor, origin.bottom - box.top)
  }
  // 卡 139 补：地平线上面那条线，按钮底下的弧最高处之上 HORIZON_GAP。
  const over = horizon
    ? Math.max(
        horizonReachAt(lane.left - origin.left, origin.width, origin.height),
        horizonReachAt(lane.right - origin.left, origin.width, origin.height),
      ) + HORIZON_GAP
    : 0
  const need = Math.max(floor > 0 ? floor + ZOOM_FLOOR_GAP : 0, over)
  // Where the CSS puts it (over the composer) is high enough: it stays there.
  if (need <= origin.bottom - lane.bottom) return
  const bottom = Math.ceil(need)
  pair.style.bottom = `${bottom}px`
  // No room left under the top line (a sheet pulled all the way up): out of the way until it settles.
  const topLine = parseFloat(getComputedStyle(stage).getPropertyValue('--starmap-top-line')) || 0
  // (Only a floor pushes it that far: the horizon lifts it a few px at most.)
  if (floor > 0 && origin.height - bottom - lane.height < topLine) pair.style.visibility = 'hidden'
}

/**
 * How high a floor under the zoom pair may reach (viewport px) and still leave it, and the column beside it
 * (`stackOverCorner`), room under the top line, whichever is taller: over this `placeCornerControl` hides them.
 * The pair goes up in whole pixels, so the pixel its `ceil` may take is left too. Null with no pair laid out.
 */
export function cornerCeiling(stage: HTMLElement, pair: HTMLElement | null, column: HTMLElement | null): number | null {
  const own = pair?.getBoundingClientRect().height ?? 0
  if (!(own > 0)) return null
  const tall = Math.max(own, column?.getBoundingClientRect().height ?? 0)
  const origin = stage.getBoundingClientRect()
  const topLine = parseFloat(getComputedStyle(stage).getPropertyValue('--starmap-top-line')) || 0
  return origin.bottom + ZOOM_FLOOR_GAP - Math.floor(origin.height - tall - topLine)
}

/** 角上叠放的按钮（星座树的「一次看一座」在缩放这一对之上）彼此隔这么远，CSS px。 */
export const CORNER_STACK_GAP = 10

/**
 * 卡 140：星座树的「一次看一座」按钮叠在缩放这一对正上方，同一条竖道，隔 `CORNER_STACK_GAP`。
 * 缩放那一对先由 `placeCornerControl` 摆好（地平线、底部的卡与面板），这里跟着它走；它让开时这个也让开。
 * 正上方到了顶栏底下、放不下时（矮手机，或灯塔抽屉把那一对顶得很高），改放在那一对左边、与它顶边对齐；
 * 比那一对高时改为底边对齐：那一对底下的面板，它也不伸进去。
 *
 * 回答它在左边时多占了树右侧多宽（在正上方是 0），树的轨道让出这一条（`ConstellationTree` 的 `aside`）：
 * 树会滚动，哪一座都可能滚到按钮底下，不能只看此刻压没压到。看不出来时（没摆、都让开了）是 null。
 */
export function stackOverCorner(stage: HTMLElement, control: HTMLElement | null, under: HTMLElement | null): number | null {
  if (!control) return null
  control.style.bottom = ''
  control.style.right = ''
  control.style.visibility = ''
  if (!under) return null
  if (under.style.visibility === 'hidden') {
    control.style.visibility = 'hidden'
    return null
  }
  const below = under.getBoundingClientRect()
  if (!(below.height > 0)) return null
  const origin = stage.getBoundingClientRect()
  control.style.bottom = `${Math.ceil(origin.bottom - below.top + CORNER_STACK_GAP)}px`
  const box = control.getBoundingClientRect()
  const topLine = parseFloat(getComputedStyle(stage).getPropertyValue('--starmap-top-line')) || 0
  if (box.top - origin.top >= topLine) return 0
  control.style.bottom = `${Math.ceil(origin.bottom - Math.min(below.top + box.height, below.bottom))}px`
  control.style.right = `${Math.ceil(origin.right - below.left + CORNER_STACK_GAP)}px`
  return Math.ceil(box.width + CORNER_STACK_GAP)
}

/**
 * 星座树的上下沿，CSS px。宽屏一直铺到舞台顶下 `wideTop`：标题和返回只占两个角（`corners`，旁边留 `aside`、下面留
 * `under`），中间不空着。手机顶栏占满一行，树从它量到的下沿再下 `phoneTop` 开始；
 * 引导的气泡停在那里时，树从气泡身后（控件带）开始，气泡上面不露出半行名字。
 */
const TREE_BAND = { wideTop: 8, phoneTop: 8, wideBottom: 40, aside: 16, under: 8 } as const

/** 卡 139：手机顶栏三行（返回与工具、学科切换、点亮数）下沿再留一点，CSS px。 */
export const PHONE_TOP_BAND = 144

/**
 * 星图舞台上的层（同在 Ask 页面那个 isolate 的层叠上下文里）：画布之上的浮层——星座名与进度、轮播卡、
 * 角上按钮、入门卡片——在 z-10；顶栏（返回、学科切换、工具）在 z-20，学科菜单展开时盖在它们上面；
 * 帮助对话框也在 z-20，排在 DOM 后面所以盖过顶栏；搜索在 z-30。
 */
export const TOP_LINE_LAYER = 'z-20'

/** 卡 137：画布上的名字离盖在上面的面板至少这么远，CSS px。 */
export const KEEP_OUT_PAD = 6

/** The room under a wide stage's top line, CSS px: the map and the onboarding cards (`onboarding/cardBand.ts`) start this far under it. */
export const TOP_LINE_GAP = 12

/**
 * The design preview's "Demo" line across the top of the stage, CSS px. The
 * stage hands it to what it draws as `--starmap-notice-height` (unset, so 0,
 * on a real map): the top line sits under it, and so do the onboarding cards
 * (`onboarding/cardBand.ts`, #625). The stage hands them the wide top line's
 * measured bottom as `--starmap-top-line` too (see `controlBands`).
 */
export const DEMO_NOTICE_HEIGHT = 32

/** What the canvas is asked for while a constellation's ground lies over it. */
const WHOLE_VIEW: LayerTarget = { layer: 'map' }

/** Whether `target` is in an element inside `stage` that has more to scroll than it shows. */
function scrollsInStage(target: EventTarget | null, stage: Element): boolean {
  for (let node = target instanceof Element ? target : null; node && node !== stage; node = node.parentElement) {
    if (node.scrollHeight <= node.clientHeight) continue
    const { overflowY } = getComputedStyle(node)
    if (overflowY === 'auto' || overflowY === 'scroll') return true
  }
  return false
}

/**
 * What the glyphs mean, how to move, and the keyboard's two orders (#141 B7,
 * E5): the help dialog behind the help star (#146, #643).
 */
function LegendBody({ t }: { t: UseTranslationResponse<'starmap', undefined>['t'] }) {
  return (
    <>
      <LegendKey t={t} />
      <h3 className="m-0 text-[13px] font-semibold text-on-sky">{t('legend.howLabel')}</h3>
      <LegendHow t={t} />
    </>
  )
}

/** The glyphs and what they mean: read on every visit, so always open. */
function LegendKey({ t }: { t: UseTranslationResponse<'starmap', undefined>['t'] }) {
  return (
    <>
      <ul className="m-0 flex list-none flex-wrap items-center gap-x-4 gap-y-1 p-0">
        {LEARNING_STATES.map((state) => (
          <li key={state} className="inline-flex items-center gap-1.5 text-[13px] text-[color:var(--on-sky-text-body)]">
            <StarGlyph state={state} size={18} />
            {t(`state.${state}`)}
          </li>
        ))}
        <li className="inline-flex items-center gap-1.5 text-[13px] text-[color:var(--on-sky-text-body)]">
          <StarGlyph state="ready" size={18} recommended />
          {t('marker.recommended')}
        </li>
        <li className="inline-flex items-center gap-1.5 text-[13px] text-[color:var(--on-sky-text-body)]">
          <StarGlyph state="lit" size={18} reviewDue />
          {t('legend.reviewDue')}
        </li>
      </ul>
    </>
  )
}

/** How to move (#141 B7), and the keyboard's two orders (#141 E5). Read once. */
function LegendHow({ t }: { t: UseTranslationResponse<'starmap', undefined>['t'] }) {
  return (
    <>
      <p className="m-0 text-[13px] text-[color:var(--on-sky-text-body)]" data-legend-pointer>{t('legend.pointer')}</p>
      {/* What a tap does from far out and up close, and that any star may be opened (#756). */}
      <p className="m-0 text-[13px] text-[color:var(--on-sky-text-body)]" data-legend-choose>{t('legend.choose')}</p>
      <p className="m-0 text-[13px] text-[color:var(--on-sky-text-body)]" data-legend-keys>{t('legend.keys')}</p>
    </>
  )
}

const OVERLAY_LINK =
  'inline-flex min-h-11 items-center text-on-sky hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

export function StarMapView({ map, demo = false, target, path, marked, markCluster, treeAside = false, onNavigate, land, onFirstFrame, onCentreGalaxy, onOpenCluster, foveate, scheduler, createRendererFor, overlay, status, onReplayTips, focusRegionId, onZoomLevelChange, onRegionFocus, aimRegionId, onJump, turnTo, waitingRegionId, treePick, onTreePicked, onTreeAcross, onTreePickChange, pathBack, guided = null, guideMenu }: StarMapViewProps) {
  const { t, i18n } = useTranslation('starmap')
  // The map's own links keep the query (`?points=`, the dev switches), as its
  // navigation does: a switch must hand the engine the same sky (#123).
  const { search: fullSearch, state: arrival, key: arrivalKey } = useLocation()
  // 卡 137：星座区地址上的 ?star= 只属于那个地址，别的链接不带走。
  const search = withoutStar(fullSearch)
  const here = (path: string) => path + search
  const reducedMotion = usePrefersReducedMotion()
  const stageRef = useRef<HTMLDivElement>(null)
  const watchers = useRef(new Set<() => void>())
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<StarMapEngine | null>(null)
  // Ask comes beside the map or leaves: the page area and the picture of how it was meet on the chosen star.
  const drawnRef = useRef<(() => void) | null>(null)
  const [mark] = useState<RoomMark>(() => ({
    over: () => stageRef.current,
    all: () => engineRef.current?.starsOnScreen() ?? new Map(),
    chosen: () => {
      const engine = engineRef.current
      // Still drawn for the width it had: not where it will be.
      return engine && engine.width === stageRef.current?.clientWidth ? engine.chosenStar : null
    },
    at: (unitId) => engineRef.current?.starOnScreen(unitId) ?? null,
    watch: (drawn) => {
      drawnRef.current = drawn
      return () => {
        if (drawnRef.current === drawn) drawnRef.current = null
      }
    },
  }))
  useRoomMark(mark)
  const [visible, setVisible] = useState<{ stars: VisibleStar[]; glyph: number; nebulae: NebulaDiscOnScreen[]; focus: StarOnScreen | null; zoom: ZoomState }>({
    stars: [],
    glyph: 12,
    nebulae: [],
    focus: null,
    zoom: { starPx: 0, band: 'panorama', atMin: true, atMax: false, pickable: false, wholeView: true, level: 1, percent: 0, beyond: false },
  })
  const cardRef = useRef<HTMLDivElement>(null)
  // The phone's star sheet at rest: how tall (#139). The way back to the star sits above it.
  const [sheetRest, setSheetRest] = useState<number>(SHEET.collapsedPx)
  const [hint, setHint] = useState<ReturnType<typeof starHintSpot>>(null)
  const [stageSize, setStageSize] = useState({ width: 0, height: 0, bottomInset: 0, card: 0 })
  const [wide, setWide] = useState(true)
  const [announcement, setAnnouncement] = useState('')
  const [focusPill, setFocusPill] = useState<{ id: string; width: number; height: number } | null>(null)
  // The phone's help dialog: the legend's words behind the help star (#146).
  const [helpOpen, setHelpOpen] = useState(false)
  // The zoom pair bottom right and the help star bottom left: lifted over whatever covers their corner (`placeCornerControl`).
  const zoomPairRef = useRef<HTMLDivElement>(null)
  const helpCornerRef = useRef<HTMLDivElement>(null)
  const viewToggleRef = useRef<HTMLDivElement>(null)
  /** How much more of the tree's right the view toggle takes, beside the zoom pair (`stackOverCorner`). */
  const [toggleAside, setToggleAside] = useState(0)
  // Murmi's lighthouse button joins this corner column (the tree portals it in here).
  const [cornerSlot, setCornerSlot] = useState<HTMLDivElement | null>(null)
  // 卡 138 D 补：应用顶部导航那一行留给星图的位置（铃铛左边），搜索放那里。
  const topBarSlot = useTopBarSlot()
  // A wide stage's top line as drawn: its bottom, CSS px from the stage's top
  // (0 on a phone, or before it is measured). See `controlBands`.
  const topLineRef = useRef<HTMLDivElement>(null)
  // The wide top right's stack, folded away while a star's card is open (card 136 follow-up).
  const topToolsRef = useRef<HTMLDivElement>(null)
  const regionHeadingRef = useRef<HTMLDivElement>(null)
  // Whether the keyboard was last in that stack (its dialogs, portalled, count: React's focus events follow the tree).
  const stackFocused = useRef(false)
  // The control in the stack a card was opened from, for the focus to go back to when the card closes.
  const stackOpener = useRef<HTMLElement | null>(null)
  // The wide trail (the way back, and the crumbs in a nebula): the open subject row stops short of it.
  const trailRef = useRef<HTMLDivElement>(null)
  const foldRoom = useCallback(() => {
    const box = trailRef.current?.getBoundingClientRect()
    return box && box.width > 0 ? box.right : null
  }, [])
  const [topLine, setTopLine] = useState(0)
  // How far the wide top line's two sides reach in from the stage's edges: the tree has the middle between them.
  const [topSides, setTopSides] = useState({ left: 0, right: 0 })
  const guideRoom = guided?.room ?? null
  const guideRoomNow = useRef(guideRoom)
  useLayoutEffect(() => {
    guideRoomNow.current = guideRoom
  })
  const topLineNow = useRef(0)
  const remeasure = useRef<(() => void) | null>(null)

  // Keep the latest callbacks without rebuilding the engine.
  const navigateRef = useRef(onNavigate)
  const firstFrameRef = useRef(onFirstFrame)
  const centreRef = useRef(onCentreGalaxy)
  const openClusterRef = useRef(onOpenCluster)
  const zoomLevelRef = useRef(onZoomLevelChange)
  const regionFocusRef = useRef(onRegionFocus)
  useLayoutEffect(() => {
    navigateRef.current = onNavigate
    firstFrameRef.current = onFirstFrame
    centreRef.current = onCentreGalaxy
    openClusterRef.current = onOpenCluster
    zoomLevelRef.current = onZoomLevelChange
    regionFocusRef.current = onRegionFocus
  })
  /**
   * On the whole view, a cluster chosen opens its route scene (#747): whether it did. Reads refs only, so the engine may keep it.
   * `unitId`: on that star (the carousel's primary button).
   */
  const openCluster = (clusterId: string, unitId?: string) => {
    const open = openClusterRef.current
    if (!open || !engineRef.current?.zoom.wholeView) return false
    open(clusterId, unitId)
    return true
  }

  const stars = useMemo(() => orderedStars(map), [map])
  // The steps of a found path's main chain (#489), by unit id: the parallel DOM says which step a star is.
  const pathSteps = useMemo(() => {
    const steps = path ? chainSteps(path.edges, path.target) : []
    return new Map(steps.map((unitId, k) => [unitId, { step: k + 1, total: steps.length }]))
  }, [path])
  const nebulae = useMemo(() => orderedNebulae(map).filter((n) => stars.some((s) => s.nebulaId === n.topicId)), [map, stars])
  // The lines between nebulae carry meaning, so the parallel DOM says them too.
  const relatedTo = useMemo(() => {
    const names = new Map(nebulae.map((n) => [n.topicId, n.name]))
    const order = new Map(nebulae.map((n, i) => [n.topicId, i]))
    const related = new Map<string, string[]>()
    for (const link of nebulaLinks(map)) {
      related.set(link.a, [...(related.get(link.a) ?? []), link.b])
      related.set(link.b, [...(related.get(link.b) ?? []), link.a])
    }
    const byOrder = (a: string, b: string) => (order.get(a) ?? 0) - (order.get(b) ?? 0)
    return new Map([...related].map(([id, others]) => [id, others.sort(byOrder).map((other) => names.get(other) ?? other)]))
  }, [map, nebulae])
  const nebulaText = (nebula: (typeof nebulae)[number]) => {
    const related = relatedTo.get(nebula.topicId)
    const base = nebulaLabel(t, nebula, stars)
    return related?.length ? t('nebula.related', { base, list: related.join(', ') }) : base
  }
  const subjectId = map.subject.subjectId
  // 卡 137：全景 1 级，对准星座区 2 级，选中一颗星 3 级。
  const routeLevel: ZoomLevel = target.layer === 'map' ? 1 : target.layer === 'nebula' ? 2 : 3
  // 卡 137：外壳的级别以画布为准（滚轮、双指、按钮都算）；对准星座飞过去的途中至少是第 2 级，选中的星是第 3 级。
  const [canvasLevel, setCanvasLevel] = useState<ZoomLevel | null>(null)
  const [canvasRegion, setCanvasRegion] = useState<string | null>(null)
  const figuredSky = Boolean(map.figures?.length)
  const level: ZoomLevel =
    !figuredSky || canvasLevel === null ? routeLevel : target.layer === 'map' ? canvasLevel : target.layer === 'star' ? 3 : canvasLevel === 1 ? 2 : canvasLevel
  // 卡 137：换学科的读屏播报。卡 138 A：第 1 级左右方向键转转盘，转到头才换学科。
  const subjectStep = useSubjectStep(map)
  const turn = useCallback((dir: 1 | -1) => engineRef.current?.turn(dir), [])
  useSubjectArrows(level === 1 && stars.length > 0, turn)
  const [carousel, setCarousel] = useState<CarouselState | null>(null)
  const carouselCardRef = useRef<HTMLDivElement>(null)
  const [carouselRoom, setCarouselRoom] = useState<number>(CAROUSEL.cardPx)
  // 卡 138 补：正中星座上方标题块的高度，量到之前 0。
  const [carouselTitle, setCarouselTitle] = useState(0)
  const carouselTitleRef = useRef<HTMLDivElement>(null)
  const [landingBand, setLandingBand] = useState<{ y0: number; y1: number } | null>(null)
  const stepDir = subjectStepOf(arrival)

  // A constellation opened stands on its planet's ground (#859): the canvas under it is asked for the whole view only.
  const groundId = target.layer !== 'map' && hasGround(map, target.nebulaId) ? target.nebulaId : null
  const canvasTarget = groundId === null ? target : WHOLE_VIEW
  const surfaceUp = groundId !== null && stageSize.width > 0
  // Opened by its address, the ground is there as soon as the stage is measured, before the first paint: that is no change to
  // show, so what comes and goes with it starts afresh then (its `key`) and has no entrance.
  const [openedOnGround] = useState(groundId !== null)
  const settled = openedOnGround && stageSize.width === 0 ? 'unmeasured' : 'measured'
  const surfaceRef = useRef<RegionSurfaceHandle>(null)
  // The way down is shown once for each constellation, coming in from the map: not on an address opened or read again, not
  // from one constellation to the next, and not where a star is about to be lit.
  const [stood, setStood] = useState(groundId)
  const [visited, setVisited] = useState<ReadonlySet<string>>(() => new Set(groundId === null ? [] : [groundId]))
  const [descent, setDescent] = useState<'none' | 'flying' | 'landed'>('none')
  if (groundId !== stood) {
    setStood(groundId)
    if (groundId !== null && !visited.has(groundId)) setVisited(new Set([...visited, groundId]))
    const lightsUp = groundId !== null && (waitingRegionId === groundId || (target.layer === 'nebula' && Boolean(target.whole?.star)))
    if (groundId === null) setDescent('none')
    else if (stood === null) setDescent(!visited.has(groundId) && !lightsUp ? 'flying' : 'none')
  }
  const descending = surfaceUp && descent === 'flying'
  const groundNow = useRef(groundId)
  useLayoutEffect(() => {
    groundNow.current = groundId
  })
  // The level the page around the canvas is at, once its effects have run too: whoever waits for the screen knows by then.
  const levelShown = useRef<ZoomLevel>(1)
  useEffect(() => {
    levelShown.current = canvasLevel ?? 1
  })

  // Under the constellation tree or a constellation's ground (#983): set below, once it is known.
  const covered = useRef(false)
  const syncPausedRef = useRef<(() => void) | null>(null)

  // The engine lives as long as the canvas.
  useEffect(() => {
    const canvas = canvasRef.current
    const stage = stageRef.current
    if (!canvas || !stage) return
    const engine = new StarMapEngine({
      renderer: createRendererFor ? createRendererFor(canvas) : createRenderer(canvas),
      theme: readTheme(stage),
      reducedMotion,
      foveate,
      // One sky (#119) whenever the map says which galaxy each nebula is in.
      galaxy: true,
      scheduler,
      onRequestTarget: (next) => chooseRef.current(next),
      // A chosen star lists no stars, but says where its star is: panned away, a hint points back (#132).
      onVisibleChange: (list, glyph, discs, zoom) => {
        setVisible({ stars: list, glyph, nebulae: discs, focus: engine.focusedStarOnScreen, zoom })
        for (const listener of [...watchers.current]) listener()
      },
      onFirstFrame: () => firstFrameRef.current?.(),
      onDrawn: () => drawnRef.current?.(),
      onCentreGalaxy: (id) => centreRef.current?.(id),
      onOpenCluster: openCluster,
      onZoomLevelChange: (level) => {
        setCanvasLevel(level)
        zoomLevelRef.current?.(level)
      },
      onRegionFocus: (regionId) => {
        setCanvasRegion(regionId)
        regionFocusRef.current?.(regionId)
      },
      onCarousel: setCarousel,
    })
    engineRef.current = engine

    // Follow the page area's own size, not the window's: it narrows when the
    // Ask panel opens beside it (#49).
    const measure = () => {
      const rect = stage.getBoundingClientRect()
      const isWideNow = isWide({ width: rect.width, height: rect.height })
      const style = getComputedStyle(stage)
      const bottomInset = parseFloat(style.getPropertyValue('--page-bottom-inset')) || 0
      // 行星地平线正中的高度，底部的轮播卡停在它之上（CarouselCard）。
      stage.style.setProperty('--starmap-horizon', `${Math.ceil(horizonReach(Math.round(rect.height)))}px`)
      // On a phone a chosen star is framed above its collapsed sheet (#139).
      engine.setViewport(Math.round(rect.width), Math.round(rect.height), canvasPixelRatio(), {
        ...controlBands(isWideNow, bottomInset, demo, topLineNow.current),
        sheet: isWideNow ? undefined : sheetBand(bottomInset),
        panels: {
          ...clusterPanels(isWideNow, bottomInset, style),
          ...zoneBand(stage, isWideNow, topLineNow.current),
          ...(guideRoomNow.current && !isWideNow ? { guide: guideBand(stage, guideRoomNow.current, bottomInset, topLineNow.current).guide } : {}),
        },
      })
      setWide(isWideNow)
      setStageSize({ width: Math.round(rect.width), height: Math.round(rect.height), bottomInset, card: clusterPanels(isWideNow, bottomInset, style).card })
    }
    measure()
    remeasure.current = measure
    const observer = new ResizeObserver(measure)
    observer.observe(stage)

    // The pixel ratio changes when the window moves to another screen or the
    // page is zoomed; a size observer does not see it. Watch the ratio itself.
    let ratioQuery: MediaQueryList | null = null
    const onRatio = () => {
      measure()
      watchRatio()
    }
    const watchRatio = () => {
      ratioQuery?.removeEventListener?.('change', onRatio)
      ratioQuery = typeof window.matchMedia === 'function' ? window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`) : null
      ratioQuery?.addEventListener?.('change', onRatio)
    }
    watchRatio()

    const onWheel = (event: WheelEvent) => {
      // The ground of a constellation does not zoom, and nor does the page.
      if (groundNow.current !== null) {
        if (event.ctrlKey) event.preventDefault()
        return
      }
      // Over something on the map that scrolls -- "About you" on a short screen (#625) --
      // the wheel scrolls it; a pinch still zooms.
      if (!event.ctrlKey && scrollsInStage(event.target, stage)) return
      const rect = stage.getBoundingClientRect()
      // Trackpad pinch arrives as a ctrl+wheel; both zoom the map, not the page,
      // by as far as they scrolled (#134), around the pointer.
      event.preventDefault()
      const unit = event.deltaMode === 1 ? ZOOM.wheelLinePx : event.deltaMode === 2 ? ZOOM.wheelPagePx : 1
      // 卡 137：触控板横滑交给引擎（第 1 级换学科，近处平移）。
      if (!event.ctrlKey && Math.abs(event.deltaX) > Math.abs(event.deltaY)) engine.swipeBy(event.deltaX * unit)
      else engine.wheelBy(event.deltaY * unit * (event.ctrlKey ? ZOOM.pinchWheelBoost : 1), event.clientX - rect.left, event.clientY - rect.top)
    }
    stage.addEventListener('wheel', onWheel, { passive: false })

    // Nothing moves by itself while the map cannot be used: an ancestor is
    // `inert` (the phone's Ask sheet is open, #49), the tab is hidden, or the
    // constellation tree or a constellation's ground covers the canvas (#983).
    // Paused, a flight, a zoom and a lighting still play out; what loops
    // (the breath, the flowing lines, the light along a route) waits.
    const syncPaused = () => {
      engine.setPaused(Boolean(stage.closest('[inert]')) || document.hidden || covered.current)
      for (const listener of [...watchers.current]) listener()
    }
    syncPausedRef.current = syncPaused
    const inertWatch = new MutationObserver(syncPaused)
    for (let node: Element | null = stage; node; node = node.parentElement) {
      inertWatch.observe(node, { attributes: true, attributeFilter: ['inert'] })
    }
    document.addEventListener('visibilitychange', syncPaused)
    syncPaused()
    const release = setLiveMap({
      // Under a constellation's ground the canvas goes back to the whole view unseen: no way to anywhere.
      moving: () => groundNow.current === null && (engine.flying || engine.zoomLevel !== levelShown.current || Boolean(treeMoments.current?.turning())),
    })

    return () => {
      syncPausedRef.current = null
      release()
      ratioQuery?.removeEventListener?.('change', onRatio)
      document.removeEventListener('visibilitychange', syncPaused)
      inertWatch.disconnect()
      stage.removeEventListener('wheel', onWheel)
      observer.disconnect()
      remeasure.current = null
      engine.destroy()
      engineRef.current = null
    }
    // The engine is built once per canvas; data, target and motion arrive below.
  }, [])

  // 卡 137：盖在画布上的面板（侧栏、提示、公告），量出来交给画布，名字避开它们。
  const placeOverlays = useCallback(() => {
    const stage = stageRef.current
    const engine = engineRef.current
    if (!stage || !engine) return
    // 第 1 级（全景）画着行星地平线：两个角上的按钮停在它之上。
    const horizon = engine.zoom.level === 1
    placeCornerControl(stage, zoomPairRef.current, horizon)
    const helpCorner = helpCornerRef.current
    if (helpCorner?.hasAttribute('data-help-up')) helpCorner.style.bottom = helpCorner.style.visibility = ''
    else placeCornerControl(stage, helpCornerRef.current, horizon)
    const aside = stackOverCorner(stage, viewToggleRef.current, zoomPairRef.current)
    if (aside !== null) setToggleAside(aside)
    // The help dialog opens over the star, wherever it stands (`--starmap-help-top`, its top over the stage's bottom).
    const star = helpCornerRef.current?.getBoundingClientRect()
    if (star && star.height > 0) stage.style.setProperty('--starmap-help-top', `${Math.round(stage.getBoundingClientRect().bottom - star.top)}px`)
    const origin = stage.getBoundingClientRect()
    const pad = KEEP_OUT_PAD
    const boxes = [...stage.querySelectorAll<HTMLElement>('[data-canvas-keepout]:not([data-tip-cleared], [data-motion-copy] *)')]
      .map(settledBox)
      .filter((rect): rect is DOMRect => rect !== null && rect.width > 0 && rect.height > 0)
      .map((rect) => ({ x0: rect.left - origin.left - pad, y0: rect.top - origin.top - pad, x1: rect.right - origin.left + pad, y1: rect.bottom - origin.top + pad }))
    if (guideRoom && !wide) {
      const { own } = guideBand(stage, guideRoom, stageSize.bottomInset, topLine)
      boxes.push({ x0: 0, y0: own.y0 - pad, x1: origin.width, y1: own.y1 + pad })
    }
    engine.setKeepOut(boxes)
  }, [guideRoom, wide, stageSize.bottomInset, topLine])
  const ceiling = useCallback(() => (stageRef.current ? cornerCeiling(stageRef.current, zoomPairRef.current, viewToggleRef.current) : null), [])
  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    placeOverlays()
    // 面板滑入、淡入结束时再量一次：动画中途量到的是过渡位置。
    stage.addEventListener('animationend', placeOverlays)
    stage.addEventListener('transitionend', placeOverlays)
    return () => {
      stage.removeEventListener('animationend', placeOverlays)
      stage.removeEventListener('transitionend', placeOverlays)
    }
  })

  // Follow the wide top line's height: it wraps to a second line where the
  // switcher leaves it too little room, and the map and the onboarding cards
  // move down under it (`controlBands`, `--starmap-top-line`).
  useLayoutEffect(() => {
    const stage = stageRef.current
    // 卡 139：手机顶栏也量，贴顶的卡片放在它全部行的下面；手机画布的上沿仍是 PHONE_TOP_BAND。
    const line = topLineRef.current
    const settle = (bottom: number) => {
      if (bottom === topLineNow.current) return
      topLineNow.current = bottom
      setTopLine(bottom)
      remeasure.current?.()
    }
    if (!stage || !line) {
      settle(0)
      return
    }
    // Nothing laid out (jsdom, a hidden stage): no height to keep clear of.
    // On a constellation's ground the line scrolls away with it: where it is before that. And only its left side, with the
    // name: the tools at the right stand over the card's column and go as the card comes.
    const where = surfaceUp ? (line.querySelector<HTMLElement>('[data-starmap-top-where]') ?? line) : null
    const sides = [line.querySelector<HTMLElement>('[data-starmap-top-where]'), line.querySelector<HTMLElement>('[data-starmap-top-tools]')]
    const measure = () => {
      settle(line.offsetHeight > 0 ? (where ? line.offsetTop + where.offsetHeight : Math.ceil(line.getBoundingClientRect().bottom - stage.getBoundingClientRect().top)) : 0)
      const [left, right] = sides.map((side) => (side && side.offsetWidth > 0 ? line.offsetLeft + side.offsetWidth : 0))
      setTopSides((now) => (now.left === left && now.right === right ? now : { left, right }))
    }
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(line)
    if (where && where !== line) observer?.observe(where)
    for (const side of sides) if (side && side !== where) observer?.observe(side)
    return () => observer?.disconnect()
  }, [wide, surfaceUp])

  useEffect(() => {
    engineRef.current?.setData(map, canvasTarget)
    // A new map starts from its own target; later targets animate.
  }, [map])

  useEffect(() => {
    const engine = engineRef.current
    // Asked to fly out (the first reveal): letting a choice go would leave the camera where it is.
    if (canvasTarget.layer === 'map' && canvasTarget.fly) engine?.expectTarget(canvasTarget, 'fly')
    engine?.setTarget(canvasTarget)
  }, [canvasTarget])
  // Under the ground the canvas goes back to the whole view, that constellation in the middle: what is there on the way out.
  useEffect(() => {
    if (groundId === null) return
    if (engineRef.current?.zoomLevel !== 1) engineRef.current?.toOverview()
    engineRef.current?.carouselTo(groundId)
  }, [groundId])
  // Come closer to a constellation on the canvas (the wheel, a pinch, + and the zoom pair): its ground opens. Not on a flight
  // of the page's own, which frames what it is about.
  const zoomedTo =
    target.layer === 'map' && !target.frame && !path && !markCluster && !treeAside && canvasLevel !== null && canvasLevel > 1 && canvasRegion && hasGround(map, canvasRegion) ? canvasRegion : null
  useEffect(() => {
    if (!zoomedTo) return
    if (openClusterRef.current) openClusterRef.current(zoomedTo)
    else navigateRef.current({ layer: 'nebula', nebulaId: zoomedTo })
  }, [zoomedTo])

  /**
   * A choice made on the map (a tap, a star's link): the flight first (#139,
   * #123 B6). The engine takes it now and flies in the next frame; the route
   * follows `CHOICE.routeAfterFrames` frames into the flight, so mounting
   * the card or sheet and taking the parallel DOM down never hold up the
   * flight's first frames. Letting a choice go (the card closed, back to the
   * galaxy) moves no camera, so its route follows at once.
   */
  const pendingRoute = useRef<number | null>(null)
  const frames = scheduler ?? animationFrameScheduler
  const choose = (asked: LayerTarget) => {
    // The landing is decided before take-off, so the flight never turns (#145 C6).
    const next = land ? land(asked) : asked
    if (pendingRoute.current !== null) frames.cancel(pendingRoute.current)
    pendingRoute.current = null
    const current = targetRef.current
    const lettingGo = next.layer === 'map' || (next.layer === 'nebula' && current.layer === 'star' && current.nebulaId === next.nebulaId)
    const engine = engineRef.current
    // Onto a planet's ground, or about on it, there is no flight to wait for.
    if (lettingGo || !engine || hasGround(map, next.nebulaId)) {
      navigateRef.current(next)
      return
    }
    engine.setTarget(next)
    let left = CHOICE.routeAfterFrames
    const step = () => {
      left -= 1
      if (left > 0) {
        pendingRoute.current = frames.request(step)
        return
      }
      pendingRoute.current = null
      navigateRef.current(next)
    }
    pendingRoute.current = frames.request(step)
  }
  const chooseRef = useRef(choose)
  const targetRef = useRef(target)
  useLayoutEffect(() => {
    chooseRef.current = choose
    targetRef.current = target
  })
  // A route still to follow is dropped with the map.
  useEffect(() => () => {
    if (pendingRoute.current !== null) frames.cancel(pendingRoute.current)
  }, [frames])

  /** Back out of a choice: the card closes on its nebula, a nebula lets go to the galaxy; the camera stays (#134 Z2). */
  const letGo = () => {
    if (target.layer === 'map') return
    navigateRef.current(outerTarget(target))
  }

  // Escape lets go of a choice also when nothing has focus (after a tap on the
  // map, focus stays on the page): the stage's own keys handle focus inside it.
  useEffect(() => {
    if (target.layer === 'map') return
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return
      const active = document.activeElement
      if (active && active !== document.body) return
      event.preventDefault()
      navigateRef.current(outerTarget(target))
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [target])

  useEffect(() => {
    engineRef.current?.setReducedMotion(reducedMotion)
  }, [reducedMotion])

  // 卡 137：星座区对准、画布文字、没有选中时 Esc 回全景。
  useEffect(() => {
    if (groundNow.current === null) engineRef.current?.focusRegion(focusRegionId ?? null)
  }, [focusRegionId])
  useEffect(() => {
    engineRef.current?.aimRegion(aimRegionId ?? null)
  }, [aimRegionId])
  useEffect(() => {
    if (turnTo) engineRef.current?.carouselTo(turnTo.regionId)
  }, [turnTo])
  useEffect(() => {
    engineRef.current?.setCanvasText(canvasText(t))
  }, [t])
  useEffect(() => {
    if (target.layer !== 'map') return
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return
      const engine = engineRef.current
      if (!engine || engine.zoomLevel === 1) return
      event.preventDefault()
      engine.toOverview()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [target.layer])

  // A path found from Ask (#489): drawn over the lines while the route has it.
  useEffect(() => {
    engineRef.current?.setPath(path ?? null)
  }, [path])
  useEffect(() => {
    engineRef.current?.setMarkedStar(marked ?? null)
  }, [marked])
  useEffect(() => {
    engineRef.current?.setMarkedCluster(markCluster ?? null)
  }, [markCluster])

  // 换了学科：读屏报学科名与它在循环里排第几。
  const announcedStep = useRef(arrivalKey)
  useEffect(() => {
    if (stepDir === null || announcedStep.current === arrivalKey) return
    announcedStep.current = arrivalKey
    setAnnouncement(t('shell137.subjectAnnounce', { name: map.subject.name, index: subjectStep.index, count: subjectStep.count }))
  }, [arrivalKey, stepDir, map.subject.name, subjectStep.index, subjectStep.count, t])

  // Say where the student is now, after they move (not on arrival).
  const firstTarget = useRef(true)
  useEffect(() => {
    if (firstTarget.current) {
      firstTarget.current = false
      return
    }
    if (target.layer === 'map') {
      setAnnouncement(t('announce.map', { subject: map.subject.name, lit: map.summary.lit, total: map.summary.total }))
    } else if (target.layer === 'nebula') {
      const nebula = nebulae.find((n) => n.topicId === target.nebulaId)
      if (nebula) setAnnouncement(t('announce.nebula', { nebula: nebula.name, ...nebulaCounts(stars, nebula.topicId) }))
    } else {
      const star = stars.find((s) => s.unitId === target.unitId)
      if (star) setAnnouncement(t('announce.star', { name: star.name, state: t(`state.${star.state}`) }))
    }
    // Announce on a change of layer or focus, not on a change of language.
  }, [target])

  const stagePoint = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return [event.clientX - rect.left, event.clientY - rect.top] as const
  }
  // Controls and the card over the canvas keep their own pointer events.
  const onOverlay = (event: PointerEvent<HTMLDivElement>) =>
    event.target instanceof Element && Boolean(event.target.closest('[data-starmap-overlay], [data-region-surface]'))

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (onOverlay(event) || (event.pointerType === 'mouse' && event.button !== 0)) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    const [x, y] = stagePoint(event)
    // A mouse or pen grabs a star by pressing and moving it; a finger by holding it first (#136).
    engineRef.current?.pointerDown(event.pointerId, x, y, event.pointerType === 'touch' ? 'touch' : event.pointerType === 'pen' ? 'pen' : 'mouse')
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const [x, y] = stagePoint(event)
    const engine = engineRef.current
    if (event.pointerType === 'mouse' && event.buttons === 0) {
      engine?.hoverAt(onOverlay(event) ? null : x, y)
    }
    engine?.pointerMove(event.pointerId, x, y)
    // Over a star that can be dragged, the hand says so (#136).
    if (engine && event.pointerType === 'mouse') {
      const cursor = onOverlay(event) ? '' : engine.cursorAt(x, y)
      if (event.currentTarget.style.cursor !== cursor) event.currentTarget.style.cursor = cursor
    }
  }
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const [x, y] = stagePoint(event)
    engineRef.current?.pointerUp(event.pointerId, x, y)
    if (event.pointerType === 'mouse') event.currentTarget.style.cursor = engineRef.current?.cursorAt(x, y) ?? ''
  }
  const onPointerCancel = (event: PointerEvent<HTMLDivElement>) => {
    engineRef.current?.pointerCancel(event.pointerId)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return
    // Keys in the help dialog are the dialog's own: Escape closes it, + and - do not zoom.
    if (event.target instanceof Element && event.target.closest('[data-starmap-help]')) return
    // + and - zoom from the stage and the map's own links. On the star's card
    // or sheet, or any other control, they are that control's (#368).
    const onMap = event.target === event.currentTarget || (event.target instanceof Element && event.target.matches('a[data-nebula-link], a[data-unit]'))
    if (surfaceUp && event.target === event.currentTarget && !event.shiftKey && !event.defaultPrevented && arrowDirection(event.key)) {
      // On the stage itself, an arrow goes in among the places.
      event.preventDefault()
      surfaceRef.current?.focus(currentStar?.unitId)
    } else if (surfaceUp && event.key !== 'Escape') {
      // The rest is the canvas's.
    } else if (onMap && (event.key === '+' || event.key === '=')) {
      event.preventDefault()
      engineRef.current?.step('in')
    } else if (onMap && (event.key === '-' || event.key === '_')) {
      event.preventDefault()
      engineRef.current?.step('out')
    } else if (event.key === 'Escape' && target.layer !== 'map') {
      event.preventDefault()
      letGo()
    } else if (target.layer === 'nebula' && event.target === event.currentTarget && !event.shiftKey && arrowDirection(event.key)) {
      // On the stage after a nebula was chosen: an arrow goes into its stars.
      const nebula = [...event.currentTarget.querySelectorAll<HTMLLIElement>('li[data-nebula]')].find((li) => li.dataset.nebula === target.nebulaId)
      const first = nebula?.querySelector<HTMLAnchorElement>('a[data-unit]')
      if (!first) return
      event.preventDefault()
      first.focus()
    } else if (target.layer === 'star' && event.target === event.currentTarget && !event.shiftKey && !event.defaultPrevented) {
      // With a star chosen, an arrow on the stage goes to the nearest star of
      // its nebula in that direction, by where the stars are (#141; #132 went
      // by course order); with none in the cone, the nearest anywhere that way
      // (#146). Nothing that way at all: it stays. The map flies to the next
      // star. In the card or the sheet an arrow is theirs: it scrolls (#368).
      const direction = arrowDirection(event.key)
      if (!direction) return
      const inNebula = stars.filter((star) => star.nebulaId === target.nebulaId)
      const next = inNebula[nearestInDirection(inNebula, inNebula.findIndex((star) => star.unitId === target.unitId), direction)]
      if (!next) return
      event.preventDefault()
      navigateRef.current({ layer: 'star', nebulaId: next.nebulaId, unitId: next.unitId })
    }
  }

  // A choice made from the keyboard takes away the link it was made on: the
  // chosen nebula's becomes its name, a chosen star's whole parallel DOM goes
  // (#139). Focus fell to the page and the arrows stopped working (#330 M2).
  // It goes to the stage instead, whose keys step from star to star.
  // On a constellation's ground it goes to a place: the one whose card was just put away, else where the student is.
  const focusWithin = useRef(false)
  const lastPlace = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (target.layer === 'star') lastPlace.current = target.unitId
    const stage = stageRef.current
    const active = document.activeElement
    if (!stage || !focusWithin.current || (active && active !== document.body)) return
    // The card was opened from the stack at the top right: the focus goes back there (below, as the stack returns).
    if (target.layer !== 'star' && stackOpener.current?.isConnected) return
    if (surfaceUp && surfaceRef.current?.focus(lastPlace.current)) return
    stage.focus({ preventScroll: true })
  })
  // A place taken by key or by a screen reader: the focus goes on to its card.
  const cardAsked = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (target.layer !== 'star' || cardAsked.current !== target.unitId) return
    const card = cardRef.current?.querySelector<HTMLElement>('article')
    if (!card) return
    cardAsked.current = null
    card.focus({ preventScroll: true })
  })

  const focusStar = useCallback((index: number) => engineRef.current?.setFocusStar(index), [])
  // For the overlay: told when the map comes to rest, or is covered or uncovered, so it need not ask every frame (#330 M4).
  const watchMap = useCallback((listener: () => void) => {
    watchers.current.add(listener)
    return () => {
      watchers.current.delete(listener)
    }
  }, [])
  const onTreeMoved = useCallback(() => {
    for (const listener of [...watchers.current]) listener()
  }, [])
  const focusNebula = useCallback((index: number) => engineRef.current?.setFocusNebula(index), [])

  // Tab follows the course: galaxy by galaxy, then nebula by nebula (#141).
  // Each nebula keeps its engine index (focus and discs are keyed by it).
  const nebulaeInCourse = useMemo(() => courseNebulae(nebulae, map.subjects, subjectId), [nebulae, map.subjects, subjectId])

  // Arrows follow the map (#141). On a nebula's link, left and right go to the
  // next nebula along the band, round the ring (#120): past the last galaxy
  // comes the first, and the map pans the shorter way; up and down go to the
  // nearest nebula above or below, measured the shorter way round too, and
  // with none in the cone the nearest anywhere above or below (#146).
  const nebulaSpot = useMemo(() => {
    const discs = nebulaDiscs(map)
    return new Map(nebulae.map((nebula) => [nebula.topicId, discs.get(nebula.topicId) ?? { x: 0, y: 0 }]))
  }, [map, nebulae])
  const stepNebula = (event: KeyboardEvent<HTMLAnchorElement>) => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
    const direction = arrowDirection(event.key)
    if (!direction) return
    const links = [...(stageRef.current?.querySelectorAll<HTMLAnchorElement>('a[data-nebula-link]') ?? [])]
    const from = links.indexOf(event.currentTarget)
    if (from < 0 || links.length < 2) return
    // The arrow is the map's even when nothing lies that way: the page does not scroll.
    event.preventDefault()
    const spots = links.map((link) => nebulaSpot.get(link.dataset.nebulaLink ?? '') ?? { x: 0, y: 0 })
    const to =
      direction === 'left' || direction === 'right'
        ? ringNeighbour(spots.map((spot) => spot.x), from, direction === 'right' ? 1 : -1)
        : nearestInDirection(spots, from, direction, SKY_WRAP)
    if (to >= 0 && to !== from) links[to].focus()
  }
  // On a star's link, every arrow goes to the nearest star of the same nebula
  // that has a link (is on screen), in that direction, by map position (the
  // cone first, else the nearest anywhere that way, #146). None: it stays.
  const stepStar = (event: KeyboardEvent<HTMLAnchorElement>) => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
    const direction = arrowDirection(event.key)
    if (!direction) return
    event.preventDefault()
    const links = [...(event.currentTarget.closest('ul')?.querySelectorAll<HTMLAnchorElement>('a[data-unit]') ?? [])]
    const spots = links.map((link) => stars[Number(link.dataset.index)] ?? { x: 0, y: 0 })
    const to = nearestInDirection(spots, links.indexOf(event.currentTarget), direction)
    if (to >= 0) links[to].focus()
  }

  // The links, grouped by nebula in keyboard order.
  const size = starLinkSize(visible.glyph)
  const pickable = visible.zoom.pickable
  // 读屏听不到路线与光晕：星座里的星按学习顺序列，发光的那颗读「下一步」。
  const reading = useMemo(() => {
    const place = new Map<string, number>()
    const next = new Set<string>()
    if (figuredSky) {
      for (const nebula of nebulae) {
        const members = regionMembers(map, nebula.topicId)
        members.forEach((star, k) => place.set(star.unitId, k))
        const glowing = nextStarOf(members)
        if (glowing) next.add(glowing.unitId)
      }
    }
    return { place, next }
  }, [figuredSky, map, nebulae])
  const visibleByNebula = useMemo(() => {
    const groups = new Map<string, VisibleStar[]>()
    for (const entry of visible.stars) {
      const star = stars[entry.index]
      if (!star) continue
      const list = groups.get(star.nebulaId) ?? []
      list.push(entry)
      groups.set(star.nebulaId, list)
    }
    const at = (entry: VisibleStar) => reading.place.get(stars[entry.index].unitId) ?? 0
    if (reading.place.size > 0) for (const list of groups.values()) list.sort((a, b) => at(a) - at(b))
    return groups
  }, [visible, stars, reading])

  const measureFocusPill = (element: HTMLElement) => {
    if (!element.offsetWidth) return
    const id = element.dataset.nebulaLink ?? ''
    const width = element.offsetWidth + 16 // 8 px of room for the focus ring at both edges.
    const height = Math.max(NEBULA_FOCUS_HEIGHT, element.scrollHeight)
    setFocusPill((old) => old?.id === id && old.width === width && old.height === height ? old : { id, width, height })
  }
  useLayoutEffect(() => {
    const focused = document.activeElement
    if (focused instanceof HTMLElement && focused.matches('[data-nebula-link]') && stageRef.current?.contains(focused)) measureFocusPill(focused)
  }, [visible, stageSize])

  // Where the star layer's way back sits: on the edge of the map's clear area
  // (inside the page's controls, beside or above the card) towards its star.
  useLayoutEffect(() => {
    const spot = canvasTarget.layer === 'star' ? visible.focus : null
    if (!spot || stageSize.width === 0) {
      setHint(null)
      return
    }
    const bands = controlBands(wide, stageSize.bottomInset, demo, topLine)
    const area = { left: 16, top: bands.top, right: stageSize.width - 16, bottom: stageSize.height - bands.bottom }
    const card = cardRef.current?.querySelector('article')
    if (card && wide && card.offsetWidth > 0) area.right = Math.min(area.right, card.offsetLeft - 16)
    // On a phone the star counts as seen above the collapsed sheet, where it is
    // framed (#139); an open sheet hides it without moving it, so no way back is
    // offered for that. Once it is away, the way back sits above the sheet as it rests.
    const sheetTop = (rest: number) => stageSize.height - stageSize.bottomInset - SHEET.marginPx - rest - 16
    if (!wide) area.bottom = Math.min(area.bottom, sheetTop(SHEET.collapsedPx))
    let next = starHintSpot(spot, area, 16)
    if (next && !wide && sheetRest > SHEET.collapsedPx) next = starHintSpot(spot, { ...area, bottom: Math.min(area.bottom, sheetTop(sheetRest)) }, 16) ?? next
    setHint((old) => (old && next && old.x === next.x && old.y === next.y && old.angle === next.angle ? old : next))
  }, [visible, stageSize, wide, demo, topLine, canvasTarget, sheetRest])

  // The parallel DOM goes when a star is chosen, a render after the card or
  // sheet comes (#139): two short commits during the flight, not one long one.
  const parallelDomGone = useDeferredValue(target.layer === 'star')
  const currentNebula = target.layer === 'map' ? undefined : nebulae.find((n) => n.topicId === target.nebulaId)
  // 卡 137：外壳讲的星座：路由选中的，全景上放大到第 2/3 级时是画布对准的那一个。
  const shellNebula = currentNebula ?? (level > 1 && canvasRegion ? nebulae.find((n) => n.topicId === canvasRegion) : undefined)
  const currentStar = target.layer === 'star' ? stars.find((s) => s.unitId === target.unitId) : undefined
  // 换星座的导航：近景里一直在；滚轮放得更近、没打开星卡时也留着（手机只在第 2 级）。
  // Each small planet on the subject's page is a planet of its own, and this is its map: no constellation's name on it, no list or strip of others. Another is chosen back on that page.
  const navUp = groundId === null && (level === 2 || (wide && level === 3 && !currentStar))
  // Sent to a star from Ask (#487): its card takes the focus as it opens. The
  // card may be swapped once the stage has its size (the phone's sheet for the
  // wide card); the new one takes the focus over, if the old one still held it
  // when it went (the focus then fell to the page, or the stage caught it).
  const arrived = useRef<{ key: string; card: HTMLElement } | null>(null)
  useEffect(() => {
    const asked = (arrival as Partial<StarCardFocus> | null)?.focusStarCard
    const card = cardRef.current?.querySelector<HTMLElement>('article')
    if (!currentStar || asked !== currentStar.unitId || !card) return
    const before = arrived.current
    if (before?.key === arrivalKey) {
      const dropped = document.activeElement === document.body || document.activeElement === stageRef.current
      if (before.card === card || before.card.isConnected || !dropped) return
    }
    arrived.current = { key: arrivalKey, card }
    card.focus({ preventScroll: true })
  })
  const numberFormat = useMemo(() => new Intl.NumberFormat(formattingLocale(i18n.language)), [i18n.language])
  const mapPath = here(pathForTarget(subjectId, { layer: 'map' }))
  const subjects = map.subjects
  const activeSubject = subjects.findIndex((subject) => subject.subjectId === subjectId)
  const helpShown = target.layer !== 'star' && stars.length > 0
  // Gone with the help star (a chosen star): it comes back closed.
  if (!helpShown && helpOpen) setHelpOpen(false)

  // 卡 137：另一个星座区，飞过去（第 2 级）。
  const goRegion = (nebulaId: string) => chooseRef.current({ layer: 'nebula', nebulaId })
  // #873：星座里没有缩放按钮；放大离开整座、又没开星卡时，右下角给一枚「回到整座」。
  const inZone = figuredSky && level > 1 && shellNebula !== undefined
  const backToWhole = inZone && !surfaceUp && !currentStar && visible.zoom.beyond
  // 矮的竖屏手机：帮助钮停在导航上方要让整条路线短一截，星座里改放右上角，和「返回」同一行。
  // 落在星球上时手机一律放右上角：底下是地面。
  const helpUp = !wide && inZone && (surfaceUp || stageSize.height >= CLUSTER_FRAME.aside.belowPx && compactRoutes({ ...stageSize, sheet: 0 }))
  // 手机上路线占满页头与底部之间：页头换成星座的、导航出现时重新量一次。
  const zoneId = shellNebula?.topicId
  // The subject's constellations as they stand on the canvas, left to right: which way a heading goes when another is turned to.
  const regionOrder = useMemo(() => (zoneId === undefined ? [] : progressInOrder(map, subjectOfNebula(map, zoneId)).map((p) => p.region.regionId)), [map, zoneId])
  const crumbOrder = useMemo(() => ['', ...regionOrder], [regionOrder])
  // The focus was on the heading's name (or a pill under it): it goes to the name there now, not to the page.
  useLayoutEffect(() => {
    const place = regionHeadingRef.current
    const gone = document.activeElement?.closest('[data-motion-swap="out"]')
    if (gone && place?.contains(gone)) place.querySelector<HTMLElement>('[data-motion-swap="in"] [data-starmap-index-button]')?.focus({ preventScroll: true })
  }, [zoneId])
  useLayoutEffect(() => {
    remeasure.current?.()
  }, [wide, navUp, zoneId, helpShown, helpUp, guideRoom?.at, guideRoom?.height])
  // The ground keeps clear of what the page lays over it (#859). A place leads into its chapter, so a card is there only when an address opened it: without one the map has its column too. Not while Murmi shows round: its next step opens the card, and the ringed island stays put.
  const cardColumn = groundId !== null && target.layer !== 'star' && !guided ? 0 : stageSize.card
  const reserved = useMemo(
    () => groundReserve({ wide, header: topLine, card: cardColumn, bottomInset: stageSize.bottomInset, guide: guideRoom }),
    [wide, topLine, cardColumn, stageSize.bottomInset, guideRoom],
  )
  // 卡 138 A：转盘在第 1 级对准学科时出现；信息卡的高度交给画布，正中星座框让出它。
  const overview = figuredSky && target.layer === 'map' && level === 1
  const carouselUp = overview && stars.length > 0 && carousel !== null
  // 卡 140：第 1 级默认是学科星座树，可切回转盘；?view=carousel 直接进转盘。
  const [treeOff, setTreeOff] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('view') === 'carousel')
  // Before the first frame the tree is not there yet, but no star may light up under it.
  const treeBehind = guided?.tree || (!treeOff && !markCluster && !treeAside)
  const treeDue = overview && treeBehind
  const treeUp = treeDue && stars.length > 0
  // The tree has a planet to Tab to: then the sky's own links under it go (#976). A sky with none of the table's constellations keeps them.
  const treeHasPlanets = useMemo(() => progressInOrder(map, map.subject.subjectId).length > 0, [map])
  // The subjects stand side by side, in the order the switcher has them: the tree, the heading and the phone's switch all go
  // that way together, whichever way the student came (`subjectOrder`, for the motion's `order`). But where the carousel has
  // turned over into the other subject by itself (the arrow keys, a swipe), and wherever it is to be seen, they go its way.
  const [turned, setTurned] = useState<{ to: string; order: readonly string[] }>({ to: subjectId, order: [] })
  if (turned.to !== subjectId) {
    const byItself = carousel !== null && subjectOfNebula(map, carousel.regionId) === subjectId
    const way = byItself ? carousel.way : carouselUp && !treeUp ? (engineRef.current?.wayTo(subjectId) ?? null) : null
    setTurned({ to: subjectId, order: way === null ? map.subjects.map((s) => s.subjectId) : orderOf(turned.to, subjectId, way) })
  }
  const subjectOrder = turned.order
  // The tree and a constellation's ground are opaque over the canvas: what loops on it is not seen, so it is not drawn (#983).
  const canvasCovered = treeUp || surfaceUp
  useEffect(() => {
    covered.current = canvasCovered
    syncPausedRef.current?.()
  }, [canvasCovered])
  // The whole map's own layers, once it is known which are up: those there from the first have no entrance, later they come and go.
  const [layersKnown, setLayersKnown] = useState(false)
  if (!layersKnown && (!overview || carousel !== null || treeUp)) setLayersKnown(true)
  const treeMoments = useRef<TreeMoments>(null)
  // A star, else a nebula by its id: what a bubble or tip stands beside. Under the tree the canvas is not to be seen:
  // the star is where its planet is. Another view, other functions: a moment on its way starts again in the new one.
  const locateStar = useCallback(
    (id: string) =>
      groundId !== null
        ? descending
          ? null
          : (surfaceRef.current?.locate(id) ?? null)
        : ((treeDue ? treeMoments.current?.locate(id) : engineRef.current?.starOnScreen(id)) ?? engineRef.current?.nebulaOnScreen(id) ?? null),
    [treeDue, groundId, descending],
  )
  const igniteStar = useCallback(
    (unitId: string, at: number | null) => (groundId !== null ? surfaceRef.current : treeDue ? treeMoments.current : engineRef.current)?.ignite(unitId, at),
    [treeDue, groundId],
  )
  // The lighting moment plays once its star is on the canvas, so the carousel stands there, behind the tree too. Only the
  // camera: the next step stays what `nextStepOf` says, and may be another constellation (#908).
  const standOn = !turnTo && target.layer === 'map' && level === 1 ? (waitingRegionId ?? null) : null
  useEffect(() => {
    if (standOn) engineRef.current?.standOnWaiting(standOn, treeUp)
  }, [standOn, treeUp])
  const guiding = guided !== null
  const treeBand = useMemo(() => {
    const bands = controlBands(wide, stageSize.bottomInset, demo, topLine)
    const notice = demo ? DEMO_NOTICE_HEIGHT : 0
    const top = wide ? notice + TREE_BAND.wideTop : (topLine > 0 && !guiding ? topLine : bands.top) + TREE_BAND.phoneTop
    return {
      top,
      bottom: stageSize.height - bands.bottom + (wide ? TREE_BAND.wideBottom : 0),
      corners: wide && topLine > top ? { left: topSides.left + TREE_BAND.aside, right: topSides.right + TREE_BAND.aside, depth: topLine - top + TREE_BAND.under } : null,
    }
  }, [wide, stageSize, demo, topLine, topSides, guiding])
  const carouselPlace = useMemo(() => {
    const bands = controlBands(wide, stageSize.bottomInset, demo, topLine)
    const viewport = { width: stageSize.width, height: stageSize.height, ...bands, sheet: wide ? undefined : sheetBand(stageSize.bottomInset) }
    const slot = carouselSlot(viewport, carouselRoom, bubbleKeepout(viewport, carouselRoom, landingBand), carouselTitle)
    return { slotY: slot.cy, titleTop: slot.titleTop }
  }, [wide, stageSize, demo, topLine, carouselRoom, landingBand, carouselTitle])
  const slotY = carouselPlace.slotY
  // 卡 138 补：标题块的高度交给画布，正中星座框从它下面起（名字换行、换语言时跟着变）。
  useLayoutEffect(() => {
    const title = carouselTitleRef.current
    if (!carouselUp || !title) return
    const measure = () => {
      if (!(title.offsetHeight > 0)) return
      const room = Math.ceil(title.getBoundingClientRect().height)
      setCarouselTitle(room)
      engineRef.current?.setCarouselTitle(room)
    }
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(title)
    return () => observer?.disconnect()
  }, [carouselUp, carousel?.regionId])
  useLayoutEffect(() => {
    const card = carouselCardRef.current
    const stage = stageRef.current
    if (!carouselUp || !card || !stage) return
    const measure = () => {
      const top = card.getBoundingClientRect().top - stage.getBoundingClientRect().top
      if (!(card.offsetHeight > 0)) return
      const room = Math.round(stage.clientHeight - top)
      setCarouselRoom(room)
      engineRef.current?.setCarouselRoom(room)
    }
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(card)
    observer?.observe(stage)
    return () => observer?.disconnect()
  }, [carouselUp, carousel?.regionId])
  // 卡 139 L：手机上首次落地的公告贴边停靠，正中星座连金圈一起让出它的那一段。
  const landingDocked = carouselUp && !wide && Boolean(markCluster)
  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!landingDocked || !stage) return
    let watched: HTMLElement | null = null
    let last = ''
    const measure = () => {
      const box = watched
      // Where it is going to stand; on its way out, the constellation has its place back already.
      const shown = box && box.offsetHeight > 0 ? settledBox(box) : null
      const top = stage.getBoundingClientRect().top
      const band = shown ? { y0: Math.round(shown.top - top), y1: Math.round(shown.bottom - top) } : null
      const key = band ? `${band.y0}:${band.y1}` : ''
      if (key === last) return
      last = key
      setLandingBand(band)
      engineRef.current?.setCarouselBubble(band)
    }
    const moved = new MutationObserver(measure)
    const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    const find = () => {
      const box = stage.querySelector<HTMLElement>('[data-cluster-landing] > aside')
      if (box !== watched) {
        moved.disconnect()
        resized?.disconnect()
        watched = box
        if (box) {
          moved.observe(box, { attributes: true, attributeFilter: ['style', 'data-side'] })
          resized?.observe(box)
        }
      }
      measure()
    }
    const mounted = new MutationObserver(find)
    mounted.observe(stage, { childList: true, subtree: true })
    find()
    return () => {
      mounted.disconnect()
      moved.disconnect()
      resized?.disconnect()
      setLandingBand(null)
      engineRef.current?.setCarouselBubble(null)
    }
  }, [landingDocked])

  // 卡 138 A：没选修的学科不再整片调暗，只在标题旁写一个小标签。
  const notEnrolled =
    figuredSky && map.subjects.find((subject) => subject.subjectId === subjectId)?.enrolled === false ? (
      <span data-not-enrolled className="shrink-0 self-start rounded-[var(--corner-pill)] border border-solid border-[color:var(--shell136-line-strong)] px-2 t-meta whitespace-nowrap text-type-secondary">
        {t('carousel138.notEnrolled')}
      </span>
    ) : null
  // Where you are, as a trail (card 136): the galaxy home, the subject's sky, the nebula; the last step is the page's heading.
  const crumbSep = (
    <span aria-hidden="true" className="shrink-0 text-[color:var(--on-sky-text-caption)]">
      /
    </span>
  )
  // The primary tier's whole map (#904): the way back is to the path it was opened from.
  const galaxyLink = pathBack && target.layer === 'map' && level === 1 ? (
    <Link
      to={pathBack.to}
      onClick={pathBack.onClick}
      aria-label={t('junior.backToPath')}
      data-junior-back
      className={cn(OVERLAY_LINK, 'shrink-0 gap-1 whitespace-nowrap text-[15px] font-bold text-[color:var(--on-sky-text-body)]')}
    >
      <ChevronLeft size={18} strokeWidth={1.8} aria-hidden="true" />
      <span aria-hidden="true">{t('junior.myPath')}</span>
    </Link>
  ) : (
    <Link
      to={'/' + withWholeSky(search, false)}
      aria-label={t('shell136.backToGalaxy')}
      data-starmap-galaxy-link
      className={cn(OVERLAY_LINK, 'shrink-0 gap-1 whitespace-nowrap text-[15px] font-bold text-[color:var(--on-sky-text-body)]')}
    >
      <ChevronLeft size={18} strokeWidth={1.8} aria-hidden="true" />
      <span aria-hidden="true">{t('shell136.galaxy')}</span>
    </Link>
  )
  // 卡 139：手机第 1 级，学科名写在右上角切换钮的当前行星上，标题只给读屏，点亮数右对齐在切换钮下面。
  const phoneWhole = !wide && target.layer === 'map' && level === 1
  const phoneTally = (
    <>
      <span data-phone-tally className="shrink-0 whitespace-nowrap t-meta">
        <span className="sr-only">{t('summary.lit', { lit: map.summary.lit, total: map.summary.total })}</span>
        <span aria-hidden="true" className="inline-flex items-baseline gap-1.5">
          <Fraction done={map.summary.lit} total={map.summary.total} />
        </span>
      </span>
      {notEnrolled}
    </>
  )
  // In the map, not over all of it: the trail has the way back to the whole of it.
  const inside = target.layer !== 'map' || level > 1
  // The star card's way back joins the trail from the right, and leaves that way.
  const starCrumb = target.layer === 'star' ? currentNebula : undefined
  const trail = (
      <div data-starmap-trail className={cn('relative flex min-w-0 items-center gap-x-1.5', !surfaceUp && 'flex-wrap')}>
        {(wide || surfaceUp) && galaxyLink}
        <MotionAside away={!inside} role="heading" className="flex shrink-0 items-center gap-x-1.5">
          {inside && (
            <>
              {(wide || surfaceUp) && crumbSep}
              {/* "Star map" never breaks or gives way; the nebula's name gives way last, cut short with its whole name in its title. */}
              <Link
                to={mapPath}
                aria-label={t('nav.backToMap')}
                data-starmap-map-link
                className={cn(OVERLAY_LINK, 'shrink-0 whitespace-nowrap text-[15px] font-bold text-[color:var(--on-sky-text-body)]')}
                // Back to the map flies out to the galaxy's panorama; other ways of letting go keep the zoom.
                onClick={() => {
                  if (target.layer === 'map') engineRef.current?.toOverview()
                  else engineRef.current?.expectTarget({ layer: 'map' }, 'fly')
                }}
              >
                <span aria-hidden="true">{map.subject.name}</span>
              </Link>
            </>
          )}
        </MotionAside>
        {phoneWhole && subjects.length > 1 && <h1 className="sr-only">{map.subject.name}</h1>}
        {!wide && subjects.length <= 1 && (
          <MotionAside away={!phoneWhole} role="heading" className="min-w-0">
            {phoneWhole && (
              <span className="flex min-w-0 items-baseline gap-x-1.5">
                <h1 className="m-0 min-w-0 truncate t-title-2">{map.subject.name}</h1>
                {phoneTally}
              </span>
            )}
          </MotionAside>
        )}
        <MotionSwap id={starCrumb?.topicId ?? ''} role="heading" order={crumbOrder} className="flex min-w-0 max-w-full items-center gap-x-1.5 empty:hidden">
          {starCrumb && (
            <>
              {crumbSep}
              <Link
                to={here(pathForTarget(subjectOfNebula(map, starCrumb.topicId), { layer: 'nebula', nebulaId: starCrumb.topicId }))}
                title={starCrumb.name}
                // The star card's way back on a wide stage (card 136 follow-up): the card has no back row of its own.
                data-starmap-crumb-nebula
                className={cn(OVERLAY_LINK, 'min-w-0 max-w-full text-[15px] font-bold text-[color:var(--on-sky-text-body)]')}
              >
                <span className="truncate">{shortNameOf(starCrumb)}</span>
              </Link>
            </>
          )}
        </MotionSwap>
      </div>
  )
  // 卡 138 补：星座近景右上角的星座名连同 ▾ 打开星座列表（只在画布上，落在星球上时没有）；行星（带它的小 ▾）仍是换学科。
  const regionTitle = (h1: ReactNode) =>
    stars.length > 0 && shellNebula && groundId === null ? (
      <ConstellationIndex
        map={map}
        subjectId={subjectId}
        subjectName={map.subject.name}
        wide={wide}
        currentRegionId={shellNebula.topicId}
        onJump={onJump}
        name={shellNebula.name}
        title={h1}
      />
    ) : (
      h1
    )
  // The whole map's name, or the constellation's. From one to the other the camera goes in or out, not along a row: no `order`
  // has the two, so they only fade. From one subject's whole map to another's it is along theirs. On a phone the whole map's is the switch at the top right, a star's the sheet.
  const headed = level > 1 && (wide || level === 2 || surfaceUp) ? shellNebula : undefined
  const wholeOf = (subject: string) => `whole:${subject}`
  /** What the block at the top right is about, for what stands beside it. */
  const besides = shellNebula?.topicId ?? wholeOf(subjectId)
  const heading = (
    <div ref={regionHeadingRef} className="relative min-w-0">
      <MotionSwap id={headed?.topicId ?? (wide ? wholeOf(subjectId) : '')} role="heading" order={headed ? regionOrder : subjectOrder.map(wholeOf)}>
        {headed ? (
          <div className="pt-1">
            <RegionHeading map={map} nebulaId={headed.topicId} name={shortNameOf(headed)} fullName={headed.name} wide={wide} onGo={goRegion} titleSlot={regionTitle} />
          </div>
        ) : wide ? (
          <div data-subject-heading={subjectId} className="flex min-w-0 items-center gap-3.5">
            <PlanetGlyph body={subjectPlanet(subjectId, map.subject.name)} size="64px" className="shrink-0" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <h1 className="m-0 t-title-1">{map.subject.name}</h1>
              {notEnrolled}
              <p className="m-0 flex flex-wrap items-baseline gap-x-1.5 t-meta">
                <span className="sr-only">{t('summary.lit', { lit: map.summary.lit, total: map.summary.total })}</span>
                <span aria-hidden="true" className="inline-flex items-baseline gap-1.5">
                  <Fraction done={map.summary.lit} total={map.summary.total} />
                </span>
              </p>
            </div>
          </div>
        ) : null}
      </MotionSwap>
    </div>
  )
  const whereYouAre = (
    <div data-starmap-where className="flex min-w-0 flex-col">
      {trail}
      {heading}
    </div>
  )
  // On a constellation's ground its name stands at the top left, card or no card; the way to another subject at the right by itself.
  const headingLeft = wide && surfaceUp

  // Phone (level 1): folded like the wide switch, a pill at the top right; the other subjects drop down under it.
  const switcher =
    subjects.length > 1 ? (
      <SubjectFold
        label={t('subjects.label')}
        items={subjects.map((subject) => ({ to: here(pathForTarget(subject.subjectId, { layer: 'map' })), label: subject.name, key: subject.subjectId, subjectId: subject.subjectId }))}
        activeIndex={activeSubject}
        changeLabel={(name) => t('subjects.change', { name })}
        whole={false}
        drop
        order={subjectOrder}
      />
    ) : null
  // Wide (card 136 follow-up): where you are, at the top right, is the subject switch. On the
  // whole map the block (planet, name, count) opens it; in a nebula the block is the nebula's,
  // so the subject's planet before it does.
  const subjectFold = (
    <SubjectFold
      keepOut={inZone}
      label={t('subjects.label')}
      items={subjects.map((subject) => ({ to: here(pathForTarget(subject.subjectId, { layer: 'map' })), label: subject.name, key: subject.subjectId, subjectId: subject.subjectId }))}
      activeIndex={activeSubject}
      changeLabel={(name) => t('subjects.change', { name })}
      whole={level === 1 || !shellNebula}
      room={foldRoom}
      beside={besides}
    >
      {headingLeft ? null : heading}
    </SubjectFold>
  )

  // One status strip (card 136): the streak and the score, and what is due. The help star is bottom
  // left and the zoom pair bottom right (card 136 follow-ups). Nothing to show, no empty pill.
  // 40 drawn, 44 to a finger (TOUCH_REACH): the zoom pair and the help star.
  const statusButton = cn(
    TOUCH_REACH,
    '[--touch-reach:2px] inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-[color:var(--on-sky-plain)] hover:bg-[color:var(--shell136-chip)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
  )
  const tallyShown = wide && (map.summary.streakDays > 0 || map.summary.score > 0)
  const cardOpenWide = wide && Boolean(currentStar && currentNebula)
  const zoomShown = stars.length > 0 && !inZone && !cardOpenWide
  // A card opened from inside the stack (a star picked from the search; the constellation list on the name's ▾) hides the control the
  // focus was on: the focus goes to the card, not to the page. Again a frame later, for a dialog that
  // hands the focus back to its trigger (now hidden) as it closes. The card closed and the stack back,
  // the focus returns to that control, if nothing else has it.
  useLayoutEffect(() => {
    const tools = topToolsRef.current
    const stage = stageRef.current
    // What only fades any more (the trail's last name, pressed to close the card) holds no focus either.
    const nowhere = (active: Element | null) => active === null || active === document.body || active === stage || active.closest('[inert]') !== null
    if (!cardOpenWide) {
      const opener = stackOpener.current
      stackOpener.current = null
      if (opener?.isConnected && tools?.contains(opener) && nowhere(document.activeElement)) opener.focus({ preventScroll: true })
      return
    }
    const rescue = () => {
      const card = cardRef.current?.querySelector<HTMLElement>('article')
      const active = document.activeElement
      if (!card || !tools) return
      const inStack = active instanceof HTMLElement && tools.contains(active)
      if (!inStack && !(stackFocused.current && nowhere(active))) return
      if (inStack) stackOpener.current = active
      stackFocused.current = false
      card.focus({ preventScroll: true })
    }
    rescue()
    if (typeof requestAnimationFrame === 'undefined') return
    const frame = requestAnimationFrame(rescue)
    return () => cancelAnimationFrame(frame)
  }, [cardOpenWide])
  const statusChip = status?.(wide) ?? null
  // The tally as an icon and a number (card 139 follow-up); the words in the tooltip and for a screen reader.
  const streakWords = t('summary.streak', { count: map.summary.streakDays })
  const scoreWords = t('summary.score', { count: map.summary.score, formatted: numberFormat.format(map.summary.score) })
  const statusStrip = !tallyShown && !statusChip ? null : (
    <div data-starmap-status className="starmap-flat flex min-h-10 max-w-full items-center gap-1 rounded-[var(--corner-pill)] p-0">
      {/* 0 天不显示，与首页一致（卡 136 三轮）。地方不够时连胜和积分上下叠，状态条不出界。 */}
      {tallyShown && (
        <div data-starmap-tally className="flex flex-wrap items-center justify-end gap-x-3 px-4 text-[14px] leading-tight font-medium">
          {map.summary.streakDays > 0 && (
            <span
              data-starmap-streak={map.summary.streakDays}
              title={streakWords}
              className="inline-flex items-center gap-1 whitespace-nowrap text-[color:var(--shell136-gold)]"
            >
              <Flame size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />
              <span className="sr-only">{streakWords}</span>
              <span aria-hidden="true" className="tabular-nums">{map.summary.streakDays}</span>
            </span>
          )}
          {/* A score only when there is one to show. The read model has no
            * source for it yet (stoa-backend#59), and "0 Punkte" reads as
            * a score the student earned rather than one nobody keeps. */}
          {map.summary.score > 0 ? (
            <span
              data-starmap-score={map.summary.score}
              title={scoreWords}
              className="inline-flex items-center gap-1 whitespace-nowrap text-[color:var(--on-sky-text-body)]"
            >
              <Sparkles size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />
              <span className="sr-only">{scoreWords}</span>
              <span aria-hidden="true" className="tabular-nums">{numberFormat.format(map.summary.score)}</span>
            </span>
          ) : null}
        </div>
      )}
      {statusChip}
    </div>
  )

  // 卡 138 D：星座列表与搜索，在状态条左边。外壳给了顶部导航的位置时，搜索挪到那一行（铃铛左边），
  // 星图顶栏只留星座列表；状态与面板仍是这一个组件的，面板也仍开在舞台里。
  const findButton = FIND_BUTTON
  const searchTool =
    stars.length > 0 ? (
      <ConstellationSearch
        map={map}
        subjectId={subjectId}
        wide={wide}
        onJump={onJump}
        getContainer={() => stageRef.current}
        triggerClassName={findButton}
        place={topBarSlot ? 'topBar' : 'stage'}
      />
    ) : null
  // 卡 138 补：星座列表不再是工具行里的按钮，在星座名旁的 ▾ 上（转盘标题、星座近景右上角）。
  const findTools = stars.length > 0 && !topBarSlot ? searchTool : null

  /* Top (card 136): the way back on the left; where you are (the subject switch) at the right, the tools row under it. */
  const topRows = wide ? (
    // Two grid columns, room handed out in this order: the right column's
    // narrowest (the planet switcher, or the widest single tool), then where
    // you are up to its natural width (at most half the line), then the rest
    // to the right column. So the tools row never squeezes the title: it
    // wraps onto more lines, right-aligned and in order (the review chip had
    // made it ~860 px wide at 1147 and the title spilled under it). Only the
    // switcher itself can still make where you are wrap, as before. The line
    // grows taller instead, and `--starmap-top-line` follows it. On a constellation's
    // ground with a card open the line is its left column alone: the sky beside it is
    // free, for Murmi's bubble too.
    <div ref={topLineRef} data-starmap-overlay className={cn('pointer-events-none absolute top-[calc(1rem+var(--starmap-notice-height,0px))]', TOP_LINE_LAYER, surfaceUp && cardOpenWide ? 'left-6 max-w-[50%]' : 'inset-x-6 grid grid-cols-[fit-content(50%)_minmax(min-content,1fr)] items-start gap-4')}>
      <div data-starmap-top-where className="pointer-events-auto min-w-0">
        <div ref={trailRef} data-starmap-where data-canvas-keepout={inZone ? '' : undefined} className="flex w-max max-w-full min-w-0 flex-col">
          {trail}
          {headingLeft && heading}
        </div>
      </div>
      {/*
        A star's card open, this stack folds away (card 136 follow-up): the card
        takes the right column from under the top line down to Ask. Hidden, not
        unmounted, so the review reminder and the switch keep their state; the
        top line, measured, shrinks to the trail and the card moves up under it.
      */}
      <MotionAside
        ref={topToolsRef}
        away={cardOpenWide}
        role="aside"
        data-starmap-top-tools
        onFocus={() => {
          stackFocused.current = true
        }}
        onBlur={(event) => {
          // Hidden or removed, the focus goes nowhere (no related target): still "in the stack" for the card to catch.
          if (event.relatedTarget) stackFocused.current = false
        }}
        // As wide as what is in it: the constellation tree is pressed and scrolled beside it.
        className="pointer-events-auto flex min-w-0 flex-col items-end gap-2 justify-self-end"
      >
        {subjectFold}
        <MotionGlide id={besides} role="heading" data-starmap-tools-row data-canvas-keepout={inZone ? '' : undefined} className="flex max-w-full flex-wrap items-center justify-end gap-2">
          {findTools}
          {statusStrip}
        </MotionGlide>
      </MotionAside>
    </div>
  ) : (
    // 卡 139：手机分行。上面返回银河与工具，第 1 级下面是学科切换与点亮数，进了星座是路径。
    // 第 1 级的学科切换钮在右边（宽屏行星在右上角），放得下就和返回银河同一行，放不下自成一行，仍靠右；点亮数右对齐在它下面。
    <div ref={topLineRef} data-starmap-overlay data-starmap-phone-top className={`pointer-events-auto absolute inset-x-4 ${TOP_LINE_LAYER} top-[calc(0.5rem+var(--starmap-notice-height,0px))] flex flex-col gap-1`}>
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <div className="flex min-h-11 min-w-0 items-center">{surfaceUp ? trail : galaxyLink}</div>
        {(findTools || statusStrip) && (
          <div className="ml-auto flex min-h-11 shrink-0 items-center gap-1">
            {findTools}
            {statusStrip}
          </div>
        )}
        {switcher && !surfaceUp && (
          <MotionAside away={!phoneWhole} role="heading" data-phone-subject={phoneWhole ? '' : undefined} className="ml-auto flex max-w-full min-w-0 flex-col items-end gap-1">
            {phoneWhole && (
              <>
                {switcher}
                <div className="relative">
                  <MotionSwap id={subjectId} role="heading" order={subjectOrder} className="flex items-baseline gap-x-1.5 whitespace-nowrap">
                    {phoneTally}
                  </MotionSwap>
                </div>
              </>
            )}
          </MotionAside>
        )}
      </div>
      {surfaceUp ? <div data-starmap-where className="flex min-w-0 flex-col">{heading}</div> : whereYouAre}
    </div>
  )

  return (
    // The map fills its container whatever the container's display: the frame
    // takes the parent's height (a flex column's remaining space, or a block
    // with a definite height, such as #66's Ask page area) and the stage sits
    // absolutely inside it, so it is never left at its 320 px minimum. The
    // stage's own size is what the engine measures.
    <div data-starmap-frame className="relative h-full min-h-[320px] w-full flex-1">
      {/* Out of the stage in React's tree as well: its pointer and key handlers are the map's, not the bar's. */}
      {topBarSlot && searchTool && createPortal(searchTool, topBarSlot)}
      <div
        ref={stageRef}
        // `clip`, not `hidden`: the hidden links of stars past the edge make it wider, and a focus would scroll the whole stage sideways (#869).
        className="absolute inset-0 touch-none overflow-clip outline-none select-none [-webkit-touch-callout:none]"
        data-starmap-stage
        data-layer={target.layer}
        style={
          demo || topLine > 0
            ? ({
                ...(demo ? { '--starmap-notice-height': `${DEMO_NOTICE_HEIGHT}px` } : {}),
                ...(topLine > 0 ? { '--starmap-top-line': `${topLine}px` } : {}),
              } as CSSProperties)
            : undefined
        }
        // Focusable only from code: where focus goes when a choice removes the link it was on.
        tabIndex={-1}
        onFocus={() => {
          focusWithin.current = true
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) focusWithin.current = false
        }}
        data-zoom-band={visible.zoom.band}
        // On the whole view star names are off and a cluster chosen opens its route scene (#747).
        data-whole-view={String(visible.zoom.wholeView)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        // A finger holding a star (#136) is not asking for the context menu.
        onContextMenu={(event) => {
          if (engineRef.current?.holdingStar) event.preventDefault()
        }}
        onPointerLeave={() => engineRef.current?.hoverAt(null)}
        onKeyDown={onKeyDown}
      >
        <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 block h-full w-full" />
        {/* Under the tree and under a ground: the canvas's own constellations are not to be seen between one picture and the next. */}
        {layersKnown && (
          <MotionAside key={settled} away={!treeUp && !surfaceUp} role="cover" aria-hidden="true" data-starmap-tree-sky className="starmap-tree pointer-events-none absolute inset-x-0" style={{ top: treeBand.top, height: Math.max(0, treeBand.bottom - treeBand.top) }} />
        )}
        <MotionAside key={`ground-${settled}`} away={!surfaceUp} role="scene" data-starmap-ground className="absolute inset-0">
          {surfaceUp && shellNebula && (
            <RegionSurface
              handle={surfaceRef}
              map={map}
              nebulaId={groundId}
              name={shellNebula.name}
              // Murmi pointing at a star (`marked`) opens nothing: a press on it still has to.
              selectedId={currentStar?.unitId ?? null}
              showId={target.layer === 'nebula' ? (target.whole?.star ?? marked ?? null) : null}
              width={stageSize.width}
              height={stageSize.height}
              layout={groundLayout(wide, stageSize.width, reserved)}
              reserved={reserved}
              reducedMotion={reducedMotion}
              onSelect={(unitId, byKey) => {
                cardAsked.current = byKey ? unitId : null
                chooseRef.current({ layer: 'star', nebulaId: groundId, unitId })
              }}
              onDeselect={letGo}
              onMoved={onTreeMoved}
              landing={descent !== 'none'}
              onLanded={() => setDescent('landed')}
            >
              {topRows}
            </RegionSurface>
          )}
        </MotionAside>
        {overlay?.(locateStar, watchMap, igniteStar, treeUp || surfaceUp)}

        {demo && (
          // A line of text on the sky, no rule under it: bar, notice and subject row are one sky (#649).
          <p data-starmap-notice className="absolute inset-x-0 top-0 m-0 flex h-[var(--starmap-notice-height)] items-center justify-center px-2 text-[12px] text-[color:var(--on-sky-text-body)]">
            {t('demo.notice')}
          </p>
        )}

        {/* Top: where you are, the subject switcher (#72 point 7), and the tally.
          * The lit count is the where-you-are line's alone: it follows the view
          * (the whole map or a nebula), and the tally said the same number again. */}
        <Dialog.Root open={helpOpen} onOpenChange={setHelpOpen}>
          <MotionAside key={settled} away={surfaceUp} role="heading" data-starmap-map-rows className="pointer-events-none absolute inset-0">
            {!surfaceUp && topRows}
          </MotionAside>
          {/*
            The help star, bottom left (card 136 follow-up), the zoom pair's mirror
            bottom right: the same 44 button on the same flat pill, the same offset
            over Ask's docked composer, lifted the same way over what covers the corner.
          */}
          {(['low', 'overNav', 'up'] as const).map((place) => {
            // One star, in one of these places: from one to another it goes here and comes there, with what changes around it.
            const here = helpShown && place === (helpUp ? 'up' : !wide && navUp ? 'overNav' : 'low')
            const up = place === 'up'
            return (
              <MotionAside
                key={`${place}-${settled}`}
                away={!here}
                role="aside"
                ref={here ? helpCornerRef : undefined}
                data-starmap-overlay={here ? '' : undefined}
                data-canvas-keepout={here ? '' : undefined}
                data-starmap-help-corner={here ? '' : undefined}
                data-help-up={here && up ? '' : undefined}
                className={cn(
                  // Over the constellation tree, which reaches down to it under the primary tier's taller dock (#903).
                  'starmap-flat pointer-events-auto absolute z-1 flex w-[var(--starmap-zoom-width)] justify-center rounded-[var(--corner-pill)] p-0.5',
                  up ? 'right-4 top-[calc(0.5rem+var(--starmap-notice-height,0px))]' : wide ? 'left-6 bottom-[calc(1.5rem+var(--page-bottom-inset,0px))]' : 'left-4 bottom-[calc(1rem+var(--page-bottom-inset,0px))]',
                )}
              >
                {here && (
                  <Dialog.Trigger asChild>
                    <button type="button" data-starmap-help-button aria-label={t('help.open')} title={t('help.open')} className={cn(statusButton, 'group text-[color:var(--lit-soft)]')}>
                      <svg data-starmap-help-star aria-hidden="true" viewBox="0 0 24 24" className="size-[21px] opacity-85 group-hover:opacity-100 group-focus-visible:opacity-100">
                        <path
                          d="M12 2.6l2.83 5.95 6.54.86-4.79 4.53 1.21 6.48L12 17.27l-5.79 3.15 1.21-6.48-4.79-4.53 6.54-.86z"
                          fill="currentColor"
                          stroke="currentColor"
                          strokeWidth={1.6}
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                  </Dialog.Trigger>
                )}
              </MotionAside>
            )
          })}
          {/*
            What the glyphs mean and how to move (#146, #643), behind the help
            star bottom left. A modal dialog: focus stays in it, Escape or the
            close button or a tap outside closes it, and focus goes back to the
            star. On a phone a sheet along the bottom; on a wide stage a panel
            that opens over the star, as high as the room under the top line,
            scrolling inside. In the stage, not portalled: the sky's tokens and
            the stage's size hold inside it.
          */}
          {helpShown && (
            <div data-starmap-overlay data-starmap-help>
              <Dialog.Overlay className="absolute inset-0 z-20 bg-black/40" />
              <Dialog.Content
                aria-describedby={undefined}
                data-starmap-help-dialog
                className={cn(
                  'starmap-flat absolute z-20 flex touch-pan-y flex-col gap-2.5 overflow-y-auto overscroll-contain rounded-[var(--corner-card)] px-4 pt-2 pb-4 text-on-sky focus-visible:outline-none',
                  wide
                    ? 'left-6 bottom-[calc(var(--starmap-help-top,calc(1.5rem+48px+var(--page-bottom-inset,0px)))+8px)] w-[min(460px,calc(100%-48px))] max-h-[calc(100%-var(--starmap-top-line,76px)-20px-var(--starmap-help-top,calc(1.5rem+48px+var(--page-bottom-inset,0px))))]'
                    : 'inset-x-3 bottom-[calc(12px+var(--page-bottom-inset,0px))] max-h-[calc(100%-24px-var(--page-bottom-inset,0px))]',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <Dialog.Title className="m-0 text-[17px] font-semibold leading-tight text-on-sky">{t('help.open')}</Dialog.Title>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label={t('help.close')}
                      title={t('help.close')}
                      className="-mr-2 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent p-0 text-[color:var(--on-sky-plain)] hover:bg-[color:var(--shell136-chip)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring"
                    >
                      <X size={18} strokeWidth={1.6} aria-hidden="true" />
                    </button>
                  </Dialog.Close>
                </div>
                {guideMenu?.(() => setHelpOpen(false))}
                {!surfaceUp && <h3 className="m-0 text-[13px] font-semibold text-on-sky">{t('legend.label')}</h3>}
                {surfaceUp ? <SurfaceLegend /> : <LegendBody t={t} />}
                {onReplayTips && (
                  <button
                    type="button"
                    data-starmap-replay-tips
                    onClick={() => {
                      onReplayTips()
                      setHelpOpen(false)
                    }}
                    className="-ml-2 inline-flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-[8px] border-0 bg-transparent px-2 t-meta text-[color:var(--on-sky-plain)] hover:bg-[color:var(--shell136-chip)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring"
                  >
                    <RotateCcw size={14} strokeWidth={1.8} aria-hidden="true" />
                    {t('emptyStates.help.replay')}
                  </button>
                )}
              </Dialog.Content>
            </div>
          )}
        </Dialog.Root>

        {/*
          The parallel DOM: one link per star on screen, blurred or not. Not under the constellation
          tree (#976): it covers the sky, and every Tab stop and every constellation is the tree's then.
        */}
        {!parallelDomGone && !surfaceUp && !(treeUp && treeHasPlanets) && (
          <nav aria-label={t('stage.label', { subject: map.subject.name })} className="pointer-events-none absolute inset-0">
            <h2 className="sr-only">{t('stage.nebulae')}</h2>
            <ul className="m-0 list-none p-0">
              {/* 卡 138 D：星座天空只列当前学科的星座区。 */}
              {nebulaeInCourse.filter(({ nebula }) => !figuredSky || (nebula.subjectId ?? subjectId) === subjectId).map(({ nebula, index: nebulaIndex }) => {
                const inNebula = visibleByNebula.get(nebula.topicId) ?? []
                const isCurrent = currentNebula?.topicId === nebula.topicId
                const disc = visible.nebulae[nebulaIndex]
                const pill = focusPill?.id === nebula.topicId ? focusPill : undefined
                const spot = disc ? nebulaFocusSpot(disc, stageSize, controlBands(wide, stageSize.bottomInset, demo, topLine), pill) : null
                return (
                  <li key={nebula.topicId} data-nebula={nebula.topicId}>
                    {isCurrent ? (
                      <span className="sr-only">{nebulaText(nebula)}</span>
                    ) : (
                      <Link
                        to={here(pathForTarget(subjectOfNebula(map, nebula.topicId), { layer: 'nebula', nebulaId: nebula.topicId }))}
                        className="starmap-nebula-link"
                        data-nebula-link={nebula.topicId}
                        // Shown on focus as a name pill by its own nebula, inside the band
                        // between the page's controls, never under the legend (WCAG 2.4.11).
                        style={spot ? { transform: `translate(${spot.x}px, ${spot.y}px) translateX(-50%)`, height: pill?.height ?? NEBULA_FOCUS_HEIGHT, maxWidth: Math.max(32, stageSize.width - 32) } : undefined}
                        data-focus-top={spot?.y}
                        onClick={(event) => {
                          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
                          if (openCluster(nebula.topicId)) event.preventDefault()
                        }}
                        onFocus={(event) => { measureFocusPill(event.currentTarget); focusNebula(nebulaIndex) }}
                        onBlur={() => focusNebula(-1)}
                        onKeyDown={stepNebula}
                      >
                        <span aria-hidden="true">{nebula.name}</span>
                        <span className="sr-only">{nebulaText(nebula)}</span>
                      </Link>
                    )}
                    {inNebula.length > 0 && (
                      <ul className="m-0 list-none p-0">
                        {inNebula.map((entry) => {
                          const star = stars[entry.index]
                          const to: LayerTarget = { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }
                          // Tab reaches a star once stars are big enough to pick (#134), and in
                          // the chosen nebula; far out, Tab goes nebula by nebula (and to the
                          // recommended star), and a screen reader still reads every star.
                          // The recommended star stays a Tab stop everywhere: it is the way in.
                          const tabbable = pickable || isCurrent || Boolean(star.recommendation)
                          return (
                            <li key={star.unitId}>
                              {/* A plain anchor, not a router Link: a thousand of these re-render at once. */}
                              <a
                                href={here(pathForTarget(subjectOfNebula(map, star.nebulaId), to))}
                                className="starmap-link"
                                data-unit={star.unitId}
                                data-index={entry.index}
                                tabIndex={tabbable ? undefined : -1}
                                style={{
                                  width: size,
                                  height: size,
                                  transform: `translate(${entry.x - size / 2}px, ${entry.y - size / 2}px)`,
                                }}
                                onClick={(event) => {
                                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
                                  event.preventDefault()
                                  if (openCluster(star.nebulaId)) return
                                  chooseRef.current(to)
                                }}
                                onFocus={() => focusStar(entry.index)}
                                onBlur={() => focusStar(-1)}
                                onKeyDown={stepStar}
                              >
                                <span className="sr-only">{starLabel(t, star, pathSteps.get(star.unitId), reading.next.has(star.unitId))}</span>
                              </a>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </li>
                )
              })}
            </ul>
          </nav>
        )}

        {stars.length === 0 && (
          <p className="absolute inset-x-4 top-1/2 m-0 -translate-y-1/2 text-center text-[15px] text-[color:var(--on-sky-text-body)]">
            {t('empty')}
          </p>
        )}

        {/* On a constellation's ground the top line is at the left alone: the card has its side from the top. */}
        <div data-starmap-overlay ref={cardRef} style={surfaceUp ? ({ '--starmap-top-line': '0px' } as CSSProperties) : undefined}>
          {/* There with no star too, to see itself out. */}
          {!wide ? (
            <StarSheet demo={demo} map={map} star={currentNebula && currentStar && !descending ? currentStar : null} reducedMotion={reducedMotion} onClose={letGo} onRest={setSheetRest} />
          ) : (
            // Its copy on the way out is no floor for the corner controls (`ZOOM_FLOORS`): not straight in the overlay.
            <div className="contents">
              <StarCard demo={demo} map={map} star={currentNebula && currentStar && !descending ? currentStar : null} reducedMotion={reducedMotion} />
            </div>
          )}
        </div>

        {/* Panned away from the star layer's star: a way back, pointing at it (#132). */}
        {currentStar && hint && (
          <div data-starmap-overlay>
            <button
              type="button"
              data-star-hint
              aria-label={t('nav.backToStar', { name: currentStar.name })}
              onClick={() => engineRef.current?.recentre()}
              className="starmap-flat absolute left-0 top-0 inline-flex min-h-11 max-w-[220px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold text-on-sky hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              style={{
                transform: `translate(${Math.round(hint.x)}px, ${Math.round(hint.y)}px) translate(${-hint.alignX * 100}%, ${-hint.alignY * 100}%)`,
              }}
            >
              <ArrowUp size={16} strokeWidth={1.8} aria-hidden="true" className="shrink-0" style={{ transform: `rotate(${hint.angle + Math.PI / 2}rad)` }} />
              <span aria-hidden="true" className="truncate">{currentStar.name}</span>
            </button>
          </div>
        )}


        {/* 卡 138 A：第 1 级转盘：两侧转动按钮、正中星座的信息卡与位置圆点。 */}
        {layersKnown && (
          <MotionAside away={!treeUp} role="heading" className="pointer-events-none absolute inset-0">
            {treeUp && (
              <ConstellationTree
                map={map}
                subjectId={map.subject.subjectId}
                subjectName={map.subject.name}
                wide={wide}
                width={stageSize.width}
                top={treeBand.top}
                bottom={treeBand.bottom}
                corners={treeBand.corners}
                aside={toggleAside}
                reducedMotion={reducedMotion}
                onOpen={(id) => {
                  if (!openCluster(id)) engineRef.current?.focusRegion(id)
                }}
                corner={{ host: cornerSlot, buttonClass: statusButton, place: placeOverlays, ceiling }}
                pick={treePick}
                onPickTaken={onTreePicked}
                onAcross={onTreeAcross}
                moments={treeMoments}
                onMoved={onTreeMoved}
                onPickChange={onTreePickChange}
                quiet={guided !== null}
                order={subjectOrder}
              />
            )}
          </MotionAside>
        )}
        {/* 卡 140：从星座树换到转盘（一次看一座）；自成一个角上按钮，叠在缩放这一对之上（`stackOverCorner`）。 */}
        {layersKnown && (
          <MotionAside
            away={!treeUp}
            role="aside"
            ref={treeUp ? viewToggleRef : undefined}
            data-starmap-overlay={treeUp ? '' : undefined}
            data-canvas-keepout={treeUp ? '' : undefined}
            data-starmap-view-toggle={treeUp ? '' : undefined}
            className={cn(
              'starmap-flat pointer-events-auto absolute flex w-[var(--starmap-zoom-width)] flex-col items-center rounded-[var(--corner-pill)] p-0.5 not-has-[button]:hidden',
              wide ? 'right-6' : 'right-4',
            )}
          >
            {treeUp && <div ref={setCornerSlot} data-starmap-corner-slot className="contents" />}
            {/* Not while the guide talks about the tree: it stays. */}
            {treeUp && !guided?.tree && (
              <button type="button" data-tree-to-carousel aria-label={t('tree.showCarousel')} title={t('tree.showCarousel')} onClick={() => setTreeOff(true)} className={statusButton}>
                <GalleryHorizontal size={18} strokeWidth={1.8} aria-hidden="true" />
              </button>
            )}
          </MotionAside>
        )}
        {/*
          The zoom pair, bottom right. The wheel, a pinch, a double
          tap and + / - zoom too; these two are the way with one pointer or one
          finger and no gesture (WCAG 2.5.1). Disabled at either end of the zoom.
          After the constellation tree in the DOM: the tree's box reaches the corner and would cover it.
          Not in a constellation (#873), nor beside an open card: it fits the screen as it is, and the way back once zoomed in is below.
        */}
        <MotionAside
          away={!zoomShown}
          role="aside"
          ariaRole="group"
          aria-label={t('zoom.group')}
          ref={zoomShown ? zoomPairRef : undefined}
          data-starmap-overlay={zoomShown ? '' : undefined}
          data-canvas-keepout={zoomShown ? '' : undefined}
          data-starmap-zoom={zoomShown ? '' : undefined}
          className={cn(
            'starmap-flat pointer-events-auto absolute flex w-[var(--starmap-zoom-width)] flex-col items-center gap-1 rounded-[var(--corner-pill)] p-0.5',
            wide ? 'right-6 bottom-[calc(1.5rem+var(--page-bottom-inset,0px))]' : 'right-4 bottom-[calc(1rem+var(--page-bottom-inset,0px))]',
          )}
        >
          {zoomShown &&
            (['in', 'out'] as const).map((direction) => (
              <button
                key={direction}
                type="button"
                data-starmap-zoom-step={direction}
                aria-label={t(`zoom.${direction}`)}
                title={t(`zoom.${direction}`)}
                disabled={direction === 'in' ? visible.zoom.atMax : visible.zoom.atMin}
                onClick={() => engineRef.current?.step(direction)}
                className={cn(statusButton, 'disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent')}
              >
                {direction === 'in' ? <Plus size={18} strokeWidth={1.8} aria-hidden="true" /> : <Minus size={18} strokeWidth={1.8} aria-hidden="true" />}
              </button>
            ))}
        </MotionAside>

        <MotionAside
          away={!backToWhole}
          role="aside"
          ref={backToWhole ? zoomPairRef : undefined}
          data-starmap-overlay={backToWhole ? '' : undefined}
          data-canvas-keepout={backToWhole ? '' : undefined}
          data-starmap-whole={backToWhole ? '' : undefined}
          className={cn(
            'starmap-flat pointer-events-auto absolute flex w-[var(--starmap-zoom-width)] justify-center rounded-[var(--corner-pill)] p-0.5',
            wide ? 'right-6 bottom-[calc(1.5rem+var(--page-bottom-inset,0px))]' : 'right-4 bottom-[calc(1rem+var(--page-bottom-inset,0px))]',
          )}
        >
          {backToWhole && (
            <button
              type="button"
              aria-label={t('zoom.whole')}
              title={t('zoom.whole')}
              onClick={() => {
                engineRef.current?.focusRegion(shellNebula.topicId)
                // It goes once the whole constellation is back: the focus waits on the map, not on the page.
                stageRef.current?.focus({ preventScroll: true })
              }}
              className={statusButton}
            >
              <Minimize2 size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}
        </MotionAside>

        {layersKnown && (
          <MotionAside away={!carouselUp || treeUp} role="heading" className="pointer-events-none absolute inset-0">
            {carouselUp && !treeUp && carousel && (
              <Carousel
                map={map}
                regionId={carousel.regionId}
                prevId={carousel.prevId}
                nextId={carousel.nextId}
                way={carousel.way}
                wide={wide}
                slotY={slotY}
                roomFor={landingBand ? `${landingBand.y0}:${landingBand.y1}` : ''}
                onTurn={turn}
                onZoomIn={(id) => {
                  if (!openCluster(id)) engineRef.current?.focusRegion(id)
                }}
                onOpen={openCluster}
                cardRef={carouselCardRef}
                titleTop={carouselPlace.titleTop}
                titleRef={carouselTitleRef}
                onJump={onJump}
              />
            )}
          </MotionAside>
        )}

        {/* 第 2 级底部：换到同一学科的别的星座。落在星球上时没有。 */}
        <ConstellationNav key={`nav-${settled}`} map={map} regionId={navUp ? (shellNebula?.topicId ?? null) : null} wide={wide} stageWidth={stageSize.width} onGo={goRegion} />

        <p role="status" aria-live="polite" className="sr-only">
          {announcement}
        </p>
      </div>
    </div>
  )
}
