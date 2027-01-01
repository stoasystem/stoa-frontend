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
 * `\[...\]`, a `$` never closed, read as far as the formula goes): they are
 * read as formulas too. A price ("$5") is words and stays, and so do the
 * backslashes of words that are not maths (a teacher's path). Code, in
 * backticks or a fence, is split off first and read as typed, formulas or not.
 */
import { parseSegments } from './MathRenderer'
import { texToSpeech } from './mathSpeech'

/** Stands in for a formula while the marks are taken away, as MathRenderer does when it draws them. */
const FORMULA = '\u0000'

// The emphasis MathRenderer draws, matched as it matches it (see BOLD_RE and ITALIC_RE there).
const BOLD = /\*\*(?=\S)([\s\S]*?\S)\*\*/g
const ITALIC = /\*{2,}|\*(?=[^\s*])([^*\n]*?[^\s*])\*(?!\*)/g

const withoutEmphasis = (text: string) => text.replace(BOLD, '$1').replace(ITALIC, (whole, inner: string | undefined) => inner ?? whole)

/** Environments laid out in rows and columns: their entries are said apart, a comma between them, a semicolon at the end of a row. */
const GRIDS = new Set(['matrix', 'pmatrix', 'bmatrix', 'Bmatrix', 'vmatrix', 'Vmatrix', 'smallmatrix', 'array', 'cases', 'dcases', 'rcases'])
/** Stands in for an escaped `\&` while the ampersands that part entries are found. */
const AMPERSAND = '\u0001'
const ENVIRONMENT = /\\begin\{([a-zA-Z]+\*?)\}([\s\S]*?)\\end\{\1\}/

/** TeX with no environment in words, nothing of its source left: a command the reading passes on as written is said by its name, `\&` as "&". */
function read(tex: string, language: string | undefined): string {
  return tex
    .split(AMPERSAND)
    .map((part) =>
      texToSpeech(part.replace(/\\(?:begin|end)\{[^{}]*\}/g, ' ').replace(/&/g, ' '), language)
        .replace(/\\([a-zA-Z]+)/g, ' $1 ')
        .replace(/[\\{}$&]/g, ' '),
    )
    .join(' & ')
}

/**
 * One formula in words. A matrix, an array or cases by its entries, a comma
 * between them and a semicolon at the end of a row (an array's columns are
 * not said); an aligned equation row by row, its `&` silent.
 */
function said(tex: string, language: string | undefined): string {
  // `\\` is matched first, so the `&` after a row's end still parts entries.
  const pieces = tex.replace(/\\\\|\\&/g, (sign) => (sign === '\\&' ? AMPERSAND : sign)).split(ENVIRONMENT)
  return pieces
    .map((piece, index) => {
      if (index % 3 === 0) return read(piece, language)
      if (index % 3 === 1) return ''
      const name = pieces[index - 1]
      const body = name === 'array' ? piece.replace(/^\s*\{[^{}]*\}/, '') : piece
      const rows = body.split(/\\\\/).filter((row) => row.trim())
      const cells = (row: string) => (GRIDS.has(name) ? row.split('&').map((cell) => read(cell, language)).join(', ') : read(row, language))
      return ` ${rows.map(cells).join('; ')} `
    })
    .join('')
}

/**
 * What a `$` never closed opens: commands, escaped signs, groups in braces
 * (three deep) or brackets, digits, operators and a matrix's `&`, as far as
 * they go -- not the words after them.
 */
const OPEN_FORMULA =
  /\$(?=\s*\\)((?:\\[a-zA-Z]+\*?|\\[,;:!%#&\\ ]|\{(?:[^{}\n]|\{(?:[^{}\n]|\{[^{}\n]*\})*\})*\}|\[[^\]\n]*\]|[0-9^_+\-=*/()<>.,|!'&]|\s(?=[\\0-9^_+\-=*/(){}&]))+)/g

/**
 * What MathRenderer leaves as typed but is a formula all the same: `\(...\)`,
 * `\[...\]`, a `$` before TeX never closed. Outside `plain` text a stray
 * command is said by its name; a teacher's `C:\new` keeps its backslashes,
 * which are not maths.
 */
function strayFormulas(text: string, language: string | undefined, plain: boolean): string {
  const formulas = text
    .replace(/\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g, (_, inline?: string, block?: string) => ` ${said(inline ?? block ?? '', language)} `)
    .replace(OPEN_FORMULA, (_, tex: string) => ` ${said(tex, language)} `)
  return plain ? formulas : formulas.replace(/\\([a-zA-Z]+)/g, '$1').replace(/\\/g, ' ')
}

/** Code, in backticks or a fence: read as typed, formulas or not. */
const CODE = /(```[\s\S]*?```|`[^`\n]*`)/

function prose(text: string, language: string | undefined, plain: boolean): string {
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
    .map((part, index) => strayFormulas(part, language, plain) + (index < formulas.length ? ` ${formulas[index]} ` : ''))
    .join('')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/ +([,.;:!?])/g, '$1')
}

export function announcementText(text: string, language?: string, { plain = false }: { plain?: boolean } = {}): string {
  return text
    .split(CODE)
    .map((part, index) => (index % 2 ? part : prose(part, language, plain)))
    .join('')
    .trim()
}
