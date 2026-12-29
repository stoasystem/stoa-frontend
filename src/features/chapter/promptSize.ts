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
 * Up to this many characters of one unbreakable piece of formula, the large
 * size; up to `PIECE_MEDIUM`, the size between. A formula breaks only after a
 * relation or operator of its own, never inside a root, a group or
 * `\left(...\right)`; on a 320 px phone (288 px of column) such a piece is
 * about 29 px a character large, 19 between and 15 at reading size (#979 review).
 */
export const PIECE_SHORT = 9
export const PIECE_MEDIUM = 15

/** Where a formula may break: after these, at its top level. */
const BREAK_CHARS = new Set(['+', '-', '=', '<', '>'])
const BREAK_COMMANDS = new Set(['cdot', 'times', 'pm', 'mp', 'div', 'le', 'leq', 'ge', 'geq', 'ne', 'neq', 'lt', 'gt', 'approx', 'to', 'rightarrow'])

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

/** A piece's width in characters: an inline fraction is set small, about half its wider line. */
function pieceLength(piece: string): number {
  let length = formulaLength(piece)
  const frac = /\\[dt]?frac(?![a-zA-Z])/g
  for (let match = frac.exec(piece); match; match = frac.exec(piece)) {
    const [top, afterTop] = group(piece, match.index + match[0].length)
    const [bottom] = group(piece, afterTop)
    const [a, b] = [formulaLength(top), formulaLength(bottom)]
    length += Math.max(a, b) * (match[0] === '\\dfrac' ? 1 : 0.5) - a - b
  }
  return length
}

/** The widest piece of a formula that cannot break across lines, in characters. */
export function widestPiece(tex: string): number {
  const pieces: string[] = []
  let depth = 0
  let start = 0
  for (let at = 0; at < tex.length; at += 1) {
    const char = tex[at]
    if (char === '\\') {
      const name = /^[a-zA-Z]+/.exec(tex.slice(at + 1))?.[0] ?? tex[at + 1] ?? ''
      if (name === 'left') depth += 1
      else if (name === 'right') depth -= 1
      const end = at + name.length
      if (depth === 0 && BREAK_COMMANDS.has(name)) {
        pieces.push(tex.slice(start, end + 1))
        start = end + 1
      }
      at = end
    } else if (char === '{') depth += 1
    else if (char === '}') depth -= 1
    else if (depth === 0 && BREAK_CHARS.has(char)) {
      pieces.push(tex.slice(start, at + 1))
      start = at + 1
    }
  }
  pieces.push(tex.slice(start))
  return Math.max(0, ...pieces.map(pieceLength))
}

const STEPS: PromptSize[] = ['short', 'medium', 'long']

export function promptSize(prompt: string): PromptSize {
  const length = visibleLength(prompt.trim())
  const byLength = length <= SHORT_PROMPT ? 0 : length <= MEDIUM_PROMPT ? 1 : 2
  // A formula does not wrap inside a piece: the question is set no larger than its widest piece fits.
  const formulas = parseSegments(prompt).filter((segment) => segment.type !== 'text')
  const widest = Math.max(0, ...formulas.map((segment) => widestPiece(segment.value)))
  const byPiece = widest <= PIECE_SHORT ? 0 : widest <= PIECE_MEDIUM ? 1 : 2
  return STEPS[Math.max(byLength, byPiece)]
}
