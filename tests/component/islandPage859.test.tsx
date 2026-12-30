/*
 * A knowledge point from inside (stoa-frontend#859): what the page says and
 * where its links lead. Where everything stands is `islandGeometry859.test.ts`;
 * the page on what the backend says, and the lessons, `chapterStage.test.tsx`.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChapterView } from '@/features/chapter/ChapterView'
import { CHAPTER_PAGE, type Chapter, type ChapterLesson, type ChapterQuery } from '@/features/chapter/useChapter'
import { KINDS } from '@/features/starmap/planetMap/planets/kinds'
import { surfacePlanetOf } from '@/features/starmap/surface/themes'
import i18n from '@/i18n'
import { PassageHost, usePassage, type PassageScene } from '@/motion'
import { useAuthStore } from '@/store/authStore'

const state = vi.hoisted(() => ({ query: null as unknown, sky: undefined as unknown }))
vi.mock('@/layouts/AppLayout', () => ({ AppLayout: ({ children }: { children: ReactNode }) => <main>{children}</main> }))
vi.mock('@/features/ask/AskHost', () => ({ AskHost: ({ children }: { children: ReactNode }) => <div data-ask>{children}</div> }))
vi.mock('@/features/chapter/useChapter', async (original) => ({ ...(await original<object>()), useChapter: () => state.query }))
vi.mock('@/hooks/practice/useKnowledgeMapQuery', () => ({ useKnowledgeMapQuery: () => ({ data: state.sky }) }))

const UNIT = 'zahlen-zahlenraum-bis-20'

function chapter(statuses: ChapterLesson['status'][], over: Partial<Chapter> = {}): Chapter {
  const lessons = statuses.map((status, i): ChapterLesson => ({ id: `l-${i + 1}`, title: `Lesson title ${i + 1}`, order: i, status, exerciseCount: 4 }))
  const done = statuses.filter((status) => status === 'completed').length
  return {
    unitId: UNIT,
    title: 'Numbers to 20',
    subjectId: 'math',
    topicId: 'zahlen',
    lessons,
    done,
    total: lessons.length,
    nextLessonId: lessons.find((lesson) => lesson.status !== 'completed')?.id ?? null,
    star: { state: 'in_progress', unmetExercises: 0, unlitPrerequisites: [] },
    skills: [],
    practiceSets: [],
    ...over,
  }
}

function open(query: ChapterQuery, entry: string | { pathname: string; state: unknown } = `/chapter/${UNIT}`) {
  state.query = query
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[entry]}>
        <ChapterView unitId={UNIT} />
      </MemoryRouter>
    </I18nextProvider>,
  )
}
const ready = (own: Chapter): ChapterQuery => ({ status: 'ready', chapter: own })
const stops = () => within(screen.getByRole('list', { name: 'Lessons' })).getAllByRole('link')

beforeAll(async () => {
  await i18n.changeLanguage('en')
})
beforeEach(() => {
  localStorage.clear()
  state.sky = { stars: [{ unitId: UNIT, nebulaId: 'zahlen', state: 'lit' }], nebulae: [] }
  useAuthStore.setState({ user: { id: 'ada', name: 'Ada', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never, accessToken: 't', isAuthenticated: true })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('an island from inside', () => {
  it('has one link for each lesson, in order, each saying how it stands, and none locked', () => {
    open(ready(chapter(['completed', 'current', 'review', 'available'])))
    expect(stops().map((link) => link.getAttribute('href'))).toEqual([1, 2, 3, 4].map((n) => `/chapter/${UNIT}/l-${n}`))
    expect(stops().map((link) => link.textContent)).toEqual([
      'Lesson title 1, Lesson 1, Done',
      'Lesson title 2, Lesson 2, Up next',
      'Lesson title 3, Lesson 3, Review',
      'Lesson title 4, Lesson 4, Ready',
    ])
    expect(stops().map((link) => link.getAttribute('aria-current'))).toEqual([null, 'step', null, null])
    expect(document.querySelector('[data-isle-murmi]')).toHaveAttribute('data-isle-murmi', '1')
    expect(screen.queryByRole('link', { name: 'Back to the map' })).toBeNull()
  })

  it('draws the way behind as a road and the way ahead as dots', () => {
    open(ready(chapter(['completed', 'current', 'available'])))
    expect([...document.querySelectorAll('[data-isle-leg]')].map((leg) => leg.getAttribute('data-isle-leg'))).toEqual(['walked', 'ahead', 'ahead'])
  })

  it('says how far along the student is, and keeps the sentence for a screen reader until there is news', () => {
    open(ready(chapter(['completed', 'current', 'available'], { star: { state: 'in_progress', unmetExercises: 5, unlitPrerequisites: [] } })))
    const bar = screen.getByRole('progressbar', { name: 'Chapter progress' })
    expect(bar).toHaveAttribute('aria-valuenow', '33')
    expect(bar).toHaveAttribute('aria-valuetext', '1 of 3 lessons done. 5 more exercises to answer right before this star lights up.')
    expect(document.querySelector('.isle-head__standing')).toBeNull()
  })

  it('all done: Murmi is at the rocket, whose button leads back to the map', () => {
    open(ready(chapter(['completed', 'completed'], { star: { state: 'lit', unmetExercises: 0, unlitPrerequisites: [] } })))
    expect(document.querySelector('[data-isle-murmi]')).toHaveAttribute('data-isle-murmi', '2')
    expect(screen.getByText('This knowledge point is lit.')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Back to the map' })).toHaveAttribute('href', '/map/math/math-counting-to-1000')
    expect(stops()).toHaveLength(2)
  })

  it('marks an extension, does not number it, and does not wait for it', () => {
    const own = chapter(['completed', 'available'])
    own.lessons[1].extension = true
    open(ready({ ...own, total: 1 }))
    expect(stops()[1]).toHaveTextContent('Extension, Ready')
    expect(stops()[1]).not.toHaveAttribute('aria-current')
    expect(document.querySelector('[data-isle-murmi]')).toHaveAttribute('data-isle-murmi', '2')
  })

  it('goes back to the planet’s map, never to the card it may have been opened from', () => {
    const from = { chapterFrom: { star: '/map/math/trig/u-5?points=9', constellation: '/map/math/trig?points=9', lit: false } }
    open(ready(chapter(['current'])), { pathname: `/chapter/${UNIT}`, state: from })
    expect(document.querySelector('[data-chapter-back]')).toHaveAttribute('href', '/map/math/trig?points=9')
    cleanup()
    open(ready(chapter(['current'])))
    expect(document.querySelector('[data-chapter-back]')).toHaveAttribute('href', '/map/math/math-counting-to-1000')
  })

  it('says Murmi’s line on a first visit, until the first stone is pressed', async () => {
    state.sky = { stars: [{ unitId: UNIT, nebulaId: 'zahlen', state: 'ready' }], nebulae: [] }
    const own = () => ready(chapter(['available', 'available']))
    open(own())
    expect(screen.getByText('Finish these stops and the star lights up.')).toBeVisible()
    await userEvent.click(stops()[0])
    cleanup()
    open(own())
    expect(screen.queryByText('Finish these stops and the star lights up.')).toBeNull()
  })

  it('keeps the quiz to skip a lesson and what to learn first behind "More about this"', async () => {
    const before = { unitId: 'u-1', name: 'Counting', nebulaId: 'zahlen', subjectId: 'math' }
    open(ready(chapter(['completed', 'current', 'available'], { star: { state: 'in_progress', unmetExercises: 5, unlitPrerequisites: [before] } })))
    expect(document.querySelector('[data-test-out]')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'More about this' }))
    const panel = within(await screen.findByRole('dialog', { name: 'Numbers to 20' }))
    expect(panel.getByText('5 more exercises to answer right before this star lights up.')).toBeInTheDocument()
    expect(panel.getByRole('link', { name: 'Counting' })).toHaveAttribute('href', '/map/math/zahlen/u-1')
    expect(panel.getAllByRole('link', { name: /^Skip/ }).map((link) => link.getAttribute('href'))).toEqual([`/chapter/${UNIT}/l-2?mode=quiz`, `/chapter/${UNIT}/l-3?mode=quiz`])
  })

  it('says so when it is loading, cannot be read, is not there or has no lessons, always with a way back', async () => {
    const retry = vi.fn()
    open({ status: 'loading' })
    expect(screen.getByRole('status')).toHaveTextContent('Loading the chapter…')
    cleanup()
    open({ status: 'error', retry })
    expect(screen.getByRole('alert')).toHaveTextContent('The chapter could not be loaded.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledOnce()
    cleanup()
    open({ status: 'missing' })
    expect(screen.getByRole('alert')).toHaveTextContent('This chapter could not be found.')
    expect(document.querySelector('[data-chapter-back]')).toHaveAttribute('href', '/map/math/math-counting-to-1000')
    cleanup()
    open(ready(chapter([])))
    expect(screen.getByText('This chapter has no lessons yet.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Lessons' })).toBeNull()
  })

  it.each([['math', 'saturn'], ['english', 'earth'], ['german', 'mars'], ['physics', 'jupiter'], ['chemistry', 'mars']])('is on its own subject’s planet: %s on %s', (subjectId, planet) => {
    open(ready(chapter(['current'], { subjectId })))
    expect(document.querySelector('[data-land]')).toHaveAttribute('data-planet', planet)
    expect(document.querySelector('.chapter-page')).toBeNull()
  })

  it('stands on a land of its own subject’s planet, in the table of constellations or not', () => {
    for (const unitId of [UNIT, 'not-in-the-table']) {
      for (const subjectId of ['math', 'english', 'german', 'physics']) {
        open(ready(chapter(['current'], { unitId, subjectId })))
        const land = document.querySelector<HTMLElement>('[data-land]')!.dataset
        expect(land.planet).toBe(surfacePlanetOf(subjectId))
        expect([...KINDS[surfacePlanetOf(subjectId)], 'moon']).toContain(land.land)
        cleanup()
      }
    }
  })
})

describe('coming back to an island', () => {
  it('plays only the lessons done since it was last seen, and nothing the next time', async () => {
    const played: string[] = []
    const animate = vi.fn(function (this: Element, _frames: unknown, { id }: { id: string }) {
      if (id === 'islandStep') played.push(['isleStone', 'isleRoad', 'isleMurmi'].map((name) => (this as HTMLElement).dataset[name] && `${name} ${(this as HTMLElement).dataset[name]}`).filter(Boolean).join())
      return { cancel: vi.fn(), play: vi.fn(), pause: vi.fn() }
    })
    Object.assign(Element.prototype, { animate })
    const width = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1440)
    const later = () => new Promise((done) => setTimeout(done, 5))
    try {
      open(ready(chapter(['completed', 'current', 'available'])))
      await later()
      expect(played).toEqual([])
      cleanup()
      open(ready(chapter(['completed', 'completed', 'current'])))
      await later()
      expect(played).toEqual(['isleStone 1', 'isleRoad 1', 'isleRoad 1', 'isleMurmi 2'])
      cleanup()
      open(ready(chapter(['completed', 'completed', 'current'])))
      await later()
      expect(played).toHaveLength(4)
    } finally {
      width.mockRestore()
      Reflect.deleteProperty(Element.prototype, 'animate')
    }
  })
})

describe('the way in from the map', () => {
  it('hears that the island is there once it is, or the zoom stands still halfway', () => {
    const page = vi.fn()
    const nothing = () => {}
    const scene = (): PassageScene => ({ endAt: () => 1, reach: () => 0.5, there: () => true, patience: () => Infinity, frame: nothing, fade: nothing, wake: () => false, rest: nothing, aside: nothing, drop: nothing, page, leaving: nothing })
    function Start() {
      const passage = usePassage()
      return <button type="button" onClick={() => passage?.start(scene)}>Go in</button>
    }
    const tree = () => (
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[`/chapter/${UNIT}`]}>
          <PassageHost>
            <Start />
            <ChapterView unitId={UNIT} />
          </PassageHost>
        </MemoryRouter>
      </I18nextProvider>
    )
    state.query = { status: 'loading' }
    const { rerender } = render(tree())
    fireEvent.click(screen.getByRole('button', { name: 'Go in' }))
    expect(page).not.toHaveBeenCalled()
    state.query = ready(chapter(['completed', 'available']))
    rerender(tree())
    expect(page).toHaveBeenCalledWith(CHAPTER_PAGE, expect.any(HTMLElement))
  })
})
