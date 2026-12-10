/*
 * 卡 137：不在 41 个星座区里的知识点也要有星链接。表外天区一两颗星时曾没有尺寸，
 * 对准它镜头无限放大，星飞出画面，平行 DOM 一个 .starmap-link 都没有。
 */
import { act, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { projectStarMap } from '@/features/starmap/readModelSource'
import type { KnowledgeMapResponse } from '@/types/practice'
import i18n from '@/i18n'
import { fakeClock, recordingRenderer } from './starmapHarness'

const star = (unitId: string, nebulaId: string, order: number) => ({
  unitId,
  name: unitId,
  nebulaId,
  order,
  state: 'ready',
  progress: 0,
  unmetExercises: 0,
  reviewDue: 0,
  recommendation: null,
  x: 0.5,
  y: 0.5,
  skills: [],
  chapter: { lessonCount: 2, lessonsDone: 0, nextLesson: null },
})

const TOPICS = [
  { topicId: 'fractions', name: 'Fractions', count: 1 },
  { topicId: 'ratios', name: 'Ratios', count: 2 },
  { topicId: 'graphs', name: 'Graphs', count: 5 },
]

/** 表外的天区：默认三个，1、2、5 颗星；只取第一个时就是 e2e 假数据那张一颗星的天空。 */
function offTableSky(topics = TOPICS) {
  const body = {
    view: 'skeleton',
    subjectId: 'math',
    galaxies: [{ subjectId: 'math', name: 'Mathematics', lit: 0, total: topics.reduce((n, t) => n + t.count, 0), enrolled: true }],
    nebulae: topics.map((topic, order) => ({ topicId: topic.topicId, name: topic.name, order, subjectId: 'math' })),
    stars: topics.flatMap((topic) => Array.from({ length: topic.count }, (_, i) => star(`${topic.topicId}-${i}`, topic.topicId, i))),
    prerequisites: [],
    summary: { lit: 0, total: 0, streakDays: 0, score: 0 },
  } as unknown as KnowledgeMapResponse
  return projectStarMap(body, { subjectId: 'math', language: 'en' })
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
  vi.stubGlobal('Path2D', class {})
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720, toJSON: () => ({}),
  } as DOMRect)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('表外天区的星链接', () => {
  it.each([
    ['只有一颗星的天空', 'fractions', 1],
    ['三个天区里一颗星的', 'fractions', 3],
    ['三个天区里两颗星的', 'ratios', 3],
    ['三个天区里五颗星的', 'graphs', 3],
  ] as const)('%s：对准 %s 时每颗星都有 .starmap-link', (_, nebulaId, topics) => {
    const map = offTableSky(TOPICS.slice(0, topics))
    const clock = fakeClock()
    const renderer = recordingRenderer()
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <div data-surface="sky" className="flex">
            <StarMapView map={map} target={{ layer: 'nebula', nebulaId }} onNavigate={vi.fn()} scheduler={clock} createRendererFor={() => renderer} />
          </div>
        </MemoryRouter>
      </I18nextProvider>,
    )
    act(() => clock.advance(3000))
    const own = map.stars.filter((s) => s.nebulaId === nebulaId).map((s) => s.unitId)
    const linked = [...container.querySelectorAll<HTMLAnchorElement>('a.starmap-link')].map((a) => a.dataset.unit)
    expect(own.length).toBeGreaterThan(0)
    for (const unitId of own) expect(linked).toContain(unitId)
  })
})
