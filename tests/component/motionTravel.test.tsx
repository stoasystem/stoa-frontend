/**
 * `useTravellingSurface` and `MotionSwap`: one surface that goes from place to
 * place, sent elsewhere at any point, on a page with a layout.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { MotionGlide, MotionSwap, settledBox, useTravellingSurface } from '@/motion'
import { fakeLayout } from '../fakes/layout'

let layout: ReturnType<typeof fakeLayout>
let travel: ReturnType<typeof useTravellingSurface>['traveller']
let say: (id: string) => void

function reduce(reduced: boolean) {
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes('reduced-motion'), media: query, addEventListener() {}, removeEventListener() {} })) as never
}

function Bubble({ id }: { id: string }) {
  const { surfaceRef, traveller } = useTravellingSurface({ role: 'companion' })
  travel = traveller
  return (
    <>
      <button type="button" data-star style={{ borderTopLeftRadius: 22 }} />
      <div ref={surfaceRef} data-testid="bubble">
        <div data-motion-plate="top" />
        <div data-motion-plate="end" />
        <div data-motion-part="words"><MotionSwap id={id}><p>{id}</p></MotionSwap></div>
        <div data-motion-part="end" data-testid="end" />
      </div>
    </>
  )
}

const bubble = () => screen.getByTestId('bubble')
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const at = () => {
  const [, x, y] = /translate\((-?[\d.e-]+)px, (-?[\d.e-]+)px\)/.exec(bubble().style.transform) ?? []
  return { x: Number(x), y: Number(y) }
}
const star = () => document.querySelector('[data-star]')
/** The px a frame moves it, now. */
async function step() {
  const from = at().x
  await pass(16)
  return at().x - from
}

beforeEach(() => {
  reduce(false)
  layout = fakeLayout({ '[data-testid=bubble]': [0, 0, 360, 120], '[data-star]': [10, 700, 44, 44], '[data-motion-part=words]': [0, 0, 300, 60] })
  const { rerender } = render(<Bubble id="one" />)
  say = (id) => rerender(<Bubble id={id} />)
})
afterEach(() => {
  cleanup()
  layout.restore()
  vi.restoreAllMocks()
})

async function standing(left = 100, top = 100) {
  act(() => travel.to({ left, top }))
  await pass(900)
  expect(at()).toEqual({ x: left, y: top })
}

describe('coming and going', () => {
  it('is not seen until it has a place, then grows out of its origin and leaves nothing on itself', async () => {
    expect(bubble().style.visibility).toBe('hidden')
    act(() => travel.to({ left: 300, top: 200 }, { origin: star() }))
    expect(at()).toEqual({ x: 10, y: 700 })
    expect(bubble().style.clipPath).toMatch(/^inset\(0px 316px 76px 0px/)
    await pass(120)
    expect(at().x).toBeGreaterThan(20)
    expect(at().x).toBeLessThan(290)
    await pass(900)
    expect(at()).toEqual({ x: 300, y: 200 })
    expect(bubble().style.clipPath).toBe('')
    expect(bubble().style.opacity).toBe('')
    expect(bubble()).not.toHaveAttribute('data-motion-travelling')
  })

  it('laid out once more before its first frame, it still sets out from its origin', async () => {
    act(() => travel.to({ left: 300, top: 200 }, { origin: star() }))
    layout.boxes['[data-testid=bubble]'] = [0, 0, 300, 150]
    act(() => travel.refresh())
    expect(at()).toEqual({ x: 10, y: 700 })
    expect(bubble().style.clipPath).toMatch(/^inset\(0px 256px 106px 0px/)
    await pass(900)
    expect(at()).toEqual({ x: 300, y: 200 })
  })

  it('goes home into the star, and says so once; called back on the way, it turns round and never says so', async () => {
    await standing(300, 200)
    const done = vi.fn()
    act(() => travel.home(star(), done))
    await pass(100)
    const midway = at()
    act(() => travel.to({ left: 300, top: 200 }))
    expect(at()).toEqual(midway)
    await pass(900)
    expect(at()).toEqual({ x: 300, y: 200 })
    expect(done).not.toHaveBeenCalled()
    act(() => travel.home(star(), done))
    await pass(900)
    expect(done).toHaveBeenCalledTimes(1)
    expect(at()).toEqual({ x: 10, y: 700 })
    expect(bubble().style.visibility).toBe('hidden')
  })

  it('goes home to where what it goes into will be, if that is on its way elsewhere itself', async () => {
    await standing(300, 200)
    // Scrolled by hand for the new `id`, before it is measured: laid out at 700, seen at 640 a moment longer.
    const place = (id: string) => <MotionGlide id={id} role="room" data-goal settle={id === 'on' ? () => { layout.boxes['[data-goal]'] = [10, 700, 44, 44] } : undefined}>here</MotionGlide>
    layout.boxes['[data-goal]'] = [10, 640, 44, 44]
    const { rerender, container } = render(place('off'))
    rerender(place('on'))
    const goal = container.querySelector<HTMLElement>('[data-goal]')!
    expect(goal.style.transform).toBe('translate(0px, -60px)')
    // This page's layout knows no transform; a browser's box is where it is seen.
    layout.boxes['[data-goal]'] = [10, 640, 44, 44]
    act(() => travel.home(goal, vi.fn()))
    await pass(900)
    expect(at()).toEqual({ x: 10, y: 700 })
  })

  it('going home into a pill (its radius as good as endless), its corners never swell past half of that', async () => {
    ;(star() as HTMLElement).style.borderTopLeftRadius = '9999px'
    await standing()
    act(() => travel.home(star(), () => {}))
    for (let ms = 0; ms < 160; ms += 16) {
      await pass(16)
      const [, round] = /round ([\d.]+)px/.exec(bubble().style.clipPath) ?? []
      if (round) expect(Number(round)).toBeLessThanOrEqual(22 + 40)
    }
  })

  it('with nothing to go into it fades where it is, a little lower', async () => {
    await standing(300, 200)
    act(() => travel.home(null, () => {}))
    await pass(100)
    expect(Number(bubble().style.opacity)).toBeLessThan(1)
    expect(at().x).toBe(300)
    await pass(900)
    expect(at().y).toBe(224)
  })
})

describe('from place to place', () => {
  it('sent elsewhere midway it goes on from where it is, at the speed it has', async () => {
    await standing(100, 100)
    act(() => travel.to({ left: 900, top: 100 }))
    await pass(96)
    const speed = await step()
    expect(speed).toBeGreaterThan(20)
    const here = at()
    act(() => travel.to({ left: 100, top: 100 }))
    expect(at()).toEqual(here)
    // Still going the old way, a little slower; then it turns, frame by frame.
    let last = await step()
    expect(last).toBeGreaterThan(0)
    expect(last).toBeLessThan(speed)
    for (let i = 0; i < 40; i++) {
      const now = await step()
      expect(Math.abs(now - last)).toBeLessThan(speed)
      last = now
    }
    await pass(400)
    expect(at()).toEqual({ x: 100, y: 100 })
  })

  it('is one move: never back, never past its place', async () => {
    await standing(100, 100)
    act(() => travel.to({ left: 900, top: 500 }))
    let last = 100
    for (let i = 0; i < 60; i++) {
      await pass(16)
      expect(at().x).toBeGreaterThanOrEqual(last)
      expect(at().x).toBeLessThanOrEqual(900)
      last = at().x
    }
    expect(last).toBe(900)
  })

  it('longer words have their room at once, its lower edge staying where it stands over something', async () => {
    act(() => travel.to({ left: 100, top: 500 }, { up: true }))
    await pass(900)
    layout.boxes['[data-testid=bubble]'] = [0, 0, 360, 160]
    act(() => say('two'))
    // Nothing jumps: its foot is still where it was, and rises from there.
    expect(at().y).toBe(500)
    expect(screen.getByTestId('end').style.transform).toBe('translateY(-40px)')
    await pass(900)
    expect(at()).toEqual({ x: 100, y: 460 })
    expect(screen.getByTestId('end').style.transform).toBe('')
  })

  it('shorter words leave its height until it sets out', async () => {
    await standing()
    layout.boxes['[data-testid=bubble]'] = [0, 0, 360, 90]
    act(() => say('two'))
    await pass(300)
    expect(screen.getByTestId('end').style.transform).toBe('translateY(30px)')
    act(() => travel.to({ left: 300, top: 100 }))
    await pass(900)
    expect(screen.getByTestId('end').style.transform).toBe('')
  })
})

/** What stands up out of its ground (Murmi's head) has its room in the surface: the plates begin that far down. */
describe('with its ground beginning lower than it does', () => {
  const HEAD = 38
  const plate = (half: 'top' | 'end') => bubble().querySelector<HTMLElement>(`[data-motion-plate="${half}"]`)!
  /** From the surface's top: where a plate is seen, as it is laid out, moved and cut. */
  const seen = (half: 'top' | 'end') => {
    const { height, clipPath, transform } = plate(half).style
    const [top, , bottom] = /inset\(([^)]*)\)/.exec(clipPath)![1].split(' ').map(Number.parseFloat)
    const from = HEAD + (Number(/translateY\((-?[\d.]+)px\)/.exec(transform)?.[1]) || 0)
    return { top: from + top, foot: from + Number.parseFloat(height) - (bottom ?? top) }
  }

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
      return this.hasAttribute('data-motion-plate') ? HEAD : 0
    })
  })

  it('the room is part of its size, and of the place it has', async () => {
    await standing(300, 200)
    expect(travel.size).toEqual({ width: 360, height: 120 })
    expect(travel.place).toEqual({ left: 300, top: 200, width: 360, height: 120 })
  })

  it('on its way the two halves meet, and end where the surface does', async () => {
    act(() => travel.to({ left: 300, top: 200 }, { origin: star() }))
    await pass(120)
    expect(plate('top').style.height).toBe('82px')
    expect(seen('top').foot).toBe(seen('end').top)
    // The cut leaves the shadow its room under the foot.
    expect(seen('end').foot - 40).toBe(120)
  })

  it('growing for longer words, its foot goes from the old height to the new', async () => {
    await standing()
    layout.boxes['[data-testid=bubble]'] = [0, 0, 360, 160]
    act(() => say('two'))
    expect(seen('end').foot - 40).toBe(120)
    expect(seen('top').foot).toBe(seen('end').top)
    await pass(80)
    expect(seen('end').foot - 40).toBeGreaterThan(120)
    expect(seen('end').foot - 40).toBeLessThan(160)
    await pass(900)
    expect(plate('end').style.transform).toBe('')
  })
})

describe('with reduced motion', () => {
  it('it is at its new place at once and comes up there in 200 ms; nothing travels, nothing is cut', async () => {
    cleanup()
    reduce(true)
    render(<Bubble id="one" />)
    act(() => travel.to({ left: 300, top: 200 }, { origin: star() }))
    for (const place of [{ left: 300, top: 200 }, { left: 700, top: 400 }]) {
      act(() => travel.to(place))
      expect(at()).toEqual({ x: place.left, y: place.top })
      expect(Number(bubble().style.opacity)).toBe(0)
      expect(bubble().style.clipPath).toBe('none')
      await pass(100)
      expect(at()).toEqual({ x: place.left, y: place.top })
      expect(Number(bubble().style.opacity)).toBeCloseTo(0.5, 0)
      await pass(150)
      expect(bubble().style.opacity).toBe('')
    }
    act(() => travel.home(star(), () => {}))
    await pass(100)
    expect(at()).toEqual({ x: 700, y: 400 })
  })
})

describe('what it says', () => {
  it('changes in its place: the old one out of reach at once, and gone; asked for again on its way out, the same one comes back', async () => {
    const one = screen.getByText('one')
    act(() => say('two'))
    expect(one.closest('[inert]')).not.toBeNull()
    expect(screen.getByText('two').closest('[inert]')).toBeNull()
    await pass(50)
    act(() => say('one'))
    expect(screen.getByText('one')).toBe(one)
    expect(one.closest('[inert]')).toBeNull()
    await pass(900)
    expect(screen.queryByText('two')).toBeNull()
    expect(one.parentElement!.style.opacity).toBe('')
  })
})

/** One that stands by something: a star drawn on a canvas, a control, or in the middle of a card. */
function Companion({ linger, room }: { linger?: 'copy'; room?: boolean }) {
  const { surfaceRef, traveller } = useTravellingSurface({ role: 'companion', linger })
  travel = traveller
  const own = <div ref={surfaceRef} data-testid="bubble" />
  return room ? <div data-motion-room data-testid="room" style={{ marginBottom: -12 }}>{own}</div> : own
}

describe('beside something that moves', () => {
  const place = { left: 300, top: 200 }
  const spot = { left: 100, top: 400, width: 20, height: 20, radius: 10 }

  it('comes out of a place on a canvas, as round as what is there, and goes back into it', async () => {
    act(() => travel.to(place, { origin: spot }))
    expect(at()).toEqual({ x: 100, y: 400 })
    expect(bubble().style.clipPath).toMatch(/^inset\(0px 340px 100px 0px round 10px/)
    await pass(900)
    act(() => travel.home(spot, () => {}))
    await pass(900)
    expect(at()).toEqual({ x: 100, y: 400 })
  })

  it('follows one to one at rest, with nothing left on it', async () => {
    await standing(300, 200)
    act(() => travel.follow({ left: 337, top: 190 }, { by: 38.3 }))
    expect(at()).toEqual({ x: 337, y: 190 })
    expect(bubble()).not.toHaveAttribute('data-motion-travelling')
  })

  it('follows one to one while it is still coming: what it had left to go is as far as before', async () => {
    act(() => travel.to(place, { origin: spot }))
    await pass(96)
    const before = at()
    act(() => travel.follow({ left: 350, top: 170 }, { by: 60 }))
    expect(at().x).toBeCloseTo(before.x + 50, 6)
    expect(at().y).toBeCloseTo(before.y - 30, 6)
    await pass(900)
    expect(at()).toEqual({ x: 350, y: 170 })
  })

  it('to a place further off than what it stands by has moved, it travels', async () => {
    await standing(300, 200)
    act(() => travel.follow({ left: 700, top: 200 }, { by: 5 }))
    expect(at()).toEqual({ x: 300, y: 200 })
    await pass(100)
    expect(at().x).toBeGreaterThan(300)
    expect(at().x).toBeLessThan(700)
    await pass(900)
    expect(at()).toEqual({ x: 700, y: 200 })
  })

  it('what it stands by out of sight, it is off within 200 ms where it is; there again, so is it, where that is now', async () => {
    await standing(300, 200)
    act(() => travel.vanish())
    expect(travel.place).toBeNull()
    await pass(50)
    expect(Number(bubble().style.opacity)).toBeLessThan(0.7)
    act(() => travel.shift(-20, 0))
    expect(at()).toEqual({ x: 280, y: 200 })
    await pass(150)
    expect(bubble().style.visibility).toBe('hidden')
    act(() => travel.to({ left: 500, top: 200 }, { back: true }))
    expect(at()).toEqual({ x: 500, y: 200 })
    await pass(50)
    expect(Number(bubble().style.opacity)).toBeGreaterThan(0.3)
    await pass(900)
    expect(bubble().style.opacity).toBe('')
  })

  it('is measured where it is going, and not at all on its way out', async () => {
    act(() => travel.to(place, { origin: spot }))
    // The fake page does not know of transforms: what is measured of it is where it is drawn now.
    layout.boxes['[data-testid=bubble]'] = [at().x, at().y, 360, 120]
    expect(settledBox(bubble())).toMatchObject({ left: 300, top: 200, width: 360, height: 120 })
    act(() => travel.home(spot, () => {}))
    expect(settledBox(bubble())).toBeNull()
  })
})

describe('taken off the page while it is up', () => {
  const copies = () => document.querySelectorAll<HTMLElement>('[data-motion-copy]')

  async function up(linger: 'copy' | undefined, around: (own: ReactNode) => ReactNode = (own) => own) {
    cleanup()
    const page = (shown: boolean) => <div data-surface="sky"><button type="button" data-star />{around(shown && <Companion linger={linger} />)}</div>
    const view = render(page(true))
    act(() => travel.to({ left: 300, top: 200 }, { origin: star() }))
    await pass(900)
    return { off: () => act(async () => view.rerender(page(false))), gone: () => act(async () => view.rerender(<p />)) }
  }

  it('is gone at once; asked to linger, a copy out of reach goes back into what it came out of', async () => {
    await (await up(undefined)).off()
    expect(copies()).toHaveLength(0)
    await (await up('copy')).off()
    expect(copies()).toHaveLength(1)
    expect(copies()[0].inert).toBe(true)
    await pass(100)
    expect(copies()[0].style.transform).toMatch(/^translate\((1\d\d|2\d\d)\./)
    await pass(900)
    expect(copies()).toHaveLength(0)
  })

  it('goes with its page, and with whatever has a copy of its own', async () => {
    await (await up('copy')).gone()
    expect(copies()).toHaveLength(0)
  })
})

describe('among what stands round it', () => {
  it('its room opens and shuts with it, the gap included, and stays while it is only out of sight', async () => {
    cleanup()
    render(<><button type="button" data-star /><Companion room /></>)
    const room = () => Number.parseFloat(screen.getByTestId('room').style.height)
    expect(room()).toBe(0)
    act(() => travel.to({ left: 0, top: 0 }, { origin: star() }))
    let last = room()
    for (let i = 0; i < 12; i++) {
      await pass(16)
      expect(room()).toBeGreaterThan(last)
      expect(room() - last).toBeLessThan(20)
      last = room()
    }
    await pass(900)
    expect(room()).toBe(132)
    act(() => travel.vanish())
    await pass(400)
    expect(room()).toBe(132)
    act(() => travel.to({ left: 0, top: 0 }, { back: true }))
    await pass(400)
    const done = vi.fn()
    act(() => travel.home(star(), done))
    await pass(100)
    expect(room()).toBeLessThan(132)
    expect(room()).toBeGreaterThan(0)
    await pass(900)
    expect(done).toHaveBeenCalledTimes(1)
    expect(room()).toBe(0)
  })

  it('what of it stands over its room is not the room\'s', async () => {
    cleanup()
    render(<><button type="button" data-star /><Companion room /></>)
    Object.defineProperty(bubble(), 'offsetTop', { configurable: true, get: () => -38 })
    act(() => travel.to({ left: 0, top: 0 }, { origin: star() }))
    await pass(900)
    expect(Number.parseFloat(screen.getByTestId('room').style.height)).toBe(132 - 38)
  })
})
