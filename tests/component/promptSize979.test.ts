/**
 * #979: a question's size on the stage is judged by what is seen of it, with
 * a size between short and long. Counted on the source, LaTeX and all, the
 * same question was 32 px in German and English and 17 px in French and
 * Italian at 375 px.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { demoLessons } from '@/dev/demo/data/chapter'
import { MEDIUM_PROMPT, promptSize, SHORT_PROMPT, visibleLength, type PromptSize } from '@/features/chapter/promptSize'

const STEP: Record<PromptSize, number> = { short: 0, medium: 1, long: 2 }

describe('what is seen of a question', () => {
  it('counts a formula as drawn, not as written', () => {
    // √3 over 2: the root sign is drawn too (#979 second review).
    expect(visibleLength('$\\frac{\\sqrt{3}}{2}$')).toBe(3)
    expect(visibleLength('What is $\\sin\\alpha$?')).toBe('What is sinα?'.length)
    expect(visibleLength('$x^{2} + 1 = 5$')).toBe('x2+1=5'.length)
  })

  it('does not count emphasis marks, and a line break is one gap', () => {
    expect(visibleLength('**Solve**\nfor x.')).toBe('Solve for x.'.length)
  })

  it('keeps a long formula written in TeX large, where its source would have made it small', () => {
    const prompt = 'Simplify $\\frac{\\sqrt{3}}{2} \\cdot \\frac{2}{\\sqrt{3}} + \\left(\\frac{1}{2}\\right)^{2}$.'
    expect(prompt.length).toBeGreaterThan(SHORT_PROMPT)
    expect(promptSize(prompt)).toBe('short')
  })
})

describe('three sizes', () => {
  it('sets short questions large, those a little longer between, long ones at reading size', () => {
    expect(promptSize('x'.repeat(SHORT_PROMPT))).toBe('short')
    expect(promptSize('x'.repeat(SHORT_PROMPT + 1))).toBe('medium')
    expect(promptSize('x'.repeat(MEDIUM_PROMPT))).toBe('medium')
    expect(promptSize('x'.repeat(MEDIUM_PROMPT + 1))).toBe('long')
  })

  it('moves one step at most for a translation a little longer (the case in the ticket)', () => {
    const question = {
      de: 'Ein Zug fährt 120 km in 1,5 h. Wie schnell ist er?',
      en: 'A train covers 120 km in 1.5 h. How fast is it?',
      fr: 'Un train parcourt 120 km en 1,5 h. Quelle est sa vitesse ?',
      it: 'Un treno percorre 120 km in 1,5 h. Qual è la sua velocità?',
    }
    const steps = Object.values(question).map((prompt) => STEP[promptSize(prompt)])
    expect(Math.max(...steps) - Math.min(...steps)).toBeLessThanOrEqual(1)
    // Past the short size in French and Italian, as in the ticket: between, not at reading size.
    expect(promptSize(question.fr)).toBe('medium')
    expect(promptSize(question.it)).toBe('medium')
  })

  it('sets each demo question at most one step apart across the four languages', () => {
    const byLanguage = (['de', 'en', 'fr', 'it'] as const).map((language) =>
      demoLessons(language).flatMap((lesson) => lesson.challenges.map((challenge) => promptSize(challenge.prompt))),
    )
    expect(byLanguage[0].length).toBeGreaterThan(0)
    byLanguage[0].forEach((_, index) => {
      const steps = byLanguage.map((sizes) => STEP[sizes[index]])
      expect(Math.max(...steps) - Math.min(...steps)).toBeLessThanOrEqual(1)
    })
  })

  // #979 review: a formula in a question never breaks (`BankText`, #732), so the whole of it must fit the
  // column. On the question page at 320 px (288 px of column): this one is 569 px large, about 283 at
  // reading size; the browser test `tests/e2e-dist/promptSize979.spec.ts` checks the sizes chosen.
  it('sets a question no larger than its widest formula fits on a narrow phone, a formula being one line', () => {
    expect(promptSize('Solve $3 \\cdot (2x - 5) + 4 \\cdot (x + 1) = 7 \\cdot x - 2$.')).toBe('long')
    expect(promptSize('Berechne $(2x - 3)^2 - (x + 1)(x - 1)$.')).toBe('long')
    expect(promptSize('Vereinfache $\\sqrt{x^2 + 2xy + y^2 + 4x + 4y + 4}$.')).toBe('long')
    expect(promptSize('Berechne $\\sqrt{a^2 + b^2 + c^2 + d^2}$.')).toBe('medium')
    // An inline fraction is set small: about half its wider line.
    expect(promptSize('Löse $\\frac{x^2 - 9}{x + 3} = 2x$.')).toBe('short')
    expect(promptSize('Was ist $\\sqrt{49}$?')).toBe('short')
  })

  // Second review, measured on the question page: 336 px between at 360 px (328 of column); 365 px large;
  // 327 px large in a 288 px column.
  it('counts root signs, the room round each small fraction, and fractions in a display formula at full size', () => {
    expect(promptSize('Calculate $\\sqrt{48} \\div \\sqrt{3} - \\sqrt{\\frac{1}{2}} \\times \\sqrt{8} + (-3)^{0}$.')).toBe('long')
    expect(promptSize('Berechne $\\frac{1}{2} + \\frac{1}{3} + \\frac{1}{4} + \\frac{1}{5} + \\frac{1}{6} + \\frac{1}{7}$.')).not.toBe('short')
    expect(promptSize('Berechne:\n$$\\frac{3}{4} + \\frac{5}{6} - \\frac{7}{12} + \\frac{1}{3} = ?$$')).not.toBe('short')
    expect(promptSize('Was ist $\\frac{1}{2} + \\frac{1}{4}$?')).toBe('short')
  })

  it('has a size between in the stylesheet, about 24 px on a phone', () => {
    const css = fs.readFileSync(path.resolve('src/features/chapter/chapter.css'), 'utf8')
    const rule = css.match(/\[data-stage-prompt='medium'\]\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(rule).toContain('font-size: clamp(24px, calc(8px + 4.6cqi), 32px)')
  })
})
