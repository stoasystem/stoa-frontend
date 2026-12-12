/**
 * Card 136, the star map's shell: the trail back to the galaxy, the subjects
 * as planets, one status strip, and a star card with one gold button.
 */
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PHONE_TOP_BAND, StarMapView, TOP_LINE_LAYER, controlBands, type StarMapViewProps } from '@/features/starmap/components/StarMapView'
import { subjectPlanet } from '@/features/starmap/components/PlanetSwitcher'
import type { StarMap } from '@/features/starmap/model/starMap'
import { ReviewReminderCorner } from '@/features/starmap/reviewReminder/ReviewReminderMurmi'
import { STATE_GLYPH } from '@/features/starmap/render/glyph'
import { StarGlyph } from '@/features/starmap/components/StarGlyph'
import { ClusterHintBubble } from '@/features/starmap/onboarding/ClusterHint'
import { onceKey, shownBefore } from '@/features/starmap/onboarding/shownOnce'
import type { LayerTarget } from '@/features/starmap/view/layers'
import i18n from '@/i18n'
import en from '@/i18n/locales/en/starmap.json'
import { fakeClock, recordingRenderer, skyMap } from './starmapHarness'

function showAt(width: number, height: number, target: LayerTarget, map: StarMap = skyMap(10, 'math', { relations: true }), extra: Partial<StarMapViewProps> = {}) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height, toJSON: () => ({}),
  } as DOMRect)
  const clock = fakeClock()
  const view = render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <div data-surface="sky" className="flex">
          <StarMapView map={map} target={target} onNavigate={vi.fn()} scheduler={clock} createRendererFor={() => recordingRenderer()} {...extra} />
        </div>
      </MemoryRouter>
    </I18nextProvider>,
  )
  act(() => clock.advance(20))
  return view
}

afterEach(async () => {
  vi.restoreAllMocks()
  await i18n.changeLanguage('en')
})

describe('the trail back (card 136)', () => {
  it('starts at the galaxy home on every layer, then the subject, then the nebula', () => {
    const map = skyMap(10, 'math', { relations: true })
    const star = map.stars.find((s) => s.unitId === 'demo-sine-cosine')!
    for (const target of [{ layer: 'map' }, { layer: 'nebula', nebulaId: star.nebulaId }, { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }] as LayerTarget[]) {
      const view = showAt(1280, 800, target, map)
      expect(screen.getByRole('link', { name: en.shell136.backToGalaxy }), target.layer).toHaveAttribute('href', '/')
      const back = view.container.querySelector('[data-starmap-map-link]')
      expect(Boolean(back), target.layer).toBe(target.layer !== 'map')
      view.unmount()
      vi.restoreAllMocks()
    }
  })
})

describe('the subjects as planets (card 136)', () => {
  it('draws each subject as its planet; wide, where you are at the top right is the switch (card 136 follow-up)', () => {
    const view = showAt(1280, 800, { layer: 'map' })
    const toggle = screen.getByRole('button', { name: i18n.t('starmap:subjects.change', { name: 'Mathematics' }) })
    expect(toggle).toHaveAttribute('title', 'Mathematics – change subject')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    // Laid over the block: the planet, the heading and the count; the heading stays a heading, not inside the button.
    const fold = toggle.closest<HTMLElement>('[data-subject-fold]')!
    expect(toggle.className).toContain('absolute')
    expect(fold.querySelector('[data-subject-heading] svg[data-planet]')).toHaveAttribute('data-planet', 'saturn')
    const heading = screen.getByRole('heading', { level: 1, name: 'Mathematics' })
    expect(fold.contains(heading)).toBe(true)
    expect(toggle.contains(heading)).toBe(false)
    expect(fold.textContent).toMatch(/lit/)
    // Folded, the other subjects are not offered; no separate row of planets on wide.
    expect(screen.queryByRole('navigation', { name: en.subjects.label })).toBeNull()
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toHaveAttribute('hidden')
    expect(view.container.querySelectorAll('[data-planet-switcher]')).toHaveLength(1)
    // At the top right, over the tools row; the way back alone on the left.
    const tools = toggle.closest<HTMLElement>('[data-starmap-top-tools]')!
    expect(tools.firstElementChild).toBe(fold)
    expect(tools.querySelector('[data-starmap-tools-row]')!.contains(toggle)).toBe(false)
    const left = view.container.querySelector<HTMLElement>('[data-starmap-top-where]')!
    expect(left.querySelector('[data-starmap-galaxy-link]')).not.toBeNull()
    expect(left.querySelector('h1')).toBeNull()
  })

  it('opens the other subjects to its left, each a link; Escape folds it and gives the focus back', async () => {
    showAt(1280, 800, { layer: 'map' })
    const user = userEvent.setup()
    const toggle = screen.getByRole('button', { name: i18n.t('starmap:subjects.change', { name: 'Mathematics' }) })
    toggle.focus()
    await user.keyboard('{Enter}')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const switcher = screen.getByRole('navigation', { name: en.subjects.label })
    expect(switcher.id).toBe(toggle.getAttribute('aria-controls'))
    const physics = within(switcher).getByRole('link', { name: 'Physics' })
    expect(physics.querySelector('svg[data-planet]')).toHaveAttribute('data-planet', 'jupiter')
    expect(within(switcher).queryByRole('link', { name: 'Mathematics' })).toBeNull()
    // To the left, over the line (it moves nothing), as wide as its row: room enough here, one row.
    expect(switcher.className).toEqual(expect.stringContaining('absolute'))
    expect(switcher.className).toContain('right-full')
    expect(switcher.className).toContain('w-max')
    expect(switcher).not.toHaveAttribute('data-planet-stacked')
    // Animated, and not under reduced motion.
    expect(switcher.className).toContain('starting:opacity-0')
    expect(switcher.className).toContain('motion-reduce:transition-none')

    await user.keyboard('{Escape}')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveFocus()

    // Space opens it too; a press outside folds it.
    await user.keyboard(' ')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await user.click(document.body)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    // Tabbing out of it folds it.
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const links = within(screen.getByRole('navigation', { name: en.subjects.label })).getAllByRole('link')
    links[links.length - 1].focus()
    await user.tab()
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    // Choosing a subject folds it.
    await user.click(toggle)
    await user.click(within(screen.getByRole('navigation', { name: en.subjects.label })).getByRole('link', { name: 'Physics' }))
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })

  it('short of room before the way back, stacks the subjects in a panel as wide as the widest name (card 139 follow-up)', async () => {
    // The way back ends at 700, the fold starts at 900: 168 px of room, less than three tabs of 100 in a row.
    const box = (left: number, right: number) => ({ x: left, y: 0, left, top: 0, width: right - left, height: 40, right, bottom: 40, toJSON: () => ({}) }) as DOMRect
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.hasAttribute('data-starmap-where')) return box(0, 700)
      if (this.hasAttribute('data-subject-fold')) return box(900, 1256)
      if (this.hasAttribute('data-planet-tab')) return box(0, 100)
      if (this.parentElement?.hasAttribute('data-planet-tab')) return box(0, 88)
      return box(0, 1280)
    })
    const clock = fakeClock()
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <div data-surface="sky" className="flex">
            <StarMapView map={skyMap(10, 'math', { relations: true })} target={{ layer: 'map' }} onNavigate={vi.fn()} scheduler={clock} createRendererFor={() => recordingRenderer()} />
          </div>
        </MemoryRouter>
      </I18nextProvider>,
    )
    act(() => clock.advance(20))
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: i18n.t('starmap:subjects.change', { name: 'Mathematics' }) }))
    const switcher = screen.getByRole('navigation', { name: en.subjects.label })
    expect(switcher).toHaveAttribute('data-planet-stacked')
    expect(switcher.style.maxWidth).toBe('168px')
    // One under another, each tab the panel's width with its planet and name at the left; the panel hugs them (w-max).
    expect(switcher.className).toContain('flex-col')
    expect(switcher.className).toContain('w-max')
    expect(switcher.className).not.toContain('flex-wrap')
    for (const tab of within(switcher).getAllByRole('link')) expect(tab.className).toContain('justify-start')
    // An M3 menu: 8 over and under the list, rows 48 high with 12 each side, no gaps between them.
    expect(switcher.className).toContain('py-[var(--space-8)]')
    expect(switcher.className).not.toContain('gap-0.5')
    for (const tab of within(switcher).getAllByRole('link')) {
      expect(tab.className).toContain('min-h-12')
      expect(tab.className).toContain('px-[var(--space-12)]')
    }
  })

  it('lays the open subject menu over every overlay on the map: the top line is a layer above them (card 139 follow-up)', async () => {
    const { container } = showAt(1280, 800, { layer: 'map' })
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: i18n.t('starmap:subjects.change', { name: 'Mathematics' }) }))
    const menu = screen.getByRole('navigation', { name: en.subjects.label })
    const z = (element: Element) => Number(/(?:^|\s)z-(\d+)(?:\s|$)/.exec(element.className)?.[1] ?? 0)
    const overlays = [...container.querySelectorAll('[data-starmap-overlay]')]
    const top = overlays.find((element) => element.contains(menu))!
    expect(top.className).toContain(TOP_LINE_LAYER)
    // Every other overlay on the stage (the constellation's title and count, the carousel, the corner controls) lies under it.
    const others = overlays.filter((element) => !element.contains(menu) && !top.contains(element))
    expect(others.length).toBeGreaterThan(0)
    for (const other of others) expect(z(other), other.outerHTML.slice(0, 80)).toBeLessThan(z(top))
    // The menu's surface is the panels' own, opaque.
    expect(menu.className).toContain('starmap-flat')
  })

  it('in a nebula, wide, the count beside its bar is a bare fraction; the words are for a screen reader (card 139 follow-up)', () => {
    const map = skyMap(10, 'math', { relations: true })
    const star = map.stars.find((s) => s.unitId === 'demo-sine-cosine')!
    const view = showAt(1280, 800, { layer: 'nebula', nebulaId: star.nebulaId }, map)
    const count = view.container.querySelector<HTMLElement>(`[data-region-heading="${star.nebulaId}"] [data-starmap-lit]`)!
    const shown = count.querySelector<HTMLElement>('[aria-hidden="true"]')!
    expect(shown.textContent).toMatch(/^\d+ \/ \d+$/)
    expect(count.querySelector('.sr-only')?.textContent).toMatch(/lit/)
  })

  it('in a nebula the block is the nebula\'s; the subject\'s planet before it is the switch', () => {
    const map = skyMap(10, 'math', { relations: true })
    const star = map.stars.find((s) => s.unitId === 'demo-sine-cosine')!
    showAt(1280, 800, { layer: 'nebula', nebulaId: star.nebulaId }, map)
    const toggle = screen.getByRole('button', { name: i18n.t('starmap:subjects.change', { name: 'Mathematics' }) })
    expect(toggle.className).not.toContain('absolute')
    expect(toggle.querySelector('svg[data-planet]')).toHaveAttribute('data-planet', 'saturn')
    const fold = toggle.closest<HTMLElement>('[data-subject-fold]')!
    expect(fold.querySelector('[data-region-heading]')).not.toBeNull()
    expect(toggle.contains(fold.querySelector('[data-region-heading]'))).toBe(false)
  })

  it('with one subject: the planet alone, nothing to open', () => {
    const one = skyMap(10, 'math', { relations: true })
    const map = { ...one, subjects: one.subjects.slice(0, 1) }
    showAt(1280, 800, { layer: 'map' }, map)
    expect(screen.queryByRole('button', { name: i18n.t('starmap:subjects.change', { name: 'Mathematics' }) })).toBeNull()
  })

  it('maps the four subjects to their planets, by id or by name, and draws any other as the moon', () => {
    expect(subjectPlanet('math', '')).toBe('saturn')
    expect(subjectPlanet('subj-english', '')).toBe('earth')
    expect(subjectPlanet('x1', 'Physik')).toBe('jupiter')
    expect(subjectPlanet('deutsch', '')).toBe('mars')
    expect(subjectPlanet('astronomy', 'Astronomy')).toBe('moon')
  })

  it('on a phone folds the subjects like on wide: a 44 px pill (planet, name, ▾); pressed, the others drop down under it, each a 48 px menu row; Escape folds it and gives the focus back', async () => {
    showAt(390, 844, { layer: 'map' })
    const user = userEvent.setup()
    // Folded: no list of subjects offered, only the switch.
    expect(screen.queryByRole('navigation', { name: en.subjects.label })).toBeNull()
    const toggle = screen.getByRole('button', { name: i18n.t('starmap:subjects.change', { name: 'Mathematics' }) })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle.textContent).toBe('Mathematics')
    expect(toggle.querySelector('svg[data-planet]')).toHaveAttribute('data-planet', 'saturn')
    expect(toggle.className).toContain('min-h-11')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const list = screen.getByRole('navigation', { name: en.subjects.label })
    expect(list.id).toBe(toggle.getAttribute('aria-controls'))
    expect(list).toHaveAttribute('data-planet-drop')
    // Under the trigger, one per line, within the screen's margins; over the map, so nothing moves.
    expect(list.className).toContain('top-full')
    expect(list.className).toContain('flex-col')
    expect(list.className).toContain('max-w-[calc(100vw-2rem)]')
    const physics = within(list).getByRole('link', { name: 'Physics' })
    expect(physics.textContent).toBe('Physics')
    expect(physics.className).toContain('min-h-12')
    expect(within(list).queryByRole('link', { name: 'Mathematics' })).toBeNull()
    await user.keyboard('{Escape}')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveFocus()
    // A press again, or outside, folds it; choosing one folds it.
    await user.click(toggle)
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    await user.click(document.body)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    await user.click(within(screen.getByRole('navigation', { name: en.subjects.label })).getByRole('link', { name: 'Physics' }))
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })

  it('on a phone puts the way back, the tools and the subject switch on one row, the switch on the right with the lit count under it, the heading for a screen reader (card 139)', () => {
    const view = showAt(390, 844, { layer: 'map' })
    const top = view.container.querySelector<HTMLElement>('[data-starmap-phone-top]')!
    const first = top.children[0] as HTMLElement
    expect(first.querySelector('[data-starmap-galaxy-link]')).not.toBeNull()
    expect(first.querySelector('[data-starmap-search-button]')).not.toBeNull()
    // No streak, score or review on a phone here: no empty status pill either (the help star is bottom left).
    expect(first.querySelector('[data-starmap-status]')).toBeNull()
    expect(first.querySelector('[data-starmap-help-button]')).toBeNull()
    // The row wraps where the switch does not fit beside the way back; it stays on the right either way.
    expect(first.className).toContain('flex-wrap')
    const subject = first.querySelector<HTMLElement>('[data-phone-subject]')!
    expect(subject.className).toContain('ml-auto')
    expect(subject.className).toContain('items-end')
    expect(subject.children[0]).toHaveAttribute('data-planet-switcher-frame')
    expect(subject.querySelector('[data-phone-tally]')).not.toBeNull()
    expect(subject.lastElementChild!.contains(subject.querySelector('[data-phone-tally]'))).toBe(true)
    // Its panel drops down from its right edge.
    expect(subject.querySelector('[data-planet-drop]')!.className).toContain('right-0')
    expect(screen.getByRole('heading', { level: 1, name: 'Mathematics' }).className).toContain('sr-only')
    expect(controlBands(false).top).toBe(PHONE_TOP_BAND)
  })

  it('on a phone inside a nebula leaves the planets out: the trail names the subject', () => {
    const map = skyMap(10, 'math', { relations: true })
    const star = map.stars.find((s) => s.unitId === 'demo-sine-cosine')!
    const view = showAt(390, 844, { layer: 'nebula', nebulaId: star.nebulaId }, map)
    expect(view.container.querySelector('[data-starmap-phone-top] [data-planet-switcher]')).toBeNull()
    expect(view.container.querySelector('[data-starmap-phone-top] [data-starmap-map-link]')).not.toBeNull()
  })
})

describe('no key to the stars on the map (card 136 follow-up)', () => {
  it('leaves the glyphs to the help dialog, wide and on a phone; the help star stands bottom left in its place', () => {
    for (const [width, height] of [[1280, 800], [390, 844]] as const) {
      const view = showAt(width, height, { layer: 'map' })
      expect(view.container.querySelector('[data-starmap-key]'), `${width}`).toBeNull()
      const corner = view.container.querySelector<HTMLElement>('[data-starmap-help-corner]')!
      expect(corner.className, `${width}`).toMatch(width > 700 ? /(^|\s)left-6(\s|$)/ : /(^|\s)left-4(\s|$)/)
      expect(corner.className, `${width}`).toContain('var(--page-bottom-inset,0px)')
      view.unmount()
      vi.restoreAllMocks()
    }
  })
})

describe('one status strip (card 136)', () => {
  const reminder = (wide: boolean) => (
    <ReviewReminderCorner mood="calling" summary={{ dueCount: 7, nextDueAt: new Date().toISOString() }} ownerId="shell136" onOpen={() => {}} compact={!wide} />
  )

  it('holds the streak and what is due on a wide stage; the help is bottom left and the zoom bottom right', () => {
    const view = showAt(1280, 800, { layer: 'map' }, undefined, { status: reminder })
    const strip = view.container.querySelector<HTMLElement>('[data-starmap-status]')!
    expect(strip.querySelector('[data-starmap-tally]')).not.toBeNull()
    const due = within(strip).getByRole('button', { name: i18n.t('starmap:marker.reviewDue', { count: 7 }) })
    expect(due).toHaveAttribute('data-review-reminder-open')
    expect(strip.querySelector('[data-starmap-help-button]')).toBeNull()
    expect(view.container.querySelector('[data-starmap-help-corner] [data-starmap-help-button]')).not.toBeNull()
    expect(strip.querySelector('[data-starmap-zoom], [data-starmap-zoom-toggle]')).toBeNull()
    expect(view.container.querySelector('[data-starmap-zoom]')).not.toBeNull()
  })

  it('on a phone shows Murmi and the count, the words for a screen reader', () => {
    const view = showAt(390, 844, { layer: 'map' }, undefined, { status: reminder })
    const strip = view.container.querySelector<HTMLElement>('[data-starmap-status]')!
    const words = i18n.t('starmap:marker.reviewDue', { count: 7 })
    const due = within(strip).getByRole('button', { name: words })
    expect(due.querySelector('.sr-only')).toHaveTextContent(words)
    expect(due.querySelector('[aria-hidden="true"]:not(svg)')).toHaveTextContent('7')
  })
})

describe('the star card: one gold button (card 136)', () => {
  function cardFor(width: number, height: number) {
    const base = skyMap(10, 'math', { relations: true })
    // A star being learned, with cards due: the gold button, the review row and the quiz row all show.
    const map: StarMap = { ...base, stars: base.stars.map((s) => (s.unitId === 'demo-sine-cosine' ? { ...s, reviewDue: 3 } : s)) }
    const star = map.stars.find((s) => s.unitId === 'demo-sine-cosine')!
    const view = showAt(width, height, { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }, map)
    return view.container.querySelector<HTMLElement>('article[aria-labelledby="starmap-star-title"]')!
  }

  it('on a wide card: gold only on the way into the chapter; the review and the quiz are quieter rows', () => {
    const card = cardFor(1280, 800)
    const gold = card.querySelectorAll<HTMLElement>('.starmap-gold')
    expect(gold).toHaveLength(1)
    expect(gold[0]).toHaveAttribute('href', '/chapter/demo-sine-cosine')
    expect(gold[0]).toHaveAccessibleName(en.star.continue)
    const review = within(card).getByRole('link', { name: i18n.t('starmap:star.review', { count: 3 }) })
    const quiz = within(card).getByRole('link', { name: en.star.quiz.take })
    for (const row of [review, quiz]) {
      expect(row.hasAttribute('data-variant'), 'not a Button').toBe(false)
      expect(row.closest('[data-star-moves]')).not.toBeNull()
    }
    expect(review).toHaveAccessibleDescription(en.shell136.reviewNote)
    expect(quiz).toHaveAccessibleDescription(en.shell136.quizNote)
    // Every solid in the card is the gold one: nothing else sits on the white edge.
    expect([...card.querySelectorAll('[data-variant="onSky"]')]).toEqual([...gold])
  })

  it('on a phone’s sheet: the same one gold button', () => {
    const card = cardFor(390, 844)
    expect(card.hasAttribute('data-star-sheet')).toBe(true)
    const gold = card.querySelectorAll<HTMLElement>('.starmap-gold')
    expect(gold).toHaveLength(1)
    expect([...card.querySelectorAll('[data-variant="onSky"]')]).toEqual([...gold])
  })

  it('draws the skills as small dotted tags and the lessons as segments', () => {
    const card = cardFor(1280, 800)
    const skills = [...card.querySelectorAll<HTMLElement>('li[data-skill]')]
    expect(skills.length).toBeGreaterThan(0)
    for (const skill of skills) expect(skill.querySelector('[data-skill-dot]')).not.toBeNull()
    expect(card.querySelector('[role="progressbar"]')).toHaveAttribute('data-star-progress', 'segments')
  })
})

describe('card 136, third round', () => {
  // 卡 138 B：整圈金环改成淡金底环，课程完成的那一段画成实金弧。
  it('draws a star in progress as a faint gold track with a gold progress arc round a gold core, not as a lit star', () => {
    const started = render(<StarGlyph state="in_progress" size={28} progress={0} />).container
    const ring = started.querySelector('[data-glyph-part="ring"]')!
    expect(ring.getAttribute('stroke')).toBe('var(--line-progress)')
    expect(started.querySelector('[data-glyph-part="arc"]')).toBeNull()
    const half = render(<StarGlyph state="in_progress" size={28} progress={0.5} />).container
    expect(half.querySelector('[data-glyph-part="arc"]')!.getAttribute('stroke')).toBe('var(--lit)')
    expect(started.querySelector('[data-glyph-part="core"]')!.getAttribute('fill')).toBe('var(--lit)')
    expect(started.querySelector('[data-glyph-part="sparkle"]')).toBeNull()
    const lit = render(<StarGlyph state="lit" size={28} />).container
    expect(lit.querySelector('[data-glyph-part="sparkle"]')!.getAttribute('fill')).toBe('var(--lit)')
    expect(lit.querySelector('[stroke="var(--lit)"]')).toBeNull()
  })

  it("draws each look at the canvas's sizes", () => {
    const ready = render(<StarGlyph state="ready" size={40} />).container
    const box = Number(ready.querySelector('svg')!.getAttribute('viewBox')!.split(' ')[2])
    expect(Number(ready.querySelector('circle')!.getAttribute('r')) / box).toBeCloseTo(STATE_GLYPH.ready.ring, 5)
  })

  it('remembers the new hint under a new key, so a student who waved the old one away sees it once', () => {
    expect(onceKey('clusterHint', 'u-9')).toBe('stoa.starmap.constellationHint.u-9')
    localStorage.setItem('stoa.starmap.clusterHint.u-9', '1')
    expect(shownBefore('clusterHint', 'u-9')).toBe(false)
    localStorage.clear()
  })

  it('stands the hint in one place, bottom right on a wide stage and over the composer on a phone, folded to a line there', () => {
    const view = render(
      <I18nextProvider i18n={i18n}>
        <ClusterHintBubble clusterId="algebra" changed onDismiss={vi.fn()} />
      </I18nextProvider>,
    )
    const aside = view.container.querySelector<HTMLElement>('[data-cluster-hint] aside')!
    expect(aside.className).toMatch(/(^|\s)md:right-6(\s|$)/)
    expect(aside.className).toContain('md:bottom-[calc(1.5rem+var(--page-bottom-inset,0px))]')
    expect(aside.className).toContain('bottom-[calc(0.75rem+var(--page-bottom-inset,0px))]')
    expect(aside.textContent).toContain(en.clusterGuide.hintTitleChanged)
    const body = aside.querySelector<HTMLElement>('[data-hint-body]')!
    expect(body.className).toMatch(/(^|\s)hidden(\s|$)/)
    expect(body.className).toContain('md:block')
    act(() => screen.getByRole('button', { name: en.clusterGuide.more }).click())
    expect(body.className).not.toMatch(/(^|\s)hidden(\s|$)/)
    expect(aside.hasAttribute('data-hint-open')).toBe(true)
  })

  it('shows no streak at 0 days, as the home page does', () => {
    const map = skyMap(10, 'math', { relations: true })
    const view = showAt(1280, 800, { layer: 'map' }, { ...map, summary: { ...map.summary, streakDays: 0, score: 0 } })
    expect(view.container.querySelector('[data-starmap-tally]')).toBeNull()
    expect(view.container.textContent).not.toContain(i18n.t('starmap:summary.streak', { count: 0 }))
  })
})
