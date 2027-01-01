/*
 * The planets going along their orbits for a pick, on the tree itself: when they
 * go, when they do not, and what becomes of an answer that comes too late
 * (`usePickLayout.ts`, `useOrbitSlide.ts`). Where they go is
 * `pickLayoutScan*.test.tsx`.
 */
import { act, fireEvent } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakePickWorker } from '../fakes/pickWorker'
import { broken } from './fixtures/pickLayoutRules'
import { drawPickTree } from './fixtures/pickTree'
import type { PickJob } from '@/features/starmap/fold/pickLayout'
import i18n from '@/i18n'

const FUNCTIONS = 'math-functions-basics'
const STATISTICS = 'math-statistics'
const EXPONENTIALS = 'math-exponentials'

beforeAll(async () => {
  await i18n.changeLanguage('en')
})
beforeEach(() => {
  FakePickWorker.all = []
  vi.stubGlobal('Worker', FakePickWorker)
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const button = (id: string) => document.querySelector<HTMLElement>(`[data-tree-node="${id}"]`)!
const pick = (id: string) => fireEvent.click(button(id))
const letGo = () => fireEvent.keyDown(window, { key: 'Escape' })
const worker = () => FakePickWorker.last
const answer = (id: string) => act(() => worker().answer(id))
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

/** Where React has every planet, and how far off it each is drawn. */
const stands = () => Object.fromEntries([...document.querySelectorAll<HTMLElement>('li[data-orbit-id]')].map((li) => [li.dataset.orbitId!, `${li.style.left} ${li.style.top}`]))
const drawnOff = () => [...document.querySelectorAll<HTMLElement>('li[data-orbit-id]')].filter((li) => li.style.transform !== '').map((li) => li.dataset.orbitId!)
const lines = () => Object.fromEntries([...document.querySelectorAll('[data-orbit-line]')].map((line) => [`${line.getAttribute('data-orbit-from')}>${line.getAttribute('data-orbit-to')}`, line.querySelector('path[data-orbit-path]')?.getAttribute('d')]))
const card = () => {
  const { left, top, height } = document.querySelector<HTMLElement>('[data-tree-card]')!.style
  return [left, top, height]
}
/** Everything a reader or the keyboard gets, in order. */
const said = () => [...document.querySelectorAll('[data-constellation-tree] button, [data-constellation-tree] [role="group"]')].map((e) => e.getAttribute('aria-label') ?? e.textContent)

/** Works out one ahead of its pick, as under the pointer. */
function ready(id: string) {
  fireEvent.pointerDown(button(id))
  answer(id)
}

describe('a pick whose places are known', () => {
  it('draws the planets there at once, the picked one where it was; letting go brings them back', () => {
    drawPickTree('math', 1280)
    const home = stands()
    ready(EXPONENTIALS)
    expect(stands()).toEqual(home)
    pick(EXPONENTIALS)
    const there = stands()
    expect(there).not.toEqual(home)
    expect(there[EXPONENTIALS]).toBe(home[EXPONENTIALS])
    letGo()
    expect(stands()).toEqual(home)
    expect(lines()).not.toHaveProperty(`${EXPONENTIALS}>math-calculus`)
  })

  it('picked one after the other: the new one stays where it stands then', () => {
    drawPickTree('math', 1280)
    const home = stands()
    ready(EXPONENTIALS)
    pick(EXPONENTIALS)
    const then = stands()
    const next = FUNCTIONS
    expect(then[next]).not.toBe(home[next])
    fireEvent.pointerDown(button(next))
    const job = worker().ever.filter((one) => one.picked === next).pop()!
    expect(job.now).not.toBeNull()
    answer(next)
    pick(next)
    expect(stands()[next]).toBe(then[next])
    letGo()
    expect(stands()).toEqual(home)
  })

  it('says and offers the same as with nothing moved, in the same order', () => {
    const { unmount } = drawPickTree('math', 1280)
    pick(EXPONENTIALS)
    const still = said()
    unmount()
    drawPickTree('math', 1280)
    ready(EXPONENTIALS)
    const home = stands()
    pick(EXPONENTIALS)
    expect(stands()).not.toEqual(home)
    expect(said()).toEqual(still)
  })

  it('moves nothing for one only pointed at or focused', () => {
    drawPickTree('math', 1280)
    const home = stands()
    fireEvent.pointerMove(button(EXPONENTIALS), { pointerType: 'mouse' })
    answer(EXPONENTIALS)
    fireEvent.focus(button(EXPONENTIALS))
    expect(stands()).toEqual(home)
  })
})

describe('on the way there', () => {
  it('slides: from where they are seen, each line on its planet, and to the very place', () => {
    drawPickTree('math', 1280, { reducedMotion: false })
    ready(EXPONENTIALS)
    pick(EXPONENTIALS)
    const off = drawnOff()
    expect(off.length).toBeGreaterThan(2)
    expect(off).not.toContain(EXPONENTIALS)
    const there = lines()
    wait(100)
    expect(lines()).not.toEqual(there)
    wait(3000)
    expect(drawnOff()).toEqual([])
    // As React has them.
    for (const line of document.querySelectorAll('[data-orbit-line]')) expect(line.querySelector('path[data-orbit-path]')?.getAttribute('d') ?? line.getAttribute('data-orbit-line')).toBe(line.getAttribute('data-orbit-line'))
    expect(document.querySelectorAll('mask [transform]')).toHaveLength(0)
  })

  it('let go halfway: turns round, and ends at home', () => {
    drawPickTree('math', 1280, { reducedMotion: false })
    const home = stands()
    ready(EXPONENTIALS)
    pick(EXPONENTIALS)
    wait(100)
    letGo()
    expect(stands()).toEqual(home)
    expect(drawnOff().length).toBeGreaterThan(0)
    wait(3000)
    expect(drawnOff()).toEqual([])
  })

  it('reduced motion: there at once', () => {
    drawPickTree('math', 1280, { reducedMotion: true })
    ready(EXPONENTIALS)
    pick(EXPONENTIALS)
    expect(drawnOff()).toEqual([])
  })

  it('goes with the page: unmounted on the way, nothing is left running', () => {
    const { unmount } = drawPickTree('math', 1280, { reducedMotion: false })
    ready(EXPONENTIALS)
    pick(EXPONENTIALS)
    wait(50)
    unmount()
    expect(worker().terminated).toBe(true)
    expect(() => vi.advanceTimersByTime(3000)).not.toThrow()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('a pick whose places are not known yet', () => {
  it('has its card and its routes at once; soon known, the planets go and the card stays', () => {
    drawPickTree('math', 1280)
    const home = stands()
    pick(EXPONENTIALS)
    expect(lines()).toHaveProperty(`${EXPONENTIALS}>math-calculus`)
    const before = card()
    wait(100)
    answer(EXPONENTIALS)
    expect(card()).toEqual(before)
    // Whether they go or not: nothing on its routes is under the card.
    expect(stands()[EXPONENTIALS]).toBe(home[EXPONENTIALS])
    const [left, top, height] = before.map(parseFloat)
    for (const li of document.querySelectorAll<HTMLElement>('li[data-orbit-id]:not([data-tree-faded])')) {
      const [x, y] = [parseFloat(li.style.left) + parseFloat(li.style.width) / 2, parseFloat(li.style.top) + parseFloat(li.style.width) / 2]
      expect(x > left && x < left + 236 && y > top && y < top + height, li.dataset.orbitId).toBe(false)
    }
  })

  it('on a phone, whose card is under the tree, they go', () => {
    drawPickTree('math', 390)
    const home = stands()
    pick(EXPONENTIALS)
    wait(100)
    answer(EXPONENTIALS)
    expect(stands()).not.toEqual(home)
  })

  it('known too late, they stay put for this pick, and go for the next', () => {
    drawPickTree('math', 390)
    const home = stands()
    pick(EXPONENTIALS)
    wait(600)
    answer(EXPONENTIALS)
    expect(stands()).toEqual(home)
    letGo()
    pick(EXPONENTIALS)
    expect(stands()).not.toEqual(home)
  })

  it('known after it was let go, or another picked: nothing moves', () => {
    drawPickTree('math', 390)
    const home = stands()
    pick(EXPONENTIALS)
    letGo()
    answer(EXPONENTIALS)
    expect(stands()).toEqual(home)
    pick(STATISTICS)
    pick(FUNCTIONS)
    answer(STATISTICS)
    expect(stands()).toEqual(home)
  })

  it.each([
    ['another size', 'math', 430],
    ['another subject', 'physics', 390],
  ] as const)('an answer for the tree before it was %s is not heard', (_, subjectId, width) => {
    const { again } = drawPickTree('math', 390)
    pick(EXPONENTIALS)
    const asked = worker().open.find(({ job }) => job.picked === EXPONENTIALS)!
    again(subjectId, width)
    const home = stands()
    expect(worker().dropped).toBe(1)
    act(() => worker().tell(asked.id, { at: new Map([...asked.job.sky.at].map(([id, p]) => [id, { x: p.x + 40, y: p.y }])), lines: new Map() }))
    expect(stands()).toEqual(home)
  })

  it('laid out anew, what was known is asked for again', () => {
    const { again } = drawPickTree('math', 390)
    ready(EXPONENTIALS)
    const asked = worker().ever.length
    // As with longer names in another language: the same planets, elsewhere.
    again('math', 390, { aside: 12 })
    fireEvent.pointerDown(button(EXPONENTIALS))
    expect(worker().ever.length).toBe(asked + 1)
  })

  it('is given up when the worker breaks down', () => {
    drawPickTree('math', 390)
    const home = stands()
    pick(EXPONENTIALS)
    act(() => worker().onerror!())
    letGo()
    pick(EXPONENTIALS)
    expect(stands()).toEqual(home)
    expect(document.querySelector('[data-tree-card]')).not.toBeNull()
  })
})

describe('worked out ahead', () => {
  const asked = () => worker().ever.map((job: PickJob) => job.picked)

  it('once the tree stands still: one at a time, the next one to learn first, each once', () => {
    drawPickTree('math', 1280)
    expect(asked()).toEqual([])
    wait(400)
    expect(asked()).toHaveLength(1)
    expect(button(asked()[0])).toHaveAttribute('aria-current', 'step')
    for (let i = 0; i < 60 && worker().open.length > 0; i += 1) {
      act(() => worker().tell(worker().open[0].id, { at: worker().open[0].job.sky.at, lines: null }))
      wait(60)
    }
    expect(new Set(asked()).size).toBe(asked().length)
    expect(asked().length).toBeGreaterThan(5)
    expect(asked().length).toBeLessThanOrEqual(30)
  })

  it('not while the page is hidden', () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    drawPickTree('math', 1280)
    wait(2000)
    expect(asked()).toEqual([])
    hidden.mockReturnValue(false)
    fireEvent(document, new Event('visibilitychange'))
    wait(400)
    expect(asked()).toHaveLength(1)
    hidden.mockRestore()
  })

  it('the one picked goes before what is in hand, and what it was asked for goes on', () => {
    drawPickTree('math', 1280)
    wait(400)
    const [first] = asked()
    pick(first)
    expect(asked()).toEqual([first])
    expect([...worker().open].pop()).toMatchObject({ waited: true })
  })

  it('keeps every rule for what the tree asks after a pick', () => {
    drawPickTree('math', 1280)
    ready(FUNCTIONS)
    pick(FUNCTIONS)
    wait(1000)
    const { job, id } = [...worker().open].pop()!
    expect(id).toBeGreaterThan(0)
    expect(broken(job, { at: job.now ?? job.sky.at, lines: null })).toEqual([])
  })
})

it.each([['none', undefined], ['one that cannot be made', class { constructor() { throw new Error('refused') } }]])('without workers (%s) the pick is as it was', (_, Kind) => {
  vi.stubGlobal('Worker', Kind)
  drawPickTree('math', 1280)
  const home = stands()
  wait(1000)
  pick(FUNCTIONS)
  wait(1000)
  expect(stands()).toEqual(home)
  expect(document.querySelector(`[data-tree-card="${FUNCTIONS}"]`)).not.toBeNull()
  expect(lines()).toHaveProperty(`${FUNCTIONS}>${STATISTICS}`)
})
