import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { BUTTON_SIZES, OPTICAL_PAD_TOP } from '@/components/base/sizes'
import { Murmi } from '@/components/brand/Murmi'
import { MathRenderer } from '@/components/ui/MathRenderer'
import { RevealOneByOne, commonMistakesOf, type AnswerStep } from '@/features/ask/AskAnswerSections'
import type { StructuredAnswer } from '@/types/chat'

/** The simple tier's text in a thread (#905): 18 rather than 15. */
export const JUNIOR_TEXT = { fontSize: 18, lineHeight: 1.5 } as const

const BUBBLE = 'min-w-0 border border-[color:var(--card-border)] bg-surface text-ink'
const BUBBLE_STYLE = { borderRadius: 22, boxShadow: 'var(--shadow-float)', ...JUNIOR_TEXT } as const

/** A formula goes to the next line whole rather than break at its "="; one wider than the line still breaks. */
export const WHOLE_FORMULAS = '[&_:not(.katex-display)>.katex]:inline-block'

/** A big button whose words may take a second line. */
const BIG = 'w-full min-w-0 max-w-full whitespace-normal text-center font-extrabold leading-tight'
const BIG_STYLE = { height: 'auto', minHeight: BUTTON_SIZES.huge.height, fontSize: 18, paddingInline: 10, paddingBlock: `calc(8px + ${OPTICAL_PAD_TOP}) 8px` } as const

/**
 * An answer in the simple tier, while the student goes through it (#905): one
 * step, the way through it over it, and two things to press. "Got it" puts the
 * next step in its place, and the whole answer after the last; "Show me again"
 * asks about this step as the full tier's "I don't get this step" does.
 *
 * Where the keyboard and the thread go as the step changes is the thread's
 * (`AskPanel`): it puts the focus on `[data-junior-focus]`.
 */
export function AskJuniorStep({
  messageId,
  text,
  at,
  total,
  onNext,
  onAskAboutStep,
}: {
  messageId: string
  text: string
  /** The step that is up, from 0. */
  at: number
  total: number
  onNext: () => void
  /** Absent where nothing can be asked now. */
  onAskAboutStep?: (step: AnswerStep) => void
}) {
  const { t } = useTranslation('chat')
  const where = useId()
  return (
    <div data-junior-answer="stepping" data-junior-step={at} className="flex w-full flex-col gap-3">
      <div className="flex w-full items-end gap-2">
        <span className="shrink-0 max-[359px]:hidden">
          <Murmi mood="steps" size={72} />
        </span>
        <div
          data-quote-source="answer"
          data-quote-id={messageId}
          className={`${BUBBLE} flex flex-1 flex-col gap-2.5`}
          style={{ ...BUBBLE_STYLE, padding: '16px 18px', borderBottomLeftRadius: 6 }}
        >
          {total > 1 && (
            <span aria-hidden="true" data-junior-progress className="flex gap-1.5">
              {Array.from({ length: total }, (_, index) => (
                <span
                  key={index}
                  data-reached={index <= at || undefined}
                  className={`h-2 flex-1 rounded-full ${index <= at ? 'bg-[var(--lit)]' : 'bg-[color:color-mix(in_srgb,var(--ink)_22%,transparent)]'}`}
                />
              ))}
            </span>
          )}
          <div role="group" aria-labelledby={where} tabIndex={-1} data-junior-focus className="flex flex-col gap-1 outline-none">
            <p id={where} className="m-0 text-[15px] font-bold leading-snug text-caption">
              {t('ask.junior.step', { n: at + 1, total })}
            </p>
            <div className={`whitespace-pre-wrap font-semibold [overflow-wrap:anywhere] ${WHOLE_FORMULAS}`}>
              <MathRenderer>{text}</MathRenderer>
            </div>
          </div>
        </div>
      </div>
      <div className="flex w-full gap-3">
        <Button
          variant="onSky"
          size="huge"
          lift
          data-junior-next
          // The second press of a double tap is not "got it" to a step nobody has read.
          onClick={(event) => {
            if (event.detail <= 1) onNext()
          }}
          className={`${BIG} flex-1 shrink`}
          style={BIG_STYLE}
        >
          {t('ask.junior.gotIt')}
        </Button>
        {onAskAboutStep && (
          <Button
            variant="gray"
            size="huge"
            data-ask-about-step={at}
            onClick={() => onAskAboutStep({ messageId, index: at, text })}
            className={`${BIG} flex-1 shrink`}
            style={BIG_STYLE}
          >
            {t('ask.junior.again')}
          </Button>
        )}
      </div>
    </div>
  )
}

/**
 * The whole answer in the simple tier: every step, then the answer, then what
 * else there is behind buttons -- the common mistakes too, which the full tier
 * shows at once.
 */
export function AskJuniorWhole({
  messageId,
  structured,
  onAskAboutStep,
  children,
}: {
  messageId: string
  structured: StructuredAnswer
  onAskAboutStep?: (step: AnswerStep) => void
  children?: ReactNode
}) {
  const { t } = useTranslation('chat')
  const label = useId()
  const steps = structured.steps ?? []
  const answer = structured.answer?.trim() ?? ''
  const points = structured.knowledgePoints ?? []
  return (
    <div
      data-junior-answer="whole"
      data-answer-sections
      data-quote-source="answer"
      data-quote-id={messageId}
      tabIndex={-1}
      className={`${BUBBLE} flex w-full flex-col gap-4 outline-none`}
      style={{ ...BUBBLE_STYLE, padding: '16px 18px', borderTopLeftRadius: 6 }}
    >
      {steps.length > 0 && (
        <ol aria-label={t('ask.answer.steps')} data-answer-section="steps" className="m-0 flex list-none flex-col gap-3 p-0">
          {steps.map((step, index) => (
            <li key={index} data-step-index={index} className="flex gap-3">
              <span
                aria-hidden="true"
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-tint text-[15px] font-bold text-accent"
              >
                {index + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col items-start">
                <span className="sr-only">{t('ask.answer.stepNumber', { n: index + 1 })}: </span>
                <span className={`max-w-full whitespace-pre-wrap [overflow-wrap:anywhere] ${WHOLE_FORMULAS}`}>
                  <MathRenderer>{step}</MathRenderer>
                </span>
                {onAskAboutStep && (
                  <button
                    type="button"
                    data-ask-about-step={index}
                    onClick={() => onAskAboutStep({ messageId, index, text: step })}
                    className="min-h-11 cursor-pointer border-0 bg-transparent p-0 text-left text-[16px] font-semibold text-accent underline-offset-2 hover:underline"
                  >
                    {t('ask.junior.again')} <span className="sr-only">({t('ask.answer.stepNumber', { n: index + 1 })})</span>
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {answer && (
        <div
          role="group"
          aria-labelledby={label}
          tabIndex={-1}
          data-junior-focus
          data-answer-section="answer"
          className="flex flex-col gap-1 rounded-[16px] border-2 border-solid border-[color:var(--lit)] px-4 py-3 outline-none"
        >
          <p id={label} className="m-0 text-[15px] font-bold leading-snug text-caption">
            {t('ask.answer.answer')}
          </p>
          <div className={`whitespace-pre-wrap text-[20px] font-bold [overflow-wrap:anywhere] ${WHOLE_FORMULAS}`}>
            <MathRenderer>{answer}</MathRenderer>
          </div>
        </div>
      )}
      <RevealOneByOne
        large
        section="hints"
        items={structured.hints ?? []}
        label={t('ask.answer.hints')}
        first={t('ask.answer.showHint')}
        next={t('ask.answer.nextHint')}
      />
      <RevealOneByOne
        large
        section="commonMistakes"
        items={commonMistakesOf(structured).map((mistake) => mistake.text)}
        label={t('ask.answer.commonMistakes')}
        first={t('ask.junior.showMistake')}
        next={t('ask.junior.nextMistake')}
      />
      <RevealOneByOne
        large
        section="similarExercises"
        items={structured.similarExercises ?? []}
        label={t('ask.answer.practice')}
        first={t('ask.answer.showExercise')}
        next={t('ask.answer.nextExercise')}
      />
      {points.length > 0 && (
        <ul aria-label={t('ask.answer.related')} data-answer-section="knowledgePoints" className="m-0 flex list-none flex-wrap gap-2 p-0">
          {points.map((point, index) => (
            <li
              key={`${index}:${point.name}`}
              className="inline-flex min-h-8 items-center rounded-full bg-fill px-3 text-[15px] font-medium text-ink"
            >
              {point.name}
            </li>
          ))}
        </ul>
      )}
      {children}
    </div>
  )
}

/** Under what "Show me again" brought: back to the step it was about (#905). */
export function AskJuniorBack({ at, onBack }: { at: number; onBack: () => void }) {
  const { t } = useTranslation('chat')
  return (
    <Button variant="onSky" size="huge" lift data-junior-back onClick={onBack} className={BIG} style={BIG_STYLE}>
      {t('ask.junior.backToStep', { n: at + 1 })}
    </Button>
  )
}
