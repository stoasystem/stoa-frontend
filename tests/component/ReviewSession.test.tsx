/**
 * The review tab is where a question comes back, so it has to be answerable
 * there and it must not show the answer before the student commits to one.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Translated through the real English files, so these assert what a student
// reads rather than the key that produced it. Both namespaces the screen uses:
// the answer controls take their labels from the practice stage's own
// `chapter` file, so that a question reads the same in review as in its lesson.
vi.mock('react-i18next', async () => {
  const files: Record<string, Record<string, unknown>> = {
    practice: (await import('@/i18n/locales/en/practice.json')).default as Record<string, unknown>,
    chapter: (await import('@/i18n/locales/en/chapter.json')).default as Record<string, unknown>,
  }

  function lookup(namespace: string, key: string): string {
    const value = key
      .split('.')
      .reduce<unknown>(
        (node, part) => (node as Record<string, unknown>)?.[part],
        files[namespace] ?? {},
      )
    return typeof value === 'string' ? value : key
  }

  return {
    useTranslation: (namespace = 'practice') => ({
      t: (key: string, options?: Record<string, unknown>) => {
        const count = options?.count
        const plural =
          typeof count === 'number'
            ? lookup(namespace, `${key}_${count === 1 ? 'one' : 'other'}`)
            : key
        const template =
          typeof count === 'number' && !plural.startsWith(key) ? plural : lookup(namespace, key)
        return Object.entries(options ?? {}).reduce(
          (text, [name, value]) => text.split(`{{${name}}}`).join(String(value)),
          template,
        )
      },
      i18n: { language: 'en' },
    }),
  }
})

vi.mock('@/services/practice/practiceApi', () => ({
  getDueReview: vi.fn(),
  getReviewSummary: vi.fn(),
  submitChallengeAnswer: vi.fn(),
}))

import {
  getDueReview,
  submitChallengeAnswer,
} from '@/services/practice/practiceApi'
import { ReviewSession, revealAnswered } from '@/components/practice/ReviewSession'

const mockedDue = vi.mocked(getDueReview)
const mockedAnswer = vi.mocked(submitChallengeAnswer)

function card(overrides = {}) {
  return {
    challengeId: 'brueche-l1-c1',
    lessonId: 'brueche-l1',
    subjectId: 'mathematics',
    topicId: 'brueche',
    prompt: 'Was ist 1/2 + 1/4?',
    options: ['3/4', '2/6', '1/6'],
    type: 'multiple_choice',
    dueAt: '2026-03-02T09:00:00+00:00',
    lapses: 1,
    reps: 2,
    ...overrides,
  }
}

function renderSession() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
  return { ...render(<ReviewSession />, { wrapper: Wrapper }), client }
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('a question that has come back', () => {
  it('shows its figure and its options’ drawings (#504)', async () => {
    const svg = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60">${inner}</svg>`
    mockedDue.mockResolvedValue({
      items: [
        card({
          prompt: 'Welches Rechteck ist halb so breit?',
          figure: svg('<title>Ein Rechteck, 4 cm breit</title><rect width="80" height="40"/>'),
          options: ['A', 'B'],
          optionFigures: [svg('<rect width="40" height="40"/>'), svg('<rect width="20" height="40"/>')],
        }),
        card({ challengeId: 'brueche-l1-c2' }),
      ],
      dueCount: 2,
      generatedAt: '2026-03-02T09:00:00+00:00',
    })
    renderSession()

    // Once in the queue, once on the question's card (card 136).
    await screen.findAllByText('Welches Rechteck ist halb so breit?')
    const [pictured, plain] = document.querySelectorAll<HTMLElement>('[data-review-card]')
    // It names itself, so it keeps its own name.
    expect(within(pictured).getByRole('img', { name: 'Ein Rechteck, 4 cm breit' })).toBeInTheDocument()
    expect(pictured.querySelectorAll('[data-exercise-figure]')).toHaveLength(3)
    expect(within(pictured).getByRole('radio', { name: 'B' }).closest('label')!.querySelector('[data-exercise-figure] svg')).not.toBeNull()
    expect(plain.querySelector('[data-exercise-figure]')).toBeNull()
  })

  it('shows the figure in the new language once the cards are read again (#504)', async () => {
    const cone = (word: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40"><text x="5" y="25">${word}</text></svg>`
    const due = (word: string) => ({ items: [card({ figure: cone(word) })], dueCount: 1, generatedAt: '2026-03-02T09:00:00+00:00' })
    mockedDue.mockResolvedValue(due('Kegel'))
    const { client } = renderSession()
    await waitFor(() => expect(document.querySelector('[data-exercise-figure] text')).toHaveTextContent('Kegel'))

    // What AppProviders does when the reader changes language; the backend
    // then answers in the new one.
    mockedDue.mockResolvedValue(due('Cône'))
    await act(() => client.invalidateQueries())
    await waitFor(() => expect(document.querySelector('[data-exercise-figure] text')).toHaveTextContent('Cône'))
  })

  it('can be answered without leaving the review', async () => {
    mockedDue.mockResolvedValue({
      items: [card()],
      dueCount: 1,
      generatedAt: '2026-03-02T09:00:00+00:00',
    })
    mockedAnswer.mockResolvedValue({
      challengeId: 'brueche-l1-c1',
      correct: true,
      feedback: 'Richtig! Gut gemacht.',
      attemptsRemaining: 2,
    })
    const user = userEvent.setup()
    renderSession()

    await screen.findByText('Was ist 1/2 + 1/4?')
    await user.click(screen.getByRole('radio', { name: '3/4' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))

    await waitFor(() => expect(screen.getByText('Richtig! Gut gemacht.')).toBeInTheDocument())
    expect(mockedAnswer).toHaveBeenCalledWith('brueche-l1-c1', { answer: '3/4' })
  })

  it('keeps the question’s own lines, as its lesson does (#732)', async () => {
    mockedDue.mockResolvedValue({
      items: [card({ prompt: 'Gegeben: $a = 3$.\n\nWie gross ist $2a$?', type: 'text_input', options: [] })],
      dueCount: 1,
      generatedAt: '2026-03-02T09:00:00+00:00',
    })
    renderSession()

    const kept = await waitFor(() => {
      const text = document.querySelector('[data-review-card] [data-bank-text]')
      expect(text).not.toBeNull()
      return text!
    })
    expect(kept).toHaveClass('whitespace-pre-line')
    expect(kept.textContent).toContain('\n\nWie gross ist')
  })

  it('does not reveal the answer before one is chosen', async () => {
    mockedDue.mockResolvedValue({
      items: [card()],
      dueCount: 1,
      generatedAt: '2026-03-02T09:00:00+00:00',
    })
    renderSession()

    await screen.findByText('Was ist 1/2 + 1/4?')

    // Every option is offered on equal terms; nothing marks the right one.
    for (const option of ['3/4', '2/6', '1/6']) {
      expect(screen.getByRole('radio', { name: option })).toBeEnabled()
    }
    expect(screen.queryByText(/correct answer/i)).not.toBeInTheDocument()
  })

  it('offers another go at one that was missed', async () => {
    mockedDue.mockResolvedValue({
      items: [card()],
      dueCount: 1,
      generatedAt: '2026-03-02T09:00:00+00:00',
    })
    mockedAnswer.mockResolvedValue({
      challengeId: 'brueche-l1-c1',
      correct: false,
      feedback: 'Leider falsch.',
      attemptsRemaining: 1,
    })
    const user = userEvent.setup()
    renderSession()

    await screen.findByText('Was ist 1/2 + 1/4?')
    await user.click(screen.getByRole('radio', { name: '2/6' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))

    await waitFor(() => expect(screen.getByText('Leider falsch.')).toBeInTheDocument())
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })

  // #730, with stoa-backend#565: the line a wrong answer is told is the
  // backend's, for that answer. Each attempt shows its own receipt's, as it came.
  it('tells each wrong answer the backend’s line for that answer, as it came (#730)', async () => {
    mockedDue.mockResolvedValue({ items: [card()], dueCount: 1, generatedAt: '2026-03-02T09:00:00+00:00' })
    const wrong = (feedback: string) => ({ challengeId: 'brueche-l1-c1', correct: false, feedback, attemptsRemaining: 1 })
    const first = 'Der Wert stimmt – kürze den Bruch noch vollständig.'
    const second = 'Nicht ganz. Schau dir die Aufgabe nochmals an und versuch es nochmal.'
    mockedAnswer.mockResolvedValueOnce(wrong(first)).mockResolvedValueOnce(wrong(second))
    const user = userEvent.setup()
    renderSession()
    const verdict = () => document.querySelector<HTMLElement>('[data-review-feedback="wrong"]')!

    await screen.findByText('Was ist 1/2 + 1/4?')
    await user.click(screen.getByRole('radio', { name: '2/6' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    await screen.findByText(first)
    // The heading and the backend's line, and nothing else.
    expect(verdict().textContent).toBe(`Not quite${first}`)

    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(screen.queryByText(first)).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: '1/6' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    await screen.findByText(second)
    expect(verdict().textContent).toBe(`Not quite${second}`)
    expect(screen.queryByText(first)).not.toBeInTheDocument()
  })

  it('keeps the explanation back until the student has found the answer', async () => {
    // The explanation states the answer, so showing it beside "try again"
    // would hand over the retry.
    mockedDue.mockResolvedValue({
      items: [card()],
      dueCount: 1,
      generatedAt: '',
    })
    mockedAnswer.mockResolvedValue({
      challengeId: 'brueche-l1-c1',
      correct: false,
      feedback: 'Leider falsch.',
      explanation: '1/2 + 1/4 = 3/4.',
      attemptsRemaining: 1,
    })
    const user = userEvent.setup()
    renderSession()

    await screen.findByText('Was ist 1/2 + 1/4?')
    await user.click(screen.getByRole('radio', { name: '2/6' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))

    await waitFor(() => expect(screen.getByText('Leider falsch.')).toBeInTheDocument())
    expect(screen.queryByText('1/2 + 1/4 = 3/4.')).not.toBeInTheDocument()
  })

  it('sets the formulas in the working as maths, not as the $...$ they arrive in (#181)', async () => {
    // The demo review showed "$\\sqrt{10^2 - 6^2} = \\sqrt{64} = 8$" letter for letter.
    mockedDue.mockResolvedValue({
      items: [card({ prompt: 'Wie lang ist die Kathete, wenn $c = 10$ und $a = 6$?', options: [], type: 'text_input' })],
      dueCount: 1,
      generatedAt: '',
    })
    mockedAnswer.mockResolvedValue({
      challengeId: 'brueche-l1-c1',
      correct: true,
      feedback: 'Richtig.',
      explanation: '$\\sqrt{10^2 - 6^2} = 8$',
      attemptsRemaining: 2,
    })
    const user = userEvent.setup()
    const { container } = renderSession()

    // Drawn, and said in words beside it for a screen reader (#973).
    await screen.findAllByText(/Wie lang ist die Kathete/)
    await user.type(screen.getByLabelText('Your answer'), '8')
    await user.click(screen.getByRole('button', { name: 'Check answer' }))

    await waitFor(() => expect(screen.getByText('Richtig.')).toBeInTheDocument())
    await waitFor(() => expect(container.textContent).not.toContain('$'))
    // Typeset by KaTeX: the prompt's two formulas and the working's one.
    expect(container.querySelectorAll('.katex').length).toBe(3)
  })

  it('renders ordering formulas in both the choices and the chosen order (#181)', async () => {
    mockedDue.mockResolvedValue({
      items: [card({
        prompt: 'Order the sine values.',
        options: ['$\\sin30^\\circ$', '$\\sin90^\\circ$'],
        type: 'ordering',
      })],
      dueCount: 1,
      generatedAt: '',
    })
    const user = userEvent.setup()
    renderSession()

    await screen.findByText('Order the sine values.')
    // jsdom cannot compute MathML styles while resolving KaTeX's accessible name.
    const options = screen.getAllByRole('button', { hidden: true })
    const first = options[0]
    const second = options[1]
    await waitFor(() => {
      expect(first.querySelector('.katex')).not.toBeNull()
      expect(second.querySelector('.katex')).not.toBeNull()
    })
    expect(first.textContent).not.toContain('$')
    expect(second.textContent).not.toContain('$')

    await user.click(first)
    const chosen = screen.getByRole('listitem')
    await waitFor(() => expect(chosen.querySelector('.katex')).not.toBeNull())
    expect(chosen.textContent).not.toContain('$')
    expect(first).toHaveAttribute('aria-pressed', 'true')
    // A tile not chosen is ruled with the gated field rule, not white at 10% (#191 review).
    expect(second.className).toContain('border-[color:var(--on-sky-field-rule)]')
    expect(second.className).not.toContain('border-white/10')
  })

  it('says which option is chosen, not only by its colour (#181)', async () => {
    // The stage's own options since #181: radios, so the choice is the input's.
    mockedDue.mockResolvedValue({ items: [card()], dueCount: 1, generatedAt: '' })
    const user = userEvent.setup()
    renderSession()

    await screen.findByText('Was ist 1/2 + 1/4?')
    await user.click(screen.getByRole('radio', { name: '2/6' }))

    expect(screen.getByRole('radio', { name: '2/6' })).toBeChecked()
    expect(screen.getByRole('radio', { name: '3/4' })).not.toBeChecked()
  })

  it('gives a typed question somewhere to type', async () => {
    // It had none: review drew options and nothing else, so a question whose
    // answer is written out had only a Check button under it and could never
    // leave the list (card 124).
    mockedDue.mockResolvedValue({
      items: [
        card({
          prompt: 'Kürze den Bruch 12/18 so weit wie möglich.',
          options: [],
          type: 'text_input',
        }),
      ],
      dueCount: 1,
      generatedAt: '',
    })
    mockedAnswer.mockResolvedValue({
      challengeId: 'brueche-l1-c1',
      correct: true,
      feedback: 'Richtig! Gut gemacht.',
      explanation: '12/18 = 2/3.',
      attemptsRemaining: 2,
    })
    const user = userEvent.setup()
    renderSession()

    // The question has to be on screen before anything under it is asserted:
    // the cards arrive from `GET /practice/review/due`.
    await screen.findByText('Kürze den Bruch 12/18 so weit wie möglich.')
    const field = screen.getByLabelText('Your answer')
    await user.type(field, '2/3')
    await user.click(screen.getByRole('button', { name: 'Check answer' }))

    await waitFor(() => expect(screen.getByText('Richtig! Gut gemacht.')).toBeInTheDocument())
    expect(mockedAnswer).toHaveBeenCalledWith('brueche-l1-c1', { answer: '2/3' })
    // Right, so the working is shown.
    expect(screen.getByText('12/18 = 2/3.')).toBeInTheDocument()
  })

  it('holds the explanation back when a typed answer is wrong, and offers another go', async () => {
    mockedDue.mockResolvedValue({
      items: [card({ options: [], type: 'text_input' })],
      dueCount: 1,
      generatedAt: '',
    })
    mockedAnswer.mockResolvedValue({
      challengeId: 'brueche-l1-c1',
      correct: false,
      feedback: 'Leider falsch.',
      explanation: '1/2 + 1/4 = 3/4.',
      attemptsRemaining: 1,
    })
    const user = userEvent.setup()
    renderSession()

    await screen.findByText('Was ist 1/2 + 1/4?')
    await user.type(screen.getByLabelText('Your answer'), '1/6')
    await user.click(screen.getByRole('button', { name: 'Check answer' }))

    await waitFor(() => expect(screen.getByText('Leider falsch.')).toBeInTheDocument())
    expect(screen.queryByText('1/2 + 1/4 = 3/4.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
    // The second go starts from an empty field, not from what was wrong.
    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(screen.getByLabelText('Your answer')).toHaveValue('')
  })

  it('will not let a question be checked until it has been answered', async () => {
    mockedDue.mockResolvedValue({
      items: [card({ options: [], type: 'text_input' })],
      dueCount: 1,
      generatedAt: '',
    })
    const user = userEvent.setup()
    renderSession()

    await screen.findByText('Was ist 1/2 + 1/4?')
    const check = screen.getByRole('button', { name: 'Check answer' })
    expect(check).toBeDisabled()

    // Spaces are not an answer.
    await user.type(screen.getByLabelText('Your answer'), '   ')
    expect(check).toBeDisabled()

    await user.type(screen.getByLabelText('Your answer'), '2/3')
    expect(check).toBeEnabled()
  })

  it('writes an explanation in a box big enough for one', async () => {
    mockedDue.mockResolvedValue({
      items: [card({ options: [], type: 'explanation' })],
      dueCount: 1,
      generatedAt: '',
    })
    renderSession()

    await screen.findByText('Was ist 1/2 + 1/4?')
    expect(screen.getByLabelText('Your answer').tagName).toBe('TEXTAREA')
  })

  it('sends an order as the list it is, in the order it was tapped', async () => {
    mockedDue.mockResolvedValue({
      items: [card({ options: ['1/6', '2/6', '3/4'], type: 'ordering' })],
      dueCount: 1,
      generatedAt: '',
    })
    mockedAnswer.mockResolvedValue({
      challengeId: 'brueche-l1-c1',
      correct: true,
      feedback: 'Richtig! Gut gemacht.',
      attemptsRemaining: 2,
    })
    const user = userEvent.setup()
    renderSession()

    await screen.findByText('Was ist 1/2 + 1/4?')
    expect(screen.getByRole('button', { name: 'Check answer' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: '2/6' }))
    await user.click(screen.getByRole('button', { name: '1/6' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))

    await waitFor(() => expect(screen.getByText('Richtig! Gut gemacht.')).toBeInTheDocument())
    expect(mockedAnswer).toHaveBeenCalledWith('brueche-l1-c1', { answer: ['2/6', '1/6'] })
  })

  it('says so rather than offer a dead button when a question has nothing to pick from', async () => {
    mockedDue.mockResolvedValue({
      items: [card({ options: [], type: 'multiple_choice' })],
      dueCount: 1,
      generatedAt: '',
    })
    renderSession()

    await screen.findByText('Was ist 1/2 + 1/4?')
    expect(
      screen.getByText('This question cannot be answered here. Open it in its lesson.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Check answer' })).not.toBeInTheDocument()
  })

  it('leaves no kind of question without a way to answer it', async () => {
    // Over the whole set of kinds rather than the one that was reported: the
    // bug was a branch that handled `multiple_choice` and silently drew
    // nothing for the rest. A kind neither screen has heard of is typed, which
    // is what the backend falls back to as well.
    const kinds = [
      { type: 'multiple_choice', options: ['3/4', '2/6'] },
      { type: 'text_input', options: [] },
      { type: 'explanation', options: [] },
      { type: 'ordering', options: ['3/4', '2/6'] },
      { type: 'a_kind_invented_after_this_test', options: [] },
    ]
    const user = userEvent.setup()

    // One kind per render, so a control belonging to a neighbouring question
    // can never stand in for a missing one.
    for (const kind of kinds) {
      mockedDue.mockResolvedValue({
        items: [card(kind)],
        dueCount: 1,
        generatedAt: '',
      })
      renderSession()
      await screen.findByText('Was ist 1/2 + 1/4?')

      const check = screen.getByRole('button', { name: 'Check answer' })
      // Nothing is checkable before it is answered …
      expect(check, kind.type).toBeDisabled()

      // … and every kind offers something that makes it checkable.
      const field = screen.queryByLabelText('Your answer')
      if (field) {
        await user.type(field, '2/3')
      } else {
        await user.click(screen.queryByRole('radio', { name: '2/6' }) ?? screen.getByRole('button', { name: '2/6' }))
      }
      expect(check, kind.type).toBeEnabled()
      cleanup()
    }
  })

  it('says so plainly when nothing is waiting', async () => {
    mockedDue.mockResolvedValue({ items: [], dueCount: 0, generatedAt: '' })
    renderSession()

    expect(await screen.findByText(/nothing to review right now/i)).toBeInTheDocument()
  })

  it('shows how often a question has caught the student out', async () => {
    mockedDue.mockResolvedValue({
      items: [card({ lapses: 3 })],
      dueCount: 1,
      generatedAt: '',
    })
    renderSession()

    expect(await screen.findByText('missed 3 times')).toBeInTheDocument()
  })
})

describe('a queue on the left, one question on the right (card 136)', () => {
  beforeEach(() => {
    mockedDue.mockReset()
    mockedAnswer.mockReset()
  })

  function threeDue() {
    mockedDue.mockResolvedValue({
      items: [
        card({ challengeId: 'q1', prompt: 'Erste Frage' }),
        card({ challengeId: 'q2', prompt: 'Zweite Frage' }),
        card({ challengeId: 'q3', prompt: 'Dritte Frage' }),
      ],
      dueCount: 3,
      generatedAt: '',
    })
  }
  const visibleCards = () => [...document.querySelectorAll<HTMLElement>('[data-review-card]')].filter((node) => !node.hidden)
  const queueItems = () => within(screen.getByRole('navigation', { name: 'Questions due' })).getAllByRole('button')

  it('lists every due question and shows one at a time', async () => {
    threeDue()
    renderSession()
    await waitFor(() => expect(screen.getByRole('navigation', { name: 'Questions due' }).querySelectorAll('button')).toHaveLength(3))

    expect(queueItems()).toHaveLength(3)
    expect(queueItems()[0]).toHaveAttribute('aria-current', 'step')
    expect(visibleCards()).toHaveLength(1)
    expect(visibleCards()[0]).toHaveTextContent('Erste Frage')
    // #969: only the card shown and the one Next will show are built, so Next costs one card.
    expect(document.querySelectorAll('[data-review-card]')).toHaveLength(2)
  })

  it('marks an answer in the queue, offers the next one, and keeps the verdict on the way back', async () => {
    threeDue()
    mockedAnswer.mockResolvedValue({ challengeId: 'q1', correct: true, feedback: 'Richtig! Gut gemacht.', attemptsRemaining: 2 })
    const user = userEvent.setup()
    renderSession()
    await waitFor(() => expect(screen.getByRole('navigation', { name: 'Questions due' }).querySelectorAll('button')).toHaveLength(3))

    await user.click(screen.getByRole('radio', { name: '3/4' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    await waitFor(() => expect(screen.getByText('Richtig! Gut gemacht.')).toBeInTheDocument())
    expect(queueItems()[0]).toHaveAttribute('data-review-queue-item', 'right')
    expect(queueItems()[0]).toHaveTextContent('answered right')

    await user.click(screen.getByRole('button', { name: 'Next question' }))
    expect(visibleCards()[0]).toHaveTextContent('Zweite Frage')
    expect(queueItems()[1]).toHaveAttribute('aria-current', 'step')

    // Back to the first: its verdict is still there, not asked again.
    await user.click(queueItems()[0])
    expect(visibleCards()[0]).toHaveTextContent('Richtig! Gut gemacht.')
    expect(screen.queryByRole('button', { name: 'Check answer' })).not.toBeInTheDocument()
    expect(mockedAnswer).toHaveBeenCalledTimes(1)
  })

  // #969: shown by Next, the next card was laid out in the click, on top of the copy of the one leaving.
  // It is laid out ahead instead, hidden all the same: not seen, not read out, not reached.
  it('lays the card Next shows out ahead, out of sight and out of reach, and shows it as it is', async () => {
    threeDue()
    mockedAnswer.mockResolvedValue({ challengeId: 'q1', correct: true, feedback: 'Richtig! Gut gemacht.', attemptsRemaining: 2 })
    const user = userEvent.setup()
    renderSession()
    await waitFor(() => expect(queueItems()).toHaveLength(3))

    const laidOut = () => document.querySelector<HTMLElement>('[data-review-laid-out]')
    await waitFor(() => expect(laidOut()).toHaveTextContent('Zweite Frage'))
    expect(laidOut()!.hidden).toBe(true)
    expect(laidOut()).toHaveAttribute('inert')
    expect(laidOut()).toHaveClass('invisible', 'absolute', 'pointer-events-none')
    // `hidden` is `display: none !important`; laid out, it is a flex column all the same.
    expect(laidOut()!.style.getPropertyValue('display')).toBe('flex')
    expect(laidOut()!.style.getPropertyPriority('display')).toBe('important')
    expect(visibleCards()).toHaveLength(1)

    await user.click(screen.getByRole('radio', { name: '3/4' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    await user.click(await screen.findByRole('button', { name: 'Next question' }))
    const shown = visibleCards()
    expect(shown).toHaveLength(1)
    expect(shown[0]).toHaveTextContent('Zweite Frage')
    expect(shown[0]).not.toHaveAttribute('data-review-laid-out')
    expect(shown[0]).not.toHaveAttribute('inert')
    expect(shown[0]).not.toHaveClass('invisible')
    expect(shown[0].style.getPropertyValue('display')).toBe('')
    await waitFor(() => expect(laidOut()).toHaveTextContent('Dritte Frage'))
  })

  // #969 review: a card left with what `kept` cannot hold stays on the page, so it is there on the way back.
  // Four, so that the first is not the one after the third, which is on the page anyway.
  function fourDue() {
    mockedDue.mockResolvedValue({
      items: ['Erste', 'Zweite', 'Dritte', 'Vierte'].map((word, index) => card({ challengeId: `q${index + 1}`, prompt: `${word} Frage` })),
      dueCount: 4,
      generatedAt: '',
    })
  }

  it('keeps a card whose answer could not be recorded, its message with it, while another is open', async () => {
    fourDue()
    mockedAnswer.mockRejectedValue(new Error('offline'))
    const user = userEvent.setup()
    renderSession()
    await waitFor(() => expect(queueItems()).toHaveLength(4))
    await user.click(screen.getByRole('radio', { name: '3/4' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    expect(await screen.findByText('That answer could not be recorded. Try again.')).toBeInTheDocument()

    await user.click(queueItems()[2])
    expect(visibleCards()[0]).toHaveTextContent('Dritte Frage')
    await user.click(queueItems()[0])
    expect(visibleCards()[0]).toHaveTextContent('That answer could not be recorded. Try again.')
    expect(screen.getByRole('radio', { name: '3/4' })).toBeChecked()
  })

  it('keeps a card with a reading text once seen, with what it holds of its own, while another is open', async () => {
    mockedDue.mockResolvedValue({
      items: [
        card({ challengeId: 'q1', prompt: 'Erste Frage', passage: { title: 'Die Mühle', text: 'Am Fluss stand eine Mühle.' } }),
        card({ challengeId: 'q2', prompt: 'Zweite Frage' }),
        card({ challengeId: 'q3', prompt: 'Dritte Frage' }),
        card({ challengeId: 'q4', prompt: 'Vierte Frage' }),
      ],
      dueCount: 4,
      generatedAt: '',
    })
    const user = userEvent.setup()
    renderSession()
    await waitFor(() => expect(queueItems()).toHaveLength(4))
    const first = visibleCards()[0]
    await user.click(queueItems()[2])
    await user.click(queueItems()[0])
    expect(visibleCards()[0]).toBe(first)

    // Answered, and not right: still where it was read to (#969 second review).
    mockedAnswer.mockResolvedValue({ challengeId: 'q1', correct: false, feedback: 'Nicht ganz.', attemptsRemaining: 0 })
    await user.click(screen.getByRole('radio', { name: '2/6' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    await waitFor(() => expect(mockedAnswer).toHaveBeenCalled())
    await user.click(queueItems()[2])
    await user.click(queueItems()[0])
    expect(visibleCards()[0]).toBe(first)
  })

  it('says how many of the star’s due questions this round holds when the server cut the page', async () => {
    mockedDue.mockResolvedValue({
      items: Array.from({ length: 20 }, (_, index) => card({ challengeId: `q${index}`, prompt: `Frage ${index}` })),
      dueCount: 26,
      generatedAt: '',
    })
    renderSession()
    await waitFor(() => expect(screen.getByRole('navigation', { name: 'Questions due' }).querySelectorAll('button')).toHaveLength(20))
    expect(document.querySelector('[data-review-due]')).toHaveTextContent('This round: 20 of 26 due questions')
  })

  it('says only the count when the round holds every due question', async () => {
    threeDue()
    renderSession()
    await waitFor(() => expect(screen.getByRole('navigation', { name: 'Questions due' }).querySelectorAll('button')).toHaveLength(3))
    expect(document.querySelector('[data-review-due]')).toHaveTextContent('3 questions are due')
  })

  // 题号里的 sr-only 文字是绝对定位，横排滚动框不是它的定位祖先时会把整页撑宽
  it('keeps the queue’s hidden labels inside the row that scrolls', async () => {
    threeDue()
    renderSession()
    await waitFor(() => expect(queueItems()).toHaveLength(3))
    const row = document.querySelector('[data-review-queue]')!
    expect(row.className).toMatch(/(^|\s)relative(\s|$)/)
    expect(row.className).toMatch(/(^|\s)overflow-x-auto(\s|$)/)
    for (const item of queueItems()) expect(item.className).toMatch(/(^|\s)relative(\s|$)/)
  })

  it('draws a single question alone, with no queue', async () => {
    mockedDue.mockResolvedValue({ items: [card()], dueCount: 1, generatedAt: '' })
    renderSession()
    await screen.findByText('Was ist 1/2 + 1/4?')
    expect(screen.queryByRole('navigation', { name: 'Questions due' })).not.toBeInTheDocument()
  })
})

describe('after a question is answered (#264)', () => {
  // These queue one reply per request; a test that stops early must not leave
  // its unused ones to the next.
  beforeEach(() => {
    mockedDue.mockReset()
    mockedAnswer.mockReset()
  })

  // The app's defaults: a list is fresh for a minute, so a cached one is
  // served without asking the server again.
  function sessionClient() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } })
    function Wrapper({ children }: { children: ReactNode }) {
      return <QueryClientProvider client={client}>{children}</QueryClientProvider>
    }
    return { client, open: () => render(<ReviewSession unitId="brueche" />, { wrapper: Wrapper }) }
  }

  async function answerTheCard() {
    const user = userEvent.setup()
    await screen.findByText('Was ist 1/2 + 1/4?')
    await user.click(screen.getByRole('radio', { name: '3/4' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    await waitFor(() => expect(screen.getByText('Richtig!')).toBeInTheDocument())
  }

  it('is not offered again when the student comes back within the minute', async () => {
    mockedDue
      .mockResolvedValueOnce({ items: [card()], dueCount: 1, generatedAt: '' })
      .mockResolvedValueOnce({ items: [], dueCount: 0, generatedAt: '' })
    mockedAnswer.mockResolvedValue({ challengeId: 'brueche-l1-c1', correct: true, feedback: 'Richtig!', attemptsRemaining: 2 })
    const { open } = sessionClient()

    const first = open()
    await answerTheCard()
    // It stays on screen, with its feedback, while the student is still here.
    expect(screen.getByText('Was ist 1/2 + 1/4?')).toBeInTheDocument()
    first.unmount()

    // Back to the map, then the same star again.
    open()
    expect(screen.queryByText('Was ist 1/2 + 1/4?')).not.toBeInTheDocument()
    await screen.findByText('Nothing to review right now')
    expect(mockedDue).toHaveBeenCalledTimes(2)
    expect(mockedAnswer).toHaveBeenCalledTimes(1)
  })

  it('is not offered again when the student left before the reply came', async () => {
    mockedDue
      .mockResolvedValueOnce({ items: [card()], dueCount: 1, generatedAt: '' })
      .mockResolvedValueOnce({ items: [], dueCount: 0, generatedAt: '' })
    mockedAnswer.mockReturnValue(new Promise(() => {}))
    const { open } = sessionClient()
    const user = userEvent.setup()

    const first = open()
    await screen.findByText('Was ist 1/2 + 1/4?')
    await user.click(screen.getByRole('radio', { name: '3/4' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    first.unmount()

    open()
    await screen.findByText('Nothing to review right now')
    expect(mockedDue).toHaveBeenCalledTimes(2)
  })

  it('keeps the list when nothing was answered', async () => {
    mockedDue.mockResolvedValue({ items: [card()], dueCount: 1, generatedAt: '' })
    const { open } = sessionClient()

    const first = open()
    await screen.findByText('Was ist 1/2 + 1/4?')
    first.unmount()
    open()

    expect(screen.getByText('Was ist 1/2 + 1/4?')).toBeInTheDocument()
    expect(mockedDue).toHaveBeenCalledTimes(1)
  })

  it('tells the sky, so the "Review N" on the star moves', async () => {
    mockedDue.mockResolvedValue({ items: [card()], dueCount: 1, generatedAt: '' })
    mockedAnswer.mockResolvedValue({ challengeId: 'brueche-l1-c1', correct: true, feedback: 'Richtig!', attemptsRemaining: 2 })
    const { client, open } = sessionClient()
    const sky = ['practice', 'knowledge-map', '']
    client.setQueryData(sky, { stars: [] })

    open()
    await answerTheCard()

    expect(client.getQueryState(sky)?.isInvalidated).toBe(true)
  })
})

describe('a review list that could not be loaded', () => {
  it('can be asked for again', async () => {
    mockedDue
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ items: [card()], dueCount: 1, generatedAt: '' })
    const user = userEvent.setup()
    renderSession()

    await screen.findByText('Your review list could not be loaded.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    await screen.findByText('Was ist 1/2 + 1/4?')
    expect(mockedDue).toHaveBeenCalledTimes(2)
  })
})

describe('the keyboard through a question (#342)', () => {
  it('moves to Try again with a wrong verdict, and back to the first piece of an ordering after it', async () => {
    mockedDue.mockResolvedValue({
      items: [card({ options: ['1/6', '2/6', '3/4'], type: 'ordering' })],
      dueCount: 1,
      generatedAt: '',
    })
    mockedAnswer.mockResolvedValue({ challengeId: 'brueche-l1-c1', correct: false, feedback: 'Leider falsch.', attemptsRemaining: 1 })
    const user = userEvent.setup()
    renderSession()

    await screen.findByText('Was ist 1/2 + 1/4?')
    await user.click(screen.getByRole('button', { name: '2/6' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))

    const again = await screen.findByRole('button', { name: /try again/i })
    expect(again).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: '1/6' })).toHaveFocus()
  })

  it('moves to the verdict when the answer was right', async () => {
    mockedDue.mockResolvedValue({ items: [card()], dueCount: 1, generatedAt: '' })
    mockedAnswer.mockResolvedValue({ challengeId: 'brueche-l1-c1', correct: true, feedback: 'Richtig! Gut gemacht.', attemptsRemaining: 2 })
    const user = userEvent.setup()
    renderSession()

    await screen.findByText('Was ist 1/2 + 1/4?')
    await user.click(screen.getByRole('radio', { name: '3/4' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))

    await screen.findByText('Richtig! Gut gemacht.')
    expect(document.querySelector('[data-review-feedback]')).toHaveFocus()
  })
})

describe('the verdict is read out (#408)', () => {
  it('arrives in a region that was there before it, while the keyboard goes on to Try again', async () => {
    mockedDue.mockResolvedValue({ items: [card()], dueCount: 1, generatedAt: '' })
    mockedAnswer.mockResolvedValue({ challengeId: 'brueche-l1-c1', correct: false, feedback: 'Leider falsch.', attemptsRemaining: 1 })
    const user = userEvent.setup()
    renderSession()

    await screen.findByText('Was ist 1/2 + 1/4?')
    const region = screen.getByRole('status')
    expect(region).toBeEmptyDOMElement()
    await user.click(screen.getByRole('radio', { name: '2/6' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))

    expect(await screen.findByRole('button', { name: /try again/i })).toHaveFocus()
    expect(screen.getByRole('status')).toBe(region)
    expect(region).toHaveTextContent('Leider falsch.')
    expect(region).toHaveAttribute('data-review-feedback', 'wrong')
    // Try again is said by the focus; it is not read a second time with the verdict.
    expect(region).not.toHaveTextContent(/try again/i)
  })

  it('stays when Try again empties it, ready for the next verdict', async () => {
    mockedDue.mockResolvedValue({ items: [card()], dueCount: 1, generatedAt: '' })
    mockedAnswer
      .mockResolvedValueOnce({ challengeId: 'brueche-l1-c1', correct: false, feedback: 'Leider falsch.', attemptsRemaining: 1 })
      .mockResolvedValueOnce({ challengeId: 'brueche-l1-c1', correct: false, feedback: 'Noch einmal falsch.', attemptsRemaining: 0 })
    const user = userEvent.setup()
    renderSession()

    await screen.findByText('Was ist 1/2 + 1/4?')
    const region = screen.getByRole('status')
    await user.click(screen.getByRole('radio', { name: '2/6' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    await user.click(await screen.findByRole('button', { name: /try again/i }))

    expect(screen.getByRole('status')).toBe(region)
    expect(region).toBeEmptyDOMElement()
    expect(region).not.toHaveAttribute('data-review-feedback')
    await user.click(screen.getByRole('radio', { name: '1/6' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))

    await waitFor(() => expect(region).toHaveTextContent('Noch einmal falsch.'))
    expect(screen.getByRole('button', { name: /try again/i })).toHaveFocus()
  })
})

// The focus reads what it lands on, and the region reads what arrives in it:
// a right verdict in the region that also took the focus was said twice.
describe('a right verdict is read once (#453)', () => {
  it('takes the focus outside the region, which stays empty', async () => {
    mockedDue.mockResolvedValue({ items: [card()], dueCount: 1, generatedAt: '' })
    mockedAnswer.mockResolvedValue({ challengeId: 'brueche-l1-c1', correct: true, feedback: 'Richtig! Gut gemacht.', attemptsRemaining: 2 })
    const user = userEvent.setup()
    renderSession()

    await screen.findByText('Was ist 1/2 + 1/4?')
    const region = screen.getByRole('status')
    await user.click(screen.getByRole('radio', { name: '3/4' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))

    const verdict = (await screen.findByText('Richtig! Gut gemacht.')).closest<HTMLElement>('[data-review-feedback]')
    expect(verdict).toHaveFocus()
    expect(verdict).toHaveAttribute('data-review-feedback', 'correct')
    expect(verdict).toHaveTextContent('This one will come back later')
    // Not a region of its own, and not inside one.
    expect(verdict?.closest('[aria-live], [role="status"], [role="alert"]')).toBeNull()
    expect(screen.getByRole('status')).toBe(region)
    expect(region).toBeEmptyDOMElement()
    expect(region).not.toHaveAttribute('data-review-feedback')
  })

  it('is not read by the region after a wrong one was', async () => {
    mockedDue.mockResolvedValue({ items: [card()], dueCount: 1, generatedAt: '' })
    mockedAnswer
      .mockResolvedValueOnce({ challengeId: 'brueche-l1-c1', correct: false, feedback: 'Leider falsch.', attemptsRemaining: 1 })
      .mockResolvedValueOnce({ challengeId: 'brueche-l1-c1', correct: true, feedback: 'Richtig! Gut gemacht.', attemptsRemaining: 0 })
    const user = userEvent.setup()
    renderSession()

    await screen.findByText('Was ist 1/2 + 1/4?')
    const region = screen.getByRole('status')
    await user.click(screen.getByRole('radio', { name: '2/6' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    // A wrong one is still the region's to say, with the focus on Try again.
    expect(await screen.findByRole('button', { name: /try again/i })).toHaveFocus()
    expect(region).toHaveTextContent('Leider falsch.')
    expect(document.querySelector('[data-review-feedback="correct"]')).toBeNull()
    await user.click(screen.getByRole('button', { name: /try again/i }))
    await user.click(screen.getByRole('radio', { name: '3/4' }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))

    const verdict = (await screen.findByText('Richtig! Gut gemacht.')).closest('[data-review-feedback]')
    expect(verdict).toHaveFocus()
    expect(screen.getByRole('status')).toBe(region)
    expect(region).toBeEmptyDOMElement()
  })
})

describe('why a question is due now (#684)', () => {
  const reason = (overrides = {}) => ({
    daysOverdue: 0,
    retrievability: 0.6,
    targetRetention: 0.9,
    latestWrong: false,
    band: 'forgetting',
    bandLabel: 'Fast vergessen',
    ...overrides,
  })

  function due(items: ReturnType<typeof card>[]) {
    mockedDue.mockResolvedValue({ items, dueCount: items.length, generatedAt: '2026-03-02T09:00:00+00:00' })
  }

  // Only the card shown and the next are built (#969): open the one asked for from the queue first.
  const reasonOf = async (index: number) => {
    const queue = screen.queryByRole('navigation', { name: 'Questions due' })
    if (queue) await userEvent.click(within(queue).getAllByRole('button')[index])
    const shown = [...document.querySelectorAll<HTMLElement>('[data-review-card]')].find((node) => !node.hidden)
    return shown?.querySelector('[data-review-reason]') ?? null
  }

  it('names each band in words, with the days it has waited, and never a percentage', async () => {
    due([
      card({ challengeId: 'a', reason: reason({ band: 'fading', daysOverdue: 0 }) }),
      card({ challengeId: 'b', reason: reason({ band: 'forgetting', daysOverdue: 1 }) }),
      card({ challengeId: 'c', reason: reason({ band: 'forgotten', daysOverdue: 12, retrievability: 0.31 }) }),
    ])
    renderSession()
    await waitFor(() => expect(screen.getByRole('navigation', { name: 'Questions due' }).querySelectorAll('button')).toHaveLength(3))

    const said = [await reasonOf(0), await reasonOf(1), await reasonOf(2)]
    expect(said[0]).toHaveTextContent(/^Getting fuzzy$/)
    expect(said[1]).toHaveTextContent(/^Almost forgotten · 1 day overdue$/)
    expect(said[2]).toHaveTextContent(/^Probably forgotten · 12 days overdue$/)
    for (const node of said) {
      expect(node?.textContent).not.toMatch(/%|\d\.\d/)
    }
  })

  it('says a fresh card missed last time is back because it was wrong', async () => {
    due([card({ reason: reason({ band: 'fresh', latestWrong: true, retrievability: 0.99 }) })])
    renderSession()
    await waitFor(async () => expect(await reasonOf(0)).toHaveTextContent(/^Wrong last time$/))
  })

  it('shows nothing for a card with no reason, or with no band, and still answers it', async () => {
    due([
      card({ challengeId: 'old' }),
      card({ challengeId: 'null', reason: null }),
      card({ challengeId: 'unanswered', reason: reason({ band: null, bandLabel: null, retrievability: null }) }),
    ])
    renderSession()
    await waitFor(() => expect(screen.getByRole('navigation', { name: 'Questions due' }).querySelectorAll('button')).toHaveLength(3))
    expect(document.querySelector('[data-review-reason]')).toBeNull()
    // One question at a time (card 136): each, opened from the queue, has its Check.
    const user = userEvent.setup()
    const queue = within(screen.getByRole('navigation', { name: 'Questions due' }))
    for (const [index] of ['old', 'null', 'unanswered'].entries()) {
      await user.click(queue.getAllByRole('button')[index])
      expect(screen.getAllByRole('button', { name: 'Check answer' })).toHaveLength(1)
      expect([...document.querySelectorAll<HTMLElement>('[data-review-card]')].filter((node) => !node.hidden)).toHaveLength(1)
    }
  })

  it('falls back to the server’s label for a band this build does not know', async () => {
    due([card({ reason: reason({ band: 'vanished', bandLabel: 'Ganz weg', daysOverdue: 2 }) })])
    renderSession()
    await waitFor(async () => expect(await reasonOf(0)).toHaveTextContent(/^Ganz weg · 2 days overdue$/))
  })
})

describe('the verdict and the way on are scrolled into view (card 136, Fable N4)', () => {
  const box = (top: number, bottom: number) => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) }) as DOMRect
  const element = (top: number, bottom: number) => {
    const node = document.createElement('div')
    node.getBoundingClientRect = () => box(top, bottom)
    return node
  }
  let scrollBy: ReturnType<typeof vi.fn>
  beforeEach(() => {
    scrollBy = vi.fn()
    window.scrollBy = scrollBy as unknown as typeof window.scrollBy
    document.documentElement.style.setProperty('--space-16', '16px')
  })
  afterEach(() => {
    document.documentElement.style.removeProperty('--space-16')
  })

  it('pushes the card up until its last button clears the bottom', () => {
    revealAnswered(element(100, window.innerHeight + 60), element(400, 500), false)
    expect(scrollBy).toHaveBeenCalledWith({ top: 76, behavior: 'smooth' })
  })

  it('never pushes the start of the feedback out of sight, and jumps under reduced motion', () => {
    revealAnswered(element(100, window.innerHeight + 600), element(200, 300), true)
    expect(scrollBy).toHaveBeenCalledWith({ top: 184, behavior: 'auto' })
  })

  it('leaves a card that already fits alone', () => {
    revealAnswered(element(100, window.innerHeight - 40), element(200, 300), false)
    expect(scrollBy).not.toHaveBeenCalled()
  })
})
