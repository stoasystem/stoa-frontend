/** How far (px) the motion has each element from where it is laid out, now. */
const carried = new WeakMap<Element, { x: number; y: number }>()

/** Draws `element` this far from its place. None: it is there, with nothing of the motion's left on it. */
export function carry(element: HTMLElement | null, x: number, y: number) {
  if (!element) return
  if (x === 0 && y === 0) {
    carried.delete(element)
    element.style.removeProperty('transform')
    return
  }
  carried.set(element, { x, y })
  element.style.setProperty('transform', `translate(${x}px, ${y}px)`)
}

/**
 * Where an element is laid out, whatever `MotionSwap` or `MotionGlide` is still
 * doing to it: for whoever makes room for it. Null for what is only there to be
 * seen leaving (a copy, old words), which takes no room.
 */
export function settledBox(element: Element): DOMRect | null {
  if (element.closest('[data-motion-copy], [data-motion-swap="out"]')) return null
  const box = element.getBoundingClientRect()
  let x = box.left
  let y = box.top
  for (let one: Element | null = element; one; one = one.parentElement) {
    const by = carried.get(one)
    if (!by) continue
    x -= by.x
    y -= by.y
  }
  return x === box.left && y === box.top ? box : new DOMRect(x, y, box.width, box.height)
}
