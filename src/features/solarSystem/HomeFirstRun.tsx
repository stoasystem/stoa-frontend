/*
 * What a new student meets on the home (`useHomeFirstRun`): the first cards,
 * centred, with the planets waiting behind them; then Murmi's one bubble on
 * the galaxy; and, back after the first star lit, one line by "Continue
 * learning". One Murmi bubble at a time: the cards and the bubble never meet,
 * and the line is for a student past the bubble.
 */
import { X } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { MurmiStands } from '@/components/brand/MurmiStands'
import { WAY_FIRST } from '@/features/starmap/components/bubbleWays'
import type { Galaxy } from '@/features/starmap/model/starMap'
import { AboutYou } from '@/features/starmap/onboarding/AboutYou'
import { LanguageFirst } from '@/features/starmap/onboarding/LanguageFirst'
import type { HomeFirstRun } from '@/features/solarSystem/useHomeFirstRun'
import { cn } from '@/lib/utils'
import { useTravellingSurface } from '@/motion'
// The cards and the bubble are drawn as on the map (`.starmap-flat-bubble`).
import '@/features/starmap/starmap.css'

/** Steps 1 and 2: the language, then "About you", as they were on the map. */
export function HomeCards({ run, galaxies }: { run: HomeFirstRun; galaxies: readonly Galaxy[] }) {
  const { card, language, aboutYou } = run
  if (card === 'language') return <LanguageFirst chosen={language.chosen} saving={language.saving} onPick={language.pick} onConfirm={language.confirm} />
  if (card === 'aboutYou' && aboutYou.grades) {
    return (
      <AboutYou
        grades={aboutYou.grades}
        galaxies={galaxies}
        ticked={aboutYou.subjects}
        saving={aboutYou.saving}
        failed={aboutYou.failed}
        onSave={aboutYou.save}
        onLater={aboutYou.later}
      />
    )
  }
  return null
}

const sun = () => document.querySelector('[data-solar-sun]')

/**
 * Step 3: Murmi says what the galaxy is. Not a modal, and it takes no focus:
 * the planets are there to be chosen. It comes out of the galaxy's sun; "Got
 * it", ✕ or Escape send it back into it; read out once as it comes.
 * `onRoom`: what it takes of the home from its top edge (Murmi's head is under
 * it) to the foot, px, as it is laid out.
 */
export function GalaxyRevealBubble({ onDismiss, onRoom }: { onDismiss: () => void; onRoom?: (height: number) => void }) {
  const { t } = useTranslation('starmap')
  const titleId = useId()
  const { surfaceRef, traveller } = useTravellingSurface({ role: 'companion', linger: 'copy', from: sun })
  const [leaving, setLeaving] = useState(false)
  const dismissRef = useRef(onDismiss)
  useLayoutEffect(() => {
    dismissRef.current = onDismiss
  }, [onDismiss])
  const going = useRef(false)
  useLayoutEffect(() => {
    if (!leaving || going.current) return
    going.current = true
    traveller.home(sun(), () => dismissRef.current())
  }, [leaving, traveller])
  // A layout effect: heard from the moment it shows, or an Escape in between would go to what is under it.
  useLayoutEffect(() => {
    if (leaving) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return
      event.stopPropagation()
      setLeaving(true)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [leaving])
  const layerRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const layer = layerRef.current
    const bubble = layer?.querySelector<HTMLElement>('.solar-reveal-bubble')
    if (!layer || !bubble) return
    const measure = () => onRoom?.(layer.offsetHeight - bubble.offsetTop)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(layer)
    observer.observe(bubble)
    return () => observer.disconnect()
  }, [onRoom])
  const title = t('solarSystem.reveal.title')
  const body = t('solarSystem.reveal.body')
  const leave = () => setLeaving(true)
  return (
    <div ref={layerRef} data-galaxy-reveal className="solar-reveal-layer">
      <p role="status" className="sr-only">
        {leaving ? '' : `${title} ${body}`}
      </p>
      <aside ref={surfaceRef} aria-labelledby={titleId} className="murmi-room solar-reveal-bubble">
        <div data-motion-plate="top" className="starmap-flat-bubble" />
        <div data-motion-plate="end" className="starmap-flat-bubble" />
        <MurmiStands mood="pointing" />
        <div className={cn('relative border border-transparent px-4 py-3 text-on-sky', leaving ? 'pointer-events-none' : 'pointer-events-auto')} data-shown data-leaving={leaving || undefined}>
          <div className="murmi-beside flex flex-col gap-1">
            <div className="flex items-start gap-3">
              <h2 id={titleId} className="m-0 min-w-0 flex-1 text-[15px] font-semibold leading-snug text-[color:var(--on-sky-text)]">
                {title}
              </h2>
              {/* Beside the title only: the line under it has the whole width, and on a phone the bubble stays clear of the planets. */}
              <button
                type="button"
                aria-label={t('clusterGuide.close')}
                title={t('clusterGuide.close')}
                onClick={leave}
                className="relative -mr-2 -mt-2.5 -mb-5 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border-0 bg-transparent p-0 text-[color:var(--on-sky-plain)] hover:bg-[color:var(--shell136-chip)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring"
              >
                <X size={18} strokeWidth={1.6} aria-hidden="true" />
              </button>
            </div>
            <p className="m-0 text-[13px] leading-5 text-[color:var(--on-sky-text-body)]">{body}</p>
          </div>
          <div className="mt-2 flex justify-end">
            <Button {...WAY_FIRST} onClick={leave}>
              {t('clusterGuide.gotIt')}
            </Button>
          </div>
        </div>
      </aside>
    </div>
  )
}

/**
 * Step 8: one line over "Continue learning", after the first star lit. Gone on
 * a click (on it or its card) or after `BRIGHTER_MS`; read out as it comes. It
 * rises out of its card and sinks back into it, holding nothing up.
 */
export function BrighterLine({ onDismiss }: { onDismiss: () => void }) {
  const { t } = useTranslation('starmap')
  const { surfaceRef } = useTravellingSurface({ role: 'companion', linger: 'copy', from: () => document.querySelector('[data-solar-continue]') })
  return (
    <button ref={surfaceRef} type="button" data-galaxy-brighter onClick={onDismiss} className="solar-brighter starmap-flat-bubble" data-shown>
      <span aria-hidden="true" className="solar-brighter-dot" />
      <span role="status">{t('solarSystem.brighter')}</span>
    </button>
  )
}
