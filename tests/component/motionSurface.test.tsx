/**
 * `useMotionSurface`, on a small surface of its own that knows nothing of Ask,
 * used both ways: asked to close, it runs home and then has the parent close
 * it; closed by the parent, it sees itself out first (`linger`), as a
 * controlled dialog needs.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useMotionSurface, type MotionRole } from '@/motion'
import { fakeLayout } from '../fakes/layout'

let layout: ReturnType<typeof fakeLayout>
const onClose = vi.fn()
let setOpen: (open: boolean) => void
/** Has another element be the surface. */
let become: (which: string) => void

function reduce(reduced: boolean) {
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes('reduced-motion'), media: query, addEventListener() {}, removeEventListener() {} })) as never
}

function Surface({ role, lead, linger, trigger = true, refuse, portal, entrance }: { role: MotionRole; lead?: 'corner'; linger?: boolean; trigger?: boolean; refuse?: boolean; portal?: boolean; entrance?: boolean }) {
  const [open, set] = useState(false)
  setOpen = set
  const surface = useRef<HTMLDivElement>(null)
  const origin = useRef<HTMLButtonElement>(null)
  const dim = useRef<HTMLDivElement>(null)
  const page = useRef<HTMLDivElement>(null)
  const [typed, setTyped] = useState('')
  const [which, setWhich] = useState('one')
  become = setWhich
  const motion = useMotionSurface({
    role,
    open,
    surface,
    origin,
    backdrop: dim,
    behind: page,
    linger,
    lead,
    entrance,
    onClose: (reason) => {
      onClose(reason)
      if (!refuse) set(false)
    },
  })
  const element = motion.present && (
    <div key={which} ref={surface} role="dialog" data-closing={motion.closing || undefined} {...motion.surfaceProps}>
      <div data-testid="handle" {...motion.dragHandle} />
      <input aria-label="Name" value={typed} onChange={(event) => setTyped(event.target.value)} />
      <button type="button" onClick={() => setTyped('pressed')}>Press</button>
      <button type="button" onClick={motion.requestClose}>Close</button>
    </div>
  )
  return (
    <>
      <div ref={page} data-testid="page">
        {trigger && <button ref={origin} type="button" data-origin onClick={() => set(true)}>Open</button>}
      </div>
      {motion.present && <div ref={dim} data-testid="dim" />}
      {portal ? <Later>{element}</Later> : element}
    </>
  )
}

/** As a dialog library's portal: its content is on the page one render later. */
function Later({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false)
  const mark = useRef<HTMLSpanElement>(null)
  return <span ref={(node) => { mark.current = node; if (node && !ready) setReady(true) }}>{ready && children && createPortal(children, document.body)}</span>
}

const surface = () => screen.queryByRole('dialog')
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const top = () => Number(/inset\((-?[\d.]+)px/.exec(surface()!.style.clipPath)?.[1] ?? 0)

beforeEach(() => {
  onClose.mockClear()
  reduce(false)
  layout = fakeLayout({ '[role=dialog]': [0, 236, 390, 608], '[data-origin]': [12, 764, 366, 46] })
})
afterEach(() => {
  cleanup()
  layout.restore()
  vi.restoreAllMocks()
})

async function opened(props: Parameters<typeof Surface>[0]) {
  render(<Surface {...props} />)
  act(() => setOpen(true))
  await pass(800)
  expect(surface()!.style.clipPath).toBe('')
}

function drag(type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel', clientY: number) {
  fireEvent[type](screen.getByTestId('handle'), { pointerId: 1, clientY })
}

for (const role of ['sheet', 'surface'] as const) {
  describe(`a ${role}`, () => {
    it('opens out of its origin and leaves nothing on itself once open', async () => {
      render(<Surface role={role} />)
      act(() => setOpen(true))
      expect(top()).toBeCloseTo(528, 0)
      await pass(100)
      expect(top()).toBeGreaterThan(0)
      expect(top()).toBeLessThan(528)
      await pass(700)
      expect(surface()!.getAttribute('style') ?? '').toBe('')
      expect(surface()).not.toHaveAttribute('data-motion-moving')
    })

    it('asked to close, goes home first and closes once, however often it is asked', async () => {
      await opened({ role })
      fireEvent.click(screen.getByText('Close'))
      await pass(60)
      expect(surface()).toHaveAttribute('data-closing')
      expect(onClose).not.toHaveBeenCalled()
      // On its way out it takes no press.
      fireEvent.click(screen.getByText('Close'))
      fireEvent.click(screen.getByText('Press'))
      expect(screen.getByLabelText('Name')).toHaveValue('')
      await pass(400)
      expect(onClose).toHaveBeenCalledTimes(1)
      expect(onClose).toHaveBeenCalledWith('arrived')
      expect(surface()).toBeNull()
      expect(screen.getByTestId('page').getAttribute('style') ?? '').toBe('')
    })

    it('closed by the parent, is gone at once', async () => {
      await opened({ role })
      act(() => setOpen(false))
      expect(surface()).toBeNull()
      expect(onClose).not.toHaveBeenCalled()
    })

    it('closed by the parent, sees itself out when it may linger', async () => {
      await opened({ role, linger: true })
      act(() => setOpen(false))
      await pass(60)
      expect(surface()).toHaveAttribute('data-closing')
      expect(top()).toBeGreaterThan(0)
      await pass(400)
      expect(surface()).toBeNull()
      expect(onClose).not.toHaveBeenCalled()
    })

    it('opened again while it sees itself out, turns round from where it is', async () => {
      await opened({ role, linger: true })
      act(() => setOpen(false))
      await pass(90)
      const at = top()
      act(() => setOpen(true))
      expect(Math.abs(top() - at)).toBeLessThan(2)
      await pass(800)
      expect(surface()).not.toHaveAttribute('data-closing')
      expect(surface()!.style.clipPath).toBe('')
    })

    it('asked to close with linger, closes once and is not kept after', async () => {
      await opened({ role, linger: true })
      fireEvent.click(screen.getByText('Close'))
      await pass(400)
      expect(onClose).toHaveBeenCalledTimes(1)
      expect(surface()).toBeNull()
    })

    it('comes back when the parent keeps it open after all', async () => {
      await opened({ role, refuse: true })
      fireEvent.click(screen.getByText('Close'))
      await pass(400)
      expect(onClose).toHaveBeenCalledTimes(1)
      await pass(700)
      expect(surface()!.getAttribute('style') ?? '').toBe('')
      expect(surface()).not.toHaveAttribute('data-closing')
    })

    it('fades and drifts a little when there is no origin, or it is off the screen', async () => {
      const styles = async () => {
        act(() => setOpen(true))
        const { clipPath, opacity, transform } = surface()!.style
        await pass(800)
        fireEvent.click(screen.getByText('Close'))
        await pass(60)
        const leaving = surface()!.style
        expect(leaving.clipPath).toBe('')
        expect(Number(leaving.opacity)).toBeLessThan(1)
        await pass(400)
        expect(surface()).toBeNull()
        return { clipPath, opacity, transform }
      }
      const drift = { clipPath: '', opacity: '0', transform: 'translate(0px, 24px)' }
      const { unmount } = render(<Surface role={role} trigger={false} />)
      expect(await styles()).toEqual(drift)
      unmount()
      layout.boxes['[data-origin]'] = [12, 2000, 366, 46]
      render(<Surface role={role} />)
      expect(await styles()).toEqual(drift)
    })

    it('goes home the plain way when its origin went while it was open', async () => {
      await opened({ role })
      layout.boxes['[data-origin]'] = [0, 0, 0, 0]
      fireEvent.click(screen.getByText('Close'))
      await pass(60)
      expect(surface()!.style.clipPath).toBe('')
      await pass(400)
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('with no layout, opens and closes at once', () => {
      layout.boxes['[role=dialog]'] = [0, 0, 0, 0]
      for (const linger of [false, true]) {
        onClose.mockClear()
        const { unmount } = render(<Surface role={role} linger={linger} />)
        act(() => setOpen(true))
        expect(surface()!.getAttribute('style') ?? '').toBe('')
        fireEvent.click(screen.getByText('Close'))
        expect(onClose).toHaveBeenCalledTimes(1)
        expect(surface()).toBeNull()
        act(() => setOpen(true))
        act(() => setOpen(false))
        expect(surface()).toBeNull()
        unmount()
      }
    })

    it('fades under reduced motion, in a straight line of --motion-reduced', async () => {
      reduce(true)
      render(<Surface role={role} />)
      act(() => setOpen(true))
      expect(surface()!.style.opacity).toBe('0')
      await pass(100)
      expect(Number(surface()!.style.opacity)).toBeGreaterThan(0.35)
      expect(Number(surface()!.style.opacity)).toBeLessThan(0.65)
      expect(surface()!.style.clipPath).toBe('')
      expect(surface()!.style.transform).toBe('')
      expect(screen.getByTestId('page').style.transform).toBe('')
      await pass(200)
      fireEvent.click(screen.getByText('Close'))
      await pass(150)
      expect(surface()).not.toBeNull()
      await pass(100)
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('ends at once when the tab is hidden, and closes when it goes away on the way home', async () => {
      await opened({ role })
      fireEvent.click(screen.getByText('Close'))
      await pass(40)
      const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
      act(() => void document.dispatchEvent(new Event('visibilitychange')))
      expect(onClose).toHaveBeenCalledTimes(1)
      expect(surface()).toBeNull()
      hidden.mockReturnValue(false)

      act(() => setOpen(true))
      await pass(800)
      fireEvent.click(screen.getByText('Close'))
      await pass(40)
      cleanup()
      expect(onClose).toHaveBeenCalledTimes(2)
      expect(onClose).toHaveBeenLastCalledWith('unmounted')
      await pass(600)
      expect(onClose).toHaveBeenCalledTimes(2)
    })
  })
}

it('opens out of its origin from a portal too, before anything is painted', async () => {
  render(<Surface role="surface" linger portal />)
  act(() => setOpen(true))
  await act(async () => {})
  expect(top()).toBeCloseTo(528, 0)
})

it('led by its corner, is carried from the origin and uncovered to the right and below', async () => {
  layout.boxes['[data-origin]'] = [12, 764, 100, 46]
  render(<Surface role="surface" lead="corner" linger />)
  act(() => setOpen(true))
  expect(surface()!.style.transform.trim()).toBe('translate(12px, 528px)')
  expect(surface()!.style.clipPath).toMatch(/^inset\(0px 290px 562px 0px /)
  await pass(100)
  // Its corners stay round: no room for a shadow while two sides are still cut.
  expect(surface()!.style.clipPath).toMatch(/^inset\(0px /)
  expect(surface()).toHaveAttribute('data-motion-moving', 'corner')
  await pass(700)
  expect(surface()!.getAttribute('style') ?? '').toBe('')
})

it('goes on from the same progress when another element becomes the surface under way', async () => {
  render(<Surface role="surface" linger />)
  act(() => setOpen(true))
  await pass(800)
  const first = surface()
  act(() => setOpen(false))
  await pass(90)
  const at = top()
  act(() => {
    become('another')
    setOpen(true)
  })
  expect(surface()).not.toBe(first)
  expect(Math.abs(top() - at)).toBeLessThan(2)
  await pass(800)
  expect(surface()!.getAttribute('style') ?? '').toBe('')
})

it('follows a change of its size under way, in a portal too', async () => {
  const watched: { element: Element; tell: () => void }[] = []
  const real = globalThis.ResizeObserver
  globalThis.ResizeObserver = class {
    constructor(private readonly tell: () => void) {}
    observe(element: Element) { watched.push({ element, tell: this.tell }) }
    unobserve() {}
    disconnect() {}
  } as never
  try {
    render(<Surface role="surface" linger portal />)
    act(() => setOpen(true))
    await pass(100)
    const at = top()
    layout.boxes['[role=dialog]'] = [0, 36, 390, 808]
    watched.filter(({ element }) => element === surface()).forEach(({ tell }) => tell())
    expect(top()).toBeGreaterThan(at + 40)
  } finally {
    globalThis.ResizeObserver = real
  }
})

describe('dragging a sheet', () => {
  it('follows the finger one to one, with the dim and the page behind', async () => {
    await opened({ role: 'sheet' })
    drag('pointerDown', 250)
    drag('pointerMove', 382)
    expect(top()).toBeCloseTo(132, 6)
    expect(Number(screen.getByTestId('dim').style.opacity)).toBeCloseTo(0.75, 6)
    expect(screen.getByTestId('page').style.transform).toBe('scale(0.97)')
  })

  it('goes back from a short drag and closes past a quarter', async () => {
    await opened({ role: 'sheet' })
    drag('pointerDown', 250)
    drag('pointerMove', 350)
    await pass(200)
    drag('pointerUp', 350)
    await pass(800)
    expect(onClose).not.toHaveBeenCalled()
    expect(surface()!.getAttribute('style') ?? '').toBe('')

    drag('pointerDown', 250)
    drag('pointerMove', 420)
    await pass(200)
    drag('pointerUp', 420)
    expect(surface()).not.toBeNull()
    await pass(500)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('can be caught on its way out without a jump, and is whole again', async () => {
    await opened({ role: 'sheet' })
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'half a thought' } })
    fireEvent.click(screen.getByText('Close'))
    await pass(60)
    const at = top()
    drag('pointerDown', 500)
    await pass(100)
    expect(top()).toBe(at)
    drag('pointerMove', 496)
    expect(top()).toBeCloseTo(at - 4, 6)
    expect(surface()).not.toHaveAttribute('data-closing')
    drag('pointerMove', 300)
    await pass(200)
    drag('pointerUp', 300)
    await pass(800)
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Name')).toHaveValue('half a thought')
    fireEvent.click(screen.getByText('Press'))
    expect(screen.getByLabelText('Name')).toHaveValue('pressed')
  })

  it('only pressed on its way out, goes on', async () => {
    await opened({ role: 'sheet' })
    fireEvent.click(screen.getByText('Close'))
    await pass(60)
    drag('pointerDown', 500)
    drag('pointerUp', 500)
    await pass(500)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('can be caught while it opens', async () => {
    render(<Surface role="sheet" />)
    act(() => setOpen(true))
    await pass(100)
    const at = top()
    drag('pointerDown', 500)
    drag('pointerMove', 505)
    expect(top()).toBeCloseTo(at + 5, 6)
  })

  it('still follows the finger under reduced motion, and fades from there', async () => {
    reduce(true)
    await opened({ role: 'sheet' })
    drag('pointerDown', 250)
    drag('pointerMove', 450)
    expect(surface()!.style.transform.trim()).toBe('translate(0px, 200px)')
    await pass(200)
    drag('pointerUp', 450)
    await pass(100)
    expect(surface()!.style.transform.trim()).toBe('translate(0px, 200px)')
    expect(Number(surface()!.style.opacity)).toBeLessThan(1)
    await pass(200)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

it('names no product in the motion layer, and imports no feature', async () => {
  const files = import.meta.glob('/src/motion/*.{ts,tsx,css}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  expect(Object.keys(files).length).toBeGreaterThan(5)
  for (const [path, text] of Object.entries(files)) {
    expect(text, path).not.toMatch(/@\/features|\bAsk\b|[Cc]omposer|[Ss]tar ?map|[Cc]onstellation/)
  }
})

describe('one with no entrance of the motion’s', () => {
  // jsdom has no animations of its own: one the surface's CSS would be playing.
  const cancel = vi.fn()
  beforeEach(() => {
    cancel.mockClear()
    Element.prototype.getAnimations = function (this: Element) {
      return this.matches('[role=dialog]') ? [{ cancel, effect: { getComputedTiming: () => ({ progress: 0.5 }) } } as unknown as Animation] : []
    }
  })
  afterEach(() => void Reflect.deleteProperty(Element.prototype, 'getAnimations'))

  it.each(['sheet', 'surface'] as const)('a %s is there at once, its own CSS entrance let run, and still goes home', async (role) => {
    render(<Surface role={role} entrance={false} />)
    act(() => setOpen(true))
    expect(cancel).not.toHaveBeenCalled()
    expect(surface()!.getAttribute('style') ?? '').toBe('')
    // Where the page steps back, it is back from the start.
    expect(screen.getByTestId('page').style.transform).toBe(role === 'sheet' ? 'scale(0.96)' : '')

    fireEvent.click(screen.getByText('Close'))
    expect(cancel).toHaveBeenCalled()
    await pass(60)
    expect(top()).toBeGreaterThan(20)
    await pass(500)
    expect(surface()).toBeNull()
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
