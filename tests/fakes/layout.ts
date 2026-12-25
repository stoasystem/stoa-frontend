import { vi } from 'vitest'

/**
 * A page with a layout, for motion: jsdom measures everything as 0, and with
 * nothing to measure `src/motion` ends at once. `boxes` says where elements
 * are, by selector (`[left, top, width, height]`), the first that matches.
 * Time is fake, for frames and for the events' own time stamps alike.
 */
export function fakeLayout(boxes: Record<string, [number, number, number, number]>) {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] })
  const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const [, box] = Object.entries(boxes).find(([selector]) => this.matches(selector)) ?? []
    const [left, top, width, height] = box ?? [0, 0, 0, 0]
    return new DOMRect(left, top, width, height)
  })
  const stamp = vi.spyOn(Event.prototype, 'timeStamp', 'get').mockImplementation(() => performance.now())
  return {
    boxes,
    restore() {
      spy.mockRestore()
      stamp.mockRestore()
      vi.useRealTimers()
    },
  }
}
