/**
 * The reading text over a question (stoa-backend#807): its sections, folding
 * it away, and staying where it was left from one question to the next.
 */
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it } from 'vitest'
import { ExercisePassage } from '@/features/chapter/ExercisePassage'
import { passageParagraphs, type PassagePlace } from '@/features/chapter/passage'
import i18n from '@/i18n'

const PASSAGE = {
  title: 'Sieben Minuten',
  text: '[1] In der Küche hing eine Uhr.\n\n«Sie geht falsch.»\n\n[2] Am Samstag hatte Grossvater Geburtstag.',
}

/** `question` stands for the exercise on screen: a new one mounts the text anew, as the stage does. */
const shown = ({ question, ...props }: Partial<Parameters<typeof ExercisePassage>[0]> & { question?: string } = {}) => (
  <I18nextProvider i18n={i18n}>
    <ExercisePassage key={question} passage={PASSAGE} subjectId="german" {...props} />
  </I18nextProvider>
)
const text = () => document.querySelector<HTMLElement>('[data-passage-text]')!

describe('the reading text of an exercise', () => {
  beforeEach(() => i18n.changeLanguage('en'))

  it('reads the sections off the text, and only at the start of a paragraph', () => {
    expect(passageParagraphs('[1] Eins [2] zwei.\r\n\r\nDrei.\n\n\n[12] Vier.')).toEqual([
      { section: '1', body: 'Eins [2] zwei.' },
      { section: null, body: 'Drei.' },
      { section: '12', body: 'Vier.' },
    ])
  })

  it('shows the whole text, in its own language, and the numbers the questions name', () => {
    render(shown())
    expect(screen.getByRole('region', { name: 'Sieben Minuten' })).toBeInTheDocument()
    expect(text()).toHaveAttribute('lang', 'de')
    expect(text().querySelectorAll('p')).toHaveLength(3)
    expect([...text().querySelectorAll('[data-passage-section]')].map((node) => node.textContent)).toEqual(['1', '2'])
    expect(text()).not.toHaveTextContent('[1]')
  })

  it('says that more of the text is below, until its end is reached', () => {
    render(shown())
    const box = text()
    expect(box).not.toHaveAttribute('data-more-below')
    Object.defineProperties(box, { clientHeight: { value: 300 }, scrollHeight: { value: 900 } })
    fireEvent.scroll(box, { target: { scrollTop: 100 } })
    expect(box).toHaveAttribute('data-more-below')
    fireEvent.scroll(box, { target: { scrollTop: 600 } })
    expect(box).not.toHaveAttribute('data-more-below')
  })

  it('folds away and comes back', async () => {
    const user = userEvent.setup()
    render(shown())
    await user.click(screen.getByRole('button', { name: 'Hide text' }))
    expect(text()).not.toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Show text' }))
    expect(text()).toBeVisible()
  })

  it('stays as it was left for the next question about the same text, and starts afresh for another', async () => {
    const user = userEvent.setup()
    const place = createRef<PassagePlace>() as { current: PassagePlace | null }
    const { rerender } = render(shown({ question: 'q1', place }))
    fireEvent.scroll(text(), { target: { scrollTop: 120 } })
    rerender(shown({ question: 'q2', place }))
    expect(text().scrollTop).toBe(120)

    await user.click(screen.getByRole('button', { name: 'Hide text' }))
    rerender(shown({ question: 'q3', place }))
    expect(screen.getByRole('button', { name: 'Show text' })).toHaveAttribute('aria-expanded', 'false')

    rerender(shown({ question: 'q4', place, passage: { title: 'Ein anderer', text: 'Neu.' } }))
    expect(text()).toBeVisible()
    expect(text().scrollTop).toBe(0)
  })
})
