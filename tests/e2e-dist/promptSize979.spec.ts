import { expect, test } from './support/fixtures'
import { installFlow, openFlow } from './support/lessonFlow'

/**
 * #979: a question's size is chosen by what is seen, and a formula in it never
 * breaks (`BankText` keeps each one on a line, #732): the size chosen must let
 * the widest formula stand in the column on the narrowest phones, or the
 * question scrolls sideways. Each of these fits as main set it, or did not and
 * now does (the root, set large on main).
 */
const PROMPTS = [
  'Solve $3 \\cdot (2x - 5) + 4 \\cdot (x + 1) = 7 \\cdot x - 2$.',
  'Berechne $(2x - 3)^2 - (x + 1)(x - 1)$.',
  'Löse $2x^2 - 7x + 3 = 0$ mit der Lösungsformel.',
  '$\\sin^2\\alpha + \\cos^2\\alpha = ?$',
  'Bestimme $f^\\prime(x)$ für $f(x) = 3x^4 - 2x^3 + 5x^2 - 7x + 1$.',
  'Kürze $\\frac{6x^3 + 9x^2 - 15x}{3x^2 - 3x}$.',
  'Löse $\\frac{2x+1}{x-2} = \\frac{x+4}{x+1}$.',
  'Vereinfache $\\sqrt{x^2 + 2xy + y^2 + 4x + 4y + 4}$.',
  'Which fraction equals $\\frac{2}{4}$ in lowest terms?',
  'What is $\\sin\\alpha$ in a right triangle?',
  // Second review: root signs, a run of small fractions, fractions in a display formula.
  'Calculate $\\sqrt{48} \\div \\sqrt{3} - \\sqrt{\\frac{1}{2}} \\times \\sqrt{8} + (-3)^{0}$.',
  'Berechne $\\frac{1}{2} + \\frac{1}{3} + \\frac{1}{4} + \\frac{1}{5} + \\frac{1}{6} + \\frac{1}{7}$.',
  'Berechne:\n$$\\frac{3}{4} + \\frac{5}{6} - \\frac{7}{12} + \\frac{1}{3} = ?$$',
]

for (const width of [320, 360, 375]) {
  test(`${width} px wide: no question's formula is wider than the column at the size chosen for it`, async ({ page, backend }) => {
    test.setTimeout(120_000)
    let prompt = PROMPTS[0]
    installFlow(backend, [1], () => prompt)
    const wide: string[] = []
    await openFlow(page, { width, height: 800 }, 'reduce')
    for (const [index, next] of PROMPTS.entries()) {
      prompt = next
      if (index > 0) {
        await page.reload()
        await page.locator('[data-stage-exercise]').waitFor()
      }
      const text = page.locator('[data-stage-prompt] [data-bank-text]')
      await text.locator('.katex').first().waitFor()
      // The text's own scroll, and each formula's drawn width (a display formula is a block of its own).
      const [scroll, client, size] = await text.evaluate((element) => [
        Math.max(element.scrollWidth, ...Array.from(element.querySelectorAll('.katex-html'), (html) => html.scrollWidth)),
        element.clientWidth,
        element.closest('[data-stage-prompt]')!.getAttribute('data-stage-prompt'),
      ])
      if (Number(scroll) > Number(client) + 1) wide.push(`${next} (${size}: ${scroll} of ${client} px)`)
    }
    expect(wide).toEqual([])
  })
}
