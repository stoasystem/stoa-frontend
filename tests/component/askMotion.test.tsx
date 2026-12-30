/**
 * Ask opening out of its docked composer and going back into it (`src/motion`),
 * on the star map and beside an exercise, with a layout to move in: what the
 * student's own ways of closing do on the way, and that nothing else waits for
 * them. The motion itself is `motionSurface.test.tsx`.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AskHost } from '@/features/ask/AskHost'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { StageWithAsk } from '@/features/chapter/StageAsk'
import i18n from '@/i18n'
import { resetAsk, useAskStore } from '@/store/askStore'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import { createFakeAskServer, type FakeAskServer } from '../fakes/askServer'
import { fakeLayout } from '../fakes/layout'

let layout: ReturnType<typeof fakeLayout>
let server: FakeAskServer
let width = 390
let reduced = false
const listeners = new Set<() => void>()
const originalMatchMedia = window.matchMedia
const originalClose = useAskStore.getState().close
const close = vi.fn(originalClose)

beforeEach(async () => {
  await i18n.changeLanguage('en')
  width = 390
  reduced = false
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query)
    return {
      get matches() {
        return query.includes('reduced-motion') ? reduced : min ? width >= Number(min[1]) : false
      },
      media: query,
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    }
  }) as never
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role: 'student' } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  resetAsk()
  close.mockClear()
  useAskStore.setState({ close })
  server = createFakeAskServer()
  layout = fakeLayout({
    '[data-ask-surface="rise"]': [75, 80, 640, 698],
    '[data-ask-surface]': [0, 236, 390, 608],
    '[data-composer-place]': [12, 764, 366, 46],
    '[data-composer]': [12, 764, 366, 46],
  })
})
afterEach(() => {
  cleanup()
  layout.restore()
  window.matchMedia = originalMatchMedia
  useAskStore.setState({ close: originalClose })
  sessionStorage.clear()
})

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const surface = () => document.querySelector<HTMLElement>('[data-ask-surface]')
const docked = () => document.querySelector<HTMLElement>('[data-ask-docked]')
const field = (inside: HTMLElement) => within(inside).getByLabelText<HTMLTextAreaElement>('Your question')
const top = () => Number(/inset\((-?[\d.]+)px/.exec(surface()!.style.clipPath)?.[1] ?? 0)

async function open(host: React.ReactElement, draft = 'Why') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AskServerProvider value={server}>{host}</AskServerProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  await pass(10)
  fireEvent.change(field(docked()!), { target: { value: draft } })
}

const hosts = {
  'the star map': <AskHost><p>Planet</p></AskHost>,
  'an exercise': <StageWithAsk><p>Exercise</p></StageWithAsk>,
}

for (const [where, host] of Object.entries(hosts)) {
  const isOpen = () => surface() !== null
  describe(`the phone sheet over ${where}`, () => {
    it('grows from the docked composer, with what was typed and the cursor in it', async () => {
      await open(host)
      expect(top()).toBeGreaterThan(500)
      expect(docked()).toBeNull()
      expect(field(surface()!)).toHaveValue('Why')
      expect(field(surface()!)).toHaveFocus()
      await pass(800)
      expect(surface()!.style.clipPath).toBe('')
      expect(surface()!.style.willChange).toBe('')
      expect(surface()!.querySelector<HTMLElement>('[data-ask-composer-area]')!.style.transform).toBe('')
    })

    it('goes home on the dim, the close button and Esc, and only then is closed, the cursor docked again', async () => {
      await open(host)
      for (const ask of [
        () => fireEvent.click(document.querySelector('[data-ask-backdrop]')!),
        () => fireEvent.click(within(surface()!).getByLabelText('Close')),
        () => fireEvent.keyDown(document, { key: 'Escape' }),
      ]) {
        await pass(800)
        ask()
        await pass(60)
        expect(isOpen()).toBe(true)
        expect(docked()).not.toBeNull()
        await pass(400)
        expect(isOpen()).toBe(false)
        expect(field(docked()!)).toHaveFocus()
        expect(field(docked()!)).toHaveValue('Why')
        fireEvent.change(field(docked()!), { target: { value: 'Why ' } })
        fireEvent.change(field(surface()!), { target: { value: 'Why' } })
      }
    })

    it('hands the cursor back where it was in the text, and on again when it reopens', async () => {
      await open(host, 'Hello there')
      await pass(800)
      const close = async () => {
        fireEvent.keyDown(document, { key: 'Escape' })
        await pass(500)
        expect(field(docked()!)).toHaveFocus()
        return [field(docked()!).selectionStart, field(docked()!).selectionEnd]
      }
      expect(await close()).toEqual([11, 11])

      // Typed in the middle: Ask opens there too, not after the text.
      const dock = field(docked()!)
      fireEvent.change(dock, { target: { value: 'HelXlo there', selectionStart: 4, selectionEnd: 4 } })
      await pass(800)
      expect([field(surface()!).selectionStart, field(surface()!).selectionEnd]).toEqual([4, 4])

      // A selection too.
      field(surface()!).setSelectionRange(2, 7)
      expect(await close()).toEqual([2, 7])
    })

    it('sends nothing on its way out', async () => {
      const create = server.conversations.createConversation
      await open(host)
      await pass(800)
      fireEvent.keyDown(document, { key: 'Escape' })
      await pass(40)
      fireEvent.keyDown(field(surface()!), { key: 'Enter' })
      fireEvent.click(within(surface()!).getByLabelText('Send'))
      fireEvent.submit(surface()!.querySelector('form')!)
      await pass(500)
      expect(isOpen()).toBe(false)
      expect(create).not.toHaveBeenCalled()
      expect(field(docked()!)).toHaveValue('Why')
    })

    it('caught on its way out is Ask as it was, and closes past a quarter', async () => {
      await open(host)
      await pass(800)
      const before = field(surface()!)
      fireEvent.keyDown(document, { key: 'Escape' })
      await pass(60)
      const handle = surface()!.firstElementChild!
      fireEvent.pointerDown(handle, { pointerId: 1, clientY: 500 })
      fireEvent.pointerMove(handle, { pointerId: 1, clientY: 250 })
      await pass(200)
      fireEvent.pointerUp(handle, { pointerId: 1, clientY: 250 })
      await pass(800)
      expect(docked()).toBeNull()
      expect(field(surface()!)).toBe(before)
      expect(before).toHaveValue('Why')

      fireEvent.pointerDown(handle, { pointerId: 1, clientY: 250 })
      fireEvent.pointerMove(handle, { pointerId: 1, clientY: 450 })
      await pass(200)
      fireEvent.pointerUp(handle, { pointerId: 1, clientY: 450 })
      await pass(400)
      expect(isOpen()).toBe(false)
    })

    it('fades both ways under reduced motion', async () => {
      reduced = true
      await open(host)
      expect(surface()!.style.opacity).toBe('0')
      expect(surface()!.style.clipPath).toBe('')
      await pass(300)
      expect(surface()!.style.opacity).toBe('')
      fireEvent.keyDown(document, { key: 'Escape' })
      await pass(100)
      expect(Number(surface()!.style.opacity)).toBeLessThan(0.7)
      expect(surface()!.style.transform).toBe('')
      await pass(200)
      expect(isOpen()).toBe(false)
    })
  })
}

describe('closing Ask over the star map', () => {
  it('puts the cursor after the text when the text is not the one it was in', async () => {
    await open(hosts['the star map'], 'Hello there')
    await pass(800)
    field(surface()!).setSelectionRange(3, 3)
    act(() => {
      useAskStore.getState().setDraft('u-1', 'Something else')
      useAskStore.getState().close()
    })
    await pass(0)
    expect(field(docked()!)).toHaveFocus()
    expect(field(docked()!).selectionStart).toBe('Something else'.length)
  })

  it('closes once, however many ways it is asked', async () => {
    await open(hosts['the star map'])
    await pass(800)
    fireEvent.click(document.querySelector('[data-ask-backdrop]')!)
    fireEvent.keyDown(document, { key: 'Escape' })
    await pass(40)
    fireEvent.click(document.querySelector('[data-ask-backdrop]')!)
    expect(close).not.toHaveBeenCalled()
    await pass(500)
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('takes effect at once when it is not the student closing it, on the way too', async () => {
    await open(hosts['the star map'])
    await pass(800)
    act(() => useAskStore.getState().close())
    expect(surface()).toBeNull()
    expect(document.querySelector<HTMLElement>('[data-ask-page]')!.style.transform).toBe('')

    fireEvent.change(field(docked()!), { target: { value: 'Why?' } })
    await pass(800)
    fireEvent.keyDown(document, { key: 'Escape' })
    await pass(40)
    close.mockClear()
    act(() => useAskStore.getState().close())
    expect(surface()).toBeNull()
    await pass(700)
    expect(close).toHaveBeenCalledTimes(1)
    expect(docked()).not.toBeNull()
  })

  it('is not lost when the window widens on the way', async () => {
    await open(hosts['the star map'])
    await pass(800)
    fireEvent.keyDown(document, { key: 'Escape' })
    await pass(40)
    width = 1280
    act(() => listeners.forEach((listener) => listener()))
    await pass(0)
    expect(surface()).toBeNull()
    expect(close).toHaveBeenCalledTimes(1)
    expect(document.querySelector<HTMLElement>('[data-ask-page]')!.style.transform).toBe('')
  })

  it('from full screen on a phone, a drag down goes to 72% first', async () => {
    await open(hosts['the star map'])
    await pass(800)
    const low = layout.boxes['[data-ask-surface]']
    delete layout.boxes['[data-ask-surface]']
    Object.assign(layout.boxes, { '[data-ask-surface][style*="height: 100%"]': [0, 0, 390, 844], '[data-ask-surface]': low })
    fireEvent.click(within(surface()!).getByLabelText('Full screen'))
    // Taller from where it was, not all at once.
    await pass(50)
    expect(Number.parseFloat(surface()!.style.height)).toBeGreaterThan(608)
    expect(Number.parseFloat(surface()!.style.height)).toBeLessThan(844)
    await pass(800)
    expect(surface()!.style.height).toBe('100%')
    const handle = surface()!.firstElementChild!
    fireEvent.pointerDown(handle, { pointerId: 1, clientY: 10 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 310 })
    expect(top()).toBeCloseTo(300, 0)
    await pass(200)
    fireEvent.pointerUp(handle, { pointerId: 1, clientY: 310 })
    await pass(32)
    expect(surface()!.style.height).toBe('100%')
    await pass(600)
    expect(surface()!.style.height).toBe('72%')
    expect(surface()!.style.clipPath).toBe('')
    expect(close).not.toHaveBeenCalled()
  })
})

describe('Ask risen over the star map on a desktop', () => {
  beforeEach(() => {
    width = 1280
    layout.boxes['[data-ask-surface="panel"]'] = [860, 0, 420, 800]
    layout.boxes['[data-composer-place]'] = [75, 732, 640, 46]
  })
  const dim = () => Number(document.querySelector<HTMLElement>('[data-ask-backdrop]')!.style.opacity || 1)
  const atRest = () => {
    expect(surface()!.style.clipPath).toBe('')
    expect(surface()!.style.opacity).toBe('')
    expect(surface()!.querySelector<HTMLElement>('[data-ask-composer-area]')!.style.transform).toBe('')
    expect(dim()).toBe(1)
  }

  it('opens out of the docked composer, the dim with it, what was typed and the cursor in it', async () => {
    await open(hosts['the star map'])
    expect(surface()).toHaveAttribute('data-ask-surface', 'rise')
    expect(top()).toBeGreaterThan(600)
    expect(dim()).toBe(0)
    expect(field(surface()!)).toHaveValue('Why')
    expect(field(surface()!)).toHaveFocus()
    await pass(100)
    expect(top()).toBeGreaterThan(50)
    expect(top()).toBeLessThan(600)
    await pass(800)
    atRest()
  })

  it('goes back into it, and closed halfway up turns round there', async () => {
    await open(hosts['the star map'])
    await pass(100)
    const at = top()
    fireEvent.keyDown(document, { key: 'Escape' })
    await pass(80)
    expect(top()).toBeGreaterThan(at)
    expect(docked()).not.toBeNull()
    expect(close).not.toHaveBeenCalled()
    await pass(400)
    expect(close).toHaveBeenCalledTimes(1)
    expect(surface()).toBeNull()
    expect(field(docked()!)).toHaveFocus()
    expect(field(docked()!)).toHaveValue('Why')
  })

  it('fades both ways under reduced motion', async () => {
    reduced = true
    await open(hosts['the star map'])
    await pass(100)
    expect(surface()!.style.clipPath).toBe('')
    expect(Number(surface()!.style.opacity)).toBeGreaterThan(0.2)
    expect(Number(surface()!.style.opacity)).toBeLessThan(0.8)
    await pass(200)
    atRest()
    fireEvent.keyDown(document, { key: 'Escape' })
    await pass(100)
    expect(Number(surface()!.style.opacity)).toBeLessThan(0.8)
    await pass(200)
    expect(surface()).toBeNull()
  })

  it('is simply there at /ask, and goes home from there', async () => {
    render(
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <MemoryRouter initialEntries={['/ask']}>
            <AskServerProvider value={server}><AskHost route={{ conversationId: null }}><p>Planet</p></AskHost></AskServerProvider>
          </MemoryRouter>
        </QueryClientProvider>
      </I18nextProvider>,
    )
    atRest()
    await pass(40)
    atRest()
    fireEvent.keyDown(document, { key: 'Escape' })
    await pass(60)
    expect(top()).toBeGreaterThan(20)
  })

  it('moved beside the map on its way up it is the panel at once, and goes there from where it was seen; raised again, back', async () => {
    const { ['[data-ask-surface]']: any, ['[data-ask-surface="panel"]']: panel } = layout.boxes
    delete layout.boxes['[data-ask-surface]']
    delete layout.boxes['[data-ask-surface="panel"]']
    Object.assign(layout.boxes, { '[data-ask-surface="panel"]': panel, '[data-ask-surface]': any })
    const left = () => Number.parseFloat(surface()!.style.left)
    await open(hosts['the star map'])
    await pass(60)
    const same = surface()
    act(() => useAskStore.getState().moveBeside('u-1', null))
    expect(surface()).toBe(same)
    expect(surface()).toHaveAttribute('data-ask-surface', 'panel')
    expect(left()).toBe(75)
    await pass(80)
    expect(left()).toBeGreaterThan(100)
    expect(left()).toBeLessThan(860)
    // Turned round: on from there.
    const there = left()
    act(() => useAskStore.getState().expand())
    expect(surface()).toBe(same)
    expect(left()).toBeCloseTo(there, 0)
    act(() => useAskStore.getState().moveBeside('u-1', null))
    await pass(1200)
    expect(surface()!.style.position).toBe('')
    expect(surface()!.style.width).toBe('420px')
    expect(surface()!.style.clipPath).toBe('')
    expect(surface()).not.toHaveAttribute('data-motion-moving')
    act(() => useAskStore.getState().expand())
    expect(left()).toBe(860)
    await pass(1200)
    expect(document.querySelector('[data-motion-copy]')).toBeNull()
    atRest()
    expect(field(surface()!)).toHaveValue('Why')
  })
})

describe('/ask on a phone, a page of its own', () => {
  const show = async (from: string) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={client}>
          <MemoryRouter initialEntries={[from]}>
            <AskServerProvider value={server}>
              <Routes>
                <Route path="/" element={<Link to="/ask">Go</Link>} />
                <Route path="/ask" element={<AskHost route={{ conversationId: null }}><p>Planet</p></AskHost>} />
              </Routes>
            </AskServerProvider>
          </MemoryRouter>
        </QueryClientProvider>
      </I18nextProvider>,
    )
    await pass(10)
  }

  it('is simply there from an address', async () => {
    await show('/ask')
    expect(surface()).not.toBeNull()
    expect(top()).toBe(0)
    expect(surface()).not.toHaveAttribute('data-motion-moving')
  })

  it('comes up where a link in the app leads to it, and a copy goes down over the page that is there at once', async () => {
    await show('/')
    fireEvent.click(document.querySelector('a')!)
    expect(surface()).toHaveAttribute('data-motion-moving')
    await pass(900)
    expect(surface()).not.toHaveAttribute('data-motion-moving')
    fireEvent.click(within(surface()!).getByLabelText('Close'))
    await pass(0)
    expect(document.querySelector('[data-ask-surface]:not([data-motion-copy])')).toBeNull()
    expect(document.querySelector('[data-ask-surface][data-motion-copy]')).not.toBeNull()
    await pass(900)
    expect(document.querySelector('[data-motion-copy]')).toBeNull()
  })
})
