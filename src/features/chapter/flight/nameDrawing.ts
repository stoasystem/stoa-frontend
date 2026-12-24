/*
 * The star's name on its way from the map to the chapter: the same words in
 * the map's face at one end and the heading's at the other. Early on, one
 * face takes the other's place letter by letter, each letter where the other
 * was, so there is never a second copy beside the first. Words that are not
 * the same on one line at both ends do not go along: the map's fade, and the
 * page brings its own.
 */
import { clamp, mix, smoothstep } from '@/motion'
import type { MapPicture } from '@/features/starmap/liveMap'
import { LABEL_TYPE, labelFont, labelLineHeight } from '@/features/starmap/render/labelType'
import type { StarInk } from './starDrawing'

type Face = {
  font: (px: number) => string
  px: number
  width: number
  /** Each letter's left edge, as a share of the width. */
  letters: number[]
  /** From the middle of its line to the baseline, as a share of `px`. */
  drop: number
}

/** Where it stands from the star's middle: `x` and `y` of its own middle. */
type Place = { x: number; y: number }

export type NameOnMap = { text: string; face: Face | null; place: Place; picture: NonNullable<MapPicture['name']>; offset: Place; colour: string }
export type NameAtHome = { text: string; face: Face; place: Place; colour: string; beside: boolean }

const measureBy = (() => {
  let context: CanvasRenderingContext2D | null | undefined
  return () => (context === undefined ? (context = document.createElement('canvas').getContext('2d')) : context)
})()

/** The baseline of a line of `font` whose middle is at 0: what `textBaseline: middle` leaves. */
function dropOf(c: CanvasRenderingContext2D, px: number) {
  c.textBaseline = 'alphabetic'
  const low = c.measureText('x').fontBoundingBoxAscent
  c.textBaseline = 'middle'
  const middle = c.measureText('x').fontBoundingBoxAscent
  c.textBaseline = 'alphabetic'
  return (low - middle) / px
}

export function nameOnMap({ star, name }: MapPicture, family: string, ink: StarInk): NameOnMap | null {
  if (!name || !star.name) return null
  const { text, x0, y0, x1, y1, cut } = star.name
  const strong = star.chosen || star.look === 'in_progress' || star.recommended || star.name.next
  const type = strong ? LABEL_TYPE.strong : LABEL_TYPE.name
  const place = { x: (x0 + x1) / 2 - star.x, y: (y0 + y1) / 2 - star.y }
  const offset = { x: name.x - star.x, y: name.y - star.y }
  const c = measureBy()
  const oneLine = y1 - y0 < labelLineHeight(type) * 1.4
  let face: Face | null = null
  if (c && oneLine && !cut) {
    const font = (px: number) => labelFont({ ...type, px }, family)
    c.font = font(type.px)
    const width = c.measureText(text).width
    const letters = [...text].map((letter, i) => (c.measureText([...text].slice(0, i + 1).join('')).width - c.measureText(letter).width) / width)
    if (width > 0) face = { font: (px) => `${type.weight} ${px}px ${family}`, px: type.px, width, letters, drop: dropOf(c, type.px) }
  }
  return { text, face, place, picture: name, offset, colour: star.look === 'lit' ? ink.lit : ink.text }
}

/** The heading `element` as it lies, from the star's middle; null if it is not one line. `beside`: it reads on from the star. */
export function nameAtHome(element: HTMLElement, x: number, y: number, beside: boolean): NameAtHome | null {
  const words = [...element.childNodes].find((node): node is Text => node.nodeType === Node.TEXT_NODE && Boolean(node.textContent?.trim()))
  const c = measureBy()
  if (!words || !c || typeof Range.prototype.getBoundingClientRect !== 'function') return null
  const text = words.data
  const style = getComputedStyle(element)
  const px = parseFloat(style.fontSize)
  const range = document.createRange()
  range.selectNodeContents(words)
  const whole = range.getBoundingClientRect()
  if (!(whole.width > 0) || whole.height > px * 1.9) return null
  const letters: number[] = []
  let at = 0
  for (const letter of text) {
    range.setStart(words, at)
    range.setEnd(words, at + letter.length)
    letters.push((range.getBoundingClientRect().left - whole.left) / whole.width)
    at += letter.length
  }
  const font = (size: number) => `${style.fontWeight} ${size}px ${style.fontFamily}`
  c.font = font(px)
  c.textBaseline = 'alphabetic'
  const line = c.measureText('x')
  const drop = (line.fontBoundingBoxAscent - line.fontBoundingBoxDescent) / 2 / px
  return {
    text,
    face: { font, px, width: whole.width, letters, drop },
    place: { x: whole.left + whole.width / 2 - x, y: whole.top + whole.height / 2 - y },
    colour: style.color,
    beside,
  }
}

export const sameWords = (near: NameOnMap | null, home: NameAtHome | null) => Boolean(near?.face && home && near.text === home.text)

/** How far the canvas has to reach round the star for all of it. */
export function nameReach(near: NameOnMap | null, home: NameAtHome | null) {
  const both = [near && { ...near.place, width: Math.max(near.picture.width, near.face?.width ?? 0) }, home && { ...home.place, width: home.face.width }].filter((name) => name !== null)
  return {
    left: Math.max(0, ...both.map((name) => name.width - Math.min(0, name.x + name.width / 2))),
    right: Math.max(0, ...both.map((name) => name.width + Math.max(0, name.x - name.width / 2))),
  }
}

/** The map's name as it was, by the star, before (or without) the way to the chapter's. */
export function drawNameOnMap(c: CanvasRenderingContext2D, near: NameOnMap, x: number, y: number, alpha: number) {
  if (alpha <= 0.002) return
  c.globalAlpha = alpha
  c.drawImage(near.picture.canvas, x + near.offset.x, y + near.offset.y, near.picture.width, near.picture.height)
  c.globalAlpha = 1
}

/** At `progress` of the way, the star at `x`, `y`. `way`: how far the star has come. */
export function drawNameBetween(c: CanvasRenderingContext2D, near: NameOnMap, home: NameAtHome, x: number, y: number, progress: number, way: number, ink: StarInk) {
  const from = near.face
  if (!from) return
  const to = home.face
  const by = home.beside ? way : progress
  const width = from.width * (to.width / from.width) ** by
  let left: number
  let middle: number
  if (home.beside) {
    left = x + mix(near.place.x - from.width / 2, home.place.x - to.width / 2, way)
    middle = y + mix(near.place.y, home.place.y, way)
  } else {
    // Round the star, from beside it to under it.
    const turn = smoothstep(0, 0.92, progress)
    const start = Math.atan2(near.place.y, near.place.x)
    let end = Math.atan2(home.place.y, home.place.x)
    if (end - start > Math.PI) end -= Math.PI * 2
    if (start - end > Math.PI) end += Math.PI * 2
    const angle = mix(start, end, turn)
    const reach = mix(Math.hypot(near.place.x, near.place.y), Math.hypot(home.place.x, home.place.y), turn)
    left = x + reach * Math.cos(angle) - width / 2
    middle = y + reach * Math.sin(angle)
  }
  const swap = smoothstep(0.08, 0.2, progress)
  const sizes = [(from.px * width) / from.width, (to.px * width) / to.width]
  const base = middle + mix(from.drop * sizes[0], to.drop * sizes[1], swap)
  const at = (i: number) => left + width * mix(from.letters[i], to.letters[i], swap)
  const letters = [...near.text]
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  c.lineJoin = 'round'
  const write = (face: Face, px: number, alpha: number, outlined: boolean, whole: boolean) => {
    if (alpha <= 0.002) return
    c.font = face.font(px)
    c.globalAlpha = alpha
    if (outlined) {
      c.strokeStyle = ink.sky
      c.lineWidth = LABEL_TYPE.halo.widthPx
      if (whole) c.strokeText(near.text, left, base)
      else letters.forEach((letter, i) => c.strokeText(letter, at(i), base))
    }
    c.fillStyle = outlined && progress < 0.5 ? near.colour : home.colour
    if (whole) c.fillText(near.text, left, base)
    else letters.forEach((letter, i) => c.fillText(letter, at(i), base))
  }
  write(from, sizes[0], 1 - smoothstep(0.12, 0.2, progress), true, swap === 0)
  write(to, sizes[1], clamp(smoothstep(0.08, 0.16, progress)), false, false)
  c.globalAlpha = 1
}
