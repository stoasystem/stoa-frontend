import { readFileSync } from 'node:fs'
import path from 'node:path'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { CARD_BUTTON, CARD_BUTTON_CSS, cardButtonWidth, PHI } from '@/components/base/sizes'
import { wayBackOf } from '@/features/chapter/ChapterView'
import { ConstellationPath } from '@/features/chapter/ConstellationPath'
import type { ChapterLesson } from '@/features/chapter/useChapter'

// A chapter is its lessons drawn as a constellation: the line behind the
// student is lit, the line ahead is not, and the end of the path is the
// knowledge point itself. The list it replaces was correct and read as a list
// — it never showed being partway along something.

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options && 'number' in options ? `${key}:${options.number}` : key,
    i18n: { resolvedLanguage: 'de', language: 'de' },
  }),
}))

function lesson(id: string, status: ChapterLesson['status'], order: number): ChapterLesson {
  return { id, title: `Lektion ${order}`, order, status, estimatedMinutes: 10, exerciseCount: 3 }
}

const LESSONS: ChapterLesson[] = [
  lesson('l1', 'completed', 1),
  lesson('l2', 'completed', 2),
  lesson('l3', 'available', 3),
  lesson('l4', 'available', 4),
  lesson('l5', 'review', 5),
  lesson('l6', 'available', 6),
]

function draw(lessons = LESSONS, nextLessonId: string | null = 'l3', extra: Partial<Parameters<typeof ConstellationPath>[0]> = {}) {
  return render(
    <MemoryRouter>
      <ConstellationPath unitId="u-1" lessons={lessons} nextLessonId={nextLessonId} {...extra} />
    </MemoryRouter>,
  )
}

const STAR = { title: 'Brüche', progress: 2 / 3, lit: false }
const PRIMARY = <a href="/go" data-primary>Weiter</a>

/** The declarations of one rule in the route's stylesheet. */
function rule(selector: string): string {
  const css = readFileSync(path.resolve(__dirname, '../../src/features/chapter/flightPath.css'), 'utf8')
  const at = css.indexOf(`${selector} {`)
  expect(at, `no rule for ${selector}`).toBeGreaterThan(-1)
  return css.slice(at, css.indexOf('}', at))
}

describe('the constellation a chapter is drawn as', () => {
  it('gives every lesson a node, in order', () => {
    const { container } = draw()

    const items = container.querySelectorAll('[data-constellation] > li')
    expect(items).toHaveLength(6)
    expect([...items].map((li) => li.getAttribute('data-lesson-status'))).toEqual([
      'completed',
      'completed',
      'available',
      'available',
      'review',
      'available',
    ])
  })

  it('lights the line behind the student and leaves the line ahead dark', () => {
    // The whole point of the shape. A line lit the whole way, or not at all,
    // says nothing about where the student is.
    const { container } = draw()

    const lines = [...container.querySelectorAll('[data-constellation] span[aria-hidden="true"]')]
      .filter((node) => (node as HTMLElement).style.background)
      .map((node) => (node as HTMLElement).style.background)

    expect(lines[0]).toContain('--constellation-walked')
    expect(lines[1]).toContain('--constellation-walked')
    expect(lines[2]).toContain('--constellation-ahead')
  })

  it('draws no line after the last lesson', () => {
    const { container } = draw([lesson('only', 'available', 1)], 'only')

    const lines = [...container.querySelectorAll('span[aria-hidden="true"]')].filter(
      (node) => (node as HTMLElement).style.background,
    )
    expect(lines).toHaveLength(0)
  })

  it('rings the lesson in progress, and only that one', () => {
    const { container } = draw()

    expect(container.querySelectorAll('[data-constellation-pulse]')).toHaveLength(1)
  })

  it('opens every lesson: nothing is locked (ADR 0004)', () => {
    const { container } = draw()

    const links = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    for (const id of ['l1', 'l2', 'l3', 'l4', 'l5', 'l6']) expect(links).toContain(`/chapter/u-1/${id}`)
    expect(container.querySelector('svg.lucide-lock')).toBeNull()
  })

  it('marks the lesson to go on with as the current step', () => {
    const { container } = draw()

    const current = container.querySelector('[aria-current="step"]')
    expect(current?.getAttribute('href')).toBe('/chapter/u-1/l3')
  })

  it('offers testing out of an open lesson, never of a finished one', () => {
    const { container } = draw()

    const testOuts = [...container.querySelectorAll('[data-test-out]')].map((a) => a.getAttribute('href'))
    expect(testOuts).toEqual([
      '/chapter/u-1/l3?mode=quiz',
      '/chapter/u-1/l4?mode=quiz',
      '/chapter/u-1/l5?mode=quiz',
      '/chapter/u-1/l6?mode=quiz',
    ])
  })

  it('keeps each lesson’s number available to a screen reader', () => {
    draw()

    // The card also shows it as an eyebrow, hidden from the reader so it is not read twice.
    for (const number of [1, 6]) {
      const spoken = screen
        .getAllByText(`chapter.lessonNumber:${number}`, { exact: false })
        .filter((node) => node.classList.contains('sr-only'))
      expect(spoken).toHaveLength(1)
    }
  })

  it('hangs the line on the row, so a skip link cannot break it', () => {
    // jsdom has no layout, so this holds the arrangement rather than the
    // pixels: a line measured from the node stopped short of the next star
    // whenever the lesson carried a "skip this one" link underneath.
    const { container } = draw()

    const row = container.querySelector('[data-lesson-status="available"]')!
    const thread = [...row.children].find(
      (node) => node instanceof HTMLElement && node.style.background,
    ) as HTMLElement

    expect(thread, 'the line is not a child of the row').toBeDefined()
    expect(thread.classList.contains('flight-leg')).toBe(true)
    // It has to reach the *middle* of the next disc, which is half a slot
    // below the next row's top — reaching the row boundary left a gap. The
    // geometry moved to the stylesheet (card 136): a phone runs the route
    // down, a wide screen climbs it, and inline styles cannot say both.
    const down = rule('.flight-leg')
    expect(down).toMatch(/bottom:[^;]*var\(--constellation-gap\)/)
    expect(down).toMatch(/bottom:[^;]*var\(--constellation-slot\)/)
  })

  it('draws a ring on the nodes that are not filled in', () => {
    // `border-[var(--token)]` compiles to a border colour, not a width: both
    // outlined states shipped to production with no ring, and the screenshot
    // read as a bare number floating next to the line.
    const { container } = draw()

    const width = (state: string) =>
      (container.querySelector(`[data-node-state="${state}"]`) as HTMLElement).style.borderWidth

    // The stop to go on from is gold-ringed too (card 136); only a stop done is filled.
    for (const state of ['doing', 'ready', 'review']) {
      expect(width(state), `${state} has no ring`).toBe('var(--constellation-ring)')
    }
    expect(width('done')).toBe('')
  })

  it('measures nothing itself: every size comes from a token', () => {
    const { container } = draw()

    // The buttons under a card are the shared buttons (Material 3's, sized in `sizes.ts`:
    // `WAY_TEXT`, `GOLDEN_BUTTON`), not the route's geometry.
    const inline = [...container.querySelectorAll('[style]')]
      .filter((node) => !node.closest('[data-flight-actions] > *'))
      .map((node) => node.getAttribute('style') ?? '')
    const sized = inline.filter((style) => /width|height|gap|margin/.test(style))
    expect(sized.length).toBeGreaterThan(0)
    for (const style of sized) {
      expect(style, `a measurement that is not a token: ${style}`).not.toMatch(/:\s*\d+(\.\d+)?(px|rem)/)
    }
  })
})

describe('room between the cards, and the row under one (card 136 follow-up)', () => {
  const tokens = () => readFileSync(path.resolve(__dirname, '../../src/styles/brand-tokens.css'), 'utf8')

  it('makes every card the container its buttons are measured against', () => {
    expect(rule('.flight-card')).toMatch(/container-type: inline-size/)
  })

  it('keeps 20 between the cards on a phone and 24 on a wide screen, the leg and the star taking the same gap', () => {
    expect(tokens()).toMatch(/--constellation-gap:\s*var\(--space-20\);/)
    const css = readFileSync(path.resolve(__dirname, '../../src/features/chapter/flightPath.css'), 'utf8')
    expect(css).toMatch(/@media \(min-width: 64rem\) \{\s*\.flight \{\s*--constellation-gap: var\(--space-24\);/)
    expect(rule('.flight-stops')).toMatch(/gap: var\(--constellation-gap\)/)
    // The leg reaches the next disc's middle across the gap, whatever it is.
    expect(rule('.flight-leg')).toMatch(/bottom: calc\(\(var\(--constellation-gap\) \+ var\(--constellation-slot\) \/ 2\) \* -1\)/)
    expect(rule('.flight-destination')).toMatch(/margin-top: var\(--constellation-gap\)/)
  })

  it('draws the button under a card as shares of the card, in the golden ratio', () => {
    expect(PHI).toBeCloseTo(1.618, 3)
    // 15 on the phone's 237 card: 6.33cqi, between 14 (0.875rem) and 16 (1rem).
    expect(CARD_BUTTON_CSS.label).toBe('clamp(0.875rem, 6.329cqi, 1rem)')
    // Its line label × φ, the button label × φ² (at most 44), the chevron 1.2em and 8/15em after the label.
    expect(CARD_BUTTON_CSS.lineHeight).toBe('1.618')
    expect(CARD_BUTTON_CSS.height).toBe('min(2.75rem, calc(var(--card-button-label) * 2.618))')
    expect(CARD_BUTTON_CSS.icon).toBe('1.2em')
    expect(CARD_BUTTON_CSS.gap).toBe('0.533em')
    // At the phone's 15 that is a 24.3 line on a 39.3 button: the line 1/φ of it.
    expect((15 * CARD_BUTTON.linePerLabel) / (15 * CARD_BUTTON.heightPerLabel)).toBeCloseTo(1 / PHI, 6)
    // 16 at most: 41.9, under the 44 cap.
    expect(16 * CARD_BUTTON.heightPerLabel).toBeLessThanOrEqual(CARD_BUTTON.heightMax)
    // Across: 1/φ² of the card.
    expect(CARD_BUTTON_CSS.width).toBe('38.197cqi')
    expect(CARD_BUTTON.gapAbove).toBe(8)
  })

  it('takes the card\'s share across, unless the label would not fit in it; then its content × φ, at most the row', () => {
    // A wide card (a column on a tablet): 1/φ² of it.
    expect(cardButtonWidth(551, 92)).toEqual({ by: 'card', width: 551 / PHI ** 2 })
    // The phone's card: 90.5 would not hold 88 with 12 each side.
    expect(cardButtonWidth(237, 88)).toEqual({ by: 'content', width: 88 * PHI })
    // A climb's narrow card: the content × φ is wider than the card, so the card.
    expect(cardButtonWidth(125, 81)).toEqual({ by: 'content', width: 125 })
    // Where the two meet: the share just holds the content and its 12s.
    expect(cardButtonWidth(304, 92).by).toBe('card')
    expect(cardButtonWidth(300, 92).by).toBe('content')
  })

  it('puts the way on and the skip in one wrapping row, 8 apart, the card padding ÷ φ under the words', () => {
    const { container } = draw(LESSONS, 'l3', { primary: PRIMARY })
    const row = container.querySelector<HTMLElement>('[data-flight-current] [data-flight-actions]')!
    expect([...row.children].map((child) => (child.hasAttribute('data-primary') ? 'go on' : child.hasAttribute('data-test-out') ? 'skip' : '?'))).toEqual(['go on', 'skip'])
    expect(row.className).toContain('flex-wrap')
    expect(row.className).toContain('gap-2')
    expect(row.style.marginTop).toBe('calc(8px - var(--space-4))')
    const skip = row.querySelector<HTMLElement>('[data-test-out]')!
    expect(skip).toHaveAttribute('data-variant', 'onSkyText')
    // Drawn with "Continue ›" as part of the card: the same label and height, shares of the card.
    expect(skip.style.minHeight).toBe('var(--card-button-height)')
    expect(skip.style.fontSize).toBe('var(--card-button-label)')
    expect(skip.style.getPropertyValue('--card-button-label')).toBe(CARD_BUTTON_CSS.label)
    // On a card too narrow for its words, they wrap rather than overflow.
    expect(skip.className).toContain('whitespace-normal')
    // A stop with only the skip has it in the same row, at the same place.
    const other = container.querySelector('[data-lesson-status="available"]:not([data-flight-current]) [data-flight-actions] > [data-test-out]')
    expect(other).not.toBeNull()
  })
})

describe("the chapter page's blocks a section apart (card 136 follow-up)", () => {
  const css = () => readFileSync(path.resolve(__dirname, '../../src/features/chapter/flightPath.css'), 'utf8')

  it('keeps 24 between the groups on a phone and 32 wide, tight inside a group, all from fixed tokens', () => {
    expect(rule('.chapter-page')).toMatch(/--chapter-section: var\(--space-24\)/)
    expect(rule('.chapter-page')).toMatch(/gap: var\(--chapter-section\)/)
    expect(css()).toMatch(/@media \(min-width: 64rem\) \{\s*\.chapter-page \{\s*--chapter-section: var\(--space-32\);/)
    expect(rule('.chapter-head')).toMatch(/gap: var\(--space-8\)/)
    expect(rule('.chapter-standing')).toMatch(/row-gap: var\(--chapter-section\)/)
    expect(rule('.chapter-standing')).toMatch(/column-gap: var\(--space-32\)/)
  })

  it('takes none of those gaps from the viewport or a width: no vw, vh, cqi or percentage', () => {
    for (const selector of ['.chapter-page', '.chapter-head', '.chapter-standing', '.flight-stops', '.flight-destination']) {
      expect(rule(selector), selector).not.toMatch(/gap[^;]*(vw|vh|vmin|vmax|cq[iwb]|%)/)
    }
  })
})

describe('the route ends at the star (card 136)', () => {
  it('flies the last leg on to the star, lit only once the last stop is done', () => {
    const three = [lesson('a', 'completed', 1), lesson('b', 'completed', 2), lesson('c', 'available', 3)]
    const { container } = draw(three, 'c', { destination: STAR })

    const legs = [...container.querySelectorAll('[data-flight-leg]')].map((leg) => leg.getAttribute('data-flight-leg'))
    expect(legs).toEqual(['walked', 'walked', 'ahead'])
    // The last one hangs on the last stop: the star is not a lesson.
    expect(container.querySelector('[data-constellation] > li:last-child [data-flight-leg]')).not.toBeNull()
    expect(container.querySelectorAll('[data-constellation] > li')).toHaveLength(3)

    const star = container.querySelector('[data-flight-destination]')!
    expect(star).toHaveAttribute('data-flight-destination', 'dark')
    expect(star).toHaveTextContent('Brüche')
    expect(star.querySelector('[data-flight-star-ring]')).toHaveAttribute('data-flight-star-ring', '67')
  })

  it('hands the one lit button to the stop to go on from, and nowhere else', () => {
    const { container } = draw(LESSONS, 'l3', { destination: STAR, primary: PRIMARY })

    const primaries = container.querySelectorAll('[data-primary]')
    expect(primaries).toHaveLength(1)
    expect(primaries[0].closest('li')).toHaveAttribute('data-flight-current')
    expect(primaries[0].closest('li')?.querySelector('[aria-current="step"]')).toHaveAttribute('href', '/chapter/u-1/l3')
  })

  it('gives the button to the star once no stop is left to go on from', () => {
    const done = [lesson('a', 'completed', 1), lesson('b', 'completed', 2)]
    const { container } = draw(done, null, { destination: { ...STAR, progress: 1, lit: true }, primary: PRIMARY })

    expect(container.querySelector('[data-flight-destination] [data-primary]')).not.toBeNull()
    expect(container.querySelector('[data-flight-destination]')).toHaveAttribute('data-flight-destination', 'lit')
  })

  it('climbs on a wide screen only while the stops fit, and runs down a column past that', () => {
    const climb = draw(LESSONS.slice(0, 5))
    expect(climb.container.querySelector('section')).toHaveAttribute('data-flight-layout', 'climb')
    // Each stop sits one rise lower than the next, the last one rise under the star.
    const steps = [...climb.container.querySelectorAll<HTMLElement>('[data-constellation] > li')].map((li) =>
      li.style.getPropertyValue('--flight-step'),
    )
    expect(steps).toEqual(['5', '4', '3', '2', '1'])
    climb.unmount()

    expect(draw(LESSONS).container.querySelector('section')).toHaveAttribute('data-flight-layout', 'column')
  })

  it('draws the route flat: no translucent shadow, no glow', () => {
    const source = readFileSync(path.resolve(__dirname, '../../src/features/chapter/ConstellationPath.tsx'), 'utf8')
    expect(source).not.toMatch(/rgba\(/)
    expect(source).not.toMatch(/['"`:]\s*#[0-9a-fA-F]{3,8}\b/)
    expect(source).not.toMatch(/animate-\[/)
    expect(rule('.flight-card')).toContain('box-shadow: var(--constellation-cast)')
  })
})

describe('the chapter fits a laptop screen (card 136 review)', () => {
  it('climbs less on a short screen, so the stop to go on from and the star stay in view', () => {
    const css = readFileSync(path.resolve(__dirname, '../../src/features/chapter/flightPath.css'), 'utf8')
    expect(rule('.flight')).toContain('--flight-rise: var(--constellation-rise)')
    const short = css.slice(css.indexOf('@media (max-height: 50rem)'))
    expect(short).toMatch(/--flight-rise: calc\(var\(--constellation-rise\) \* 0\.75\)/)
    expect(css).not.toMatch(/margin-top: calc\(var\(--constellation-rise\)/)
  })

  it('keeps the list heading for a screen reader only', () => {
    render(
      <MemoryRouter>
        <ConstellationPath unitId="u" lessons={LESSONS} nextLessonId="l3" destination={STAR} primary={PRIMARY} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'chapter.listLabel' })).toHaveClass('sr-only')
  })
})

describe('the way back from a chapter names the step up (card 136 review)', () => {
  const chapter = { unitId: 'u-1', subjectId: 'math', topicId: 'brueche' }
  const sky = {
    stars: [
      { unitId: 'u-1', nebulaId: 'brueche' },
      { unitId: 'u-2', nebulaId: 'trigo' },
    ],
    nebulae: [
      { topicId: 'brueche', name: 'Brüche', subjectId: 'math' },
      { topicId: 'trigo', name: 'Trigonometrie', subjectId: 'math' },
    ],
    galaxies: [{ subjectId: 'math', name: 'Mathematik' }],
  }

  it('goes to the star cluster its topic is gathered into, by the name the map shows', () => {
    // 卡 137：星团换成星座区，brueche 归「Brüche, Dezimalzahlen und Prozente」。
    expect(wayBackOf(chapter, sky, 'de')).toEqual({ to: '/map/math/math-fractions', name: 'Brüche, Dezimalzahlen und Prozente' })
    expect(wayBackOf(chapter, sky, 'fr')?.name).toBe('Fractions, décimaux et pourcentages')
  })

  it('卡 137：按知识点所在的星座区返回，不按主题的第一个区', () => {
    // 属于 zahlen 主题、落在「分数、小数与百分数」区的知识点，不回「整数、四则与逻辑」；卡 140 重排后换了一颗。
    const decimals = { unitId: 'zahlen-dezimalstellen-runden-und-ueberschlagen', subjectId: 'math', topicId: 'zahlen' }
    const zahlen = { ...sky, stars: [{ unitId: decimals.unitId, nebulaId: 'zahlen' }], nebulae: [{ topicId: 'zahlen', name: 'Zahlen', subjectId: 'math' }] }
    expect(wayBackOf(decimals, zahlen, 'de')).toEqual({ to: '/map/math/math-fractions', name: 'Brüche, Dezimalzahlen und Prozente' })
    expect(wayBackOf(decimals, undefined, 'it')?.name).toBe('Frazioni, decimali e percentuali')
    expect(wayBackOf({ ...decimals, unitId: 'zahlen-zahlenraum-bis-20' }, zahlen, 'de')?.to).toBe('/map/math/math-integers')
  })

  it('takes the topic the sky files the star under; a topic in no cluster is a region of its own', () => {
    expect(wayBackOf({ ...chapter, unitId: 'u-2' }, sky, 'de')).toEqual({ to: '/map/math/trigo', name: 'Trigonometrie' })
  })

  it('falls back to the subject, then to nothing', () => {
    const bare = { ...sky, stars: [], nebulae: [] }
    expect(wayBackOf({ ...chapter, topicId: 'elsewhere' }, bare, 'de')).toEqual({ to: '/map/math', name: 'Mathematik' })
    expect(wayBackOf({ ...chapter, topicId: 'elsewhere' }, undefined, 'de')).toBeNull()
  })
})
