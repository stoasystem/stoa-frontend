/** `--motion-reduced`: the linear crossfade that stands in for all of it. */
export function reducedMs() {
  const said = getComputedStyle(document.documentElement).getPropertyValue('--motion-reduced').trim()
  const value = Number.parseFloat(said)
  // The build writes `200ms` as `.2s`.
  return Number.isFinite(value) ? value * (/[\d.]s$/.test(said) ? 1000 : 1) : 200
}

/** Inline styles painted over the component's own, and put back as they were. */
export function createPaint() {
  const kept = new Map<HTMLElement, Map<string, string>>()
  return {
    set(element: HTMLElement | null | undefined, name: string, value: string) {
      if (!element) return
      const before = kept.get(element) ?? new Map<string, string>()
      kept.set(element, before)
      if (!before.has(name)) before.set(name, element.style.getPropertyValue(name))
      element.style.setProperty(name, value)
    },
    clear() {
      for (const [element, before] of kept) for (const [name, value] of before) element.style.setProperty(name, value)
      kept.clear()
    },
  }
}
