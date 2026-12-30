/**
 * Formulas as words, for a screen reader (#973).
 *
 * KaTeX draws a formula as nested boxes and adds MathML beside them. A control
 * named after one with `aria-labelledby` gets the boxes' text flattened: 1/2
 * becomes "1 2", x² and x₂ both "𝑥 2", √2 just "2". So where a formula names
 * something (an answer option, a question's heading, a queue entry), the name
 * is this text instead: "1 over 2", "x squared", "x sub 2", "square root of 2".
 *
 * Fractions, powers, roots, subscripts, units and comparisons are said in
 * German, English, French and Italian; any other command is read as its name
 * without the backslash. Shared: Ask's answers use it too (#974).
 */
import { parseSegments } from './MathRenderer'

type Words = {
  over: string
  fraction: string
  endFraction: string
  squared: string
  cubed: string
  power: string
  endPower: string
  sub: string
  endSub: string
  /** Between the whole number and the fraction of a mixed number: "2 and 1 over 2". */
  and: string
  sqrt: string
  root: (index: string) => string
  endRoot: string
  degrees: string
  percent: string
  ops: Record<string, string>
  /** \int, \sum, \prod, \lim and their limits: "integral from 0 to 2 of", "limit as x to 0 of". */
  big: { integral: string; sum: string; product: string; limit: string; from: string; to: string; as: string; of: string; limitOf: string }
  /** f \circ g. */
  composed: string
  /** \overline{AB}; over digits, a repeating decimal. */
  segment: string
  repeating: string
  names: Record<string, string>
  units: Record<string, string>
}

/** Operators and relations, by the character or command that writes them. */
type Ops = Record<'=' | '≠' | '<' | '>' | '≤' | '≥' | '≈' | '+' | '-' | '±' | '·' | '÷' | '→' | '…' | '∞' | '∈', string>

const WORDS: Record<'de' | 'en' | 'fr' | 'it', Words> = {
  en: {
    over: 'over',
    fraction: 'fraction',
    endFraction: 'end fraction',
    squared: 'squared',
    cubed: 'cubed',
    power: 'to the power of',
    endPower: 'end power',
    sub: 'sub',
    endSub: 'end sub',
    and: 'and',
    sqrt: 'square root of',
    root: (index) => `root ${index} of`,
    endRoot: 'end root',
    degrees: 'degrees',
    percent: 'percent',
    ops: {
      '=': 'equals',
      '≠': 'is not equal to',
      '<': 'is less than',
      '>': 'is greater than',
      '≤': 'is less than or equal to',
      '≥': 'is greater than or equal to',
      '≈': 'is approximately',
      '+': 'plus',
      '-': 'minus',
      '±': 'plus or minus',
      '·': 'times',
      '÷': 'divided by',
      '→': 'to',
      '…': 'and so on',
      '∞': 'infinity',
      '∈': 'in',
    } satisfies Ops,
    big: { integral: 'integral', sum: 'sum', product: 'product', limit: 'limit', from: 'from', to: 'to', as: 'as', of: 'of', limitOf: 'of' },
    composed: 'composed with',
    segment: 'segment',
    repeating: 'repeating',
    names: { sin: 'sine', cos: 'cosine', tan: 'tangent', log: 'log', ln: 'natural log', vec: 'vector', angle: 'angle', triangle: 'triangle', cap: 'intersection', cup: 'union', perp: 'is perpendicular to', parallel: 'is parallel to' },
    units: {
      mm: 'millimetres',
      cm: 'centimetres',
      dm: 'decimetres',
      m: 'metres',
      km: 'kilometres',
      g: 'grams',
      kg: 'kilograms',
      s: 'seconds',
      min: 'minutes',
      h: 'hours',
      l: 'litres',
      ml: 'millilitres',
      N: 'newtons',
      J: 'joules',
      W: 'watts',
      V: 'volts',
      A: 'amperes',
    },
  },
  de: {
    over: 'durch',
    fraction: 'Bruch',
    endFraction: 'Ende Bruch',
    squared: 'Quadrat',
    cubed: 'hoch 3',
    power: 'hoch',
    endPower: 'Ende Exponent',
    sub: 'Index',
    endSub: 'Ende Index',
    and: 'und',
    sqrt: 'Wurzel aus',
    root: (index) => `${index}-te Wurzel aus`,
    endRoot: 'Ende Wurzel',
    degrees: 'Grad',
    percent: 'Prozent',
    ops: {
      '=': 'gleich',
      '≠': 'ungleich',
      '<': 'kleiner als',
      '>': 'größer als',
      '≤': 'kleiner gleich',
      '≥': 'größer gleich',
      '≈': 'ungefähr gleich',
      '+': 'plus',
      '-': 'minus',
      '±': 'plus minus',
      '·': 'mal',
      '÷': 'geteilt durch',
      '→': 'gegen',
      '…': 'und so weiter',
      '∞': 'unendlich',
      '∈': 'Element von',
    } satisfies Ops,
    big: { integral: 'Integral', sum: 'Summe', product: 'Produkt', limit: 'Limes', from: 'von', to: 'bis', as: 'für', of: 'über', limitOf: 'von' },
    composed: 'verkettet mit',
    segment: 'Strecke',
    repeating: 'Periode',
    names: { sin: 'Sinus', cos: 'Kosinus', tan: 'Tangens', log: 'Logarithmus', ln: 'natürlicher Logarithmus', vec: 'Vektor', angle: 'Winkel', triangle: 'Dreieck', cap: 'geschnitten', cup: 'vereinigt', perp: 'steht senkrecht auf', parallel: 'ist parallel zu' },
    units: {
      mm: 'Millimeter',
      cm: 'Zentimeter',
      dm: 'Dezimeter',
      m: 'Meter',
      km: 'Kilometer',
      g: 'Gramm',
      kg: 'Kilogramm',
      s: 'Sekunden',
      min: 'Minuten',
      h: 'Stunden',
      l: 'Liter',
      ml: 'Milliliter',
      N: 'Newton',
      J: 'Joule',
      W: 'Watt',
      V: 'Volt',
      A: 'Ampere',
    },
  },
  fr: {
    over: 'sur',
    fraction: 'fraction',
    endFraction: 'fin de fraction',
    squared: 'au carré',
    cubed: 'au cube',
    power: 'puissance',
    endPower: 'fin de puissance',
    sub: 'indice',
    endSub: "fin d'indice",
    and: 'et',
    sqrt: 'racine carrée de',
    root: (index) => `racine ${index}-ième de`,
    endRoot: 'fin de racine',
    degrees: 'degrés',
    percent: 'pour cent',
    ops: {
      '=': 'égale',
      '≠': 'différent de',
      '<': 'inférieur à',
      '>': 'supérieur à',
      '≤': 'inférieur ou égal à',
      '≥': 'supérieur ou égal à',
      '≈': 'environ égal à',
      '+': 'plus',
      '-': 'moins',
      '±': 'plus ou moins',
      '·': 'fois',
      '÷': 'divisé par',
      '→': 'tend vers',
      '…': 'et ainsi de suite',
      '∞': 'infini',
      '∈': 'appartient à',
    } satisfies Ops,
    big: { integral: 'intégrale', sum: 'somme', product: 'produit', limit: 'limite', from: 'de', to: 'à', as: 'quand', of: 'de', limitOf: 'de' },
    composed: 'rond',
    segment: 'segment',
    repeating: 'période',
    names: { sin: 'sinus', cos: 'cosinus', tan: 'tangente', log: 'logarithme', ln: 'logarithme népérien', vec: 'vecteur', angle: 'angle', triangle: 'triangle', cap: 'inter', cup: 'union', perp: 'est perpendiculaire à', parallel: 'est parallèle à' },
    units: {
      mm: 'millimètres',
      cm: 'centimètres',
      dm: 'décimètres',
      m: 'mètres',
      km: 'kilomètres',
      g: 'grammes',
      kg: 'kilogrammes',
      s: 'secondes',
      min: 'minutes',
      h: 'heures',
      l: 'litres',
      ml: 'millilitres',
      N: 'newtons',
      J: 'joules',
      W: 'watts',
      V: 'volts',
      A: 'ampères',
    },
  },
  it: {
    over: 'fratto',
    fraction: 'frazione',
    endFraction: 'fine frazione',
    squared: 'al quadrato',
    cubed: 'al cubo',
    power: 'elevato a',
    endPower: 'fine esponente',
    sub: 'pedice',
    endSub: 'fine pedice',
    and: 'e',
    sqrt: 'radice quadrata di',
    root: (index) => `radice ${index}-esima di`,
    endRoot: 'fine radice',
    degrees: 'gradi',
    percent: 'per cento',
    ops: {
      '=': 'uguale a',
      '≠': 'diverso da',
      '<': 'minore di',
      '>': 'maggiore di',
      '≤': 'minore o uguale a',
      '≥': 'maggiore o uguale a',
      '≈': 'circa uguale a',
      '+': 'più',
      '-': 'meno',
      '±': 'più o meno',
      '·': 'per',
      '÷': 'diviso',
      '→': 'tende a',
      '…': 'e così via',
      '∞': 'infinito',
      '∈': 'appartiene a',
    } satisfies Ops,
    big: { integral: 'integrale', sum: 'somma', product: 'prodotto', limit: 'limite', from: 'da', to: 'a', as: 'per', of: 'di', limitOf: 'di' },
    composed: 'composto',
    segment: 'segmento',
    repeating: 'periodo',
    names: { sin: 'seno', cos: 'coseno', tan: 'tangente', log: 'logaritmo', ln: 'logaritmo naturale', vec: 'vettore', angle: 'angolo', triangle: 'triangolo', cap: 'intersezione', cup: 'unione', perp: 'è perpendicolare a', parallel: 'è parallela a' },
    units: {
      mm: 'millimetri',
      cm: 'centimetri',
      dm: 'decimetri',
      m: 'metri',
      km: 'chilometri',
      g: 'grammi',
      kg: 'chilogrammi',
      s: 'secondi',
      min: 'minuti',
      h: 'ore',
      l: 'litri',
      ml: 'millilitri',
      N: 'newton',
      J: 'joule',
      W: 'watt',
      V: 'volt',
      A: 'ampere',
    },
  },
}

/** Commands that write an operator or relation, by the character they stand for. */
const OP_COMMANDS: Record<string, keyof Ops> = {
  neq: '≠',
  ne: '≠',
  lt: '<',
  gt: '>',
  le: '≤',
  leq: '≤',
  leqslant: '≤',
  ge: '≥',
  geq: '≥',
  geqslant: '≥',
  approx: '≈',
  pm: '±',
  cdot: '·',
  times: '·',
  div: '÷',
  to: '→',
  rightarrow: '→',
  ldots: '…',
  dots: '…',
  cdots: '…',
  infty: '∞',
  in: '∈',
}
const OP_CHARS: Record<string, keyof Ops> = {
  '=': '=',
  '≠': '≠',
  '<': '<',
  '>': '>',
  '≤': '≤',
  '≥': '≥',
  '≈': '≈',
  '+': '+',
  '-': '-',
  '−': '-',
  '±': '±',
  '·': '·',
  '×': '·',
  '*': '·',
  '÷': '÷',
  ':': '÷',
}

const GREEK = new Set([
  'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta', 'theta', 'vartheta', 'iota', 'kappa', 'lambda', 'mu', 'nu',
  'xi', 'pi', 'rho', 'sigma', 'tau', 'upsilon', 'phi', 'varphi', 'chi', 'psi', 'omega',
  'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Phi', 'Psi', 'Omega',
])

/** Commands that only space, size or style what follows: said as nothing. */
const SILENT = new Set([
  'left', 'right', 'big', 'Big', 'bigg', 'Bigg', 'displaystyle', 'textstyle', 'quad', 'qquad', 'limits', 'nolimits',
  'mathrm', 'mathit', 'mathbf', 'mathsf', 'mathbb', 'mathcal', 'boldsymbol', 'operatorname', 'text', 'textrm', 'textit', 'textbf', 'mbox',
])

export type SpeechLanguage = keyof typeof WORDS

/** The table for a language tag such as `de-CH`; English for any other. */
export function speechLanguage(language: string | undefined): SpeechLanguage {
  const short = (language ?? '').slice(0, 2).toLowerCase()
  return short in WORDS ? (short as SpeechLanguage) : 'en'
}

type Token = { kind: 'command'; name: string } | { kind: 'char'; value: string }

function tokenize(tex: string): Token[] {
  const tokens: Token[] = []
  for (let at = 0; at < tex.length; ) {
    const char = tex[at]
    if (char === '\\') {
      const name = /^[a-zA-Z]+/.exec(tex.slice(at + 1))?.[0]
      if (name) {
        tokens.push({ kind: 'command', name })
        at += 1 + name.length
      } else {
        // \, \; \! \\ \{ \% and the like: one character.
        tokens.push({ kind: 'command', name: tex[at + 1] ?? '' })
        at += 2
      }
      continue
    }
    tokens.push({ kind: 'char', value: char })
    at += 1
  }
  return tokens
}

/** Reads a token list into words; one per formula. */
class Reader {
  private at = 0
  constructor(
    private readonly tokens: Token[],
    private readonly words: Words,
  ) {}

  /** Everything up to the end, or to the `}` that closes the group being read. */
  sequence(): string[] {
    const out: string[] = []
    // What was last said at this level: a number (a mixed number may follow), or any amount, a
    // fraction, a power of one or a unit (a unit may follow: 3/4 h, 10^8 m, km/h).
    let after: After = 'none'
    while (this.at < this.tokens.length) {
      const token = this.tokens[this.at]
      if (token.kind === 'char' && token.value === '}') break
      const said = this.item(after)
      out.push(...said)
      after = this.next(after, token, said)
    }
    return out
  }

  private next(after: After, token: Token, said: string[]): After {
    if (said.length === 0) return after
    if (token.kind === 'char') {
      if (/\d/.test(token.value)) return 'digit'
      // A power of an amount, and "per" after a unit, keep it an amount.
      if (['^', '²', '³', '/'].includes(token.value)) return after === 'none' ? 'none' : 'amount'
    } else if (['frac', 'dfrac', 'tfrac'].includes(token.name)) return 'amount'
    if (said.length === 1 && Object.values(this.words.units).includes(said[0])) return 'amount'
    return 'none'
  }

  /** Passes over a `}` that closes nothing; whether there was one. */
  skipStray(): boolean {
    if (!this.peekChar('}')) return false
    this.at += 1
    return true
  }

  /** One group `{...}` or one token, as words, with the raw text it was written as. */
  private argument(): { words: string[]; raw: string } {
    while (this.peekChar(' ')) this.at += 1
    const token = this.tokens[this.at]
    if (!token) return { words: [], raw: '' }
    if (token.kind === 'char' && token.value === '{') {
      const start = this.at
      this.at += 1
      const inner = this.sequence()
      if (this.peekChar('}')) this.at += 1
      return { words: inner, raw: this.rawBetween(start + 1, this.at - 1) }
    }
    // Without braces TeX takes one character: \frac12 is 1 over 2, x^23 is x squared then 3.
    if (token.kind === 'char' && /[\d\p{L}]/u.test(token.value)) {
      this.at += 1
      return { words: [token.value], raw: token.value }
    }
    const start = this.at
    const words = this.item('none')
    return { words, raw: this.rawBetween(start, this.at) }
  }

  private rawBetween(from: number, to: number): string {
    return this.tokens
      .slice(from, to)
      .map((token) => (token.kind === 'char' ? token.value : `\\${token.name}`))
      .join('')
  }

  private peekChar(value: string): boolean {
    const token = this.tokens[this.at]
    return token?.kind === 'char' && token.value === value
  }

  /** Commands this reader does not know: a formula with one is left to KaTeX's own reading (`speakable`). */
  readonly unknown = new Set<string>()

  /** How many fractions are being read into: inside one a fraction is said with both its ends. */
  private fractions = 0

  /** Whether a run of words is one term: said without "fraction … end fraction". */
  private static simple(words: string[]): boolean {
    return words.length <= 1
  }

  private item(after: After): string[] {
    const w = this.words
    const token = this.tokens[this.at]
    this.at += 1
    if (token.kind === 'char') {
      const { value } = token
      if (value === '{') {
        const inner = this.sequence()
        if (this.peekChar('}')) this.at += 1
        return inner
      }
      if (value === '^') return this.power()
      if (value === '_') {
        const { words } = this.argument()
        return Reader.simple(words) ? [w.sub, ...words] : [w.sub, ...words, w.endSub]
      }
      // Inside a fraction a slash is "divided by": \frac{1/2}{3} and \frac{1}{2/3} differ.
      if (value === '/') return [this.fractions > 0 ? w.ops['÷'] : w.over]
      // E: 2x + y = 3 names a line; a colon is "divided by" only after an amount, 6 : 3.
      if (value === ':' && after === 'none') return [',']
      if (value === '%') return [w.percent]
      if (value === '°') return [w.degrees]
      if (value === '²') return [w.squared]
      if (value === '³') return [w.cubed]
      if (value === '√') {
        // The sign written as a character: over the whole number after it, √12; \sqrt12 is TeX's one digit.
        while (this.peekChar(' ')) this.at += 1
        const next = this.tokens[this.at]
        if (next?.kind === 'char' && /\d/.test(next.value)) {
          this.at += 1
          return [w.sqrt, this.number(next.value)]
        }
        const { words } = this.argument()
        return [w.sqrt, ...words]
      }
      if (value === '~' || /\s/.test(value)) return []
      const op = OP_CHARS[value]
      if (op) {
        // A minus with nothing before it is a sign, still "minus".
        return [w.ops[op]]
      }
      if (/\d/.test(value)) return [this.number(value)]
      if (/\p{L}/u.test(value)) return this.letters(value, after !== 'none')
      return [value]
    }

    const { name } = token
    switch (name) {
      case 'frac':
      case 'dfrac':
      case 'tfrac': {
        this.fractions += 1
        const top = this.argument()
        const bottom = this.argument()
        this.fractions -= 1
        // A whole number written right before a fraction of numbers: a mixed number, 2 and 1 over 2.
        const mixed = after === 'digit' && /^\d+$/.test(top.raw.trim()) && /^\d+$/.test(bottom.raw.trim()) ? [w.and] : []
        // Inside another fraction "1 over 2 over 3" could be either way round: there it has its ends.
        if (this.fractions === 0 && Reader.simple(top.words) && Reader.simple(bottom.words)) return [...mixed, ...top.words, w.over, ...bottom.words]
        return [...mixed, w.fraction, ...top.words, w.over, ...bottom.words, w.endFraction]
      }
      case 'sqrt': {
        let index: string | null = null
        if (this.peekChar('[')) {
          this.at += 1
          const start = this.at
          while (this.at < this.tokens.length && !this.peekChar(']')) this.at += 1
          index = this.rawBetween(start, this.at)
          this.at += 1
        }
        const radicand = this.argument().words
        const head = index && index !== '2' ? w.root(index) : w.sqrt
        return Reader.simple(radicand) ? [head, ...radicand] : [head, ...radicand, w.endRoot]
      }
      case 'text':
      case 'textrm':
      case 'mathrm':
      case 'mbox':
      case 'operatorname': {
        const { raw } = this.argument()
        const plain = raw.trim()
        if (!plain) return []
        // A unit only right after an amount, 5 kg, 3/4 h, km/h; F_{\text{N}} and P(\text{A}) are names.
        if (after !== 'none' && w.units[plain]) return [w.units[plain]]
        return [w.names[plain] ?? plain]
      }
      case 'circ':
        // 30\circ is degrees; f \circ g is f composed with g.
        return [after === 'none' ? w.composed : w.degrees]
      case 'degree':
        return [w.degrees]
      case 'int':
      case 'iint':
      case 'oint':
      case 'sum':
      case 'prod':
      case 'lim': {
        const { lower, upper } = this.limits()
        const big = w.big
        if (name === 'lim') return [big.limit, ...(lower.length ? [big.as, ...lower] : []), big.limitOf]
        const head = name === 'sum' ? big.sum : name === 'prod' ? big.product : big.integral
        return [head, ...(lower.length ? [big.from, ...lower] : []), ...(upper.length ? [big.to, ...upper] : []), big.of]
      }
      case 'overline': {
        const { words, raw } = this.argument()
        return [/^[\d\s]+$/.test(raw) ? w.repeating : w.segment, ...words]
      }
      case '%':
        return [w.percent]
      case ',':
      case ';':
      case ':':
      case '!':
      case ' ':
        return []
      case '\\':
        return [',']
      case '{':
      case '}':
        return []
      default:
        break
    }
    if (name in OP_COMMANDS) return [w.ops[OP_COMMANDS[name]]]
    if (name in w.names) {
      const said = w.names[name]
      // \vec{v}: "vector v".
      if (name === 'vec') return [said, ...this.argument().words]
      return [said]
    }
    if (GREEK.has(name)) return [name.replace(/^var/, '').toLowerCase()]
    if (SILENT.has(name)) return []
    // Not known: its name, as written, and the formula is marked to be left to KaTeX (`speakable`).
    this.unknown.add(name)
    return [name]
  }

  /** A big operator's limits, `_{…}` and `^{…}` in either order. */
  private limits(): { lower: string[]; upper: string[] } {
    let lower: string[] = []
    let upper: string[] = []
    for (;;) {
      while (this.peekChar(' ')) this.at += 1
      const token = this.tokens[this.at]
      if (token?.kind === 'command' && (token.name === 'limits' || token.name === 'nolimits')) {
        this.at += 1
      } else if (this.peekChar('_') && lower.length === 0) {
        this.at += 1
        lower = this.argument().words
      } else if (this.peekChar('^') && upper.length === 0) {
        this.at += 1
        upper = this.argument().words
      } else return { lower, upper }
    }
  }

  /** `^`: squared, cubed, degrees, or "to the power of". */
  private power(): string[] {
    const w = this.words
    const { words, raw } = this.argument()
    const plain = raw.replace(/\s+/g, '')
    if (plain === '2') return [w.squared]
    if (plain === '3') return [w.cubed]
    if (plain === '\\circ' || plain === '{\\circ}') return [w.degrees]
    return Reader.simple(words) ? [w.power, ...words] : [w.power, ...words, w.endPower]
  }

  /** Digits run together, with a decimal point or comma (`{,}`) between them. */
  private number(first: string): string {
    let text = first
    while (this.at < this.tokens.length) {
      const token = this.tokens[this.at]
      if (token.kind !== 'char') break
      if (/\d/.test(token.value)) {
        text += token.value
        this.at += 1
        continue
      }
      // 3.5, 3,5 and 3{,}5.
      const next = this.tokens[this.at + 1]
      if ((token.value === '.' || token.value === ',') && next?.kind === 'char' && /\d/.test(next.value)) {
        text += token.value
        this.at += 1
        continue
      }
      const close = this.tokens[this.at + 2]
      if (token.value === '{' && next?.kind === 'char' && next.value === ',' && close?.kind === 'char' && close.value === '}') {
        text += ','
        this.at += 3
        continue
      }
      break
    }
    return text
  }

  /**
   * A letter, or a run of them. Right after a number a run of two or more that
   * is a unit is said as one ("5 cm" is five centimetres); anything else, a
   * single letter too ("3m" is 3 m), is letters, each its own variable.
   * A unit of one letter is a unit only written as one: 3\,\text{m}.
   */
  private letters(first: string, afterNumber: boolean): string[] {
    let run = first
    while (this.at < this.tokens.length) {
      const token = this.tokens[this.at]
      if (token.kind !== 'char' || !/\p{L}/u.test(token.value)) break
      run += token.value
      this.at += 1
    }
    const unit = this.words.units[run]
    if (afterNumber && run.length > 1 && unit) return [unit]
    return run.split('')
  }
}

/** What was last said: nothing a unit can follow, a number, or another amount (a fraction, a power of one, a unit). */
type After = 'none' | 'digit' | 'amount'

function tidy(words: string[]): string {
  return words
    .join(' ')
    .replace(/\s+,/g, ',')
    .replace(/\s+/g, ' ')
    .trim()
}

/** One formula read: its words, and the commands not known on the way (`null`: it could not be read). */
function read(tex: string, language?: string): { text: string; unknown: string[] | null } {
  const words = WORDS[speechLanguage(language)]
  try {
    const reader = new Reader(tokenize(tex), words)
    const said: string[] = []
    // A stray `}` ends a group that was never opened: passed over.
    for (;;) {
      said.push(...reader.sequence())
      if (!reader.skipStray()) break
    }
    const text = tidy(said)
    if (text) return { text, unknown: [...reader.unknown] }
  } catch {
    // Fall through to the source.
  }
  return { text: fallback(tex), unknown: null }
}

/** One TeX formula, without its dollars, as words in `language`. */
export function texToSpeech(tex: string, language?: string): string {
  return read(tex, language).text
}

/** The commands in a formula this reading does not know; `null` when it cannot be read at all. */
export function unknownCommands(tex: string): string[] | null {
  return read(tex).unknown
}

/** The source with its backslashes and braces taken out: what is left of a formula not read. */
function fallback(tex: string): string {
  return tex.replace(/\\([a-zA-Z]+)/g, ' $1 ').replace(/[\\{}]/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Text with `$...$` formulas in it, each said as words; the rest as it is. */
export function mathTextToSpeech(text: string, language?: string): string {
  return parseSegments(text)
    .map((segment) => (segment.type === 'text' ? segment.value : ` ${texToSpeech(segment.value, language)} `))
    .join('')
    .replace(/\*\*(\S(?:.*?\S)?)\*\*/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .trim()
}

/**
 * `mathTextToSpeech`, or `null` when a formula in it holds a command this
 * reading does not know (or cannot be read): the text is then left to KaTeX's
 * own reading, as it was before (#973 review), never read worse than that.
 */
export function speakable(text: string, language?: string): string | null {
  const known = parseSegments(text).every((segment) => {
    if (segment.type === 'text') return true
    const unknown = read(segment.value, language).unknown
    return unknown !== null && unknown.length === 0
  })
  return known ? mathTextToSpeech(text, language) : null
}

/** Whether a text holds a formula, and so is named by `mathTextToSpeech` rather than as written. */
export function hasFormula(text: string): boolean {
  return parseSegments(text).some((segment) => segment.type !== 'text')
}
