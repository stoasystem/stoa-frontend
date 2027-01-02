/*
 * The tree of planets pressed and dragged with the mouse (`useDragScroll`, used
 * by `ConstellationTree`): what scrolls, what is still a click, and how it goes
 * on once let go.
 */
import { act, fireEvent } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakePickWorker } from '../fakes/pickWorker'
import { fakeLayout } from '../fakes/layout'
import { drawPickTree } from './fixtures/pickTree'
import i18n from '@/i18n'

const FUNCTIONS = 'math-functions-basics'
const EXPONENTIALS = 'math-exponentials'
const [TALL, VIEW, AT] = [1400, 580, 400]

let layout: ReturnType<typeof fakeLayout>
beforeAll(async () => {
  await i18n.changeLanguage('en')
})
beforeEach(() => {
  FakePickWorker.all = []
  vi.stubGlobal('Worker', FakePickWorker)
  layout = fakeLayout({})
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(TALL)
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(VIEW)
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1265)
})
afterEach(() => {
  // The click that follows a drag is waited for no longer than this.
  wait(1)
  layout.restore()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const scroller = () => document.querySelector<HTMLElement>('[data-tree-scroll]')!
/** Empty sky: what the planets stand on. */
const sky = () => scroller().firstElementChild as HTMLElement
const planet = (id: string) => document.querySelector<HTMLElement>(`[data-tree-node="${id}"]`)!
const card = () => document.querySelector<HTMLElement>('[data-tree-card]')?.dataset.treeCard ?? null
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const mouse = { pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: 300 }
const press = (on: Element, more = {}) => fireEvent.pointerDown(on, { ...mouse, clientY: 300, ...more })
/** To there, 20 ms after the last one. */
const moveTo = (clientY: number, more = {}) => {
  wait(20)
  fireEvent.pointerMove(window, { ...mouse, clientY, ...more })
}
const letGo = (clientY: number, more = {}) => fireEvent.pointerUp(window, { ...mouse, buttons: 0, clientY, ...more })

/** The math tree, scrolled to the middle. */
function draw(reducedMotion = true, width = 1280, bottom = VIEW) {
  const drawn = drawPickTree('math', width, { reducedMotion, bottom })
  scroller().scrollTop = AT
  return drawn
}

describe('dragged with the mouse', () => {
  it.each([['empty sky', sky], ['a planet', () => planet(EXPONENTIALS)]])('from %s: goes with the hand, and picks nothing', (_, on) => {
    draw()
    const from = on()
    press(from)
    moveTo(260)
    expect(scroller().scrollTop).toBe(AT + 40)
    expect(scroller()).toHaveAttribute('data-drag-scrolling')
    moveTo(350)
    expect(scroller().scrollTop).toBe(AT - 50)
    letGo(350)
    fireEvent.click(from)
    expect(card()).toBeNull()
    expect(scroller()).not.toHaveAttribute('data-drag-scrolling')
  })

  it('keeps what is picked', () => {
    draw()
    fireEvent.click(planet(EXPONENTIALS))
    press(sky())
    moveTo(200)
    letGo(200)
    fireEvent.click(sky())
    expect(card()).toBe(EXPONENTIALS)
    wait(1)
    fireEvent.click(sky())
    expect(card()).toBeNull()
  })

  it('moved only a little, it is a click', () => {
    draw()
    press(planet(EXPONENTIALS))
    moveTo(303)
    letGo(303)
    fireEvent.click(planet(EXPONENTIALS))
    expect(scroller().scrollTop).toBe(AT)
    expect(card()).toBe(EXPONENTIALS)
  })

  it('let go outside, where no click follows: the next click counts', () => {
    draw()
    press(sky())
    moveTo(200)
    letGo(-50)
    wait(1)
    fireEvent.click(planet(FUNCTIONS))
    expect(card()).toBe(FUNCTIONS)
  })

  it('let go unheard, it is over with the next move', () => {
    draw()
    press(sky())
    moveTo(200)
    moveTo(100, { buttons: 0 })
    moveTo(50)
    expect(scroller().scrollTop).toBe(AT + 100)
    expect(scroller()).not.toHaveAttribute('data-drag-scrolling')
    fireEvent.click(planet(FUNCTIONS))
    expect(card()).toBe(FUNCTIONS)
  })

  it.each([
    ['a finger', { pointerType: 'touch' }],
    ['the right button', { button: 2, buttons: 2 }],
  ])('not with %s', (_, how) => {
    draw()
    press(sky(), how)
    moveTo(200, how)
    expect(scroller().scrollTop).toBe(AT)
  })

  it('not by the card, nor by the scrollbar', () => {
    draw()
    fireEvent.click(planet(EXPONENTIALS))
    press(document.querySelector('[data-tree-card]')!)
    moveTo(200)
    expect(scroller().scrollTop).toBe(AT)
    letGo(200)
    press(scroller(), { clientX: 1270 })
    moveTo(200)
    expect(scroller().scrollTop).toBe(AT)
  })

  it('not where there is nothing to scroll', () => {
    draw(true, 1280, 4000)
    expect(scroller()).not.toHaveClass('cursor-grab')
    press(sky())
    moveTo(200)
    expect(scroller().scrollTop).toBe(AT)
  })
})

describe('let go on the move', () => {
  const thrown = (reducedMotion = false) => {
    draw(reducedMotion)
    press(sky())
    for (const y of [290, 280, 270, 260]) moveTo(y)
    return scroller().scrollTop
  }

  it('glides on a little and comes to rest', () => {
    const from = thrown()
    letGo(260)
    wait(100)
    const on = scroller().scrollTop
    expect(on).toBeGreaterThan(from + 10)
    wait(3000)
    const end = scroller().scrollTop
    expect(end).toBeGreaterThan(on)
    expect(end).toBeLessThan(from + 130)
    wait(500)
    expect(scroller().scrollTop).toBe(end)
  })

  it.each([
    ['held still first', false, () => wait(120)],
    ['with reduced motion', true, () => {}],
  ])('not %s', (_, reducedMotion, before) => {
    const from = thrown(reducedMotion)
    before()
    letGo(260)
    wait(500)
    expect(scroller().scrollTop).toBe(from)
  })

  it.each([
    ['a press', () => press(planet(FUNCTIONS))],
    ['the wheel', () => fireEvent.wheel(scroller())],
    ['a key', () => fireEvent.keyDown(window, { key: 'ArrowDown' })],
    ['a scroll to elsewhere', () => void (scroller().scrollTop = 40)],
  ])('ends at once with %s', (_, what) => {
    thrown()
    letGo(260)
    wait(60)
    what()
    const at = scroller().scrollTop
    wait(500)
    expect(scroller().scrollTop).toBe(at)
  })

  it('gives way to a smooth scroll of the tree\'s own', () => {
    const scrollTo = vi.fn()
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: scrollTo })
    const { again } = draw(false)
    press(sky())
    for (const y of [290, 280, 270]) moveTo(y)
    letGo(270)
    wait(60)
    again('math', 1280, { reducedMotion: false, bottom: VIEW, pick: { id: FUNCTIONS, at: 1 } })
    expect(scrollTo).toHaveBeenCalled()
    const at = scroller().scrollTop
    wait(500)
    expect(scroller().scrollTop).toBe(at)
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo')
  })

  it('goes with the page', () => {
    draw(false).unmount()
    const { unmount } = draw(false)
    press(sky())
    moveTo(250)
    moveTo(200)
    letGo(200)
    wait(20)
    unmount()
    wait(1)
    expect(vi.getTimerCount()).toBe(0)
  })
})
