/* One step of Murmi's guide (#787): its words, its dots and ways on, in the guide's bubble. */
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { GuideBubble, type GuideBubbleProps, type GuideTarget } from '@/features/guide/GuideBubble'
import { canGoBack, currentStep, stageOf, type GuideRun } from '@/features/guide/guideModel'
import { GuideDots, GuideWays, useGuideFocus } from '@/features/guide/GuideWays'
import { TOUCH_QUERY, useMediaQuery } from '@/hooks/layout/useMediaQuery'

export function GuideStep({
  run,
  find,
  figure,
  reveal,
  dock,
  onHeight,
  words,
  variant = '',
  onNext,
  onBack,
  onSkip,
  onAbsent,
}: {
  run: Extract<GuideRun, { phase: 'step' }>
  find: () => GuideTarget | null
  figure?: (found: boolean) => ReactNode
  reveal?: boolean
  dock?: GuideBubbleProps['dock']
  onHeight?: GuideBubbleProps['onHeight']
  /** Values for the step's words. */
  words?: Record<string, string>
  /** Which of the step's bodies is said (`body<variant>`), where what is on screen decides. */
  variant?: string
  onNext: () => void
  onBack: () => void
  onSkip: () => void
  onAbsent?: () => void
}) {
  const { t, i18n } = useTranslation('starmap')
  const touch = useMediaQuery(TOUCH_QUERY)
  const { primary, placed } = useGuideFocus()
  const step = currentStep(run)
  if (!step) return null
  const count = stageOf(run.stage).steps.length
  const key = `guide.steps.${run.stage}.${step.id}`
  const title = t(`${key}.title`, words)
  const body = touch && i18n.exists(`starmap:${key}.bodyTouch`) ? t(`${key}.bodyTouch`, words) : t(`${key}.body${variant}`, words)
  return (
    <GuideBubble
      id={`${run.stage}.${step.id}`}
      title={title}
      body={body}
      announce={t('guide.announce', { step: run.index + 1, count, title, body })}
      figure={figure}
      find={find}
      reveal={reveal}
      dock={dock}
      onHeight={onHeight}
      onAbsent={onAbsent}
      overAsk={step.surface === 'ask'}
      aside={<GuideDots index={run.index} count={count} />}
      onPlaced={placed}
      onLeave={onSkip}
      ways={({ leave }) => <GuideWays canBack={canGoBack(run)} primary={primary} onBack={onBack} onNext={onNext} onSkip={leave} />}
    />
  )
}
