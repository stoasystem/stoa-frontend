import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CollectionAlbum } from '@/features/collection/CollectionAlbum'
import {
  KnowledgeMapSourceProvider,
  projectStarMap,
} from '@/features/starmap/readModelSource'
import { StarMapSourceContext, emptyStarMapSource, useStarMapSource } from '@/features/starmap/starMapSource'
import { KNOWLEDGE_MAP_KEY } from '@/hooks/practice/useKnowledgeMapQuery'
import { getKnowledgeMap } from '@/services/practice/practiceApi'
import { useAuthStore } from '@/store/authStore'
import type { KnowledgeMapResponse } from '@/types/practice'

// #48: the seam #131 left on `emptyStarMapSource` now carries the backend read
// model. What matters here is what a student actually sees - an empty sky
// until the request lands, their own subjects after it - and that nobody who
// has no sky asks for one.

vi.mock('@/services/practice/practiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/practice/practiceApi')>()),
  getKnowledgeMap: vi.fn(),
}))

const mockedGet = vi.mocked(getKnowledgeMap)

function sky(overrides: Partial<KnowledgeMapResponse> = {}): KnowledgeMapResponse {
  return {
    subjectId: 'math',
    galaxies: [
      { subjectId: 'math', name: 'Mathematik', lit: 1, total: 2, enrolled: true },
      { subjectId: 'physics', name: 'Physik', lit: 0, total: 1, enrolled: false },
    ],
    nebulae: [
      { topicId: 't1', name: 'Brüche', order: 0, subjectId: 'math' },
      { topicId: 't2', name: 'Optik', order: 1, subjectId: 'physics' },
    ],
    stars: [
      star('u1', 't1', 'lit'),
      star('u2', 't1', 'ready'),
      star('u3', 't2', 'ready'),
    ],
    prerequisites: [],
    summary: { lit: 1, total: 2, streakDays: 4, score: 0 },
    ...overrides,
  }
}

function star(
  unitId: string,
  nebulaId: string,
  state: KnowledgeMapResponse['stars'][number]['state'],
): KnowledgeMapResponse['stars'][number] {
  return {
    unitId,
    name: unitId,
    nebulaId,
    order: 0,
    state,
    progress: state === 'lit' ? 1 : 0,
    unmetExercises: 0,
    reviewDue: 0,
    recommendation: null,
    x: 0.5,
    y: 0.5,
    skills: [],
    chapter: { lessonCount: 1, lessonsDone: state === 'lit' ? 1 : 0, nextLesson: null },
  }
}

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  })
  return (
    <QueryClientProvider client={client}>
      <KnowledgeMapSourceProvider>{children}</KnowledgeMapSourceProvider>
    </QueryClientProvider>
  )
}

function signIn(role: string) {
  useAuthStore.setState({
    isAuthenticated: true,
    user: { id: 'student-1', email: 's@t', name: 'S', role },
  } as never)
}

beforeEach(() => {
  mockedGet.mockReset()
  useAuthStore.setState({ isAuthenticated: false, user: null } as never)
})

describe('the star map source behind a signed-in student', () => {
  it('draws their own subjects once the sky arrives', async () => {
    signIn('student')
    mockedGet.mockResolvedValue(sky())

    const { result } = renderHook(() => useStarMapSource(), { wrapper })

    await waitFor(() => {
      const map = result.current.read(request('math'))
      expect(map.subject.name).toBe('Mathematik')
    })
    const map = result.current.read(request('math'))
    expect(map.subjects.map((galaxy) => galaxy.subjectId)).toEqual(['math', 'physics'])
    expect(map.stars).toHaveLength(3)
  })

  it('is the empty sky before the request lands, not a flash of somebody else’s', async () => {
    signIn('student')
    mockedGet.mockReturnValue(new Promise(() => {}))

    const { result } = renderHook(() => useStarMapSource(), { wrapper })

    const map = result.current.read(request('math'))
    expect(map.stars).toEqual([])
    expect(map.subjects).toEqual([])
    expect(map.subject.name).toBe('')
    // ...and says so, so the route can draw a skeleton rather than "on its way" (#329).
    expect(result.current.status).toBe('pending')
  })

  it('says the sky is here once it is, even when it came back empty (#329)', async () => {
    signIn('student')
    mockedGet.mockResolvedValue(sky({ galaxies: [], nebulae: [], stars: [] }))

    const { result } = renderHook(() => useStarMapSource(), { wrapper })

    await waitFor(() => expect(result.current.status).toBe('success'))
    expect(result.current.read(request('math')).subjects).toEqual([])
  })

  it('reads as the empty sky when the read fails, and says it failed', async () => {
    signIn('student')
    mockedGet.mockRejectedValue(new Error('nope'))

    const { result } = renderHook(() => useStarMapSource(), { wrapper })

    // The source tries once more on its own before it gives up.
    await waitFor(() => expect(result.current.status).toBe('error'), { timeout: 5000 })
    expect(result.current.read(request('math')).stars).toEqual([])

    // The route's retry asks again (#329).
    mockedGet.mockResolvedValue(sky())
    result.current.retry?.()
    await waitFor(() => expect(result.current.status).toBe('success'))
    expect(result.current.read(request('math')).stars).toHaveLength(3)
  }, 10_000)

  it('never says it is demo content', async () => {
    signIn('student')
    mockedGet.mockResolvedValue(sky())

    const { result } = renderHook(() => useStarMapSource(), { wrapper })

    await waitFor(() => expect(mockedGet).toHaveBeenCalled())
    expect(result.current.demo).toBe(false)
  })
})

describe('a sky somebody above already supplied', () => {
  it('wins, and the read model is not asked for one', async () => {
    // The design preview and the bench inject their own source from outside
    // the router, and this provider sits inside it. Replacing theirs would
    // make every override silently ineffective.
    signIn('student')
    mockedGet.mockResolvedValue(sky())
    const injected = { read: () => ({ marker: 'injected' }) as never, demo: true }

    const { result } = renderHook(() => useStarMapSource(), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <StarMapSourceContext.Provider value={injected}>
            <KnowledgeMapSourceProvider>{children}</KnowledgeMapSourceProvider>
          </StarMapSourceContext.Provider>
        </QueryClientProvider>
      ),
    })

    expect(result.current).toBe(injected)
    await waitFor(() => expect(mockedGet).not.toHaveBeenCalled())
  })
})

describe('who does not ask for a sky', () => {
  it('nobody signed out', async () => {
    const { result } = renderHook(() => useStarMapSource(), { wrapper })

    await waitFor(() => expect(result.current.read(request('math')).stars).toEqual([]))
    expect(mockedGet).not.toHaveBeenCalled()
  })

  it('and no parent or teacher', async () => {
    for (const role of ['parent', 'teacher', 'admin']) {
      mockedGet.mockReset()
      signIn(role)

      renderHook(() => useStarMapSource(), { wrapper })

      await waitFor(() => expect(mockedGet).not.toHaveBeenCalled())
    }
  })
})

describe('where the stars are put', () => {
  it('lays the sky out here rather than trusting the read model’s coordinates', () => {
    // The backend derives (x, y) from identifiers as a stand-in for the
    // offline layout (stoa-backend#60). Passed through, every nebula landed
    // on one thin band and a student saw 1 of 10 knowledge points - measured
    // on production. The engine the design was accepted against places them.
    const flat = sky({
      stars: [
        { ...star('u1', 't1', 'ready'), x: 0.5, y: 0.5 },
        { ...star('u2', 't1', 'ready'), x: 0.5, y: 0.5 },
        { ...star('u3', 't2', 'ready'), x: 0.5, y: 0.5 },
      ],
    })

    const map = projectStarMap(flat, request('math'))

    const spots = map.stars.map((s) => `${s.x},${s.y}`)
    expect(new Set(spots).size).toBe(3)
    expect(map.stars.every((s) => s.x !== 0.5 || s.y !== 0.5)).toBe(true)
  })

  it('puts the same sky in the same place every time', () => {
    const a = projectStarMap(sky(), request('math')).stars.map((s) => [s.x, s.y])
    const b = projectStarMap(sky(), request('math')).stars.map((s) => [s.x, s.y])

    expect(a).toEqual(b)
  })

  it('spreads a subject wider than a single star’s neighbourhood', () => {
    const map = projectStarMap(sky(), request('math'))
    const xs = map.stars.map((s) => s.x)

    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.01)
  })
})

describe('a subject with no knowledge points yet (#329)', () => {
  const withHistory = () =>
    sky({
      galaxies: [
        { subjectId: 'math', name: 'Mathematik', lit: 1, total: 2, enrolled: true },
        { subjectId: 'history', name: 'Geschichte', lit: 0, total: 0, enrolled: true },
        { subjectId: 'physics', name: 'Physik', lit: 0, total: 1, enrolled: false },
      ],
    })

  it('does not collapse the sky: every star keeps a place of its own', () => {
    // On main 5a4f41d9 a galaxy with no nebulae made the whole layout NaN and
    // every star in the sky was drawn at (0, 0.5).
    const map = projectStarMap(withHistory(), request('math'))

    expect(map.stars.every((s) => Number.isFinite(s.x) && Number.isFinite(s.y))).toBe(true)
    expect(new Set(map.stars.map((s) => `${s.x},${s.y}`)).size).toBe(3)
  })

  it('is left out of the switcher, which has no galaxy to fly to for it', () => {
    expect(projectStarMap(withHistory(), request('math')).subjects.map((g) => g.subjectId)).toEqual(['math', 'physics'])
  })

  it('also when it has topics but no knowledge points under them', () => {
    const topicsOnly = sky({
      galaxies: [...sky().galaxies, { subjectId: 'history', name: 'Geschichte', lit: 0, total: 0, enrolled: true }],
      nebulae: [...sky().nebulae, { topicId: 't3', name: 'Rom', order: 0, subjectId: 'history' }],
    })
    expect(projectStarMap(topicsOnly, request('math')).subjects.map((g) => g.subjectId)).toEqual(['math', 'physics'])
  })
})

describe('one placement per sky (#329)', () => {
  // The engine keeps its scene while the stars array is the same one; a new
  // array rebuilds it, blinking the names and dropping a drag in progress.
  it('hands over the same stars when only the galaxy in focus changes', () => {
    const response = sky()
    const math = projectStarMap(response, request('math'))
    const physics = projectStarMap(response, request('physics'))

    expect(physics.stars).toBe(math.stars)
    expect(physics.subjects).toBe(math.subjects)
  })

  it('and when an acknowledgement hands over a new response with the same sky in it', () => {
    const response = sky()
    const before = projectStarMap(response, request('math'))
    const acknowledged = { ...response, unacknowledgedLit: [] }

    expect(projectStarMap(acknowledged, request('math')).stars).toBe(before.stars)
  })

  it('places afresh when the sky itself changed', () => {
    const response = sky()
    const before = projectStarMap(response, request('math'))
    const regrouped = { ...response, nebulae: [...response.nebulae] }

    expect(projectStarMap(regrouped, request('math')).stars).not.toBe(before.stars)
  })

  it('is the same object through the source for every read of one response', async () => {
    signIn('student')
    mockedGet.mockResolvedValue(sky())
    const { result } = renderHook(() => useStarMapSource(), { wrapper })

    await waitFor(() => expect(result.current.status).toBe('success'))
    expect(result.current.read(request('physics')).stars).toBe(result.current.read(request('math')).stars)
  })
})

describe('projecting one galaxy out of the sky', () => {
  it('counts the galaxy in focus, not the whole sky', () => {
    const map = projectStarMap(sky(), request('math'))

    expect(map.summary.total).toBe(2)
    expect(map.summary.lit).toBe(1)
  })

  it('follows the galaxy the request names', () => {
    const map = projectStarMap(sky(), request('physics'))

    expect(map.subject).toEqual({ subjectId: 'physics', name: 'Physik' })
    expect(map.summary.total).toBe(1)
    expect(map.summary.lit).toBe(0)
  })

  it('keeps every galaxy, nebula and star so the switcher and the band stay whole', () => {
    const map = projectStarMap(sky(), request('math'))

    expect(map.subjects).toHaveLength(2)
    expect(map.nebulae).toHaveLength(2)
    expect(map.stars).toHaveLength(3)
  })

  it('carries the streak, which belongs to the student and not to a subject', () => {
    expect(projectStarMap(sky(), request('physics')).summary.streakDays).toBe(4)
  })

  it('falls back to the subject the sky names when the request asks for none', () => {
    expect(projectStarMap(sky(), request('')).subject.subjectId).toBe('math')
  })
})

// 卡 139：刚点亮一颗星后第一次回到星图，计数要是新的。练习时天空被标过期，
// 可之后落地的读取会清掉标记：标记前就发出的那次，或完成课时立刻重读、
// 后端还没跟上的那次。到场时只看标记，就一直画旧数，直到刷新。
describe('back on the map after a star is lit (card 139)', () => {
  const before = () => sky()
  const after = () => sky({ stars: [star('u1', 't1', 'lit'), star('u2', 't1', 'lit'), star('u3', 't2', 'ready')] })

  function onTheMap() {
    signIn('student')
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const view = renderHook(() => useStarMapSource(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>
          <KnowledgeMapSourceProvider>{children}</KnowledgeMapSourceProvider>
        </QueryClientProvider>
      ),
    })
    const lit = () => view.result.current.read(request('math')).summary.lit
    return { client, view, lit }
  }

  it('reads again on arrival when an older read landed after the answer marked the sky stale', async () => {
    mockedGet.mockResolvedValueOnce(before())
    const { client, view, lit } = onTheMap()
    await waitFor(() => expect(lit()).toBe(1))

    // A read already on its way (a window focus, a chapter opened on a stale sky) when the last answer lights the star.
    let land!: (value: KnowledgeMapResponse) => void
    mockedGet.mockReturnValueOnce(new Promise((resolve) => (land = resolve)))
    act(() => void client.refetchQueries({ queryKey: KNOWLEDGE_MAP_KEY }))
    // The answer, as `useSubmitChallengeAnswerMutation` marks the skeleton.
    await act(async () => client.invalidateQueries({ queryKey: KNOWLEDGE_MAP_KEY, exact: true, refetchType: 'none' }))
    await act(async () => land(before()))
    await waitFor(() => expect(client.getQueryState(KNOWLEDGE_MAP_KEY)?.isInvalidated).toBe(false))

    mockedGet.mockResolvedValue(after())
    act(() => view.result.current.arrive?.())
    await waitFor(() => expect(lit()).toBe(2))
  })

  it('reads again on arrival when the read right after the lesson came back from before the lighting', async () => {
    mockedGet.mockResolvedValueOnce(before())
    const { client, view, lit } = onTheMap()
    await waitFor(() => expect(lit()).toBe(1))

    // Finishing the lesson reads every practice query again; that read does not have the star yet.
    mockedGet.mockResolvedValueOnce(before())
    await act(async () => client.invalidateQueries({ queryKey: ['practice'] }))
    expect(mockedGet).toHaveBeenCalledTimes(2)

    mockedGet.mockResolvedValue(after())
    act(() => view.result.current.arrive?.())
    await waitFor(() => expect(lit()).toBe(2))
    // Owed once: the next arrival with nothing new asks for nothing.
    act(() => view.result.current.arrive?.())
    expect(mockedGet).toHaveBeenCalledTimes(3)
  })

  it('the collection reads again on arrival too', () => {
    const arrive = vi.fn()
    render(
      <MemoryRouter>
        <StarMapSourceContext.Provider value={{ ...emptyStarMapSource, arrive }}>
          <CollectionAlbum />
        </StarMapSourceContext.Provider>
      </MemoryRouter>,
    )
    expect(arrive).toHaveBeenCalledTimes(1)
  })
})

function request(subjectId: string) {
  return {
    subjectId,
    size: 10,
    t: ((key: string) => key) as never,
    language: 'de',
    relations: false,
    longNames: false,
  } as never
}
