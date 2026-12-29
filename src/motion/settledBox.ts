/** What it goes round, in its own px, and how far from there its way is measured (`x`, along the curve). */
export type Pivot = { x: number; y: number; r: number }

/** How far (px) the motion has each element from where it is laid out, now. */
const carried = new WeakMap<Element, { x: number; y: number; round: boolean }>()

/** A travelling surface's own word on how far it is from its place; null, it is not up, or on its way out. */
const travelled = new WeakMap<Element, () => { x: number; y: number } | null>()

export function travels(element: Element, from: () => { x: number; y: number } | null) {
  travelled.set(element, from)
}

/** Says that `element` is drawn this far from its place by other means; none: it is there. */
export function carriedTo(element: Element, x: number, y: number) {
  if (x === 0 && y === 0) carried.delete(element)
  else carried.set(element, { x, y, round: false })
}

/** Draws `element` this far from its place, round `pivot` if there is one. None: it is there, with nothing of the motion's left on it. */
export function carry(element: HTMLElement | null, x: number, y: number, pivot?: Pivot) {
  if (!element) return
  const { style } = element
  if (x === 0 && y === 0) {
    carried.delete(element)
    style.removeProperty('transform')
    style.removeProperty('transform-origin')
    return
  }
  carried.set(element, { x, y, round: pivot !== undefined })
  if (pivot) {
    style.setProperty('transform-origin', `${pivot.x}px ${pivot.y}px`)
    style.setProperty('transform', `rotate(${x / pivot.r}rad)`)
  } else {
    style.setProperty('transform', `translate(${x}px, ${y}px)`)
  }
}

/** How far it is drawn from where it is laid out, now, by what carries it and what is round it. */
export function carriedBy(element: Element): { x: number; y: number } {
  const sum = { x: 0, y: 0 }
  for (let one: Element | null = element; one; one = one.parentElement) {
    const by = carried.get(one)
    if (!by || by.round) continue
    sum.x += by.x
    sum.y += by.y
  }
  return sum
}

/** Measures with everything round `element` where it is laid out: `measure` reads the page and changes nothing. */
export function atRest<T>(element: Element, measure: () => T): T {
  const held: [HTMLElement, string][] = []
  for (let one: Element | null = element; one; one = one.parentElement) {
    if (!carried.has(one)) continue
    held.push([one as HTMLElement, (one as HTMLElement).style.transform])
    ;(one as HTMLElement).style.transform = 'none'
  }
  try {
    return measure()
  } finally {
    for (const [one, transform] of held) one.style.transform = transform
  }
}

/**
 * Where an element is laid out, whatever `MotionSwap` or `MotionGlide` is still
 * doing to it, and where a travelling surface is going: for whoever makes room
 * for it. Null for what is only there to be seen leaving (a copy, old words, a
 * surface on its way home), which takes no room.
 */
export function settledBox(element: Element): DOMRect | null {
  if (element.closest(LEAVING)) return null
  let x = 0
  let y = 0
  for (let one: Element | null = element; one; one = one.parentElement) {
    const from = travelled.get(one)
    if (from) {
      const off = from()
      if (!off) return null
      x += off.x
      y += off.y
      continue
    }
    const by = carried.get(one)
    if (!by) continue
    // Turned, its box is another shape.
    if (by.round) return atRest(element, () => element.getBoundingClientRect())
    x += by.x
    y += by.y
  }
  const box = element.getBoundingClientRect()
  return x === 0 && y === 0 ? box : new DOMRect(box.left - x, box.top - y, box.width, box.height)
}

/** What is only there to be seen leaving, and all in it. */
export const LEAVING = '[data-motion-copy], [data-motion-swap="out"]'
