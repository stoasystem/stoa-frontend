/*
 * The guide's menu (#787), in the dialog behind the star in the star map's
 * bottom-left corner: every stage, done or not, "Continue where I left off",
 * and a start (or a replay) for each stage. A stage still being built is
 * listed as coming and starts nothing. The star's other content (what the
 * symbols mean) stays under it, in the same dialog.
 */
import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { GUIDE_STAGES, isReady, type GuideProgress, type GuideStageId } from '@/features/guide/guideModel'

export function GuideMenu({ progress, onStart, onContinue }: { progress: GuideProgress; onStart: (stage: GuideStageId) => void; onContinue: () => void }) {
  const { t } = useTranslation('starmap')
  const open = GUIDE_STAGES.some((stage) => isReady(stage.id) && !progress.done.includes(stage.id))
  return (
    <section data-guide-menu aria-labelledby="guide-menu-title" className="flex flex-col gap-2">
      <h3 id="guide-menu-title" className="m-0 text-[13px] font-semibold text-on-sky">
        {t('guide.menu.title')}
      </h3>
      {open && (
        <Button variant="onSky" size="small" className="self-start" data-guide-continue onClick={onContinue}>
          {t('guide.menu.continue')}
        </Button>
      )}
      <ol className="m-0 flex list-none flex-col gap-1 p-0">
        {GUIDE_STAGES.map((stage, i) => {
          const done = progress.done.includes(stage.id)
          const ready = isReady(stage.id)
          const name = t(`guide.stages.${stage.id}`)
          return (
            <li key={stage.id} data-guide-stage={stage.id} data-done={done || undefined} className="flex min-h-11 items-center gap-2 text-[13px] text-[color:var(--on-sky-text-body)]">
              <span aria-hidden="true" className="inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-solid border-[color:var(--sky-glass-border)] text-[11px]">
                {done ? <Check size={12} strokeWidth={2.4} className="text-[color:var(--lit)]" /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                {name}
                {done && <span className="sr-only">, {t('guide.menu.done')}</span>}
              </span>
              {ready ? (
                <Button variant="onSkyPlain" size="small" data-guide-start={stage.id} aria-label={`${done ? t('guide.menu.replay') : t('guide.menu.start')}: ${name}`} onClick={() => onStart(stage.id)}>
                  {done ? t('guide.menu.replay') : t('guide.menu.start')}
                </Button>
              ) : (
                <span data-guide-coming className="text-[12px] text-[color:var(--on-sky-text-caption)]">
                  {t('guide.menu.coming')}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
