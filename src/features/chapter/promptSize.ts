/**
 * How large a question is set on the stage (#732, #735, #979): short ones are
 * the maths itself in large type, long ones are read at reading size, and
 * those between at a size between the two (chapter.css).
 *
 * Judged by what is seen, not by the source: `\frac{\sqrt{3}}{2}` is a few
 * characters on screen and twenty in the bank. Counted on the source, the same
 * question went from 32 px in German and English to 17 px in French and
 * Italian, being a few characters longer there; with a size between, a
 * translation a little longer moves one step at most.
 */
import { parseSegments } from '@/components/ui/MathRenderer'

export type PromptSize = 'short' | 'medium' | 'long'

/** Up to this many characters seen, a question is set large. */
export const SHORT_PROMPT = 48
/** Up to this many, between; past it, at reading size. */
export const MEDIUM_PROMPT = 100

/** Commands that draw nothing of their own: structure, spacing, style. */
const SILENT = new Set([
  'frac', 'dfrac', 'tfrac', 'sqrt', 'left', 'right', 'big', 'Big', 'bigg', 'Bigg', 'displaystyle', 'textstyle',
  'text', 'textrm', 'textit', 'textbf', 'mathrm', 'mathit', 'mathbf', 'mathsf', 'mathbb', 'mathcal', 'operatorname',
  'mbox', 'quad', 'qquad', 'limits', 'nolimits', 'overline', 'underline', 'vec', 'hat', 'bar',
])

/** About how many characters a formula takes on screen. */
function formulaLength(tex: string): number {
  let length = 0
  const commands = /\\([a-zA-Z]+|.)/g
  const rest = tex.replace(commands, (_, name: string) => {
    // A named function (sin, log) is its letters; a symbol (alpha, leq) one; spacing and structure none.
    if (/^(sin|cos|tan|log|ln|exp|lim|max|min)$/.test(name)) length += name.length
    // A root sign is about a character of its own (set small with the rest in a small fraction).
    else if (name === 'sqrt') length += 1
    else if (/^[a-zA-Z]+$/.test(name) && !SILENT.has(name)) length += 1
    return ''
  })
  return length + rest.replace(/[\s{}^_&]/g, '').length
}

/** How many characters a question shows, its formulas counted as drawn. */
export function visibleLength(prompt: string): number {
  return parseSegments(prompt).reduce((total, segment) => {
    if (segment.type !== 'text') return total + formulaLength(segment.value)
    // Emphasis marks are not seen, and a run of spaces or a line break is one gap.
    return total + segment.value.replace(/\*+/g, '').replace(/\s+/g, ' ').length
  }, 0)
}

/**
 * Up to this many characters of one formula, the large size; up to
 * `FORMULA_MEDIUM`, the size between. A formula in a question never breaks
 * (`BankText` keeps it on one line and scrolls it, #732), so the whole of it
 * must stand in the column. Measured on the question page (#979 review): about
 * 26 px a character large, 19.5 between and 13 at reading size, against 288 px
 * of column on a 320 px phone.
 */
export const FORMULA_SHORT = 10
export const FORMULA_MEDIUM = 14

/** The group `{...}` starting at `at`, and where it ends; a lone character without braces. */
function group(tex: string, at: number): [string, number] {
  while (tex[at] === ' ') at += 1
  if (tex[at] !== '{') return [tex[at] ?? '', at + 1]
  let depth = 0
  for (let end = at; end < tex.length; end += 1) {
    if (tex[end] === '\\') end += 1
    else if (tex[end] === '{') depth += 1
    else if (tex[end] === '}' && (depth -= 1) === 0) return [tex.slice(at + 1, end), end + 1]
  }
  return [tex.slice(at + 1), tex.length]
}

/**
 * How wide a formula is drawn, in characters. An inline fraction is set small,
 * about half its wider line, and most of a character more for the room either
 * side of its bar; in a display formula (`$$…$$`) it is set full size.
 * Measured on the question page (#979 second review): six inline halves
 * summed, 365 px large; four roots, 336 px between; two fractions with roots
 * in them and a half squared, 234 px large.
 */
const FRACTION_ROOM = 0.75

export function formulaWidth(tex: string, display = false): number {
  let length = formulaLength(tex)
  const frac = /\\[dt]?frac(?![a-zA-Z])/g
  for (let match = frac.exec(tex); match; match = frac.exec(tex)) {
    const [top, afterTop] = group(tex, match.index + match[0].length)
    const [bottom] = group(tex, afterTop)
    const [a, b] = [formulaLength(top), formulaLength(bottom)]
    length += Math.max(a, b) * (display || match[0] === '\\dfrac' ? 1 : 0.5) + FRACTION_ROOM - a - b
  }
  return length
}

const STEPS: PromptSize[] = ['short', 'medium', 'long']

export function promptSize(prompt: string): PromptSize {
  const length = visibleLength(prompt.trim())
  const byLength = length <= SHORT_PROMPT ? 0 : length <= MEDIUM_PROMPT ? 1 : 2
  // A formula does not wrap: the question is set no larger than its widest formula fits.
  const formulas = parseSegments(prompt).filter((segment) => segment.type !== 'text')
  const widest = Math.max(0, ...formulas.map((segment) => formulaWidth(segment.value, segment.type === 'block')))
  const byFormula = widest <= FORMULA_SHORT ? 0 : widest <= FORMULA_MEDIUM ? 1 : 2
  return STEPS[Math.max(byLength, byFormula)]
}
