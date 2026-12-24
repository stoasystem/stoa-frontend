/**
 * The passage between two pages (`src/motion/passage.ts`), with a scene that
 * only writes down what it is asked: the address goes ahead of it, it turns
 * round where it is, waits only so long, and leaves nothing running.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useReducer, useRef } from 'react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PassageHost, usePassage, usePassagePage, usePassageTo, type PassageControls, type PassageEnd, type PassageScene } from '@/motion'

/** What the scene was asked, and what the test lets it do. */
let seen: { p: number; presence: number }[]
let events: string[]
let reach: (goal: PassageEnd) => number
let there: boolean
let patience: number
let wakes: boolean
let reducedNow = false
let onReduced: (() => void) | undefined

const scene = ({ layers }: PassageControls): PassageScene => {
  layers.above.hidden = false
  return {
    endAt: (path) => (path === '/a' ? 0 : path === '/b' ? 1 : path.startsWith('/b/') ? 'aside' : null),
    reach: (goal) => reach(goal),
    there: () => there,
    patience: () => patience,
    frame: (p, presence) => void seen.push({ p, presence }),
    fade: (amount) => void events.push(`fade ${amount === 1 ? 1 : amount === 0 ? 0 : '..'}`),
    wake: () => (events.push('wake'), wakes),
    rest: (end) => void events.push(`rest ${end}`),
    aside: () => void events.push('aside'),
    drop: () => {
      layers.above.hidden = true
      events.push('drop')
    },
    page: (name) => void events.push(`page ${name}`),
    leaving: (name) => void events.push(`leaving ${name}`),
  }
}

function Page({ name, to }: { name: string; to: string[] }) {
  const root = useRef<HTMLDivElement>(null)
  const passage = usePassage()
  const running = usePassageTo(name === 'b' ? 1 : 0)
  const [, again] = useReducer((n: number) => n + 1, 0)
  usePassagePage(name, root)
  return (
    <main ref={root} data-running={running || undefined}>
      <h1>{name}</h1>
      <button type="button" onClick={again}>Again</button>
      {to.map((path) => (
        <Link key={path} to={path} onClick={() => path === '/b' && passage?.endAt('/b') === null && passage.start(scene)}>
          {path}
        </Link>
      ))}
    </main>
  )
}

const open = () =>
  render(
    <MemoryRouter initialEntries={['/a']}>
      <PassageHost>
        <Routes>
          <Route path="/a" element={<Page name="a" to={['/b', '/c']} />} />
          <Route path="/b" element={<Page name="b" to={['/a', '/b/1', '/c']} />} />
          <Route path="/b/1" element={<Page name="b1" to={['/b', '/c']} />} />
          <Route path="/c" element={<Page name="c" to={['/a', '/b']} />} />
        </Routes>
      </PassageHost>
    </MemoryRouter>,
  )
const go = (path: string) => fireEvent.click(screen.getByRole('link', { name: path }))
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const heading = () => screen.getByRole('heading').textContent
/** The last the scene was asked, but for the pages' own news. */
const said = () => events.filter((event) => !/^(page|leaving)/.test(event)).pop()
const last = () => seen[seen.length - 1]

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout', 'Date'] })
  seen = []
  events = []
  reach = (goal) => goal
  there = true
  patience = Infinity
  wakes = true
  reducedNow = false
  window.matchMedia = (() => ({
    get matches() {
      return reducedNow
    },
    addEventListener: (_: string, listener: () => void) => (onReduced = listener),
    removeEventListener: () => (onReduced = undefined),
  })) as never
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  Object.defineProperty(document, 'hidden', { configurable: true, value: false })
})

describe('a passage from one page to another', () => {
  it('has the page there at once, runs beside it, and stops for good', async () => {
    open()
    go('/b')
    expect(heading()).toBe('b')
    expect(seen[0]).toEqual({ p: 0, presence: 1 })
    expect(document.querySelector('[data-motion-passage=above]')).toBeVisible()
    await pass(150)
    expect(last().p).toBeGreaterThan(0.1)
    expect(last().p).toBeLessThan(0.95)
    await pass(1000)
    expect(last().p).toBe(1)
    expect(events.filter((event) => event.startsWith('rest'))).toEqual(['rest 1'])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('turns round where it is, both ways, without a step', async () => {
    open()
    go('/b')
    await pass(200)
    const out = last().p
    go('/a')
    expect(heading()).toBe('a')
    expect(last().p).toBe(out)
    await pass(64)
    const back = last().p
    expect(back).toBeLessThan(out + 0.05)
    act(() => screen.getByRole('link', { name: '/b' }).click())
    expect(last().p).toBe(back)
    await pass(1200)
    expect(last().p).toBe(1)
    // One scene all along, never a jump.
    expect(events.filter((event) => event === 'drop')).toEqual([])
    for (let i = 1; i < seen.length; i += 1) expect(Math.abs(seen[i].p - seen[i - 1].p)).toBeLessThan(0.16)
  })

  it('is caught with the speed it has: it goes on a little before it comes back', async () => {
    open()
    go('/b')
    await pass(120)
    const at = last().p
    go('/a')
    await pass(16)
    expect(last().p).toBeGreaterThan(at)
    await pass(1200)
    expect(last().p).toBe(0)
    expect(said()).toBe('drop')
  })

  it('sets off again from the other page, if the scene has it still', async () => {
    open()
    go('/b')
    await pass(1200)
    seen = []
    go('/a')
    expect(events).toContain('wake')
    expect(seen[0].p).toBe(1)
    await pass(1200)
    expect(last().p).toBe(0)
    expect(vi.getTimerCount()).toBe(0)

    go('/b')
    await pass(1200)
    wakes = false
    seen = []
    go('/a')
    expect(heading()).toBe('a')
    expect(seen).toEqual([])
    expect(said()).toBe('drop')
  })

  it('stands still for a page that takes its time, with no frames, and goes on when it is there', async () => {
    reach = () => 0.5
    open()
    go('/b')
    await pass(5000)
    expect(last().p).toBe(0.5)
    expect(vi.getTimerCount()).toBe(0)
    reach = (goal) => goal
    // The page is drawn again: it says so.
    act(() => screen.getByRole('button').click())
    await pass(1000)
    expect(last().p).toBe(1)
    expect(said()).toBe('rest 1')
  })

  it('gives up after its patience, and fades', async () => {
    reach = () => 0.5
    patience = 300
    open()
    go('/b')
    await pass(3000)
    expect(events).toContain('fade 0')
    expect(events.indexOf('fade ..')).toBeGreaterThan(events.indexOf('fade 0'))
    expect(said()).toBe('rest 1')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('is over at once in another window size, and in a tab nobody looks at', async () => {
    open()
    go('/b')
    await pass(100)
    act(() => void window.dispatchEvent(new Event('resize')))
    expect(said()).toBe('rest 1')
    expect(vi.getTimerCount()).toBe(0)

    go('/a')
    await pass(100)
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(said()).toBe('drop')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not set off in a hidden tab', () => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    open()
    go('/b')
    expect(heading()).toBe('b')
    expect(seen).toEqual([])
  })

  it('waits on a page beside its ends, and is dropped by any other', async () => {
    open()
    go('/b')
    await pass(1200)
    go('/b/1')
    expect(said()).toBe('aside')
    expect(events).not.toContain('drop')
    go('/c')
    expect(events).toContain('drop')
  })

  it('goes out and in again under reduced motion, nothing moving, also when that is chosen on the way', async () => {
    reducedNow = true
    open()
    go('/b')
    await pass(1200)
    // Only ever at an end, and gone while it changes over.
    expect(new Set(seen.map(({ p }) => p))).toEqual(new Set([0, 1]))
    expect(Math.min(...seen.map(({ presence }) => presence))).toBeLessThan(0.2)
    expect(last()).toEqual({ p: 1, presence: 1 })

    reducedNow = false
    go('/a')
    await pass(100)
    expect(last().presence).toBe(1)
    seen = []
    reducedNow = true
    act(() => onReduced?.())
    await pass(1200)
    expect(new Set(seen.map(({ p }) => p)).size).toBeLessThanOrEqual(2)
    expect(last()).toEqual({ p: 0, presence: 1 })
  })

  it('tells the pages that it is on its way, and is told of theirs', async () => {
    open()
    go('/b')
    expect(document.querySelector('main')).toHaveAttribute('data-running')
    await pass(1200)
    expect(document.querySelector('main')).not.toHaveAttribute('data-running')
    expect(events).toContain('leaving a')
    go('/a')
    expect(document.querySelector('main')).toHaveAttribute('data-running')
    expect(events).toContain('page b')
  })
})
