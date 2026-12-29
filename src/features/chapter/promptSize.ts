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

export function promptSize(prompt: string): PromptSize {
  const length = visibleLength(prompt.trim())
  return length <= SHORT_PROMPT ? 'short' : length <= MEDIUM_PROMPT ? 'medium' : 'long'
}
