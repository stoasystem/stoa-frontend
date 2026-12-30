/**
 * #973: a formula that names something is named in words. KaTeX's boxes,
 * flattened into a name, made 1/2 "1 2", x² and x₂ both "x 2" and √2 "2"; a
 * question that was only a formula had a heading with no name at all.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('@/services/practice/practiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/practice/practiceApi')>()),
  getDueReview: vi.fn(),
  getReviewSummary: vi.fn(),
  submitChallengeAnswer: vi.fn(),
}))

import { ReviewSession } from '@/components/practice/ReviewSession'
import { hasFormula, mathTextToSpeech, speakable, speechLanguage, texToSpeech, unknownCommands } from '@/components/ui/mathSpeech'
import { parseSegments } from '@/components/ui/MathRenderer'
import { demoLessons } from '@/dev/demo/data/chapter'
import { AnswerInput, BankText, type AnswerValue } from '@/features/chapter/answerControls'
import i18n from '@/i18n'
import { getDueReview } from '@/services/practice/practiceApi'

beforeAll(async () => {
  await import('@/components/ui/katexLoader')
})

afterEach(async () => {
  cleanup()
  vi.clearAllMocks()
  await i18n.changeLanguage('en')
})

describe('texToSpeech', () => {
  const said = {
    en: { half: '1 over 2', squared: 'x squared', sub: 'x sub 2', root: 'square root of 2', cubeRoot: 'root 3 of x plus 1 end root', unit: '5 centimetres', le: 'a is less than or equal to b', neq: 'x is not equal to 3', angle: '30 degrees', percent: '50 percent' },
    de: { half: '1 durch 2', squared: 'x Quadrat', sub: 'x Index 2', root: 'Wurzel aus 2', cubeRoot: '3-te Wurzel aus x plus 1 Ende Wurzel', unit: '5 Zentimeter', le: 'a kleiner gleich b', neq: 'x ungleich 3', angle: '30 Grad', percent: '50 Prozent' },
    fr: { half: '1 sur 2', squared: 'x au carré', sub: 'x indice 2', root: 'racine carrée de 2', cubeRoot: 'racine 3-ième de x plus 1 fin de racine', unit: '5 centimètres', le: 'a inférieur ou égal à b', neq: 'x différent de 3', angle: '30 degrés', percent: '50 pour cent' },
    it: { half: '1 fratto 2', squared: 'x al quadrato', sub: 'x pedice 2', root: 'radice quadrata di 2', cubeRoot: 'radice 3-esima di x più 1 fine radice', unit: '5 centimetri', le: 'a minore o uguale a b', neq: 'x diverso da 3', angle: '30 gradi', percent: '50 per cento' },
  } as const

  for (const [language, words] of Object.entries(said)) {
    describe(language, () => {
      it('says a fraction, written either way, unlike the two numbers side by side', () => {
        expect(texToSpeech('\\frac{1}{2}', language)).toBe(words.half)
        expect(texToSpeech('1/2', language)).toBe(words.half)
        expect(texToSpeech('\\frac{1}{2}', language)).not.toBe(texToSpeech('1 2', language))
      })

      it('tells a power from a subscript', () => {
        expect(texToSpeech('x^2', language)).toBe(words.squared)
        expect(texToSpeech('x_2', language)).toBe(words.sub)
        expect(texToSpeech('x^2', language)).not.toBe(texToSpeech('x_2', language))
      })

      it('says roots, units, comparisons, degrees and percent', () => {
        expect(texToSpeech('\\sqrt{2}', language)).toBe(words.root)
        expect(texToSpeech('\\sqrt[3]{x+1}', language)).toBe(words.cubeRoot)
        expect(texToSpeech('5\\,\\text{cm}', language)).toBe(words.unit)
        expect(texToSpeech('a \\leq b', language)).toBe(words.le)
        expect(texToSpeech('x \\neq 3', language)).toBe(words.neq)
        expect(texToSpeech('30^\\circ', language)).toBe(words.angle)
        expect(texToSpeech('50\\%', language)).toBe(words.percent)
      })
    })
  }

  it('marks where a fraction with more than one term in it begins and ends', () => {
    expect(texToSpeech('\\frac{a+b}{c}', 'en')).toBe('fraction a plus b over c end fraction')
    expect(texToSpeech('x^{n+1}', 'en')).toBe('x to the power of n plus 1 end power')
  })

  describe('review of the first version', () => {
    const units = { en: 'metres', de: 'Meter', fr: 'mètres', it: 'metri' } as const
    const newtons = { en: 'newtons', de: 'Newton', fr: 'newtons', it: 'newton' } as const
    const amperes = { en: 'amperes', de: 'Ampere', fr: 'ampères', it: 'ampere' } as const
    const grams = { en: 'grams', de: 'Gramm', fr: 'grammes', it: 'grammi' } as const

    for (const language of ['en', 'de', 'fr', 'it'] as const) {
      it(`${language}: says a letter after a number as a variable, and a unit only when it is written as one`, () => {
        expect(texToSpeech('3m + 2 = 11', language)).not.toContain(units[language])
        expect(texToSpeech('\\frac{1}{2}g', language)).not.toContain(grams[language])
        expect(texToSpeech('x_2 m', language)).not.toContain(units[language])
        expect(texToSpeech('3\\,\\text{m}', language)).toContain(units[language])
        expect(texToSpeech('5\\,\\mathrm{kg}', language)).toMatch(/^5 /)
        expect(texToSpeech('12 cm', language)).not.toBe(texToSpeech('12 c m', language))
      })

      it(`${language}: says a text with no number before it as written, not as a unit`, () => {
        expect(texToSpeech('F_{\\text{N}}', language)).not.toContain(newtons[language])
        expect(texToSpeech('P(\\text{A})', language)).not.toContain(amperes[language])
      })

      it(`${language}: tells a subscript of several terms from one term and what follows`, () => {
        expect(texToSpeech('a_{n+1}', language)).not.toBe(texToSpeech('a_n+1', language))
      })

      it(`${language}: tells a run of letters inside a root, fraction or power from one letter and what follows`, () => {
        expect(texToSpeech('\\sqrt{ab}', language)).not.toBe(texToSpeech('\\sqrt{a}b', language))
        expect(texToSpeech('\\frac{1}{ab}', language)).not.toBe(texToSpeech('\\frac{1}{a}b', language))
        expect(texToSpeech('x^{ab}', language)).not.toBe(texToSpeech('x^{a}b', language))
      })

      it(`${language}: joins a whole number to the fraction of a mixed number`, () => {
        expect(texToSpeech('2\\frac{1}{2}', language)).not.toBe(texToSpeech('2 \\cdot \\frac{1}{2}', language))
        expect(texToSpeech('2\\frac{1}{2}', language).split(' ')).toHaveLength(5)
      })
    }

    // Second review (#973).
    const hours = { en: 'hours', de: 'Stunden', fr: 'heures', it: 'ore' } as const
    const metres = { en: 'metres', de: 'Meter', fr: 'mètres', it: 'metri' } as const
    const km = { en: 'kilometres', de: 'Kilometer', fr: 'kilomètres', it: 'chilometri' } as const
    for (const language of ['en', 'de', 'fr', 'it'] as const) {
      it(`${language}: tells a fraction over a number from a number over a fraction`, () => {
        expect(texToSpeech('\\frac{\\frac{1}{2}}{3}', language)).not.toBe(texToSpeech('\\frac{1}{\\frac{2}{3}}', language))
      })

      it(`${language}: says a unit after a fraction, a power or another unit as a unit`, () => {
        expect(texToSpeech('\\frac{3}{4}\\,\\text{h}', language)).toContain(hours[language])
        expect(texToSpeech('3\\cdot10^8\\,\\mathrm{m}', language)).toContain(metres[language])
        const speed = texToSpeech('72\\,\\mathrm{km}/\\mathrm{h}', language)
        expect(speed).toContain(km[language])
        expect(speed).toContain(hours[language])
      })
    }

    it('says nested fractions with both their ends', () => {
      expect(texToSpeech('\\frac{\\frac{1}{2}}{3}', 'en')).toBe('fraction fraction 1 over 2 end fraction over 3 end fraction')
      expect(texToSpeech('\\frac{1}{\\frac{2}{3}}', 'en')).toBe('fraction 1 over fraction 2 over 3 end fraction end fraction')
    })

    it('reads the root sign written as a character over the whole number after it', () => {
      expect(texToSpeech('√12', 'en')).toBe('square root of 12')
      expect(texToSpeech('\\sqrt12', 'en')).toBe('square root of 1 2')
    })

    it('takes one digit or letter as an argument without braces, as TeX does', () => {
      expect(texToSpeech('\\frac12', 'en')).toBe('1 over 2')
      expect(texToSpeech('x^23', 'en')).toBe('x squared 3')
      expect(texToSpeech('\\sqrt2x', 'en')).toBe('square root of 2 x')
    })

    it('says the new endings in English', () => {
      expect(texToSpeech('a_{n+1}', 'en')).toBe('a sub n plus 1 end sub')
      expect(texToSpeech('\\sqrt{ab}', 'en')).toBe('square root of a b end root')
      expect(texToSpeech('2\\frac{1}{2}', 'en')).toBe('2 and 1 over 2')
      expect(texToSpeech('3m + 2 = 11', 'en')).toBe('3 m plus 2 equals 11')
      expect(texToSpeech('F_{\\text{N}}', 'en')).toBe('F sub N')
    })
  })

  it('reads a command it does not know as its name, without the backslash', () => {
    expect(texToSpeech('\\foo{x}', 'en')).toBe('foo x')
    expect(texToSpeech('\\vec{v}', 'de')).toBe('Vektor v')
  })

  it('takes a regional tag by its language, and anything else in English', () => {
    expect(speechLanguage('de-CH')).toBe('de')
    expect(speechLanguage('fr')).toBe('fr')
    expect(speechLanguage('es')).toBe('en')
    expect(speechLanguage(undefined)).toBe('en')
  })

  it('says the formulas in a text and leaves the rest as it is', () => {
    expect(mathTextToSpeech('What is $\\sin\\alpha$ in a **right** triangle?', 'en')).toBe('What is sine alpha in a right triangle?')
    expect(hasFormula('costs $5 today')).toBe(false)
    expect(hasFormula('$x^2$')).toBe(true)
  })
})

function Options({ options }: { options: string[] }) {
  const [value, setValue] = useState<AnswerValue>('')
  return (
    <I18nextProvider i18n={i18n}>
      <AnswerInput challenge={{ challengeId: 'q', type: 'multiple_choice', options }} value={value} onChange={setValue} disabled={false} />
    </I18nextProvider>
  )
}

describe('names on the practice stage', () => {
  it('names the options so that 1/2 is not "1 2", nor x² x₂, in every language', async () => {
    for (const language of ['de', 'en', 'fr', 'it']) {
      await i18n.changeLanguage(language)
      render(<Options options={['$\\frac{1}{2}$', '1 2', '$x^2$', '$x_2$', '$\\sqrt{2}$']} />)
      // getByRole finds exactly one: no two options share a name.
      expect(screen.getByRole('radio', { name: texToSpeech('\\frac{1}{2}', language) })).toBeInTheDocument()
      expect(screen.getByRole('radio', { name: '1 2' })).toBeInTheDocument()
      expect(screen.getByRole('radio', { name: texToSpeech('x^2', language) })).toBeInTheDocument()
      expect(screen.getByRole('radio', { name: texToSpeech('x_2', language) })).toBeInTheDocument()
      cleanup()
    }
  })

  it('gives a question that is only a formula a heading with a name', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <h2>
          <BankText spoken>{'$x^2 = 16$'}</BankText>
        </h2>
      </I18nextProvider>,
    )
    expect(screen.getByRole('heading', { name: 'x squared equals 16' })).toBeInTheDocument()
  })

  it('keeps the words round a formula in a heading', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <h2>
          <BankText spoken>{'Solve $\\frac{x}{2} = 3$ for x.'}</BankText>
        </h2>
      </I18nextProvider>,
    )
    expect(screen.getByRole('heading', { name: 'Solve x over 2 equals 3 for x.' })).toBeInTheDocument()
  })
})

describe('names in the review queue', () => {
  it('names a question that is only a formula by the formula, said', async () => {
    const item = (challengeId: string, prompt: string) => ({
      challengeId,
      lessonId: 'l',
      subjectId: 'math',
      topicId: 't',
      prompt,
      options: ['1', '2'],
      type: 'multiple_choice',
      dueAt: '2026-11-28T09:00:00+00:00',
      lapses: 0,
      reps: 1,
    })
    vi.mocked(getDueReview).mockResolvedValue({
      items: [item('a', 'Pick one.'), item('b', '$\\sqrt{x} = 3$')],
      dueCount: 2,
      generatedAt: '2026-11-28T09:00:00+00:00',
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={client}>
          <ReviewSession />
        </QueryClientProvider>
      </I18nextProvider>,
    )
    const queue = await screen.findByRole('navigation')
    expect(within(queue).getByRole('button', { name: /square root of x equals 3/ })).toBeInTheDocument()
  })
})

// Third review (#973): the words take the place of KaTeX's own reading, so a command they do not know must not be lost.
describe('commands of the bank, and those the words do not know', () => {
  const powers = { en: ['squared', 'cubed'], de: ['Quadrat', 'hoch 3'], fr: ['au carré', 'au cube'], it: ['al quadrato', 'al cubo'] } as const
  for (const language of ['en', 'de', 'fr', 'it'] as const) {
    it(`${language}: says an integral's and a sum's limits as limits, not as powers`, () => {
      for (const tex of ['\\int_{0}^{2} 3x\\,dx', '\\int_{1}^{3}(3x-2)\\,dx', '\\sum_{i=1}^{3} i']) {
        const said = texToSpeech(tex, language)
        for (const word of powers[language]) expect(said).not.toContain(word)
        // Nor the limits as subscripts, the command's name before them.
        expect(said).not.toContain(` ${texToSpeech('x_1', language).split(' ')[1]} `)
      }
    })

    it(`${language}: says intersection and union, perpendicular and a segment in words`, () => {
      const cap = texToSpeech('A \\cap B', language)
      const cup = texToSpeech('A \\cup B', language)
      expect(cap).not.toBe(cup)
      for (const said of [cap, cup, texToSpeech('g \\perp h', language), texToSpeech('\\overline{AB}', language)]) expect(said).not.toMatch(/\b(cap|cup|perp|overline)\b/)
    })
  }

  it('says them so, in English', () => {
    expect(texToSpeech('\\int_{0}^{2} 3x^{2}\\,dx', 'en')).toBe('integral from 0 to 2 of 3 x squared d x')
    expect(texToSpeech('\\sum_{i=1}^{n} i', 'en')).toBe('sum from i equals 1 to n of i')
    expect(texToSpeech('\\lim_{x\\to 0} x', 'en')).toBe('limit as x to 0 of x')
    expect(texToSpeech('A \\cap B', 'en')).toBe('A intersection B')
    expect(texToSpeech('\\overline{AB}', 'en')).toBe('segment A B')
    expect(texToSpeech('f\\circ g', 'en')).toBe('f composed with g')
    expect(texToSpeech('E: 2x+y=3', 'en')).toBe('E, 2 x plus y equals 3')
    expect(texToSpeech('\\frac{1/2}{3}', 'en')).not.toBe(texToSpeech('\\frac{1}{2/3}', 'en'))
  })

  it('leaves a formula with a command it does not know to KaTeX, as before: never read worse than that', async () => {
    expect(unknownCommands('a \\boxtimes b')).toEqual(['boxtimes'])
    expect(speakable('Is $a \\boxtimes b$ true?', 'en')).toBeNull()
    expect(speakable('Is $a + b$ true?', 'en')).toBe('Is a plus b true?')
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <h2>
          <BankText spoken>{'Is $a \\boxtimes b$ true?'}</BankText>
        </h2>
      </I18nextProvider>,
    )
    await waitFor(() => expect(container.querySelector('.katex-mathml')).not.toBeNull())
    const mathml = container.querySelector('.katex-mathml')
    expect(mathml!.closest('[aria-hidden="true"]')).toBeNull()
    expect(container.querySelector('.sr-only')).toBeNull()
  })

  it('knows every command in the questions and options on hand (the demo lessons), in all four languages', () => {
    const unknown = new Set<string>()
    let formulas = 0
    for (const language of ['de', 'en', 'fr', 'it'] as const) {
      for (const lesson of demoLessons(language)) {
        for (const challenge of lesson.challenges ?? []) {
          for (const text of [challenge.prompt, ...(challenge.options ?? [])]) {
            for (const segment of parseSegments(String(text ?? ''))) {
              if (segment.type === 'text') continue
              formulas += 1
              for (const name of unknownCommands(segment.value) ?? ['(not readable)']) unknown.add(name)
            }
          }
        }
      }
    }
    expect(formulas).toBeGreaterThan(0)
    // Any here is read by KaTeX instead of in words: name it in the words, or accept that.
    expect([...unknown]).toEqual([])
  })
})

describe('the bank read through: what was read wrong, and what is left to KaTeX', () => {
  const en = (tex: string) => texToSpeech(tex, 'en')
  const fallsBack = (tex: string) => speakable('$' + tex + '$', 'en') === null

  it('takes a colon for a division unless it labels a line: one letter at the start, then a relation', () => {
    expect(en('2^{7}{:}2^{4}')).toBe('2 to the power of 7 divided by 2 to the power of 4')
    expect(en('n_{1}{:}n_{2} = 10{:}1')).toBe('n sub 1 divided by n sub 2 equals 10 divided by 1')
    expect(en('(12+4):4')).toBe('open bracket 12 plus 4 close bracket divided by 4')
    expect(en('x^2:x')).toBe('x squared divided by x')
    expect(en('\\left(1 - \\frac{1}{x+1}\\right) : \\left(\\frac{x}{x^{2}-1}\\right)')).toContain('close bracket divided by open bracket')
    expect(en('E: 2x+y=3')).toBe('E, 2 x plus y equals 3')
    expect(en('x:4=7')).toBe('x divided by 4 equals 7')
    expect(texToSpeech('x : 4 = 7', 'de')).toBe('x geteilt durch 4 gleich 7')
    expect(en('a:b=2:3')).toBe('a divided by b equals 2 divided by 3')
    expect(en('x : 5 > 3')).toBe('x divided by 5 is greater than 3')
    expect(en('g: y=2x+1')).toBe('g, y equals 2 x plus 1')
    // a:b=c could be either: left to KaTeX.
    expect(fallsBack('a:b=c')).toBe(true)
  })

  it('says \\Omega as ohm, unless it names a set', () => {
    expect(en('1.5\\,\\Omega')).toBe('1.5 ohms')
    expect(en('R \\text{ in } \\Omega')).toBe('R in ohm')
    expect(texToSpeech('2\\,\\Omega', 'de')).toBe('2 Ohm')
    expect(texToSpeech('\\Omega', 'fr')).toBe('ohm')
    expect(texToSpeech('\\Omega', 'it')).toBe('ohm')
    expect(en('\\Omega')).not.toBe(en('\\omega'))
    expect(fallsBack('P(\\Omega)=1')).toBe(true)
    expect(fallsBack('A \\subseteq \\Omega')).toBe(true)
  })

  it('says derivative marks in words in every language', () => {
    expect(en("f''(x)=6x")).toBe('f double prime of x equals 6 x')
    expect(texToSpeech("f''(x)", 'de')).toBe('f zwei Strich von x')
    expect(texToSpeech("f''(x)", 'fr')).toBe('f seconde de x')
    expect(texToSpeech("f''(x)", 'it')).toBe('f secondo di x')
    expect(en("f'(2)")).toBe('f prime of 2')
    expect(en('f^{\\prime}(x)')).toBe('f prime of x')
    for (const language of ['en', 'de', 'fr', 'it'] as const) expect(texToSpeech("f'''(x)", language)).not.toContain("'")
  })

  it("separates a point's two values, and keeps P(A)=1/2 a fraction", () => {
    expect(en('A(3/2)')).toBe('A open bracket 3, 2 close bracket')
    expect(en('P(4 | 3)')).toBe('P open bracket 4, 3 close bracket')
    expect(en("P'(-1 | 4)")).toBe('P prime open bracket minus 1, 4 close bracket')
    expect(en('P(A)=1/2')).toBe('P of A equals 1 over 2')
    expect(en('P(A|B)')).toBe('P open bracket A given B close bracket')
    expect(en('C(6,2)')).toBe('C open bracket 6, 2 close bracket')
  })

  it('says brackets, absolute values and the factorial, which a screen reader leaves out', () => {
    expect(en('(x+3)^{2}=49')).toBe('open bracket x plus 3 close bracket squared equals 49')
    expect(en('|-7|')).toBe('absolute value of minus 7 end absolute value')
    expect(en('6!/(6 - 2)!')).toBe('6 factorial over open bracket 6 minus 2 close bracket factorial')
    expect(texToSpeech('6!', 'de')).toBe('6 Fakultät')
    expect(en('\\log_{2}8')).toBe('log base 2 of 8')
    expect(texToSpeech('\\log_{2}8', 'de')).toBe('Logarithmus zur Basis 2 von 8')
  })

  it('leaves to KaTeX what it would have to guess', () => {
    expect(fallsBack('\\overline{A}')).toBe(true)
    expect(fallsBack('\\overline{ABC}')).toBe(true)
    expect(fallsBack('\\overline{AB}')).toBe(false)
    expect(fallsBack('\\{1,2\\}')).toBe(true)
    expect(fallsBack('x\\in\\{-1, 2\\}')).toBe(true)
    expect(fallsBack('\\left[x^3\\right]_0^2')).toBe(true)
    expect(fallsBack('A_{\\perp}')).toBe(true)
    expect(fallsBack('{}^{238}_{92}U')).toBe(true)
    // A bare comma between digits outside brackets: a decimal comma or a list?
    expect(fallsBack('3,5')).toBe(true)
    expect(fallsBack('3{,}5')).toBe(false)
    expect(fallsBack('|a|+|b')).toBe(true)
  })
})
