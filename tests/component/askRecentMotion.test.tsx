/**
 * The latest conversations over the docked composer in motion (`src/motion`),
 * on the star map and beside an exercise: out of the composer and back into
 * it, and gone at once for whatever is to stand there instead.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AskHost } from '@/features/ask/AskHost'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { StageWithAsk } from '@/features/chapter/StageAsk'
import i18n from '@/i18n'
import { resetAsk } from '@/store/askStore'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import { createFakeAskServer, type FakeAskServer } from '../fakes/askServer'
import { fakeLayout } from '../fakes/layout'

const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
const CONVERSATIONS = ['Fractions', 'Percentages', 'Angles'].map((title, index) => ({
  id: `c${index}`, title, subject: 'math', grade: '8', updatedAt: `2026-10-1${index}T10:00:00.000Z`,
}))

let layout: ReturnType<typeof fakeLayout>
let server: FakeAskServer
let reduced = false
const originalMatchMedia = window.matchMedia

beforeEach(async () => {
  await i18n.changeLanguage('en')
  reduced = false
  window.matchMedia = ((query: string) => ({
    matches: query.includes('reduced-motion') && reduced,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as never
  // The microphone says how to dictate there, in a bubble where the list stands.
  Object.defineProperty(window.navigator, 'userAgent', { value: WINDOWS, configurable: true })
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role: 'student' } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  resetAsk()
  server = createFakeAskServer()
  server.seed({ conversations: CONVERSATIONS.map((one) => ({ ...one, messages: [] })), list: CONVERSATIONS })
  layout = fakeLayout({
    '[data-ask-surface]': [0, 236, 390, 608],
    '[data-ask-recent]': [12, 510, 366, 246],
    '[data-composer-place], [data-composer]': [12, 764, 366, 46],
  })
})
afterEach(() => {
  cleanup()
  layout.restore()
  window.matchMedia = originalMatchMedia
  Reflect.deleteProperty(window.navigator, 'userAgent')
  sessionStorage.clear()
})

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const docked = () => document.querySelector<HTMLElement>('[data-ask-docked]')!
const field = () => docked().querySelector<HTMLTextAreaElement>('[data-composer-field]')!
const surface = () => document.querySelector<HTMLElement>('[data-ask-surface]')
const list = () => document.querySelector<HTMLElement>('[data-ask-recent]:not([data-motion-copy])')
const copy = () => document.querySelector<HTMLElement>('[data-motion-copy]')
/** How far below its place it is. */
const down = (element: HTMLElement) => Number(/translate\(\S+ (-?[\d.]+)px\)/.exec(element.style.transform)?.[1] ?? 0)
const press = (element: Element) => {
  fireEvent.pointerDown(element)
  if (element === field()) field().focus()
  fireEvent.click(element)
}
const close = () => press(list()!.querySelector('[data-ask-recent-close]')!)
const mic = () => within(docked()).getByRole('button', { name: i18n.t('composer.dictation.label', { ns: 'common' }) })

const hosts = {
  'the star map': <AskHost><button type="button">Page</button></AskHost>,
  'an exercise': <StageWithAsk><button type="button">Page</button></StageWithAsk>,
}

for (const [where, host] of Object.entries(hosts)) {
  describe(`the latest conversations over ${where}`, () => {
    async function start() {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
      const view = render(
        <I18nextProvider i18n={i18n}>
          <QueryClientProvider client={client}>
            <MemoryRouter>
              <AskServerProvider value={server}>{host}</AskServerProvider>
            </MemoryRouter>
          </QueryClientProvider>
        </I18nextProvider>,
      )
      await pass(10)
      return view
    }
    /** Open and at rest, its conversations read. */
    async function opened() {
      const view = await start()
      press(field())
      await pass(800)
      expect(list()!.querySelectorAll('[data-ask-recent-conversation]')).toHaveLength(3)
      return view
    }

    it('come up out of the composer, and nothing of the motion stays on them', async () => {
      await start()
      press(field())
      expect(list()!.style.clipPath).toMatch(/^inset/)
      expect(down(list()!)).toBeCloseTo(254, 0)
      expect(field()).toHaveAttribute('aria-expanded', 'true')
      await pass(60)
      expect(down(list()!)).toBeGreaterThan(20)
      expect(down(list()!)).toBeLessThan(200)
      await pass(600)
      expect(list()!.getAttribute('style') ?? '').toBe('')
      expect(list()).not.toHaveAttribute('data-motion-moving')
    })

    it('go back into it from the × and from a press elsewhere, closed for everyone at once', async () => {
      await opened()
      for (const [putAway, refocused] of [[close, true], [() => press(document.querySelector('button')!), false]] as const) {
        field().blur()
        putAway()
        expect(list()).toBeNull()
        expect(field()).toHaveAttribute('aria-expanded', 'false')
        if (refocused) expect(field()).toHaveFocus()
        await pass(40)
        expect(copy()!.inert).toBe(true)
        expect(copy()).toHaveAttribute('aria-hidden', 'true')
        expect(copy()).not.toHaveAttribute('role')
        expect(down(copy()!)).toBeGreaterThan(20)
        await pass(500)
        expect(copy()).toBeNull()
        press(field())
        await pass(800)
      }
    })

    it('are simply gone with a key: Escape in the field or in the list, Tab out of its end', async () => {
      await opened()
      const items = () => [...list()!.querySelectorAll<HTMLElement>('[role=menuitem]')]
      for (const leave of [
        () => fireEvent.keyDown(field(), { key: 'Escape' }),
        () => {
          fireEvent.keyDown(field(), { key: 'ArrowDown' })
          expect(items()[0]).toHaveFocus()
          fireEvent.keyDown(items()[0], { key: 'Escape' })
        },
        () => {
          items()[items().length - 1].focus()
          fireEvent.keyDown(items()[items().length - 1], { key: 'Tab' })
        },
      ]) {
        leave()
        await pass(0)
        expect(list()).toBeNull()
        expect(copy()).toBeNull()
        expect(field()).toHaveFocus()
        press(field())
        await pass(800)
      }
    })

    it('make way at once for what is typed, coming up or going', async () => {
      await start()
      press(field())
      await pass(30)
      fireEvent.change(field(), { target: { value: 'W' } })
      await pass(0)
      expect(document.querySelector('[data-ask-recent]')).toBeNull()
      expect(surface()!.querySelector<HTMLTextAreaElement>('[data-composer-field]')).toHaveValue('W')
    })

    it('make way for an input method without disturbing the field, on their way out too', async () => {
      await opened()
      const same = field()
      fireEvent.compositionStart(same)
      fireEvent.change(same, { target: { value: 'ni' } })
      await pass(0)
      expect(document.querySelector('[data-ask-recent]')).toBeNull()
      expect(surface()).toBeNull()
      expect(field()).toBe(same)
      expect(same).toHaveValue('ni')
      fireEvent.change(same, { target: { value: '' } })
      fireEvent.compositionEnd(same)

      press(same)
      await pass(800)
      close()
      await pass(20)
      expect(copy()).not.toBeNull()
      fireEvent.compositionStart(same)
      fireEvent.input(same, { target: { value: 'h' } })
      expect(copy()).toBeNull()
      expect(field()).toBe(same)
      expect(same).toHaveValue('h')
    })

    it('give their place to Ask when one is chosen, halfway up too', async () => {
      await opened()
      close()
      await pass(500)
      press(field())
      await pass(40)
      expect(list()).toHaveAttribute('data-motion-moving')
      press(list()!.querySelector('[data-ask-recent-conversation="c1"]')!)
      await pass(0)
      expect(surface()).toHaveAttribute('data-ask-conversation', 'c1')
      expect(document.querySelector('[data-ask-recent]')).toBeNull()
      await pass(800)
      expect(surface()!.style.clipPath).toBe('')
    })

    it('never lie under the microphone’s bubble, not even on their way out', async () => {
      await opened()
      press(mic())
      await pass(0)
      expect(document.querySelector('[data-composer-dictation]')).not.toBeNull()
      expect(document.querySelector('[data-ask-recent]')).toBeNull()
      // While it is up, the field does not bring them.
      fireEvent.click(field())
      expect(list()).toBeNull()
      press(mic())
      expect(document.querySelector('[data-composer-dictation]')).toBeNull()

      press(field())
      await pass(800)
      close()
      await pass(20)
      expect(copy()).not.toBeNull()
      press(mic())
      expect(copy()).toBeNull()
      expect(document.querySelector('[data-composer-dictation]')).not.toBeNull()
    })

    it('opened again on their way out go on from there, and pressed on and on end open, once', async () => {
      await opened()
      close()
      await pass(40)
      const at = down(copy()!)
      press(field())
      expect(copy()).toBeNull()
      expect(down(list()!)).toBeCloseTo(at, 0)
      for (let k = 0; k < 5; k += 1) {
        await pass(20)
        press(field())
        await pass(20)
        close()
        expect(document.querySelectorAll('[data-ask-recent]').length).toBeLessThanOrEqual(1)
        press(field())
      }
      await pass(800)
      expect(document.querySelectorAll('[data-ask-recent]')).toHaveLength(1)
      expect(list()!.getAttribute('style') ?? '').toBe('')
    })

    it('only fade under reduced motion', async () => {
      reduced = true
      await start()
      press(field())
      await pass(100)
      expect(list()!.style.clipPath).toBe('')
      expect(down(list()!)).toBe(0)
      expect(Number(list()!.style.opacity)).toBeGreaterThan(0.2)
      expect(Number(list()!.style.opacity)).toBeLessThan(0.8)
      await pass(300)
      close()
      await pass(100)
      expect(copy()!.style.clipPath).toBe('')
      expect(Number(copy()!.style.opacity)).toBeLessThan(0.8)
      await pass(200)
      expect(copy()).toBeNull()
    })

    it('leave nothing behind when the page goes', async () => {
      const view = await opened()
      close()
      await pass(20)
      view.unmount()
      expect(copy()).toBeNull()
    })
  })
}

it('conversations read only after the list is up come up the same way, not at once', async () => {
  let answer = () => {}
  const read = server.conversations.getConversations
  vi.mocked(read).mockImplementationOnce(() => new Promise((resolve) => {
    answer = () => resolve({ items: CONVERSATIONS } as Awaited<ReturnType<typeof read>>)
  }))
  layout.boxes['[data-ask-recent] > :first-child'] = [12, 510, 366, 152]
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <AskServerProvider value={server}>{hosts['the star map']}</AskServerProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  await pass(10)
  press(field())
  await pass(800)
  expect(list()!.querySelector('[data-ask-recent-conversation]')).toBeNull()
  answer()
  await pass(30)
  const card = list()!.firstElementChild as HTMLElement
  expect(card.querySelectorAll('[data-ask-recent-conversation]')).toHaveLength(3)
  expect(down(card)).toBeGreaterThan(20)
  await pass(600)
  expect(card.getAttribute('style') ?? '').toBe('')
})
