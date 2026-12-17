/** Rough width of one character of a 12px name, for cutting names to their column. */
const NAME_CHAR_WIDTH = 6.4
/** Never cut a name shorter than this many characters. */
const MIN_NAME_CHARS = 6

/**
 * A name cut to the room one column has on screen (`room`, in pixels), so the
 * names of zones side by side do not run together. Zooming in gives the full
 * name back; the full name is always the label's title.
 */
export function fitName(name: string, room: number): string {
  const chars = Math.max(MIN_NAME_CHARS, Math.floor((room - 8) / NAME_CHAR_WIDTH))
  return name.length <= chars ? name : `${name.slice(0, chars - 1).trimEnd()}…`
}
