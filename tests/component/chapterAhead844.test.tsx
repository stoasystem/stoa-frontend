/*
 * Nothing on the way into a chapter or out of a finished lesson reads the
 * whole curriculum catalog, about 1 MB (stoa-backend#844).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { StarCard } from '@/features/starmap/components/StarCard'
import type { Star, StarMap } from '@/features/starmap/model/starMap'
import { refreshPractice } from '@/hooks/practice/refreshPractice'
import { getCurriculumCatalog, getPracticeRoadmap } from '@/services/practice/practiceApi'
import { practiceQueryKeys } from '@/services/practice/practiceQueryKeys'

vi.mock('@/services/practice/practiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/practice/practiceApi')>()),
  getCurriculumCatalog: vi.fn(async () => ({})),
  getPracticeRoadmap: vi.fn(async () => ({})),
}))

const star: Star = {
  unitId: 'licht',
  name: 'Licht',
  nebulaId: 'optik',
  order: 1,
  state: 'ready',
  progress: 0,
  unmetExercises: 0,
  reviewDue: 0,
  recommendation: null,
  x: 0,
  y: 0,
  skills: [],
  chapter: { lessonCount: 2, lessonsDone: 0, nextLesson: null },
  unlitPrerequisiteIds: [],
}
/** A physics star on a map that is in mathematics. */
const map: StarMap = {
  subject: { subjectId: 'math', name: 'Maths' },
  nebulae: [{ topicId: 'optik', name: 'Optik', order: 1, subjectId: 'physics' }],
  stars: [star],
  prerequisites: [],
  summary: { lit: 0, total: 1, streakDays: 0, score: 0 },
  subjects: [{ subjectId: 'physics', name: 'Physics', lit: 0, total: 1, enrolled: true }],
}

beforeEach(() => vi.clearAllMocks())

it('an open card reads its chapter ahead by the topic it knows, with no sky read yet', async () => {
  // A map drawn from the sky kept on this device (#757): the query cache holds none.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <StarCard map={map} star={star} nebula={map.nebulae[0]} reducedMotion />
      </MemoryRouter>
    </QueryClientProvider>,
  )

  await waitFor(() => expect(getPracticeRoadmap).toHaveBeenCalledWith('physics', 'optik'))
  expect(getPracticeRoadmap).toHaveBeenCalledTimes(1)
  expect(getCurriculumCatalog).not.toHaveBeenCalled()
})

it('what a finished lesson or star quiz reads again leaves out the catalog, in every form it is kept', async () => {
  const client = new QueryClient()
  const catalogs = [
    practiceQueryKeys.curriculumCatalog(undefined, undefined, false),
    practiceQueryKeys.curriculumCatalog('math', '8', true),
  ]
  const moved = [practiceQueryKeys.roadmap('math', 'algebra'), practiceQueryKeys.knowledgeMap(''), practiceQueryKeys.reviewSummary()]
  for (const key of [...catalogs, ...moved]) client.setQueryData(key, {})

  await refreshPractice(client)

  for (const key of catalogs) expect(client.getQueryState(key)?.isInvalidated).toBe(false)
  for (const key of moved) expect(client.getQueryState(key)?.isInvalidated).toBe(true)
})
