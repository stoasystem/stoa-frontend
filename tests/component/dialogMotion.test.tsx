/**
 * The shared dialog in motion (`src/motion`): out of what opened it and back,
 * with callers that know nothing of it. Most clear what the dialog was about
 * the moment it closes, so what leaves is what was last there.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef, useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import i18n from '@/i18n'
import { fakeLayout } from '../fakes/layout'

let layout: ReturnType<typeof fakeLayout>
const onOpenChange = vi.fn()
const onSubmit = vi.fn()

function reduce(reduced: boolean) {
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes('reduced-motion'), media: query, addEventListener() {}, removeEventListener() {} })) as never
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const dialog = () => screen.queryByRole('dialog')
const button = (name: string) => screen.getByRole('button', { name, hidden: true })
/** How far its top is from its own place: it stands at 200, what opens it at 440. */
const away = () => Number(/translate\([^,]+, (-?[\d.]+)px\)/.exec(dialog()!.style.transform)?.[1] ?? 0)
/** What of it still shows: all of its top left, and as much to the right and below as there is. */
const clipped = () => dialog()!.style.clipPath

beforeEach(() => {
  onOpenChange.mockClear()
  onSubmit.mockClear()
  reduce(false)
  layout = fakeLayout({ '[role=dialog]': [100, 200, 400, 300], '[data-opener]': [120, 440, 80, 32] })
})
afterEach(() => {
  cleanup()
  layout.restore()
  vi.restoreAllMocks()
})

const show = (ui: React.ReactNode) => render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>)

/** Presses it as a browser does, which focuses what is pressed. */
function press(name: string) {
  const target = button(name)
  target.focus()
  fireEvent.click(target)
}

let setPerson: (person: string | null) => void

/** A row action as the admin consoles confirm it: open while there is a person, and about them. */
function Accounts({ pending = false, after, keyed = false }: { pending?: boolean; after?: 'removed' | 'disabled'; keyed?: boolean }) {
  const [person, set] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [notice, setNotice] = useState('')
  const line = useRef<HTMLParagraphElement>(null)
  setPerson = set
  return (
    <>
      <p ref={line} tabIndex={-1} role="status">{notice}</p>
      {['Lea', 'Tim'].map((name) =>
        done && after === 'removed' ? null : (
          <button key={name} type="button" data-opener disabled={person !== null || (done && after === 'disabled')} onClick={() => set(name)}>
            Archive {name}
          </button>
        ),
      )}
      <Dialog
        open={person !== null}
        onOpenChange={(open) => {
          onOpenChange(open)
          if (!pending) set(null)
        }}
      >
        {person ? (
          <Form
            key={keyed ? person : undefined}
            person={person}
            fallback={line}
            onDone={() => {
              setDone(true)
              setNotice(`${person} archived`)
              set(null)
            }}
          />
        ) : null}
      </Dialog>
    </>
  )
}

function Form({ person, fallback, onDone }: { person: string; fallback: React.RefObject<HTMLElement | null>; onDone: () => void }) {
  const [reason, setReason] = useState('')
  return (
    <DialogContent aria-describedby={undefined} returnFocusFallback={fallback}>
      <DialogTitle>Archive {person}?</DialogTitle>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit(person)
          onDone()
        }}
      >
        <input aria-label="Reason" value={reason} onChange={(event) => setReason(event.target.value)} />
        <button type="submit">Confirm</button>
      </form>
    </DialogContent>
  )
}

async function opened(name = 'Archive Lea') {
  press(name)
  await pass(800)
  expect(dialog()!.style.clipPath).toBe('')
}

describe('a dialog whose parent clears what it was about', () => {
  it('opens out of the button that was pressed, though that is disabled by then, and leaves nothing on itself', async () => {
    show(<Accounts />)
    press('Archive Lea')
    await act(async () => {})
    expect(button('Archive Lea')).toBeDisabled()
    expect(away()).toBeCloseTo(240, 0)
    // As big as the button, from its own top left corner on.
    expect(clipped()).toMatch(/^inset\(0px 320px 268px 0px /)
    expect(dialog()).toHaveTextContent('Archive Lea?')
    await pass(800)
    expect(dialog()!.style.clipPath).toBe('')
    expect(dialog()!.style.transform).toBe('')
    expect(dialog()).not.toHaveAttribute('data-motion-moving')
  })

  it('goes back into it with its last words, and tells the parent once and at once', async () => {
    show(<Accounts />)
    await opened()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onOpenChange.mock.calls).toEqual([[false]])
    await pass(60)
    expect(dialog()).toHaveTextContent('Archive Lea?')
    expect(away()).toBeGreaterThan(0)
    fireEvent.keyDown(document, { key: 'Escape' })
    press('Close')
    await pass(400)
    expect(dialog()).toBeNull()
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    await pass(10)
    expect(button('Archive Lea')).toHaveFocus()
  })

  it('takes no press, no Enter and no submit on its way out', async () => {
    show(<Accounts />)
    await opened()
    act(() => setPerson(null))
    await pass(40)
    fireEvent.click(button('Confirm'))
    fireEvent.submit(dialog()!.querySelector('form')!)
    expect(fireEvent.keyDown(screen.getByLabelText('Reason'), { key: 'Enter' })).toBe(false)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it.each([true, false])('opened for another person before it is gone, is about that one, with nothing typed (keyed: %s)', async (keyed) => {
    show(<Accounts keyed={keyed} />)
    await opened()
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'about Lea' } })
    act(() => setPerson(null))
    await pass(90)
    const at = away()
    expect(at).toBeGreaterThan(0)
    act(() => setPerson('Tim'))
    await act(async () => {})
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(dialog()).toHaveTextContent('Archive Tim?')
    expect(screen.getByLabelText('Reason')).toHaveValue('')
    // From where the last one was, with no jump.
    expect(Math.abs(away() - at)).toBeLessThan(2)
    await pass(800)
    expect(dialog()).toHaveTextContent('Archive Tim?')
    expect(dialog()!.style.clipPath).toBe('')
    expect(dialog()).toContainElement(document.activeElement as HTMLElement)
    fireEvent.click(button('Confirm'))
    expect(onSubmit.mock.calls).toEqual([['Tim']])
    await pass(500)
    expect(dialog()).toBeNull()
  })

  it('refused by the parent, does not set out at all', async () => {
    show(<Accounts pending />)
    await opened()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    await pass(100)
    expect(dialog()!.style.clipPath).toBe('')
    expect(dialog()!.style.opacity).toBe('')
    expect(dialog()).not.toHaveAttribute('data-motion-moving')
  })

  it.each(['removed', 'disabled'] as const)('fades with a small drift when what opened it is %s by then, and focus goes to the fallback', async (after) => {
    show(<Accounts after={after} />)
    await opened()
    fireEvent.click(button('Confirm'))
    await pass(60)
    expect(dialog()!.style.clipPath).toBe('')
    expect(dialog()!.style.transform).toMatch(/^translate\(0px, [\d.]+px\)/)
    expect(Number(dialog()!.style.opacity)).toBeLessThan(1)
    await pass(400)
    expect(dialog()).toBeNull()
    await pass(10)
    expect(screen.getByRole('status')).toHaveFocus()
  })

  it('lets a screen reader back to the page at once, so what is said there as it closes is announced', async () => {
    const { container } = show(<Accounts />)
    await opened()
    expect(container).toHaveAttribute('aria-hidden', 'true')
    fireEvent.click(button('Confirm'))
    expect(dialog()).not.toBeNull()
    expect(container).not.toHaveAttribute('aria-hidden')
    await pass(500)
    // And the next one hides it again.
    act(() => setPerson('Tim'))
    await pass(800)
    expect(container).toHaveAttribute('aria-hidden', 'true')
  })

  it('gives focus where the page put it while it was leaving', async () => {
    show(<Accounts />)
    await opened()
    act(() => screen.getByLabelText('Reason').focus())
    act(() => setPerson(null))
    // Nobody is typing any more, for a page that asks.
    expect(document.activeElement).toBe(dialog())
    act(() => screen.getByRole('status').focus())
    await pass(500)
    expect(dialog()).toBeNull()
    await pass(10)
    expect(screen.getByRole('status')).toHaveFocus()
  })

  it('fades in a straight line under reduced motion', async () => {
    reduce(true)
    show(<Accounts />)
    press('Archive Lea')
    await act(async () => {})
    expect(dialog()!.style.opacity).toBe('0')
    await pass(100)
    expect(Number(dialog()!.style.opacity)).toBeGreaterThan(0.35)
    expect(dialog()!.style.clipPath).toBe('')
    expect(dialog()!.style.transform).toBe('')
    await pass(200)
    act(() => setPerson(null))
    await pass(150)
    expect(dialog()).toHaveTextContent('Archive Lea?')
    await pass(100)
    expect(dialog()).toBeNull()
  })
})

describe('a dialog with a trigger', () => {
  function Report() {
    return (
      <Dialog onOpenChange={onOpenChange}>
        <DialogTrigger asChild>
          <button type="button" data-opener>Report</button>
        </DialogTrigger>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Report this answer</DialogTitle>
          <DialogClose>Cancel</DialogClose>
        </DialogContent>
      </Dialog>
    )
  }

  it('keeps its own state, and goes out of the trigger and back though that never had focus', async () => {
    show(<Report />)
    for (const round of [1, 2]) {
      // Safari does not focus a button it presses.
      fireEvent.click(button('Report'))
      await act(async () => {})
      expect(away()).toBeCloseTo(240, 0)
      await pass(800)
      fireEvent.click(button('Cancel'))
      expect(onOpenChange).toHaveBeenCalledTimes(round * 2)
      await pass(60)
      expect(away()).toBeGreaterThan(0)
      fireEvent.click(button('Cancel'))
      await pass(400)
      expect(dialog()).toBeNull()
      await pass(10)
      expect(button('Report')).toHaveFocus()
    }
    expect(onOpenChange.mock.calls).toEqual([[true], [false], [true], [false]])
  })

  it('keeps its Escape from what is around it', async () => {
    const around = vi.fn()
    document.addEventListener('keydown', around)
    show(<div onKeyDown={around}><Report /></div>)
    fireEvent.click(button('Report'))
    await pass(800)
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    document.removeEventListener('keydown', around)
    expect(around).not.toHaveBeenCalled()
  })

  it('scrolled off the screen, or not there, is not what it goes to', async () => {
    show(<Report />)
    fireEvent.click(button('Report'))
    await pass(800)
    layout.boxes['[data-opener]'] = [120, 2000, 80, 32]
    fireEvent.click(button('Cancel'))
    await pass(60)
    expect(dialog()!.style.clipPath).toBe('')
    expect(Number(dialog()!.style.opacity)).toBeLessThan(1)
    await pass(400)
    expect(dialog()).toBeNull()
  })
})
