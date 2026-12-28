/**
 * How Murmi's bubble beside a star comes, goes and follows, on a page with a
 * layout: out of its star and back into it, one to one with the map under it,
 * round to the star's other side, and off while the star is out of sight.
 * `motionTravel.test.tsx` has the motion itself.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MurmiBubble } from '@/features/starmap/components/MurmiBubble'
import type { StarOnScreen } from '@/features/starmap/engine/starMapEngine'
import { fakeLayout } from '../fakes/layout'

const [WIDTH, HEIGHT] = [320, 120]
const STAGE = { width: 1200, height: 800 }
let layout: ReturnType<typeof fakeLayout>
let spot: StarOnScreen | null
let moved: () => void
const dismissed = vi.fn()

const bubble = () => document.querySelector<HTMLElement>('[data-first-landing] > aside')!
const at = () => {
  const [, x, y] = /translate\((-?[\d.e-]+)px, (-?[\d.e-]+)px\)/.exec(bubble().style.transform) ?? []
  return { x: Number(x), y: Number(y) }
}
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const star = (x: number, y: number): StarOnScreen => ({ x, y, size: 24 })
/** The map under a finger: the star is elsewhere with the next frame. */
async function pan(to: StarOnScreen | null) {
  spot = to
  act(() => moved())
  await pass(16)
}

beforeEach(() => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as never
  dismissed.mockClear()
  layout = fakeLayout({ '[data-first-landing] > aside': [0, 0, WIDTH, HEIGHT] })
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(WIDTH)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(HEIGHT)
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(STAGE.width)
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(STAGE.height)
  spot = star(400, 200)
  render(
    <div>
      <MurmiBubble
        unitId="u1"
        marker="data-first-landing"
        title="Here"
        ways={({ leave }) => <button type="button" onClick={leave}>Later</button>}
        locate={() => spot}
        watch={(listener) => {
          moved = listener
          return () => {}
        }}
        onDismiss={dismissed}
      />
    </div>,
  )
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  layout.restore()
})

/** Come, and at rest under its star. */
async function standing() {
  await pass(1200)
  expect(bubble()).not.toHaveAttribute('data-motion-travelling')
  expect(bubble().dataset.side).toBe('below')
  return at()
}

describe('coming and going', () => {
  it('comes out of its star, no larger than it, and not before the star has come to rest', async () => {
    await pass(32)
    expect(bubble().style.visibility).toBe('hidden')
    for (let i = 0; i < 20 && bubble().style.visibility === 'hidden'; i++) await pass(16)
    expect(Math.abs(at().x - 388)).toBeLessThan(12)
    expect(Math.abs(at().y - 188)).toBeLessThan(12)
    expect(await standing()).toEqual({ x: 240, y: 242 })
  })

  it('waved away on the way in, it turns round where it is, is no control of the map any more, and tells its parent only once home', async () => {
    await pass(16 * 10)
    const midway = at()
    expect(midway).not.toEqual({ x: 240, y: 242 })
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(at()).toEqual(midway)
    expect(bubble()).not.toHaveAttribute('data-starmap-overlay')
    expect(document.querySelector('[data-leaving]')).not.toBeNull()
    expect(dismissed).not.toHaveBeenCalled()
    await pass(600)
    expect(dismissed).toHaveBeenCalledTimes(1)
    expect(at()).toEqual({ x: 388, y: 188 })
  })

  it('goes home into the star where that is, the map moving meanwhile', async () => {
    await standing()
    fireEvent.click(screen.getByRole('button', { name: 'Later' }))
    await pass(48)
    const before = at()
    // One frame of its way, and all of the map's.
    await pan(star(460, 230))
    expect(at().x - before.x).toBeGreaterThan(60)
    expect(at().x - before.x).toBeLessThan(100)
    await pass(600)
    expect(at()).toEqual({ x: 448, y: 218 })
  })
})

describe('with its star', () => {
  it('under a moving map it keeps the same distance, frame by frame, with no spring behind it', async () => {
    const start = await standing()
    for (let i = 1; i <= 8; i++) {
      await pan(star(400 + 17 * i, 200 + 9 * i))
      expect(at()).toEqual({ x: start.x + 17 * i, y: start.y + 9 * i })
      expect(bubble()).not.toHaveAttribute('data-motion-travelling')
    }
  })

  it('goes round to the star’s other side, rather than be there at once', async () => {
    const start = await standing()
    await pan(star(400, 780))
    expect(bubble().dataset.side).not.toBe('below')
    expect(Math.abs(at().y - start.y)).toBeLessThan(60)
    await pass(1200)
    expect(at().y).toBeGreaterThan(500)
  })

  it('is off quickly with the star out of sight, and back with it, where that is now', async () => {
    await standing()
    await pan(null)
    await pass(200)
    expect(bubble().style.visibility).toBe('hidden')
    expect(dismissed).not.toHaveBeenCalled()
    await pan(star(500, 300))
    expect(at()).toEqual({ x: 340, y: 342 })
    await pass(300)
    expect(bubble().style.visibility).toBe('visible')
    expect(bubble().style.opacity).toBe('')
  })
})
