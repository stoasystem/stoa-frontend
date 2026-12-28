/**
 * The reading text several exercises ask about (stoa-backend#807), over the
 * question: in a box of its own that scrolls, so the question and its answer
 * stay in view under it while the student looks something up. The text is the
 * one the exam would print, in the language it was written in, whatever the
 * app's language.
 *
 * A paragraph that opens with `[3]` starts section 3: the number stands in the
 * margin, and the questions name sections by it. The student can fold the text
 * away. From one question to the next about the same text it stays as it was
 * left -- folded or open, scrolled to the same line (`place`).
 */
import { ChevronDown } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { ICON } from '@/components/base/sizes'
import { bodyOnSky, flatCard } from '@/features/chapter/answerControls'
import { passageLanguage, passageParagraphs, type PassagePlace } from '@/features/chapter/passage'
import { cn } from '@/lib/utils'
import { MotionLabel, MotionUnfold } from '@/motion'
import type { ExercisePassage as Passage } from '@/types/practice'
import '@/features/chapter/passage.css'

export function ExercisePassage({
  passage,
  subjectId,
  place,
}: {
  passage: Passage
  /** The exercise's subject: a text of a language subject is in that language. */
  subjectId: string
  /** Kept by the screen across its questions; without it every question starts at the top. */
  place?: RefObject<PassagePlace | null>
}) {
  const { t } = useTranslation('chapter')
  const language = passageLanguage(subjectId)
  const titleId = useId()
  const textId = useId()
  const box = useRef<HTMLDivElement>(null)
  const [left] = useState(() => (place?.current?.text === passage.text ? place.current : null))
  const [open, setOpen] = useState(left?.open ?? true)
  const top = useRef(left?.top ?? 0)

  const keep = (next: Partial<PassagePlace>) => {
    if (next.top !== undefined) top.current = next.top
    if (place) place.current = { text: passage.text, open: next.open ?? open, top: top.current }
  }

  // The box may end just where a paragraph does: its last lines fade while more is below (passage.css).
  const markMore = () => {
    const node = box.current
    node?.toggleAttribute('data-more-below', node.scrollTop + node.clientHeight < node.scrollHeight - 1)
  }

  // Before it is painted, so the text does not jump from its first line to where it was left.
  useLayoutEffect(() => {
    if (!open || !box.current) return
    box.current.scrollTop = top.current
    markMore()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(markMore)
    watch.observe(box.current)
    return () => watch.disconnect()
  }, [open])

  return (
    <section
      aria-labelledby={titleId}
      data-exercise-passage={open ? 'open' : 'folded'}
      className="flex min-w-0 flex-col rounded-[16px] border text-on-sky"
      style={flatCard}
    >
      <div className="flex items-center justify-between gap-3 py-1 pr-1 pl-4">
        <h3 id={titleId} lang={language} className="m-0 min-w-0 text-[17px] font-semibold [overflow-wrap:anywhere]">
          {passage.title}
        </h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={textId}
          onClick={() => {
            keep({ open: !open })
            setOpen(!open)
          }}
          className={cn(
            'inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1 rounded-[12px] border-0 bg-transparent px-3 text-[14px]',
            bodyOnSky,
          )}
        >
          <MotionLabel id={String(open)}>{open ? t('stage.passage.hide') : t('stage.passage.show')}</MotionLabel>
          <ChevronDown
            aria-hidden="true"
            size={ICON.chip}
            strokeWidth={ICON.stroke}
            className={cn('transition-transform duration-[var(--motion-panel)] ease-[var(--ease-standard)] motion-reduce:transition-none', open && 'rotate-180')}
          />
        </button>
      </div>
      {/* The card's lower edge goes down over the text and up again; what is under it follows. */}
      <MotionUnfold open={open} role="text">
        {/* Reached with Tab, so the arrow keys scroll it without a mouse. */}
        <div
          ref={box}
          id={textId}
          hidden={!open}
          role="group"
          aria-labelledby={titleId}
          tabIndex={0}
          lang={language}
          data-passage-text
          onScroll={(event) => {
            keep({ top: event.currentTarget.scrollTop })
            markMore()
          }}
          className={cn('flex flex-col gap-3 overflow-y-auto border-t border-[color:var(--sky-glass-border)] py-3 pr-4 pl-4', bodyOnSky)}
        >
          {passageParagraphs(passage.text).map(({ section, body }, index) => (
            <p key={index} className="m-0 text-[16px] leading-[1.6] whitespace-pre-line">
              {section && (
                <strong data-passage-section={section} className="mr-2 text-on-sky">
                  {section}
                </strong>
              )}
              {body}
            </p>
          ))}
        </div>
      </MotionUnfold>
    </section>
  )
}
