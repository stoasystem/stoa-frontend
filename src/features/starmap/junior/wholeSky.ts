/*
 * The way from the primary tier's five constellations to the whole star map
 * and back (#904). It is in the address (`?whole=1`), so a reload stays on the
 * whole map and the browser's back is the way back. The secondary tier has
 * nothing but the whole map and does not look at it.
 */
const WHOLE = 'whole'

export function wantsWholeSky(search: string): boolean {
  return new URLSearchParams(search).get(WHOLE) === '1'
}

/** The query with, or without, the whole map asked for; the rest of it as it was, less the star of a constellation's own address. */
export function withWholeSky(search: string, whole: boolean): string {
  const query = new URLSearchParams(search)
  if (!query.has('star') && query.has(WHOLE) === whole) return search
  query.delete('star')
  query.delete(WHOLE)
  if (whole) query.set(WHOLE, '1')
  const text = query.toString()
  return text ? `?${text}` : ''
}

/** Navigation state of the whole map opened from the path: the path is the entry before it. */
export type FromJuniorPath = { fromJuniorPath: true }

export function cameFromJuniorPath(state: unknown): boolean {
  return (state as Partial<FromJuniorPath> | null)?.fromJuniorPath === true
}
