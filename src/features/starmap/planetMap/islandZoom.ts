/*
 * Into an island (stoa-frontend#859): the map comes closer round it and gives
 * way to the page inside. The link has gone there already; this is a still
 * copy of the map over whatever is there meanwhile, so it holds nothing up. A
 * press, a key or a turn of the wheel ends it. Back is at once.
 */
import { CHAPTER_PAGE } from '@/features/chapter/flight/flight'
import { chapterPath } from '@/features/chapter/useChapter'
import { clamp, createPaint, smoothstep, takeCopy, type PassageControls, type PassageScene } from '@/motion'

/** How much closer it comes, as a power of e: some three times. */
const CLOSER = 1.15
/** The map is seen whole until here, and gone by the end. */
const FADES_FROM = 0.5
/** With the page not there yet it comes no further than this, and waits so long (ms). */
const HELD = 0.5
const WAIT = 1200

export function islandZoom(root: HTMLElement | null, unitId: string, from: string, { layers, giveUp }: PassageControls): PassageScene | null {
  const page = root?.closest('main')
  const island = root?.querySelector(`[data-unit="${CSS.escape(unitId)}"] .planet-map__isle`)?.getBoundingClientRect()
  const stage = root?.getBoundingClientRect()
  const copy = page && takeCopy(page, [])
  if (!copy || !island || !stage) return null
  const { above } = layers
  const ground = copy.surface.querySelector<HTMLElement>('.planet-surface')
  if (!ground) return null
  for (const canvas of copy.surface.querySelectorAll('canvas')) canvas.remove()
  // What lies over the map makes way at once: the header scrolls with the map, the rest stands on the page round it.
  const over: HTMLElement[] = []
  const part = (element: Element) => {
    for (const child of element.children) {
      if (child === ground || !(child instanceof HTMLElement)) continue
      if (child.contains(ground)) part(child)
      else over.push(child)
    }
  }
  part(copy.surface)
  for (const child of ground.querySelectorAll<HTMLElement>('.planet-surface__scroll > div > :not(.planet-surface__reach), .planet-map__back')) over.push(child)
  const at = { x: island.left - stage.left, y: island.top - stage.top }
  const paint = createPaint()
  let there = false
  let seen = 1
  const skip = () => giveUp()
  const listen = (on: boolean) => {
    const change = on ? 'addEventListener' : 'removeEventListener'
    for (const event of ['pointerdown', 'keydown', 'wheel'] as const) window[change](event, skip, { capture: true, passive: true } as AddEventListenerOptions)
  }
  const clear = () => {
    listen(false)
    copy.remove()
    above.hidden = true
    above.style.opacity = ''
  }

  above.hidden = false
  copy.place(above)
  ground.style.transformOrigin = `${at.x}px ${at.y}px`
  ground.style.willChange = 'transform'
  listen(true)

  return {
    endAt: (path) => (path.split('?')[0] === chapterPath(unitId) ? 1 : path === from || path.startsWith('/map/') ? 0 : null),
    reach: (goal) => (goal === 0 || there ? goal : HELD),
    there: () => true,
    patience: () => WAIT,
    frame(progress) {
      const p = clamp(progress)
      paint.set(ground, 'transform', `scale(${Math.exp(CLOSER * p).toFixed(4)})`)
      const up = (1 - smoothstep(0, 0.25, p)).toFixed(3)
      for (const element of over) paint.set(element, 'opacity', up)
      seen = 1 - smoothstep(FADES_FROM, 1, p)
      paint.set(above, 'opacity', seen.toFixed(3))
    },
    fade: (amount) => paint.set(above, 'opacity', (seen * (1 - amount)).toFixed(3)),
    wake: () => false,
    rest: clear,
    aside: clear,
    drop: clear,
    page(name) {
      if (name === CHAPTER_PAGE) there = true
    },
    leaving() {},
  }
}
