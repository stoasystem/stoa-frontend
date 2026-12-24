/**
 * 卡 137 文字层级：名字、说明、数字三种字各管一件事，只在天空里生效。
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { Fraction, Numerals } from '@/components/common/Numerals'
import { ConstellationPath } from '@/features/chapter/ConstellationPath'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'de', language: 'de' } }),
}))

const tokens = readFileSync(path.resolve(__dirname, '../../src/styles/brand-tokens.css'), 'utf8')
const indexCss = readFileSync(path.resolve(__dirname, '../../src/index.css'), 'utf8')

/** 一个选择器第一次出现的块体。 */
function block(css: string, selector: string): string {
  const at = css.indexOf(`${selector} {`)
  expect(at, `no block for ${selector}`).toBeGreaterThan(-1)
  return css.slice(at, css.indexOf('\n}', at))
}

describe('the type tokens stay on the sky', () => {
  it('defines no type token, heading face or number face in :root', () => {
    const root = block(tokens, ':root')
    expect(root).not.toMatch(/--type-/)
    expect(root).not.toMatch(/--font-(heading|body|number):/)
  })

  it('defines the three faces and the three text tiers inside the sky', () => {
    const sky = block(tokens, '[data-surface="sky"]')
    expect(sky).toMatch(/--font-heading:\s*'Fraunces'/)
    expect(sky).toMatch(/--font-number:\s*'DM Mono'/)
    for (const tier of ['primary', 'secondary', 'dim']) expect(sky).toContain(`--type-text-${tier}:`)
  })

  it('keeps the heading tags on the system face, so a sky heading changes only through a t-* class', () => {
    expect(block(indexCss, ':where(h1, h2, h3, h4, h5, h6)')).toContain('font-family: var(--font-system)')
    expect(block(indexCss, '.stoa-type-heading')).toContain('font-family: var(--font-system)')
  })

  it('self-hosts the faces with swap', () => {
    for (const file of ['fraunces-latin-600.woff2', 'dm-mono-latin-500.woff2']) {
      const at = tokens.indexOf(`/fonts/${file}`)
      expect(at, file).toBeGreaterThan(-1)
      expect(tokens.slice(tokens.lastIndexOf('@font-face', at), at)).toContain('font-display: swap')
    }
  })
})

describe('numbers in their own face', () => {
  it('keeps the sentence whole for a screen reader and sets each number apart for the eye', () => {
    const { container } = render(<p>{<Numerals>{'Lektion 2 von 14 · Aufgabe 3 von 7'}</Numerals>}</p>)
    expect(screen.getByText('Lektion 2 von 14 · Aufgabe 3 von 7')).toHaveClass('sr-only')
    const numbers = [...container.querySelectorAll('[data-numeral]')]
    expect(numbers.map((node) => node.textContent)).toEqual(['2', '14', '3', '7'])
    expect(numbers.every((node) => node.classList.contains('t-number'))).toBe(true)
    expect(numbers[0].closest('[aria-hidden="true"]')).not.toBeNull()
  })

  it('writes a count as done in gold over a dim denominator', () => {
    const { container, rerender } = render(<Fraction done={3} total={9} unit="Lektionen" />)
    const fraction = container.querySelector('[data-fraction]')!
    expect(fraction).toHaveClass('t-number')
    expect(fraction.firstElementChild).toHaveClass('t-num-done')
    expect(fraction.lastElementChild).toHaveClass('t-num-of')
    expect(fraction.lastElementChild!.textContent).toBe(' / 9 Lektionen')
    rerender(<Fraction done={0} total={9} />)
    expect(container.querySelector('[data-fraction]')!.firstElementChild).not.toHaveClass('t-num-done')
  })
})

describe('a long lesson title', () => {
  it('is set as a name, at most two lines, with the whole name on hover', () => {
    const title = 'Obligation, permission and deduction with modal verbs'
    render(
      <MemoryRouter>
        <ConstellationPath
          unitId="u-1"
          lessons={[{ id: 'l1', title, order: 1, status: 'available', estimatedMinutes: 10, exerciseCount: 3 }]}
          nextLessonId="l1"
        />
      </MemoryRouter>,
    )
    const name = screen.getByTitle(title)
    expect(name).toHaveClass('t-title-3', 't-name', 't-clamp-2')
  })
})
