/*
 * How big a stop's button will be, before the page has laid it out: the first
 * drawing starts from this, and then takes what was measured. In a test it is
 * all there is, so it rather says too much than too little.
 */
import { textWidth } from '@/features/starmap/surface/geometry/label'
import { buttonRoom, PHONE_BELOW, type Size } from '@/features/chapter/island/geometry'

export type StopState = 'done' | 'now' | 'review' | 'next'

/** As in island.css. */
const LOOK = {
  wide: { font: 17, now: 19, side: 38, icon: 28, least: 44, nowLeast: 52 },
  phone: { font: 13, now: 14, side: 24, icon: 20, least: 36, nowLeast: 40 },
} as const
const LINE = 1.25

export function buttonSize(words: string, { state = 'next', tag = false, width }: { state?: StopState; tag?: boolean; width: number }): Size {
  const look = LOOK[width < PHONE_BELOW ? 'phone' : 'wide']
  const now = state === 'now'
  const font = (now ? look.now : look.font) * 1.03
  const beside = look.side + (state === 'next' ? 0 : look.icon)
  const most = buttonRoom(width, now) - beside
  let [lines, line, widest] = [1, 0, 0]
  for (const word of words.split(' ')) {
    const long = textWidth(word) * font
    if (line > 0 && line + 0.28 * font + long > most) {
      lines += 1
      line = 0
    }
    // A word wider than the button is broken.
    lines += Math.ceil(Math.max(0, long - most) / most)
    line += (line > 0 ? 0.28 * font : 0) + Math.min(long, most)
    widest = Math.max(widest, line)
  }
  return {
    w: Math.ceil((lines > 1 ? most : widest) + beside),
    h: Math.ceil(Math.max(now ? look.nowLeast : look.least, lines * font * LINE + (tag ? 20 : 0) + 14)),
  }
}
