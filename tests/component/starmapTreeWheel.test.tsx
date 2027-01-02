/*
 * The wheel on a subject's tree of planets (2027-01-02): it scrolls the tree,
 * or does nothing. It never zooms the canvas unseen under it, which used to end
 * inside a planet nobody had picked. The carousel still zooms.
 */
import { act, createEvent, fireEvent, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'
import { fakeClock, recordingRenderer } from './starmapHarness'

const AT = { clientX: 720, clientY: 450 }

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1440, 900))
})
afterEach(() => {
  vi.restoreAllMocks()
})

function show() {
  const clock = fakeClock()
  const renderer = recordingRenderer()
  const opened = vi.fn()
  const navigate = vi.fn()
  const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <div data-surface="sky" className="flex">
          <StarMapView map={map} target={{ layer: 'map' }} onNavigate={navigate} onOpenCluster={opened} scheduler={clock} createRendererFor={() => renderer} />
        </div>
      </MemoryRouter>
    </I18nextProvider>,
  )
  const settle = () => act(() => clock.advance(1500))
  settle()
  const q = (selector: string) => container.querySelector<HTMLElement>(selector)!
  /** Eight notches; whether the page was kept from doing anything with them. */
  const turn = (on: Element, how: WheelEventInit) => {
    let kept = false
    for (let i = 0; i < 8; i += 1) {
      const event = createEvent.wheel(on, { ...AT, ...how })
      fireEvent(on, event)
      kept ||= event.defaultPrevented
      act(() => clock.advance(60))
    }
    settle()
    return kept
  }
  const scale = () => renderer.last().scale
  return { q, turn, scale, settle, opened, navigate }
}

/** As in a browser where there is more of the tree than fits. */
function overflowing(element: HTMLElement) {
  element.style.overflowY = 'auto'
  Object.defineProperties(element, { scrollHeight: { value: 1400 }, clientHeight: { value: 580 } })
}

describe.each([
  ['in', { deltaY: -240 }],
  ['out', { deltaY: 240 }],
  ['pinched in', { deltaY: -24, ctrlKey: true }],
  ['pinched out', { deltaY: 24, ctrlKey: true }],
  ['sideways', { deltaX: 400 }],
])('the wheel turned %s on the tree', (_, how) => {
  it.each([
    ['empty sky', '[data-tree-scroll]'],
    ['a planet', '[data-tree-node]'],
    ['the heading', '[data-subject-heading]'],
    ['the stage beside it', '[data-starmap-stage]'],
  ])('over %s: zooms nothing, opens nothing; only a pinch is kept from the page', (_, where) => {
    const { q, turn, scale, opened, navigate } = show()
    const before = scale()
    expect(turn(q(where), how)).toBe('ctrlKey' in how)
    expect(scale()).toBe(before)
    expect(opened).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
    expect(q('[data-constellation-tree]')).not.toBeNull()
  })

  it('over a tree that scrolls: the same', () => {
    const { q, turn, scale, opened } = show()
    overflowing(q('[data-tree-scroll]'))
    const before = scale()
    expect(turn(q('[data-tree-node]'), how)).toBe('ctrlKey' in how)
    expect(scale()).toBe(before)
    expect(opened).not.toHaveBeenCalled()
  })
})

it('two fingers spread beside the tree zoom nothing either', () => {
  const { q, scale, settle, opened } = show()
  const stage = q('[data-starmap-stage]')
  const before = scale()
  const finger = (pointerId: number, clientX: number) => ({ pointerId, pointerType: 'touch', clientX, clientY: 860, buttons: 1 })
  fireEvent.pointerDown(stage, finger(1, 700))
  fireEvent.pointerDown(stage, finger(2, 740))
  for (let i = 1; i <= 10; i += 1) {
    fireEvent.pointerMove(stage, finger(1, 700 - 40 * i))
    fireEvent.pointerMove(stage, finger(2, 740 + 40 * i))
  }
  fireEvent.pointerUp(stage, finger(1, 300))
  fireEvent.pointerUp(stage, finger(2, 1140))
  settle()
  expect(scale()).toBe(before)
  expect(opened).not.toHaveBeenCalled()
})

it.each([
  ['the wheel', { deltaY: -240 }],
  ['a pinch', { deltaY: -24, ctrlKey: true }],
])('on the carousel %s still zooms in and opens one', (_, how) => {
  const { q, turn, scale, settle, opened } = show()
  fireEvent.click(q('[data-tree-to-carousel]'))
  settle()
  const before = scale()
  expect(turn(q('[data-starmap-stage]'), how)).toBe(true)
  expect(scale()).toBeGreaterThan(before)
  expect(opened).toHaveBeenCalledTimes(1)
})
