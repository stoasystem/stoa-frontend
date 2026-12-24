/*
 * From a star on the map into its chapter and back (`docs/agents/motion.md`,
 * "From page to page"): the camera goes into the star while the sky round it
 * passes by, and the star comes to rest as the end of the chapter's route, or
 * in its heading. One star the whole way, drawn here; the map is a picture of
 * itself and the chapter its own page (or a copy, once that has gone).
 */
import { clamp, createPaint, smoothstep, type Copy, type PassageControls, type PassageEnd, type PassageScene } from '@/motion'
import { liveMap, MAP_PAGE } from '@/features/starmap/liveMap'
import { chapterPath, SKILL_PARAM, starQuizPath } from '@/features/chapter/useChapter'
import { CHAPTER_FROM, chapterSide, type ChapterSide } from './chapterSide'
import { mapSide, windowSize, type MapSide } from './mapSide'
import { drawNameBetween, drawNameOnMap, nameOnMap, nameReach, sameWords, type NameOnMap } from './nameDrawing'
import { drawStarAt, poseAtHome, poseBetween, poseOnMap, readInk, type Pose, type StarAtHome } from './starDrawing'

/** The chapter's page, by the name a passage knows it (`usePassagePage`). */
export const CHAPTER_PAGE = 'chapter'

/** Until the chapter is there: the sky is gone and the star nearly home. And until the map is: nothing of the sky is to be seen yet. */
const HELD_IN = 0.5
const HELD_OUT = 0.55
/** Going back with no picture of the map at hand, it waits this long for the map itself (ms); with one, that is what is seen meanwhile. */
const MAP_WAIT = 300
const PICTURE_WAIT = 2000
/** The map drew the star somewhere else than the picture has it (px). */
const MOVED = 1

const endOf = (path: string, unitId: string, from: string): PassageEnd | 'aside' | null => {
  const [pathname, search = ''] = path.split('?')
  const own = chapterPath(unitId)
  if (pathname === own) return new URLSearchParams(search).has(SKILL_PARAM) ? 'aside' : 1
  if (pathname.startsWith(`${own}/`) || pathname === starQuizPath(unitId)) return 'aside'
  return path === from || pathname.startsWith('/map/') ? 0 : null
}

/** From the star of `unitId` on the map on screen, at the address `from`; null if it is not to be seen there. */
export function starFlight(unitId: string, from: string, { layers, giveUp }: PassageControls): PassageScene | null {
  const map = liveMap()
  const first = map && mapSide(map, unitId)
  if (!first) return null
  const { behind, above } = layers
  const ink = readInk(map.stage)
  const family = getComputedStyle(map.stage).getPropertyValue('--font-body').trim() || 'sans-serif'

  let near: MapSide | null = first
  let words: NameOnMap | null = nameOnMap(first.picture, family, ink)
  let star = first.picture.star
  let base: Pose = poseOnMap(star, first.stage.left + star.x, first.stage.top + star.y)
  let chapter: ChapterSide | null = null
  let copy: Copy | null = null
  /** The page with the chapter in it, while it is there. */
  let page: HTMLElement | null = null
  let home: StarAtHome & { kind: 'route' | 'head' } = expectedHome(first)
  let goal: PassageEnd = 1
  let at = 0
  let presence = 1
  /** From when on the chapter comes in, and the name is on its way to it: from the start if it was there then. */
  let joined = 0
  /** An end turned out to be elsewhere: what is left of the difference, all of it at `from`. */
  let drift: { from: number; by: Pose } | null = null
  /** The page's scroll `home` was measured at, and how far it has been scrolled since: the page takes its star along. */
  let scroll = 0
  let scrolled = 0
  let pose = base
  let awake = false
  let fading = false
  let resting = false
  let flying: [HTMLElement, number][] = []
  /** The address it is to go to next: another map than the one left has nothing to do with the picture. */
  let asked = from
  const ground = createPaint()
  const hidden = createPaint()

  const canvas = document.createElement('canvas')
  canvas.dataset.flightStar = ''
  const context = canvas.getContext('2d')
  Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', maxWidth: 'none', willChange: 'transform' })
  let frameBox = { left: 0, right: 0, top: 112, bottom: 132, ratio: 1 }
  const dust = document.createElement('div')
  dust.className = 'bg-sky'
  dust.dataset.surface = 'sky'
  Object.assign(dust.style, { position: 'absolute' })
  const edge = document.createElement('div')
  Object.assign(edge.style, { position: 'absolute', left: '0', right: '0', height: '1px', background: 'var(--sky-glass-border)' })

  /** Where the chapter's star will most likely be, before the chapter says. */
  function expectedHome(side: MapSide): typeof home {
    const wide = window.innerWidth >= 996
    const left = Math.max(48, (window.innerWidth - 1120) / 2)
    return wide
      ? { kind: 'route', x: window.innerWidth - left - 112, y: side.stage.top + 344, unit: 0.96, progress: side.picture.star.progress, lit: false }
      : { kind: 'head', x: 46, y: side.stage.top + 99, unit: 0.455, progress: side.picture.star.progress, lit: false }
  }

  function size() {
    const reach = nameReach(words, chapter?.name ?? null)
    const [left, right] = [Math.max(112, Math.ceil(reach.left) + 24), Math.max(112, Math.ceil(reach.right) + 24)]
    const ratio = Math.min(3, Math.max(1, window.devicePixelRatio || 1))
    if (left === frameBox.left && right === frameBox.right && ratio === frameBox.ratio) return
    frameBox = { ...frameBox, left, right, ratio }
    canvas.width = Math.round((left + right) * ratio)
    canvas.height = Math.round((frameBox.top + frameBox.bottom) * ratio)
    canvas.style.width = `${left + right}px`
    canvas.style.transformOrigin = `${left}px ${frameBox.top}px`
    canvas.style.height = `${frameBox.top + frameBox.bottom}px`
  }

  /** On the stage: the layers filled, the pages let through to them. */
  function show() {
    for (const layer of [behind, above]) {
      layer.dataset.surface = 'sky'
      layer.hidden = false
    }
    behind.style.background = 'var(--sky)'
    behind.append(dust)
    near?.show(behind, above)
    behind.append(...[canvas, near?.planet].filter((one) => one instanceof HTMLElement))
    above.append(edge)
    size()
    awake = true
  }

  function clearLayers() {
    awake = false
    fading = false
    if (resting) liveMap()?.rest((resting = false))
    flying = []
    near?.hide()
    copy?.remove()
    copy = null
    for (const layer of [behind, above]) {
      layer.replaceChildren()
      layer.hidden = true
      layer.removeAttribute('style')
      delete layer.dataset.surface
    }
    ground.clear()
    hidden.clear()
    drift = null
  }

  /** The page whose element this is lets what is behind it through, and stands over it. */
  function letThrough(element: HTMLElement) {
    const shell = element.closest<HTMLElement>('[data-app-shell]')
    ground.set(shell, 'background', 'none')
    ground.set(shell, 'position', 'relative')
    ground.set(shell, 'z-index', '0')
    ground.set(element.closest('main'), 'background', 'none')
    ground.set(shell?.querySelector<HTMLElement>('[data-top-bar]'), 'border-color', 'transparent')
  }

  /** The map's own page is there all along, for the pointer and the keyboard; it is only not to be seen. */
  function hideMap(stage: HTMLElement) {
    letThrough(stage)
    hidden.set(stage.closest('main'), 'opacity', '0')
    // Its search is drawn over the bar while it goes and comes.
    const tools = stage.closest('[data-app-shell]')?.querySelector('[data-top-bar-slot]')?.firstElementChild
    if (tools instanceof HTMLElement) hidden.set(tools, 'opacity', '0')
  }

  function placeGround(element: HTMLElement) {
    const box = element.closest('main')?.getBoundingClientRect()
    if (!box) return
    Object.assign(dust.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` })
    edge.style.top = `${Math.max(0, box.top + window.scrollY - 1)}px`
  }

  /** `change` moves an end: what is drawn now stays where it is and goes over to the new way as it goes on. */
  function redirect(change: () => void) {
    const before = pose
    change()
    size()
    const now = poseAt()
    const by = { x: before.x - now.x, y: before.y - now.y, core: before.core - now.core, ring: before.ring - now.ring, line: before.line - now.line }
    drift = at > 0 && at < 1 && awake ? { from: at, by } : null
  }

  const wayAt = (p: number) => 1 - (1 - p) ** (home.kind === 'route' ? 1.45 : 2.4)

  function poseAt(): Pose {
    const there = poseAtHome(home)
    if (scrolled) there.y -= scrolled
    return poseBetween(base, there, at, wayAt(at))
  }

  /** The chapter as it is on the page now. True if there is one to come to. */
  function adopt(element: HTMLElement): boolean {
    chapter?.clear()
    const next = chapterSide(element)
    if (!next) return false
    const known = chapter !== null
    redirect(() => {
      chapter = next
      home = next.home
      scroll = window.scrollY
      scrolled = 0
      if (!known) joined = at
    })
    placeGround(element)
    return true
  }

  function draw() {
    if (!awake) return
    if (page?.isConnected && !copy && chapter) scrolled = window.scrollY - scroll
    pose = poseAt()
    if (drift) {
      const left = goal === 1 ? (1 - at) / (1 - drift.from) : at / drift.from
      const share = smoothstep(0, 1, clamp(left))
      for (const key of ['x', 'y', 'core', 'ring', 'line'] as const) pose[key] += drift.by[key] * share
    }
    near?.frame(at, presence, pose)
    const together = sameWords(words, chapter?.name ?? null)
    dust.style.opacity = (smoothstep(0.3, 0.85, at) * presence).toFixed(4)
    edge.style.opacity = (smoothstep(0.3, 0.7, at) * presence).toFixed(4)
    // One that came late comes in all the same, over what is left of the way.
    const since = joined > CHAPTER_FROM ? CHAPTER_FROM + (1 - CHAPTER_FROM) * clamp((at - joined) / (1 - joined)) : at
    chapter?.frame(since, presence, { x: pose.x, y: pose.y + scrolled }, together)
    canvas.style.opacity = presence.toFixed(4)
    if (!context) return
    const { left, right, top, bottom, ratio } = frameBox
    // On whole device pixels: a line drawn between two of them is soft.
    const x0 = Math.round((pose.x - left) * ratio) / ratio
    const y0 = Math.round((pose.y - top) * ratio) / ratio
    canvas.style.transform = `translate(${x0}px, ${y0}px)`
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.clearRect(0, 0, left + right, top + bottom)
    const spot = { ...pose, x: pose.x - x0, y: pose.y - y0 }
    drawStarAt(context, star, home, spot, at, ink)
    if (!words) return
    if (together && chapter?.name) {
      const p = clamp((at - joined) / (1 - joined))
      drawNameBetween(context, words, chapter.name, spot.x, spot.y, p, 1 - (1 - p) ** 2.4, ink)
    } else {
      const from = chapter ? Math.min(joined, 0.6) : at
      drawNameOnMap(context, words, spot.x, spot.y, 1 - smoothstep(from, from + 0.25, at))
    }
  }

  /** The map itself, once it stands still, with what it shows now if that is not what the picture shows. False: the star is not on it. */
  function takeMap(): boolean {
    const now = liveMap()
    if (!now) return false
    const spot = now.where(unitId)
    const box = now.stage.getBoundingClientRect()
    if (near && spot && Math.hypot(box.left + spot.x - base.x, box.top + spot.y - base.y) <= MOVED && near.stage.height === box.height) return true
    const next = mapSide(now, unitId)
    if (!next) return false
    near?.hide()
    redirect(() => {
      near = next
      star = next.picture.star
      words = nameOnMap(next.picture, family, ink)
      base = poseOnMap(star, next.stage.left + star.x, next.stage.top + star.y)
      if (awake) {
        near.show(behind, above)
        behind.append(...[canvas, near.planet].filter((one) => one instanceof HTMLElement))
      }
    })
    return true
  }

  let landed = false
  show()
  hideMap(map.stage)

  return {
    endAt(path) {
      const end = endOf(path, unitId, from)
      if (end === 0) asked = path
      return end
    },
    reach(to, reduced) {
      if (to !== goal) landed = false
      // While the student is on the way out the map is nobody's: left drawing it would take the chapter's time.
      if (resting !== (to === 1)) liveMap()?.rest((resting = to === 1))
      goal = to
      if (to === 1) return chapter && page?.isConnected ? 1 : reduced ? 1 : HELD_IN
      if (!landed && liveMap()?.settled()) {
        landed = takeMap()
        if (!landed) giveUp()
      }
      return near ? 0 : reduced ? 1 : HELD_OUT
    },
    there: (to) => (to === 1 ? Boolean(page?.isConnected) : landed),
    patience: (to) => (to === 1 ? Infinity : near ? PICTURE_WAIT : MAP_WAIT),
    frame(progress, seen) {
      at = progress
      presence = seen
      draw()
    },
    fade(amount) {
      // The page is itself again, under all there is of the way; that goes, as far as the bar.
      if (!fading) {
        fading = true
        if (!copy) chapter?.clear()
        ground.clear()
        hidden.clear()
        flying = [...behind.children].filter((child): child is HTMLElement => child instanceof HTMLElement && child !== dust).map((child) => [child, Number(child.style.opacity || 1)])
        behind.style.zIndex = '39'
        behind.style.clipPath = `inset(${dust.style.top || '0px'} 0 0 0)`
      }
      // First what flies, then the bare sky over the page: never one's words through the other's.
      const left = 1 - smoothstep(0, 0.5, amount)
      for (const [element, was] of flying) element.style.opacity = (was * left).toFixed(4)
      above.style.opacity = left.toFixed(4)
      behind.style.opacity = (1 - smoothstep(0.4, 1, amount)).toFixed(4)
    },
    wake() {
      const element = page
      if (!element?.isConnected || (goal === 1 && !chapterSide(element))) return false
      // Another window, or the star is lit now: the picture is of what was.
      if (near && (asked !== from || near.size !== windowSize() || (star.look !== 'lit' && element.querySelector('[data-star-lit]')))) near = null
      at = 1
      chapter = null
      show()
      letThrough(element)
      const ready = adopt(element)
      joined = 0
      return ready
    },
    rest() {
      chapter?.clear()
      clearLayers()
    },
    aside() {
      near = null
      chapter = null
      page = null
    },
    drop() {
      chapter?.clear()
      if (awake) clearLayers()
      near = null
      chapter = null
    },
    page(name, element) {
      if (name === MAP_PAGE) {
        if (awake) hideMap(element)
        return
      }
      const state = element.dataset.chapterState
      // One of its small stars is another page.
      if (state === 'skill') {
        page = null
        return
      }
      if (state === 'loading') {
        if (awake) {
          letThrough(element)
          placeGround(element)
          hidden.set(element, 'opacity', '0')
        }
        return
      }
      page = element
      if (!awake) return
      hidden.clear()
      copy?.remove()
      copy = null
      letThrough(element)
      if (goal === 0 || !adopt(element)) {
        if (goal === 1) giveUp()
        return
      }
      draw()
    },
    leaving(name, element) {
      if (name !== CHAPTER_PAGE || !awake || !chapter || chapter.root !== element) return
      const still = chapter.copyTo(above)
      if (still) {
        chapter = still.side
        copy = still.copy
        // Over the map's copy: the page came in over the sky.
        above.append(edge)
        draw()
      } else chapter = null
      if (page === element) page = null
    },
  }
}
