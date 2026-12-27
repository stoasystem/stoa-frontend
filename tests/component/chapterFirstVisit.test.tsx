/*
 * A student's first chapter (2026-12, step 5 of the onboarding's main path):
 * on the island Murmi says "Finish these stops and the star lights up.", at
 * the stop to go on from, until the student clicks that stop -- then never again for this account. Not for a student with a star
 * lit already, nor on a chapter started, nor for anyone but a student.
 */
import type { ReactNode } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChapterView } from '@/features/chapter/ChapterView'
import type { Chapter, ChapterQuery } from '@/features/chapter/useChapter'
import { onceKey } from '@/features/starmap/onboarding/shownOnce'
import i18n from '@/i18n'
import { useAuthStore } from '@/store/authStore'

const OWNER = 'student-first-chapter'

const state = vi.hoisted(() => ({
  query: null as unknown,
  sky: undefined as { stars: { unitId: string; nebulaId: string; state: string }[]; nebulae: never[] } | undefined,
}))

vi.mock('@/layouts/AppLayout', () => ({ AppLayout: ({ children }: { children: ReactNode }) => <>{children}</> }))
vi.mock('@/features/ask/AskHost', () => ({ AskHost: ({ children }: { children: ReactNode }) => <>{children}</> }))
vi.mock('@/features/chapter/useChapter', async (original) => ({
  ...(await original<typeof import('@/features/chapter/useChapter')>()),
  useChapter: () => state.query,
}))
vi.mock('@/hooks/practice/useKnowledgeMapQuery', async (original) => ({
  ...(await original<typeof import('@/hooks/practice/useKnowledgeMapQuery')>()),
  useKnowledgeMapQuery: () => ({ data: state.sky }),
}))

function chapter(done = 0): Chapter {
  const lessons = [1, 2, 3].map((n) => ({
    id: `l-${n}`,
    title: `Lesson ${n}`,
    order: n,
    status: n <= done ? ('completed' as const) : ('available' as const),
    exerciseCount: 4,
  }))
  return {
    unitId: 'kp-1',
    title: 'Sine and cosine',
    subjectId: 'physics',
    topicId: 'trig',
    lessons,
    done,
    total: 3,
    nextLessonId: `l-${done + 1}`,
    star: { state: done > 0 ? 'in_progress' : 'ready', unmetExercises: 0, unlitPrerequisites: [] },
    skills: [],
    practiceSets: [],
  }
}

const sky = (lit = false) => ({
  stars: [
    { unitId: 'kp-1', nebulaId: 'trig', state: 'ready' },
    { unitId: 'kp-0', nebulaId: 'trig', state: lit ? 'lit' : 'ready' },
  ],
  nebulae: [] as never[],
})

function open({ done = 0, lit = false, role = 'student' }: { done?: number; lit?: boolean; role?: string } = {}) {
  state.query = { status: 'ready', chapter: chapter(done) } satisfies ChapterQuery
  state.sky = sky(lit)
  useAuthStore.setState({ user: { id: OWNER, name: 'Ada', email: 'ada@example.com', role, mustChangePassword: false } as never, accessToken: 't', isAuthenticated: true })
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={['/chapter/kp-1']}>
        <Routes>
          <Route path="/chapter/:unitId" element={<ChapterView unitId="kp-1" />} />
          <Route path="/chapter/:unitId/:lessonId" element={<p data-lesson-page />} />
        </Routes>
      </MemoryRouter>
    </I18nextProvider>,
  )
}

const intro = () => document.querySelector('[data-chapter-intro]')
const stops = () => within(screen.getByRole('list', { name: 'Lessons' })).getAllByRole('link')

beforeEach(async () => {
  await i18n.changeLanguage('en')
  localStorage.clear()
})

afterEach(() => {
  localStorage.clear()
  useAuthStore.setState({ user: null })
})

describe("a student's first chapter", () => {
  it('says "Finish these stops and the star lights up." on the stop to go on from, Murmi there and only there', () => {
    open()
    const line = intro()
    expect(line?.textContent).toBe('Finish these stops and the star lights up.')
    // At the current stop, not in the header.
    expect(line?.closest('li')).toContainElement(stops()[0])
    expect(stops()[0]).toHaveAttribute('aria-current', 'step')
    expect(document.querySelectorAll('[data-murmi]')).toHaveLength(1)
    // The progress stays for a screen reader.
    expect(screen.getByRole('progressbar', { name: /progress/i })).toBeTruthy()
  })

  it('is done once the current stop is clicked, and never said again for this account', () => {
    const first = open()
    fireEvent.click(stops()[0])
    expect(localStorage.getItem(onceKey('chapterIntro', OWNER))).toBe('1')
    first.unmount()
    open()
    expect(intro()).toBeNull()
    // How far along the student is, is said as ever.
    expect(screen.getByRole('progressbar', { name: /progress/i })).toHaveAttribute('aria-valuetext', '0 of 3 lessons done. 3 lessons to go.')
  })

  it('does not count a click on another stop', () => {
    open()
    fireEvent.click(stops()[1])
    expect(localStorage.getItem(onceKey('chapterIntro', OWNER))).toBeNull()
  })

  it('is not said to a student who has a star lit, on a chapter started, nor to anyone but a student', () => {
    const lit = open({ lit: true })
    expect(intro()).toBeNull()
    lit.unmount()
    const started = open({ done: 1 })
    expect(intro()).toBeNull()
    started.unmount()
    open({ role: 'teacher' })
    expect(intro()).toBeNull()
  })

  it('has the line in all four languages, each in its own words', () => {
    const lines = (['en', 'de', 'fr', 'it'] as const).map((lang) => i18n.getFixedT(lang, 'chapter')('chapter.firstVisit'))
    expect(lines.every((line) => line !== 'chapter.firstVisit')).toBe(true)
    expect(new Set(lines).size).toBe(4)
  })
})
