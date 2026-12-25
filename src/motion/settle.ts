/** What is changing in place on the page now, and how each is brought to its end at once: a copy of the page (`takeCopy`) is not of something half way. */
const changing = new Set<{ element: () => Element | null; settle: () => void }>()

/** Returns the way to take it back. */
export function whenCopied(element: () => Element | null, settle: () => void): () => void {
  const entry = { element, settle }
  changing.add(entry)
  return () => {
    changing.delete(entry)
  }
}

export function settleWithin(surface: Element) {
  for (const { element, settle } of [...changing]) if (surface.contains(element())) settle()
}
