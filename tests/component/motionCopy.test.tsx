/**
 * What menus, panels and the phone's low sheet ask of `src/motion`: a surface
 * that is gone the moment it closes and leaves a copy to see itself out, one
 * that a key opens and closes at once, and a sheet with two heights.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode, useRef, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useMotionSurface, type MotionRole } from '@/motion'
import { fakeLayout } from '../fakes/layout'

let layout: ReturnType<typeof fakeLayout>
const onClose = vi.fn()
const onTap = vi.fn()
let setOpen: (open: boolean) => void

function reduce(reduced: boolean) {
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes('reduced-motion'), media: query, addEventListener() {}, removeEventListener() {} })) as never
}
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const copies = () => document.querySelectorAll<HTMLElement>('[data-motion-copy]')
const point = () => fireEvent.pointerDown(document.body)
const key = () => fireEvent.keyDown(document.body, { key: 'x' })

beforeEach(() => {
  onClose.mockClear()
  onTap.mockClear()
  reduce(false)
  layout = fakeLayout({
    '[data-scrim]': [0, 0, 390, 844],
    '[data-low-sheet]': [12, 678, 366, 76],
    '[data-panel], [role=menu], [data-motion-copy]': [100, 60, 260, 300],
    '[data-opener]': [330, 10, 30, 30],
  })
  point()
})
afterEach(() => {
  cleanup()
  layout.restore()
  vi.restoreAllMocks()
})

function Panel({ role = 'surface', lead, placedLate }: { role?: MotionRole; lead?: 'corner'; placedLate?: boolean }) {
  const [open, set] = useState(false)
  setOpen = set
  const origin = useRef<HTMLButtonElement>(null)
  const scrim = useRef<HTMLDivElement>(null)
  const motion = useMotionSurface({ role, lead, open, origin, backdrop: scrim, linger: 'copy', placedLate, onClose: () => {} })
  return (
    <section data-around>
      <button ref={origin} type="button" data-opener>Open</button>
      {open && (
        <div>
          <div ref={scrim} data-scrim />
          <div ref={motion.surfaceRef} id="panel" role="dialog" data-panel>
            <button type="button" id="inside">Inside</button>
          </div>
        </div>
      )}
    </section>
  )
}

describe('a surface that leaves as a copy', () => {
  it('is gone at once, and a copy nobody can reach goes home from where it was', async () => {
    render(<Panel />)
    act(() => setOpen(true))
    await pass(800)
    expect(screen.getByRole('dialog').getAttribute('style') ?? '').toBe('')
    act(() => setOpen(false))
    expect(screen.queryByRole('dialog', { hidden: true })).toBeNull()
    await pass(0)
    const [scrim, copy] = copies()
    expect(copies()).toHaveLength(2)
    expect(scrim.hasAttribute('data-scrim')).toBe(true)
    expect(copy.inert).toBe(true)
    expect(copy).toHaveAttribute('aria-hidden', 'true')
    expect(document.querySelector('#panel, #inside')).toBeNull()
    // In the nearest place that is still there, for the styles it has from around it.
    expect(copy.parentElement).toHaveAttribute('data-around')
    expect(copy.style.width).toBe('260px')
    await pass(60)
    expect(copy.style.clipPath).toMatch(/^inset/)
    expect(Number(scrim.style.opacity)).toBeLessThan(1)
    await pass(600)
    expect(copies()).toHaveLength(0)
  })

  it('opened again on the way, goes on from there, and pressed on and on ends as it was asked last', async () => {
    render(<Panel />)
    act(() => setOpen(true))
    await pass(800)
    act(() => setOpen(false))
    await pass(60)
    const right = (element: HTMLElement) => Number(/inset\(\S+ (-?[\d.]+)px/.exec(element.style.clipPath)?.[1])
    const bottom = (element: HTMLElement) => Number(/inset\(\S+ \S+ (-?[\d.]+)px/.exec(element.style.clipPath)?.[1])
    const at = bottom(copies()[1])
    expect(at).toBeGreaterThan(20)
    act(() => setOpen(true))
    expect(copies()).toHaveLength(0)
    expect(bottom(screen.getByRole('dialog'))).toBeCloseTo(at, 0)
    expect(right(screen.getByRole('dialog'))).not.toBeNaN()
    for (let k = 0; k < 6; k += 1) {
      act(() => setOpen(k % 2 === 1))
      await pass(30)
      expect(document.querySelectorAll('[data-motion-moving]')).toHaveLength(1)
    }
    await pass(800)
    expect(screen.getByRole('dialog').getAttribute('style') ?? '').toBe('')
    expect(copies()).toHaveLength(0)
  })

  it('fades under reduced motion, goes with its component, and leaves none in strict mode', async () => {
    reduce(true)
    const view = render(<StrictMode><Panel /></StrictMode>)
    act(() => setOpen(true))
    await pass(300)
    expect(copies()).toHaveLength(0)
    act(() => setOpen(false))
    await pass(100)
    expect(copies()[1].style.clipPath).toBe('')
    expect(Number(copies()[1].style.opacity)).toBeGreaterThan(0.2)
    expect(Number(copies()[1].style.opacity)).toBeLessThan(0.8)
    view.unmount()
    expect(copies()).toHaveLength(0)
  })

  it.each(['200ms', '.2s'])('takes the time of that fade as the build may write it: %s', async (time) => {
    reduce(true)
    document.documentElement.style.setProperty('--motion-reduced', time)
    render(<Panel />)
    act(() => setOpen(true))
    await pass(100)
    const half = Number(screen.getByRole('dialog').style.opacity)
    document.documentElement.style.removeProperty('--motion-reduced')
    expect(half).toBeGreaterThan(0.3)
    expect(half).toBeLessThan(0.7)
  })

  it('measured late, closed before it was ever seen: leaves nothing', async () => {
    render(<Panel placedLate />)
    act(() => setOpen(true))
    act(() => setOpen(false))
    await pass(100)
    expect(copies()).toHaveLength(0)
  })

  it('is out of the way of the pointer until it is off what opened it', async () => {
    render(<Panel lead="corner" />)
    act(() => setOpen(true))
    expect(screen.getByRole('dialog')).toHaveAttribute('data-motion-passing')
    await pass(800)
    expect(screen.getByRole('dialog')).not.toHaveAttribute('data-motion-passing')
  })

  it('a `menu` opens and closes at once with a key, a `surface` does not', async () => {
    const view = render(<Panel role="menu" />)
    key()
    act(() => setOpen(true))
    expect(screen.getByRole('dialog')).not.toHaveAttribute('data-motion-moving')
    act(() => setOpen(false))
    await pass(0)
    expect(copies()).toHaveLength(0)
    point()
    act(() => setOpen(true))
    expect(screen.getByRole('dialog')).toHaveAttribute('data-motion-moving')
    view.unmount()
    render(<Panel />)
    key()
    act(() => setOpen(true))
    expect(screen.getByRole('dialog')).toHaveAttribute('data-motion-moving')
  })
})

it('a menu item acts, and focus is back, while the menu is still to be seen going', async () => {
  const chosen = vi.fn()
  render(
    <DropdownMenu>
      <DropdownMenuTrigger data-opener>More</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onSelect={chosen}>Archive</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>,
  )
  fireEvent.pointerDown(screen.getByRole('button', { name: 'More' }), { button: 0, ctrlKey: false })
  await pass(400)
  expect(screen.getByRole('menu').getAttribute('data-motion-moving')).toBeNull()
  fireEvent.click(screen.getByRole('menuitem', { name: 'Archive' }))
  expect(chosen).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('menu')).toBeNull()
  await pass(8)
  expect(copies()).toHaveLength(1)
  expect(screen.getByRole('button', { name: 'More' })).toHaveFocus()
  await pass(400)
  expect(copies()).toHaveLength(0)
})

function LowSheet() {
  const [open, set] = useState(false)
  setOpen = set
  const [at, setAt] = useState<'low' | 'high'>('low')
  const motion = useMotionSurface({
    role: 'sheet',
    open,
    origin: 'bottom',
    linger: 'copy',
    levels: { low: 76, high: 276, at, onSettle: setAt },
    onClose: (reason) => {
      onClose(reason)
      set(false)
    },
  })
  return open ? (
    <div ref={motion.surfaceRef} data-low-sheet data-at={at}>
      <div data-testid="handle" {...motion.dragHandle} onClick={onTap}>
        <button type="button">Name</button>
      </div>
    </div>
  ) : null
}

describe('a sheet with two heights', () => {
  const sheet = () => document.querySelector<HTMLElement>('[data-low-sheet]:not([data-motion-copy])')
  const height = () => Number.parseFloat(sheet()!.style.height)
  const drag = (type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel', clientY: number) =>
    fireEvent[type](screen.getByRole('button', { name: 'Name' }), { pointerId: 1, clientY })
  async function opened() {
    render(<LowSheet />)
    act(() => setOpen(true))
    expect(height()).toBe(0)
    await pass(100)
    expect(height()).toBeGreaterThan(0)
    expect(height()).toBeLessThan(76)
    await pass(700)
    expect(sheet()!.getAttribute('style') ?? '').toBe('')
  }

  it('follows the finger between them, by its button too, and settles where it is let go', async () => {
    await opened()
    drag('pointerDown', 700)
    drag('pointerMove', 640)
    expect(height()).toBe(136)
    drag('pointerMove', 100)
    expect(height()).toBe(276)
    drag('pointerMove', 590)
    await pass(200)
    drag('pointerUp', 590)
    expect(sheet()!.dataset.at).toBe('high')
    // The click a browser sends after it is no tap.
    fireEvent.click(screen.getByRole('button', { name: 'Name' }))
    expect(onTap).not.toHaveBeenCalled()
    await pass(40)
    expect(height()).toBeGreaterThan(186)
    expect(height()).toBeLessThan(276)
    await pass(600)
    expect(sheet()!.getAttribute('style') ?? '').toBe('')
  })

  it('a wobble is a tap, and one cancelled goes back', async () => {
    await opened()
    drag('pointerDown', 700)
    drag('pointerMove', 704)
    drag('pointerUp', 704)
    fireEvent.click(screen.getByRole('button', { name: 'Name' }))
    expect(onTap).toHaveBeenCalledTimes(1)
    drag('pointerDown', 700)
    drag('pointerMove', 500)
    drag('pointerCancel', 500)
    await pass(600)
    expect(sheet()!.dataset.at).toBe('low')
    expect(sheet()!.getAttribute('style') ?? '').toBe('')
  })

  it('from the lower one a little further comes back, and further still closes, once', async () => {
    await opened()
    drag('pointerDown', 700)
    drag('pointerMove', 720)
    expect(height()).toBeCloseTo(56, 6)
    await pass(200)
    drag('pointerUp', 720)
    await pass(600)
    expect(onClose).not.toHaveBeenCalled()
    expect(sheet()!.getAttribute('style') ?? '').toBe('')
    drag('pointerDown', 700)
    drag('pointerMove', 750)
    await pass(200)
    drag('pointerUp', 750)
    await pass(600)
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledWith('arrived')
    expect(sheet()).toBeNull()
    expect(copies()).toHaveLength(0)
  })

  it('flicked down from the higher one it stops at the lower; closed by the parent, a copy goes', async () => {
    await opened()
    drag('pointerDown', 700)
    drag('pointerMove', 500)
    await pass(200)
    drag('pointerUp', 500)
    await pass(600)
    expect(sheet()!.dataset.at).toBe('high')
    drag('pointerDown', 500)
    await pass(16)
    drag('pointerMove', 520)
    await pass(16)
    drag('pointerMove', 560)
    drag('pointerUp', 560)
    expect(sheet()!.dataset.at).toBe('low')
    await pass(600)
    act(() => setOpen(false))
    expect(sheet()).toBeNull()
    await pass(40)
    expect(Number.parseFloat(copies()[0].style.height)).toBeLessThan(76)
    await pass(600)
    expect(copies()).toHaveLength(0)
  })

  it('under reduced motion it changes height at once and fades away', async () => {
    reduce(true)
    render(<LowSheet />)
    act(() => setOpen(true))
    await pass(300)
    drag('pointerDown', 700)
    drag('pointerMove', 500)
    await pass(200)
    drag('pointerUp', 500)
    expect(sheet()!.dataset.at).toBe('high')
    expect(sheet()!.style.height).toBe('')
    act(() => setOpen(false))
    await pass(100)
    expect(copies()[0].style.height).toBe('76px')
    expect(Number(copies()[0].style.opacity)).toBeLessThan(1)
  })
})
