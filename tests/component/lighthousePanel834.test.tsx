/*
 * Murmi's lighthouse chat on the subject's tree (#834): what is left after
 * #852. A third lighthouse is refused; a chat that failed or ran over its
 * quota says so, each in its own words, and the map goes on working; a save
 * that failed leaves the lighthouses as they were; the whole way works from
 * the keyboard; on a phone Tab onto a planet is never onto one under the
 * drawer. With less motion the line that says a lighthouse is set stays to be
 * read (#992).
 */
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeLighthouseServer } from '@/dev/demo/lighthouseChat'
import { DEMO_HORIZON_CHAPTERS, withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ConstellationTree } from '@/features/starmap/components/ConstellationTree'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import { GUIDE_SEEN_KEY, TUCK_READ_MS } from '@/features/starmap/lighthouse/LighthousePanel'
import { LighthouseServerProvider } from '@/features/starmap/lighthouse/lighthouseServer'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'

beforeAll(async () => {
  await i18n.changeLanguage('en')
})

beforeEach(() => {
  window.localStorage.removeItem(GUIDE_SEEN_KEY)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const MAP = projectStarMap(withDemoYears(demoKnowledgeMap(1000), 9), { subjectId: 'math', language: 'en' })
const TITLE = 'Find a lighthouse with Murmi'
const WIDE = { wide: true, width: 1280, height: 600 }
const PHONE = { wide: false, width: 375, height: 468 }

function draw({ lighthouses = [] as string[], server = fakeLighthouseServer(lighthouses), size = WIDE, reducedMotion = true } = {}) {
  render(
    <I18nextProvider i18n={i18n}>
      <MapExtrasValue value={{ studentYear: 9, lighthouses, horizonChapters: DEMO_HORIZON_CHAPTERS, provided: true }}>
        <LighthouseServerProvider value={server}>
          <ConstellationTree
            map={MAP}
            subjectId="math"
            subjectName="Mathematics"
            wide={size.wide}
            width={size.width}
            top={0}
            bottom={size.height}
            reducedMotion={reducedMotion}
            onOpen={vi.fn()}
          />
        </LighthouseServerProvider>
      </MapExtrasValue>
    </I18nextProvider>,
  )
  const save = vi.spyOn(server, 'save')
  return { server, save }
}

const toggle = () => document.querySelector<HTMLButtonElement>('[data-lighthouse-toggle]')!
const guide = () => screen.queryByRole('region', { name: TITLE })
const note = () => document.querySelector('[data-lighthouse-note]')!

/** Opens the chat with its button (it opens by itself only once), and says something Murmi answers with cards. */
async function askAboutMusic() {
  if (!guide()) await userEvent.click(toggle())
  const chat = guide()!
  await userEvent.type(within(chat).getByLabelText('Tell Murmi what you like'), 'I like music and sound')
  await userEvent.click(within(chat).getByRole('button', { name: 'Send' }))
  return chat
}

describe('a third lighthouse', () => {
  it('is refused with a plain message, and nothing is sent to be saved', async () => {
    const two = ['math-calculus', 'math-vectors']
    const { server, save } = draw({ lighthouses: two })
    const chat = await askAboutMusic()
    const set = await within(chat).findByRole('button', { name: /^Set as lighthouse: / })
    await userEvent.click(set)
    expect(note()).toHaveTextContent('You can have two lighthouses at most. Remove one above first.')
    expect(save).not.toHaveBeenCalled()
    expect(server.lighthouses).toEqual(two)
    expect(within(chat).getByRole('list', { name: 'My lighthouses' }).querySelectorAll('li')).toHaveLength(2)
    expect(toggle()).toHaveAccessibleName('My lighthouses (2/2)')
  })
})

describe('the chat', () => {
  it('that failed says so, can be tried again with the same words, and the map goes on working meanwhile', async () => {
    const server = fakeLighthouseServer()
    server.chatMode = 'failed'
    draw({ server })
    const chat = await askAboutMusic()
    const notice = await within(chat).findByText('Murmi couldn’t answer just now.')
    expect(within(chat).queryByText(/needs a rest/)).toBeNull()
    // The tree is not held up: a planet is picked as ever.
    await userEvent.click(document.querySelector('[data-tree-node="math-exponentials"]')!)
    expect(document.querySelector('[data-tree-card="math-exponentials"]')).not.toBeNull()
    await userEvent.keyboard('{Escape}')

    server.chatMode = 'reply'
    await userEvent.click(within(notice.closest('[data-chat-notice]') as HTMLElement).getByRole('button', { name: 'Try again' }))
    expect(await within(chat).findAllByRole('button', { name: /^Set as lighthouse: / })).not.toHaveLength(0)
    expect(chat.querySelector('[data-chat-notice]')).toBeNull()
    // Asked again with the conversation as it stood: the student's line last, once.
    const [first, again] = server.requests
    expect(again.messages).toEqual(first.messages)
    expect(again.messages[again.messages.length - 1]).toEqual({ role: 'student', text: 'I like music and sound' })
  })

  it('over its quota says that, not that it failed, and offers no retry', async () => {
    const server = fakeLighthouseServer()
    server.chatMode = 'over_quota'
    draw({ server })
    const chat = await askAboutMusic()
    const notice = await within(chat).findByText(/Murmi has chatted a lot today and needs a rest/)
    expect(notice.closest('[data-chat-notice]')).toHaveAttribute('data-chat-notice', 'over_quota')
    expect(within(chat).queryByText('Murmi couldn’t answer just now.')).toBeNull()
    expect(within(chat).queryByRole('button', { name: 'Try again' })).toBeNull()
    // Still free to type: nothing else is blocked.
    expect(within(chat).getByLabelText('Tell Murmi what you like')).toBeEnabled()
  })
})

describe('a save that failed', () => {
  it('says so, and the lighthouses stay as they were, on the tree and in the chat', async () => {
    const server = fakeLighthouseServer()
    server.saveFails = true
    const { save } = draw({ server })
    const chat = await askAboutMusic()
    const set = await within(chat).findByRole('button', { name: /^Set as lighthouse: / })
    const id = set.closest('[data-lighthouse-card]')!.getAttribute('data-lighthouse-card')!
    await userEvent.click(set)
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    expect(note()).toHaveTextContent('That lighthouse wasn’t saved. Please try again.')
    expect(server.lighthouses).toEqual([])
    expect(document.querySelector('[data-tree-lighthouse]')).toBeNull()
    expect(document.querySelector(`[data-tree-node="${id}"]`)?.getAttribute('aria-label') ?? '').not.toMatch(/Lighthouse:/)
    expect(toggle()).toHaveAccessibleName('My lighthouses')
    // The chat stays open on the card, to try again.
    expect(chat).not.toHaveAttribute('data-peek')
    expect(set).toBeInTheDocument()
  })
})

describe('by keyboard alone', () => {
  it('opens, sends, sets a card as a lighthouse and closes with Escape, the focus back on its button', async () => {
    window.localStorage.setItem(GUIDE_SEEN_KEY, '1')
    const { server } = draw()
    const user = userEvent.setup()
    toggle().focus()
    await user.keyboard('{Enter}')
    const chat = guide()!
    const input = within(chat).getByLabelText('Tell Murmi what you like')
    await waitFor(() => expect(input).toHaveFocus())
    await user.keyboard('I like music and sound{Enter}')
    const cards = await within(chat).findAllByRole('button', { name: /^Set as lighthouse: / })
    const last = cards[cards.length - 1]
    // Back up from the box to the last card.
    for (let i = 0; i < 12 && document.activeElement !== last; i += 1) await user.tab({ shift: true })
    expect(last).toHaveFocus()
    const id = last.closest('[data-lighthouse-card]')!.getAttribute('data-lighthouse-card')!
    await user.keyboard('{Enter}')
    await waitFor(() => expect(server.lighthouses).toEqual([id]))
    // Folded to its line: the focus goes to the way back into the chat, not to the page.
    await waitFor(() => expect(within(chat).getByRole('button', { name: 'Keep chatting' })).toHaveFocus())
    await user.keyboard('{Escape}')
    expect(guide()).toBeNull()
    await waitFor(() => expect(toggle()).toHaveFocus())
    expect(toggle()).toHaveAttribute('aria-expanded', 'false')
  })
})

describe('on a phone', () => {
  it('Tab onto a planet puts the drawer that opened by itself aside, the focus staying on the planet', async () => {
    draw({ size: PHONE })
    expect(await screen.findByRole('region', { name: TITLE })).toHaveAttribute('data-lighthouse-drawer')
    const user = userEvent.setup()
    // From the page's top, as a student with a keyboard would come.
    document.body.focus()
    for (let i = 0; i < 20 && !document.activeElement?.matches('[data-tree-node]'); i += 1) await user.tab()
    const planet = document.activeElement as HTMLElement
    expect(planet).toHaveAttribute('data-tree-node')
    expect(guide()).toBeNull()
    expect(planet).toHaveFocus()
    // Put aside like "Maybe later": it does not come back by itself.
    expect(window.localStorage.getItem(GUIDE_SEEN_KEY)).toBe('1')
  })

  it('Tab onto the foundations puts the drawer aside too: it is a stop of the tree like a planet', async () => {
    draw({ size: PHONE })
    await screen.findByRole('region', { name: TITLE })
    const user = userEvent.setup()
    document.body.focus()
    for (let i = 0; i < 40 && !document.activeElement?.matches('[data-tree-foundations]'); i += 1) await user.tab()
    const foundations = document.activeElement as HTMLElement
    expect(foundations).toHaveAttribute('data-tree-foundations')
    expect(guide()).toBeNull()
    expect(foundations).toHaveFocus()
  })

  it('a planet tapped leaves the drawer where it is', async () => {
    draw({ size: PHONE })
    await screen.findByRole('region', { name: TITLE })
    const planet = document.querySelector<HTMLElement>('[data-tree-node]')!
    await userEvent.click(planet)
    expect(guide()).not.toBeNull()
  })

  it('with less motion the line that says the lighthouse is set stays to be read, then folds to Murmi', async () => {
    draw({ size: PHONE, reducedMotion: true })
    const chat = await askAboutMusic()
    const set = await within(chat).findByRole('button', { name: /^Set as lighthouse: / })
    await userEvent.click(set)
    await waitFor(() => expect(chat).toHaveAttribute('data-peek'))
    const at = performance.now()
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 300))
    })
    expect(chat).not.toHaveAttribute('data-tucked')
    await waitFor(() => expect(chat).toHaveAttribute('data-tucked'), { timeout: TUCK_READ_MS + 1500 })
    expect(performance.now() - at).toBeGreaterThan(TUCK_READ_MS - 1000)
  })
})
