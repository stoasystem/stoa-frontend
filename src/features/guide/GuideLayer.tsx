/*
 * Murmi's guide on screen (#787): its one bubble, above every route. It comes
 * out of what started it -- the help star, or, started by itself, the first
 * thing it points at --, goes from step to step with what it is about, and at
 * the end goes back into the star, which is where the student finds it again.
 * It never goes out in between: not from the tree to a constellation, not on
 * Back. How it moves is `src/motion`'s (`companion`); here is only where to.
 *
 * It is drawn in a layer over the whole window (a portal, `data-guide-layer`)
 * that takes no tap itself. The words answer a press at once. The bubble
 * itself stays where it is until its new place is known -- a camera flight, a
 * scroll of the tree, a card coming in have ended -- and then makes one move;
 * the ring round what it points at (`askGuide.css`), the corner buttons that
 * step aside for it (`data-tip-cleared`) and the route making room
 * (`onSetOff`) go with that move. `guidePlace.ts` says where it stands: on a
 * phone in a dock (`Dock`), elsewhere beside what it points at, keeping the
 * place it has while that is still a good one.
 *
 * It goes under a dialog of the student's own (the help, the search, Ask risen
 * over the map, the lighthouse chat), and comes back after it: one thing at a time.
 *
 * Not a modal: it takes no focus of its own and the page behind works. It is
 * said as it comes and as its words change (`role="status"`); Escape is Skip.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Murmi } from '@/components/brand/Murmi'
import type { GuideBubbleProps, GuideTarget } from '@/features/guide/GuideBubble'
import { around, boxesOf, cardsNow, comeOver, dockPlace, drawnAll, inTheWay, placeGuide, settleTree, standsClear, steppingAside, stillGood } from '@/features/guide/guidePlace'
import { murmiFacing } from '@/features/starmap/components/MurmiBubble'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { cn } from '@/lib/utils'
import { MotionSwap, useTravellingSurface } from '@/motion'
import { useGuideBubble, useGuideStore } from '@/store/guideStore'
import '@/features/ask/askGuide.css'

/** Frames what it points at must stay put before the bubble sets out for it. */
const STILL_FRAMES = 8
/** The same where its place is a dock, which does not depend on that. */
const DOCK_FRAMES = 2
/** The longest it waits for that, ms: something on the map may never rest. */
const SETTLE_MS = 1500
/** How many times the tree is scrolled for it, at most. */
const SETTLE_TRIES = 3
/** Something over the place it has for this long, ms, and it moves clear before all is still: a scroll or a flight mostly ends sooner, and is one move then. */
const PUSHED_MS = 600
/** How often a page at rest is looked at again, ms. */
const LOOK_AGAIN_MS = 200
/** What a step points at not found for this long, ms: passed, or the bubble goes on without it. */
const MISSING_MS = 1200
/** One screen gone and the next not there yet for this long, ms: the student is somewhere without the guide. */
const HAND_OVER_MS = 400

/** Two lines more, px. */
const ROOM_TO_GROW = 40

/** The help star, bottom left: where the guide lives. */
const STAR = '[data-starmap-help-button]'
const DIALOGS = '[data-starmap-help-dialog], [data-starmap-search], [data-lighthouse-guide], [role="dialog"][aria-modal="true"]'

/** A dialog the student opened is up. `overAsk`: the step is about Ask, so Ask itself is not one. */
function covered(overAsk: boolean): boolean {
  return drawnAll(DIALOGS).some((dialog) => !dialog.closest('[data-guide-layer]') && !(overAsk && dialog.closest('[data-ask-surface]')))
}

/** Marks what is ringed; the one before fades as the new one comes (`askGuide.css`). */
function createRing() {
  let ringed: readonly HTMLElement[] = []
  return (els: readonly HTMLElement[]) => {
    for (const el of ringed) {
      if (els.includes(el)) continue
      delete el.dataset.guideTarget
      el.addEventListener('transitionend', () => el.dataset.guideTarget === undefined && delete el.dataset.guideRing, { once: true })
    }
    for (const el of els) {
      if (ringed.includes(el)) continue
      // From nothing, so it fades in: not from the outline's own colour, that of the text.
      el.style.transitionProperty = 'none'
      el.dataset.guideRing = ''
      void el.offsetWidth
      el.style.transitionProperty = ''
      el.dataset.guideTarget = ''
    }
    ringed = els
  }
}

/** Not a frame longer: what is ringed is about to be drawn elsewhere. */
function dropRing(ring: (els: readonly HTMLElement[]) => void) {
  const now = [...document.querySelectorAll<HTMLElement>('[data-guide-target]')]
  ring([])
  for (const el of now) delete el.dataset.guideRing
}

/** A star's link is put where the star is drawn only once the camera rests: until then a ring on it would stand in the empty sky. */
function onItsMark(target: GuideTarget | null): boolean {
  if (!target?.at || target.els.length === 0) return true
  const link = target.els[0].getBoundingClientRect()
  return Math.hypot(link.left + link.width / 2 - target.at.left - target.at.width / 2, link.top + link.height / 2 - target.at.top - target.at.height / 2) < 3
}

/** Exactly these step aside; the ones before come back. */
function createStepAside() {
  let aside: readonly HTMLElement[] = []
  return (controls: readonly HTMLElement[]) => {
    for (const control of aside) if (!controls.includes(control)) delete control.dataset.tipCleared
    for (const control of controls) control.dataset.tipCleared = ''
    aside = controls
  }
}

export function GuideLayer() {
  const bubble = useGuideBubble((state) => state.bubble)
  const [last, setLast] = useState<GuideBubbleProps | null>(null)
  if (bubble && bubble !== last) setLast(bubble)
  if (!last || typeof document === 'undefined') return null
  return createPortal(
    <div data-guide-layer={last.id} data-surface="sky" className="pointer-events-none fixed inset-0 z-[70]">
      <Bubble says={last} live={bubble !== null} onGone={() => setLast(null)} />
    </div>,
    document.body,
  )
}

/** `says`: what it says now, or said last, with no screen saying anything (`live` false). */
function Bubble({ says, live, onGone }: { says: GuideBubbleProps; live: boolean; onGone: () => void }) {
  const { id, title, body, announce, figure, aside, ways } = says
  const running = useGuideStore((state) => state.run !== null)
  const titleId = useId()
  const box = useRef<HTMLElement | null>(null)
  const reducedMotion = usePrefersReducedMotion()
  const { surfaceRef, traveller } = useTravellingSurface({ role: 'companion' })
  const attach = useCallback(
    (element: HTMLElement | null) => {
      box.current = element
      surfaceRef(element)
    },
    [surfaceRef],
  )
  const [up, setUp] = useState(false)
  /** The step whose place it has set out for. */
  const [placed, setPlaced] = useState<string | null>(null)
  const [found, setFound] = useState(false)
  const [note, setNote] = useState<string | undefined>(undefined)
  const [facing, setFacing] = useState<'left' | 'right'>('right')
  const latest = useRef({ says, live, running, reducedMotion, onGone })
  const wake = useRef(() => {})
  useLayoutEffect(() => {
    latest.current = { says, live, running, reducedMotion, onGone }
  })

  useEffect(() => {
    const bubble = box.current
    const layer = bubble?.parentElement
    if (!bubble || !layer) return
    const ring = createRing()
    const stepAside = createStepAside()
    let timer = 0
    let frame = 0
    let open = false
    /** On its way off the page: it is gone once it is there, not when next looked at. */
    let leaving = false
    let resized = false
    let goneAt: number | null = null
    let last: { stage: string; left: number; bottom: number } | null = null
    /** This step's, begun anew with each. */
    let step = begin('')
    /** The tree as last seen: put up again, or given its size only then, it has gone back to where it starts. */
    let tree: { el: HTMLElement; size: string; since: number } | null = null
    /** What is ringed is a star, drawn on the canvas. */
    let starRinged = false

    function begin(of: string) {
      return { of, key: '', still: 0, dockKey: '', dockStill: 0, seenAt: performance.now(), missingAt: null as number | null, settled: false, scrolls: 0, shift: undefined as number | undefined, placed: false, moved: false, overAt: null as number | null }
    }

    function leave(into: Element | null) {
      ring([])
      stepAside([])
      if (!open) return
      open = false
      leaving = true
      last = null
      setPlaced(null)
      setUp(false)
      const focused = bubble!.contains(document.activeElement)
      traveller.home(into, () => {
        leaving = false
        if (!latest.current.live) latest.current.onGone()
      })
      if (into instanceof HTMLElement && focused) into.focus({ preventScroll: true })
    }

    /** Whether to look again with the next frame. */
    const look = (): boolean => {
      const now = performance.now()
      const { says, live, running, reducedMotion } = latest.current
      if (!live) {
        goneAt ??= now
        // A step's screen gives way to the next one's: it stays where it is for that long.
        if (running && open && now - goneAt < HAND_OVER_MS) return true
        const was = open
        leave(running ? null : document.querySelector(STAR))
        if (!was && !leaving) latest.current.onGone()
        return false
      }
      goneAt = null
      if (step.of !== says.id) step = begin(says.id)
      if (covered(says.overAsk ?? false)) {
        leave(null)
        step = begin(says.id)
        return false
      }
      // Coming down to a planet (#859) is on the way too: its places are still popping up, and none of them is where it will be.
      const landing = document.querySelector('[data-landing]:not([data-motion-copy] *)') !== null
      if (says.pending || landing) {
        if (starRinged) dropRing(ring)
        starRinged = false
        step = begin(says.id)
        return landing
      }
      const target = says.find()
      if (!target) {
        step.missingAt ??= now
        if (now - step.missingAt < MISSING_MS) return false
        if (says.onAbsent) {
          says.onAbsent()
          return false
        }
      } else step.missingAt = null
      const els = target?.els ?? []
      setFound(els.length > 0)
      setNote(target?.note)
      const at = target?.at ?? around(boxesOf(els))
      const { size } = traveller
      const clear = target?.clear ?? []
      const dock = says.dock?.(els.length > 0) ?? null
      const docked = dock && dockPlace(dock, at, size)
      // The stars too: in a constellation their links are only put in place once the camera rests, and look still until then.
      const key = JSON.stringify([at, size, clear, docked, cardsNow(), target?.stars], (_, value: unknown) => (typeof value === 'number' ? Math.round(value / 2) : value))
      const treeNow = drawnAll('[data-tree-scroll]')[0]
      const treeSize = treeNow ? `${treeNow.clientHeight}/${treeNow.scrollHeight}` : ''
      if (treeNow && (tree?.el !== treeNow || (tree.size !== treeSize && now - tree.since < SETTLE_MS))) {
        // The bubble may be up before the tree is: its names are kept whole from here on.
        if (step.settled) {
          step.settled = false
          step.scrolls = 0
          step.still = 0
          if (step.placed) step.moved = true
          else step.shift = undefined
        }
        tree = { el: treeNow, size: treeSize, since: tree?.el === treeNow ? tree.since : now }
      }
      const changed = key !== step.key
      step.key = key
      step.still = changed ? 0 : step.still + 1
      if (changed && step.placed) step.moved = true
      const dockKey = JSON.stringify([docked, size])
      step.dockStill = dockKey === step.dockKey ? step.dockStill + 1 : 0
      step.dockKey = dockKey
      const ringed = onItsMark(target) ? els : []
      if (step.placed && target?.at) {
        if (ringed.length > 0) ring(ringed)
        else dropRing(ring)
      }
      if (step.placed && !step.moved && !resized) return step.still < STILL_FRAMES

      // A dock is known before what the step is about has come to rest; not with the tree still to be scrolled for it.
      // A tree on its way out (a copy of it) counts too: what comes in its place has yet to make room, and would move with its ring on.
      const onTree = says.reveal === true || document.querySelector('[data-tree-card]') !== null
      const known = docked !== null && dock !== 'above' && dock !== 'aboveOrUnder' && !onTree && step.dockStill >= DOCK_FRAMES
      // What has come over the place it has cannot wait.
      const over = open && !step.placed && !step.moved && traveller.place !== null && comeOver(traveller.place, layer)
      if (!over) step.overAt = null
      else step.overAt ??= now
      const pushed = step.overAt !== null && now - step.overAt >= PUSHED_MS
      const ready = resized || step.still >= STILL_FRAMES || (!step.placed && (known || pushed || now - step.seenAt >= SETTLE_MS))
      if (!ready) return true

      if (docked && dock && !step.settled && !pushed) {
        const settled = settleTree({ ...docked, ...size }, dock, els, says.reveal === true && step.scrolls === 0, step.shift)
        step.shift = settled.shift
        step.scrolls += 1
        const scrolls = settled.scroller !== null && Math.abs(settled.by) >= 1
        // Looked at once more when it rests: the tree may have been on its way somewhere itself.
        step.settled = !scrolls || step.scrolls >= SETTLE_TRIES
        if (scrolls) settled.scroller?.scrollBy?.({ top: settled.by, behavior: reducedMotion ? 'auto' : 'smooth' })
      } else if (!docked && says.reveal && step.scrolls === 0 && !pushed) {
        step.scrolls += 1
        els[0]?.scrollIntoView?.({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' })
        // Not before that has ended; with nothing to scroll, it is still a moment later.
        step.still = STILL_FRAMES - DOCK_FRAMES * 2
        return true
      }

      // Its dock, with what is in the way there gone; not a dock over something it must keep off.
      let stands = docked && { left: docked.left, top: docked.top + (step.shift ?? 0) }
      let gone = stands ? steppingAside({ ...stands, ...size }, els) : []
      let way = inTheWay(layer, els, target?.stars ?? [], gone)
      // What it is about may still be on its way out from under it.
      const still = step.still >= STILL_FRAMES || now - step.seenAt >= SETTLE_MS
      if (stands && still && !onTree && !standsClear({ ...stands, ...size }, at, clear, way)) {
        stands = null
        gone = []
        way = inTheWay(layer, els, target?.stars ?? [])
      }
      const stage = says.id.split('.')[0]
      const again = last?.stage === stage && at ? { left: last.left, top: last.bottom - size.height } : null
      const place = stands ?? (again && at && stillGood({ ...again, ...size }, at, clear, way) ? again : placeGuide({ target: at, clear, size, way }))
      last = { stage, left: place.left, bottom: place.top + size.height }

      // All of it sets out together.
      stepAside(gone)
      // The star is about to move over with the route: ringed once it is there.
      if (starRinged && !target?.at) dropRing(ring)
      ring(ringed)
      starRinged = Boolean(target?.at)
      says.onSetOff?.(size.height)
      if (at) setFacing(murmiFacing(at.left + at.width / 2, place.left))
      const { cameFrom, arrived } = useGuideStore.getState()
      const origin = open ? null : cameFrom === 'star' ? document.querySelector(STAR) : cameFrom === 'target' ? (els[0] ?? null) : null
      // Longer words before its next move push the edge that has room.
      const under = { left: place.left, top: place.top + size.height, width: size.width, height: ROOM_TO_GROW }
      const up = stands ? dock !== 'header' : under.top + under.height > window.innerHeight || !standsClear(under, at, clear, way)
      traveller.to(place, { origin, up })
      leaving = false
      arrived()
      open = true
      step.placed = !pushed
      step.moved = false
      step.still = 0
      resized = false
      setUp(true)
      setPlaced(says.id)
      return true
    }
    const again = () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      if (look()) frame = requestAnimationFrame(again)
      else timer = window.setTimeout(again, LOOK_AGAIN_MS)
    }
    const onResize = () => {
      resized = open
      again()
    }
    wake.current = again
    window.addEventListener('resize', onResize)
    document.addEventListener('scroll', again, { capture: true, passive: true })
    return () => {
      wake.current = () => {}
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('scroll', again, { capture: true })
      ring([])
      stepAside([])
    }
  }, [traveller])
  useEffect(() => wake.current(), [id, live, running, says.pending])

  // Escape is Skip wherever the focus is, and only that: not the map's or Ask's too. A menu open over the page has it first.
  useLayoutEffect(() => {
    if (!up || !live) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
      if (document.querySelector('[data-composer-menu], [role="menu"]')) return
      event.preventDefault()
      event.stopPropagation()
      pressed.current = box.current?.contains(document.activeElement) ?? false
      latest.current.says.onLeave()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [up, live])

  // The button pressed keeps the focus from step to step; where it is gone, the first choice has it.
  const pressed = useRef(false)
  useLayoutEffect(() => {
    if (!pressed.current) return
    pressed.current = false
    const { activeElement } = document
    const lost = activeElement === null || activeElement === document.body || (box.current?.contains(activeElement) && activeElement.closest('[inert]') !== null)
    if (lost) box.current?.querySelector<HTMLElement>('[data-guide-first]')?.focus({ preventScroll: true })
  }, [id])

  const said = announce ?? `${title}. ${body}`
  return (
    <>
      <p role="status" className="sr-only">
        {up && live ? (note ? `${said} ${note}` : said) : ''}
      </p>
      <aside
        ref={attach}
        data-guide-bubble={up || live ? id : undefined}
        aria-labelledby={titleId}
        inert={!up || !live}
        onClickCapture={() => {
          pressed.current = true
        }}
        className={cn('absolute top-0 left-0 w-[360px] max-[559.98px]:w-[calc(100%-24px)]', up && live ? 'pointer-events-auto' : 'pointer-events-none')}
      >
        <div data-motion-plate="top" className="starmap-flat-bubble" />
        <div data-motion-plate="end" className="starmap-flat-bubble" />
        <div className="relative flex flex-col gap-2 px-4 py-3 text-on-sky" data-shown={(up && live && placed === id) || undefined}>
          <div className="flex items-start gap-3">
            <Murmi mood="pointing" size={36} facing={facing} />
            <div data-motion-part="words" className="relative min-w-0 flex-1">
              <MotionSwap id={id} className="flex flex-col gap-1">
                <div className="flex items-start justify-between gap-3">
                  <h2 id={titleId} className="m-0 min-w-0 text-[15px] leading-5 font-semibold text-[color:var(--on-sky-text)]">
                    {title}
                  </h2>
                  {aside}
                </div>
                <p className="m-0 text-[14px] leading-5 text-[color:var(--on-sky-text-body)]">{body}</p>
                {note && (
                  <p data-guide-note className="m-0 text-[14px] leading-5 font-semibold text-[color:var(--on-sky-text)]">
                    {note}
                  </p>
                )}
                {figure?.(found)}
              </MotionSwap>
            </div>
          </div>
          <div data-motion-part="end" className="relative">
            <MotionSwap id={ways.kind} className="flex items-center gap-2">
              {ways.buttons}
            </MotionSwap>
          </div>
        </div>
      </aside>
    </>
  )
}
