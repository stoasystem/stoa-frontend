import { settleWithin } from './settle'

/**
 * What is left to see of a surface that is off the page already: a still copy,
 * out of reach of the pointer, the keyboard and a screen reader. The surface
 * itself is gone for everyone, so focus, Escape and what was chosen in it wait
 * for nothing. What is drawn on a `<canvas>` is copied only with
 * `pictures`.
 */
export type Copy = { surface: HTMLElement; dims: HTMLElement[]; place: (into?: HTMLElement, after?: Element, under?: Element) => boolean; remove: () => void }

type Still = { element: HTMLElement; box: DOMRect; layer: string }

let copies = 0

function still(source: HTMLElement): Still {
  const element = source.cloneNode(true) as HTMLElement
  // What was chosen is not in its markup.
  const chosen = source.querySelectorAll('select')
  element.querySelectorAll('select').forEach((select, index) => {
    select.selectedIndex = chosen[index].selectedIndex
  })
  const drawn = Array.from(element.querySelectorAll('svg [id]'))
  for (const part of [element, ...element.querySelectorAll('[id]:not(svg *)')]) part.removeAttribute('id')
  // A drawing goes on using its own clips and gradients: under names of its own, the original may be hidden by now.
  if (drawn.length > 0) {
    const names = new Map(drawn.map((part) => [part.id, `${part.id}-copy${(copies += 1)}`]))
    for (const part of drawn) part.id = names.get(part.id)!
    for (const part of element.querySelectorAll('svg, svg *')) {
      for (const { name, value } of Array.from(part.attributes)) {
        const used = /^(?:url\(["']?)?#([^"')]+)/.exec(value)?.[1]
        const now = used === undefined ? undefined : names.get(used)
        if (used !== undefined && now) part.setAttribute(name, value.replace(`#${used}`, `#${now}`))
      }
    }
  }
  element.removeAttribute('role')
  element.setAttribute('aria-hidden', 'true')
  element.setAttribute('data-motion-copy', '')
  element.inert = true
  return { element, box: source.getBoundingClientRect(), layer: getComputedStyle(source).zIndex }
}

type Playing = { element: number; pseudo: string | null; name: string; at: CSSNumberish | null }

/** What runs by itself in `surface` by its styles, and how far each of its drawings has run. */
function playingIn(surface: HTMLElement, all: readonly Element[]): { styles: Playing[]; drawings: (number | null)[] } {
  const animations = surface.getAnimations?.({ subtree: true }) ?? []
  const places = new Map(animations.length > 0 ? all.map((element, index) => [element, index]) : [])
  const styles = animations.flatMap((animation) => {
    const effect = animation.effect as KeyframeEffect | null
    const element = effect?.target ? places.get(effect.target) : undefined
    return animation instanceof CSSAnimation && element !== undefined ? [{ element, pseudo: effect!.pseudoElement, name: animation.animationName, at: animation.currentTime }] : []
  })
  return { styles, drawings: Array.from(surface.querySelectorAll('svg'), (svg) => svg.getCurrentTime?.() ?? null) }
}

/** The copy's own would all begin again as it is put on the page: they go on from where the surface had them, and what was over stays over. */
function playOn(copy: HTMLElement, all: readonly Element[], { styles, drawings }: ReturnType<typeof playingIn>) {
  for (const animation of copy.getAnimations?.({ subtree: true }) ?? []) {
    const effect = animation.effect as KeyframeEffect | null
    if (!(animation instanceof CSSAnimation) || !effect?.target) continue
    const was = styles.find((one) => one.name === animation.animationName && one.pseudo === effect.pseudoElement && all[one.element] === effect.target)
    if (was) animation.currentTime = was.at ?? 0
    else animation.cancel()
  }
  copy.querySelectorAll('svg').forEach((svg, index) => {
    const at = drawings[index]
    if (at) svg.setCurrentTime?.(at)
  })
}

/** What each canvas in `source` shows now, on the one in its copy. */
function drawPictures(source: HTMLElement, copy: HTMLElement) {
  const own = source.querySelectorAll('canvas')
  copy.querySelectorAll('canvas').forEach((canvas, index) => {
    const { width, height } = own[index]
    if (!(width > 0) || !(height > 0)) return
    Object.assign(canvas, { width, height })
    canvas.getContext('2d')?.drawImage(own[index], 0, 0)
  })
}

/** Takes it while `surface` is still on the page, where it lies and without the motion's own styles. Null with no layout. */
export function takeCopy(surface: HTMLElement, dims: readonly HTMLElement[], { pictures = false } = {}): Copy | null {
  settleWithin(surface)
  const top = still(surface)
  if (!(top.box.width > 0) || !(top.box.height > 0)) return null
  if (pictures) drawPictures(surface, top.element)
  const all = [...dims.map(still), top]
  const parts = [surface, ...surface.querySelectorAll<HTMLElement>('*')]
  const scrolled = parts.map((element) => element.scrollTop)
  const playing = playingIn(surface, parts)
  const above: HTMLElement[] = []
  for (let parent = surface.parentElement; parent; parent = parent.parentElement) above.push(parent)

  return {
    surface: top.element,
    dims: all.slice(0, -1).map((one) => one.element),
    /**
     * Puts it in the nearest place that is still there, for the styles it takes from around it. False if the surface never left.
     * Given a place (`into`), it goes there, whether or not the surface has left yet; right after `after`, so that what lies over that lies over it too, or right under `under`.
     */
    place(into, after, under) {
      const home = into ?? above.find((element) => element.isConnected)
      if (!home || (!into && surface.isConnected)) return false
      for (const { element, box, layer } of all) {
        home.insertBefore(element, under?.parentElement === home ? under : after?.parentElement === home ? after.nextSibling : null)
        const { style } = element
        Object.assign(style, {
          position: 'fixed', boxSizing: 'border-box', margin: '0', transform: 'none', pointerEvents: 'none',
          inset: 'auto', left: `${box.left}px`, bottom: `${window.innerHeight - box.bottom}px`, width: `${box.width}px`, height: `${box.height}px`,
          minWidth: '0', minHeight: '0', maxWidth: 'none', maxHeight: 'none', zIndex: layer,
        })
        // Not fixed to the screen after all, inside something transformed or blurred.
        const now = element.getBoundingClientRect()
        if (now.left !== box.left) style.left = `${2 * box.left - now.left}px`
        if (now.bottom !== box.bottom) style.bottom = `${window.innerHeight - 2 * box.bottom + now.bottom}px`
      }
      const copied = [top.element, ...top.element.querySelectorAll<HTMLElement>('*')]
      copied.forEach((element, index) => {
        if (scrolled[index]) element.scrollTop = scrolled[index]
      })
      playOn(top.element, copied, playing)
      return true
    },
    remove() {
      for (const { element } of all) element.remove()
    },
  }
}
