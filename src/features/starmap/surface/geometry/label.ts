/*
 * How a place's name is set, without measuring on the page: the ground has to
 * come out the same in a test and in a browser. The widths are Nunito's at
 * weight 800 (public/fonts), in hundredths of the font size.
 */

const WIDTHS: Readonly<Record<string, number>> = {
  ' ': 28, '!': 26, '&': 75, "'": 26, '’': 26, '(': 38, ')': 38, ',': 26, '-': 44, '–': 50, '.': 26, '/': 33, ':': 26, '?': 47, '%': 95, '…': 78,
  '×': 60, '÷': 60, '√': 55, 'π': 55, '=': 60, '+': 60, '<': 60, '>': 60, '«': 53, '»': 53, '„': 47, '“': 47, 'æ': 87, 'œ': 92,
  A: 75, B: 70, C: 68, D: 77, E: 61, F: 57, G: 74, H: 78, I: 30, J: 37, K: 69, L: 57, M: 88, N: 75, O: 80, P: 66, Q: 80, R: 70, S: 64, T: 63, U: 74, V: 73, W: 112, X: 69, Y: 63, Z: 62,
  a: 56, b: 61, c: 48, d: 61, e: 55, f: 38, g: 62, h: 60, i: 27, j: 27, k: 56, l: 33, m: 89, n: 60, o: 59, p: 61, q: 61, r: 41, s: 49, t: 40, u: 59, v: 53, w: 86, x: 56, y: 53, z: 48,
}
/** Digits, and a safe guess for what is not in the table. */
const OTHER = 60
const WIDEST = 95

/** A width in units of the font size. */
export function textWidth(text: string): number {
  let sum = 0
  // é is as wide as e: the accent comes off before the letter is looked up.
  for (const char of text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) {
    sum += WIDTHS[char] ?? (char >= '0' && char <= '9' ? OTHER : WIDEST)
  }
  return sum / 100
}

/** The name in one line, or in the two most even ones when it is wider than `room` (in units of the font size). */
export function labelLines(name: string, room: number): string[] {
  const words = name.split(' ')
  if (words.length === 1 || textWidth(name) <= room) return [name]
  const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
  const widest = (lines: string[]) => Math.max(...lines.map(textWidth))
  // A line does not end on "&" or "×": those go with what follows.
  const cost = (lines: string[]) => widest(lines) + (/(^| )\S$/.test(lines[0]) ? 1 : 0)
  return splits.reduce((best, lines) => (cost(lines) < cost(best) ? lines : best))
}
