/**
 * Text as a live region says it (#974): what the screen shows, read. Its
 * formulas are said in words (#973); the emphasis MathRenderer draws is said
 * without its asterisks; everything MathRenderer shows as typed is said as
 * typed (a power `2**3`, a lone `*`, a heading's hashes, a list's dash). So a
 * screen reader announces "1 over 2 equals 2 over 4" where the screen shows
 * the typeset formula, not the TeX source.
 *
 * `plain`: text MathRenderer draws plain, with no emphasis at all (a teacher's
 * reply, a student's message): only its formulas change. `2*3*4` stays `2*3*4`.
 *
 * A live region holds plain text only: no MathML for the screen reader to
 * read instead. So a formula with a command the words do not know is still
 * said as words, the unknown command by its name (`\mathbb{R}` → "mathbb R");
 * that is where this parts from `speakable`. No dollar or backslash of a
 * formula is left, also of one MathRenderer leaves as typed (`\(...\)`,
 * `\[...\]`, a `$` never closed): they are read as formulas too. A price
 * ("$5") is words and stays.
 */
import { parseSegments } from './MathRenderer'
import { texToSpeech } from './mathSpeech'

/** Stands in for a formula while the marks are taken away, as MathRenderer does when it draws them. */
const FORMULA = '\u0000'

// The emphasis MathRenderer draws, matched as it matches it (see BOLD_RE and ITALIC_RE there).
const BOLD = /\*\*(?=\S)([\s\S]*?\S)\*\*/g
const ITALIC = /\*{2,}|\*(?=[^\s*])([^*\n]*?[^\s*])\*(?!\*)/g

const withoutEmphasis = (text: string) => text.replace(BOLD, '$1').replace(ITALIC, (whole, inner: string | undefined) => inner ?? whole)

/** One formula in words, with nothing of its source left: a command the reading passes on as written is said by its name. */
function said(tex: string, language: string | undefined): string {
  return texToSpeech(tex, language)
    .replace(/\\([a-zA-Z]+)/g, ' $1 ')
    .replace(/[\\{}$]/g, ' ')
}

/** What MathRenderer leaves as typed but is a formula all the same: `\(...\)`, `\[...\]`, a `$` before TeX never closed. */
function strayFormulas(text: string, language: string | undefined): string {
  return text
    .replace(/\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g, (_, inline?: string, block?: string) => ` ${said(inline ?? block ?? '', language)} `)
    .replace(/\$(?=\s*\\)([^\n]*)/g, (_, tex: string) => ` ${said(tex, language)} `)
    .replace(/\\([a-zA-Z]+)/g, '$1')
    .replace(/\\/g, ' ')
}

export function announcementText(text: string, language?: string, { plain = false }: { plain?: boolean } = {}): string {
  const formulas: string[] = []
  const joined = parseSegments(text)
    .map((segment) => {
      if (segment.type === 'text') return segment.value.split(FORMULA).join('')
      formulas.push(said(segment.value, language))
      return FORMULA
    })
    .join('')
  return (plain ? joined : withoutEmphasis(joined))
    .split(FORMULA)
    .map((part, index) => strayFormulas(part, language) + (index < formulas.length ? ` ${formulas[index]} ` : ''))
    .join('')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/ +([,.;:!?])/g, '$1')
    .trim()
}
