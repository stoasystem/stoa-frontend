/**
 * What Ask reads out (#974): an answer, a teacher's reply, an answer in its
 * sections, said with its formulas in words (#973) and without Markdown's
 * marks. The thread itself keeps drawing them typeset; only the live region
 * that reads a finished reply out changes. Driven through the real panel,
 * a reply arriving while a teacher's help is open (the thread is read again
 * every few seconds then).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import { I18nextProvider as Provider } from 'react-i18next'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AskHost } from '@/features/ask/AskHost'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { SpokenMath } from '@/features/chapter/answerControls'
import { announcementText } from '@/components/ui/spokenAnnouncement'
import i18n from '@/i18n'
import { resetAsk } from '@/store/askStore'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import type { ChatMessage, Conversation, StructuredAnswer } from '@/types/chat'
import { createFakeAskServer, type FakeAskServer } from '../fakes/askServer'

let server: FakeAskServer

function message(id: string, role: ChatMessage['role'], content: string, extra: Partial<ChatMessage> = {}): ChatMessage {
  return { id, conversationId: 'c1', role, content, createdAt: '2026-12-29T10:00:00.000Z', status: 'completed', ...extra }
}

function conversation(messages: ChatMessage[]): Conversation {
  return { id: 'c1', title: 'Fractions', subject: 'math', grade: '6', updatedAt: '2026-12-29T10:00:00.000Z', messages }
}

function readBack(messages: ChatMessage[]) {
  server.seed({ conversations: [conversation(messages)] })
}

function openAsk() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/ask/c1']}>
          <AskServerProvider value={server}>
            <AskHost route={{ conversationId: 'c1' }} />
          </AskServerProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  return within(screen.getByRole('dialog', { name: 'Ask' }))
}

function announcer() {
  return document.querySelector('[data-ask-announcer]') as HTMLElement
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

/** Nothing left of the source: no formula dollar, no TeX command, no Markdown emphasis. */
function expectSaid(text: string | null) {
  expect(text).not.toMatch(/\$/)
  expect(text).not.toMatch(/\\[a-zA-Z]/)
  expect(text).not.toMatch(/\*/)
}

const BEFORE = [message('s1', 'student', 'Is 1/2 the same as 2/4?'), message('a0', 'assistant', 'Let me look.')]

/** Opens Ask on a conversation with a teacher's help in progress, then lets `reply` arrive. */
async function arrives(reply: ChatMessage) {
  server.seed({ helpRequests: [{ requestId: 'r1', conversationId: 'c1', status: 'in_progress', teacherName: 'Ms Bergmann', createdAt: '2026-12-29T10:00:00.000Z' }] })
  readBack(BEFORE)
  const ask = openAsk()
  await ask.findByText('Let me look.')
  readBack([...BEFORE, reply])
  await advance(5_100)
  await vi.waitFor(() => expect(announcer().textContent).not.toBe(''))
  return announcer().textContent
}

beforeEach(async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  await i18n.changeLanguage('en')
  window.matchMedia = ((query: string) => {
    const min = query.match(/min-width:\s*(\d+)px/)
    return {
      matches: !min || 1280 >= Number(min[1]),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }
  }) as typeof window.matchMedia
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role: 'student' } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  resetAsk()
  server = createFakeAskServer()
})

const originalMatchMedia = window.matchMedia
afterEach(() => {
  window.matchMedia = originalMatchMedia
  vi.useRealTimers()
  vi.clearAllMocks()
  sessionStorage.clear()
})

describe('a finished reply, read out', () => {
  it('says an answer without sections in words', async () => {
    const said = await arrives(message('a1', 'assistant', '**Yes.** $\\frac{1}{2} = \\frac{2}{4}$, *both* halves.'))
    expectSaid(said)
    expect(said).toBe('Yes. 1 over 2 equals 2 over 4, both halves.')
  })

  it("says a teacher's reply in words, with who it is from", async () => {
    const said = await arrives(message('t1', 'teacher', 'Well done: $x^2 = 9$ gives two answers.'))
    expectSaid(said)
    expect(said).toBe('Ms Bergmann: Well done: x squared equals 9 gives two answers.')
  })

  it("keeps a teacher's signs: a teacher's reply is drawn plain, its asterisks and dashes as typed", async () => {
    const said = await arrives(message('t1', 'teacher', '2*3*4 = 24, and 3*4 and 5*6\n- 3 + 5 = 2'))
    expect(said).toBe('Ms Bergmann: 2*3*4 = 24, and 3*4 and 5*6\n- 3 + 5 = 2')
  })

  it('says an answer in its sections in words: its steps and its answer', async () => {
    const structured: StructuredAnswer = {
      kind: 'answer',
      steps: ['**Add** the halves: $\\frac{1}{2} + \\frac{1}{2}$.', 'That is $\\sqrt{1}$.'],
      answer: '$1$',
      hints: ['Think of $\\frac{2}{2}$.'],
      suggestTeacher: false,
    }
    const said = await arrives(message('a1', 'assistant', 'joined', { structured }))
    expectSaid(said)
    expect(said).toContain('Add the halves: 1 over 2 plus 1 over 2.')
    expect(said).toContain('That is square root of 1.')
    expect(said).not.toContain('Think of')
  })

  it('says a formula with a command the words do not know by the command\'s name, never its backslash', async () => {
    const said = await arrives(message('a1', 'assistant', 'Here $\\mathbb{R}$ holds $\\frac{1}{2}$.'))
    expectSaid(said)
    expect(said).toContain('1 over 2')
  })
})

describe('announcementText', () => {
  it('takes away the emphasis MathRenderer draws, and nothing it shows as typed', () => {
    expect(announcementText('**Add** $2$ and *halve*', 'en')).toBe('Add 2 and halve')
    // Shown as typed, so said as typed: headings, list marks, code ticks, a power, a lone pair.
    expect(announcementText('## Steps\n- one `x`', 'en')).toBe('## Steps\n- one `x`')
    expect(announcementText('2**3 and x ** 2, a * b, **open', 'en')).toBe('2**3 and x ** 2, a * b, **open')
  })

  it('plain (a teacher, a student): formulas in words, everything else as typed', () => {
    expect(announcementText('2*3*4 = 24\n- 3 + 5 = 2, **so** $x^2$', 'en', { plain: true })).toBe('2*3*4 = 24\n- 3 + 5 = 2, **so** x squared')
  })

  it('keeps an asterisk inside a formula as maths and leaves prices alone', () => {
    expect(announcementText('$2 * 3$ costs 5 $', 'en')).not.toContain('*')
    expect(announcementText('It costs $5 and the book $10.', 'en')).toBe('It costs $5 and the book $10.')
  })

  it('takes away emphasis that spans a formula', () => {
    expect(announcementText('**so $x = 2$ here**', 'en')).toBe('so x equals 2 here')
  })

  it('leaves no dollar or backslash of a formula, however it is written', () => {
    for (const text of ['$\\text{a \\textbf{b}}$', '$\\sqrt[\\alpha]{x}$', 'so \\(x^2\\) here', 'so \\[\\frac{1}{2}\\] here', 'half is $\\frac{1}{2}', '$\\begin{pmatrix}1\\\\2\\end{pmatrix}$']) {
      for (const plain of [false, true]) {
        const said = announcementText(text, 'en', { plain })
        expect(said, text).not.toMatch(/[$\\]/)
      }
    }
    expect(announcementText('so \\(x^2\\) here', 'en')).toBe('so x squared here')
    expect(announcementText('half is $\\frac{1}{2}', 'en')).toBe('half is 1 over 2')
  })

  it('reads a $ never closed only as far as its formula goes, the rest as words', () => {
    expect(announcementText('half is $\\frac{1}{2} is the answer', 'en')).toBe('half is 1 over 2 is the answer')
    expect(announcementText('half is $\\frac{1}{2} is the answer', 'en', { plain: true })).toBe('half is 1 over 2 is the answer')
  })

  it('says a matrix by its entries: a comma between them, a semicolon at the end of a row', () => {
    const matrix = '$\\begin{pmatrix}1 & -2\\\\3 & 4\\end{pmatrix}$'
    expect(announcementText(matrix, 'en')).toBe('1, minus 2; 3, 4')
    expect(announcementText(matrix, 'de')).toBe('1, minus 2; 3, 4')
    expect(announcementText('$\\begin{bmatrix}-1 & 0\\\\0 & -1\\end{bmatrix}$', 'en')).toBe('minus 1, 0; 0, minus 1')
    expect(announcementText('$f(x) = \\begin{cases}-x & x < 0\\\\x & x \\geq 0\\end{cases}$', 'en')).toMatch(/^f of x equals minus x, x is less than 0; x, x is greater than or equal to 0$/)
  })

  it('drops the columns of an array and keeps an escaped ampersand', () => {
    expect(announcementText('$\\begin{array}{rcl}1 & -2\\\\3 & 4\\end{array}$', 'en')).toBe('1, minus 2; 3, 4')
    expect(announcementText('$A \\& B$', 'en')).toBe('A & B')
  })

  it('says an aligned equation without a sound for its ampersands', () => {
    expect(announcementText('$\\begin{aligned}x &= -2\\\\y &= 3\\end{aligned}$', 'en')).toBe('x equals minus 2; y equals 3')
  })

  it('reads code as typed, formulas or not', () => {
    expect(announcementText('Match `\\(\\d+\\)` and `$\\alpha`', 'en')).toBe('Match `\\(\\d+\\)` and `$\\alpha`')
    expect(announcementText('Run\n```\nprint("\\(x\\)")\n```', 'en')).toBe('Run\n```\nprint("\\(x\\)")\n```')
  })

  it('reads a matrix, deeper braces and escaped signs after a $ never closed', () => {
    expect(announcementText('so $\\begin{pmatrix}1 & -2\\\\3 & 4\\end{pmatrix}', 'en')).toBe('so 1, minus 2; 3, 4')
    expect(announcementText('so $\\frac{1}{2^{n}} here', 'en')).not.toMatch(/[$\\{}]/)
    expect(announcementText('so $5\\%$ and $\\sqrt{x^{2}}\\,dx', 'en')).not.toMatch(/[$\\{}]/)
  })

  it("keeps the backslashes of a teacher's words and of code, which are not formulas", () => {
    expect(announcementText('Open C:\\new\\table, then type \\n', 'en', { plain: true })).toBe('Open C:\\new\\table, then type \\n')
    expect(announcementText('Type `C:\\new\\table` and `\\n`', 'en')).toBe('Type `C:\\new\\table` and `\\n`')
  })

  it('says formulas in the language given', () => {
    expect(announcementText('$\\frac{1}{2}$', 'de')).not.toBe(announcementText('$\\frac{1}{2}$', 'en'))
  })
})

describe('a formula in the verdict card (SpokenMath live)', () => {
  const draw = (text: string) =>
    render(
      <Provider i18n={i18n}>
        <SpokenMath live>{text}</SpokenMath>
      </Provider>,
    )

  it('one it can say: the drawing hidden, the words beside it', () => {
    const { container } = draw('So $\\frac{1}{2}$.')
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull()
    expect(container.querySelector('.sr-only')).toHaveTextContent('So 1 over 2.')
  })

  it('one it cannot (a matrix): left to the drawing and its MathML, never hidden for good', () => {
    const { container } = draw('$\\begin{pmatrix}1\\\\2\\end{pmatrix}$')
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull()
    expect(container.querySelector('.sr-only')).toBeNull()
  })
})
