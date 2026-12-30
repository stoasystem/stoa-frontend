/*
 * What a star's card hands its chapter in the navigation state: the address
 * the card is open at, so the way back opens it again, its constellation's,
 * and whether the star was lit already. A star lit since goes back to the
 * constellation with the card closed, where the lighting plays.
 */
export type ChapterFrom = { chapterFrom: { star: string; constellation: string; lit: boolean } }

// Only ever an address on the map: state is kept by the browser, across releases too.
const onMap = (path: unknown): path is string => typeof path === 'string' && path.startsWith('/map/')

/** Where back leads from the chapter, given the state it was opened with and whether its star is lit now; null if no card opened it. */
export function backToCard(state: unknown, litNow: boolean): string | null {
  const from = (state as Partial<ChapterFrom> | null)?.chapterFrom
  if (!from || !onMap(from.star) || !onMap(from.constellation)) return null
  return litNow && !from.lit ? from.constellation : from.star
}

/** The planet's map a card's chapter was opened from, for an island (#859): there its card is not opened again. */
export function backToConstellation(state: unknown): string | null {
  const from = (state as Partial<ChapterFrom> | null)?.chapterFrom
  return from && onMap(from.constellation) ? from.constellation : null
}
