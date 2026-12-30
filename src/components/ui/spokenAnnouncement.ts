/**
 * Text as a live region says it (#974): its `$...$` formulas in words (#973)
 * and its Markdown marks taken away, so a screen reader announces "1 over 2
 * equals 2 over 4" where the screen shows the typeset formula, not the TeX
 * source and its asterisks.
 *
 * A live region holds plain text only: no MathML for the screen reader to
 * read instead. So a formula with a command the words do not know is still
 * said as words, the unknown command by its name (`\mathbb{R}` → "mathbb R"),
 * rather than left out or read as source; that is where this parts from
 * `speakable`, which leaves such a formula to KaTeX's own reading where KaTeX
 * draws it. Only formula dollars go: a price ("$5") is words and stays.
 */
import { parseSegments } from './MathRenderer'
import { texToSpeech } from './mathSpeech'

/** Stands in for a formula while the marks are taken away, as MathRenderer does when it draws them. */
const FORMULA = '\u0000'

// The emphasis MathRenderer draws, matched as it matches it (see BOLD_RE and ITALIC_RE there).
const BOLD = /\*\*(?=\S)([\s\S]*?\S)\*\*/g
const ITALIC = /\*{2,}|\*(?=[^\s*])([^*\n]*?[^\s*])\*(?!\*)/g

function withoutMarks(text: string): string {
  return (
    text
      .replace(BOLD, '$1')
      .replace(ITALIC, (whole, inner: string | undefined) => inner ?? whole)
      // A heading's hashes, a list's bullet, a quote's angle, at the start of a line.
      .replace(/^[ \t]*(?:#{1,6}|[-*+•]|>)[ \t]+/gm, '')
      // Code ticks; any run of asterisks the emphasis did not pair.
      .replace(/`+/g, '')
      .replace(/\*{2,}/g, '')
  )
}

export function announcementText(text: string, language?: string): string {
  const formulas: string[] = []
  const joined = parseSegments(text)
    .map((segment) => {
      if (segment.type === 'text') return segment.value.split(FORMULA).join('')
      formulas.push(texToSpeech(segment.value, language))
      return FORMULA
    })
    .join('')
  return withoutMarks(joined)
    .split(FORMULA)
    .map((part, index) => (index === 0 ? part : ` ${formulas[index - 1] ?? ''} ${part}`))
    .join('')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/ +([,.;:!?])/g, '$1')
    .trim()
}
