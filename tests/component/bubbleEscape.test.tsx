/**
 * Escape waves Murmi's bubbles and tips away from the moment they show. The
 * listener used to go on a beat after the bubble was on screen: an Escape in
 * between was lost to the bubble and went to what is under it (twice a failed
 * CI run, 2026-12-22).
 */
import { render, waitFor } from '@testing-library/react'
import { createRef, useEffect, useState, type ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { AskTourBubble } from '@/features/ask/AskTour'
import { StageAskTipBubble } from '@/features/chapter/StageAskTip'
import { GalaxyRevealBubble } from '@/features/solarSystem/HomeFirstRun'
import { MurmiBubble } from '@/features/starmap/components/MurmiBubble'
import { ClusterHintBubble } from '@/features/starmap/onboarding/ClusterHint'
import { ContextTipBubble } from '@/features/starmap/onboarding/ContextTips'
import i18n from '@/i18n'

/** Comes on its own, not from a press: React then puts off its effects, as in the app. */
function Arriving({ children }: { children: ReactNode }) {
  const [here, setHere] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setHere(true), 20)
    return () => window.clearTimeout(timer)
  }, [])
  return here ? children : null
}

const panel = createRef<HTMLDivElement>()

const BUBBLES: { name: string; shown: string; bubble: (onDismiss: () => void) => ReactNode }[] = [
  {
    name: 'a contextual tip',
    shown: '[data-tip="reviewTip"] [data-shown]',
    bubble: (onDismiss) => <ContextTipBubble tip="reviewTip" anchor="[data-anchor]" sides={['above']} say={() => 'words'} onDismiss={onDismiss} />,
  },
  {
    name: "Murmi's bubble by a star",
    shown: '[data-test-murmi] [data-shown]',
    bubble: (onDismiss) => (
      <MurmiBubble unitId="u1" marker="data-test-murmi" title="words" ways={() => null} locate={() => ({ x: 0, y: 0, size: 4 })} onDismiss={onDismiss} />
    ),
  },
  {
    name: 'the cluster hint',
    shown: '[data-cluster-hint] [data-shown]',
    bubble: (onDismiss) => <ClusterHintBubble clusterId="c1" changed={false} onDismiss={onDismiss} />,
  },
  {
    name: "the home's galaxy bubble",
    shown: '[data-galaxy-reveal] [data-shown]',
    bubble: (onDismiss) => <GalaxyRevealBubble onDismiss={onDismiss} />,
  },
  {
    name: "a chapter's Ask tip",
    shown: '[data-stage-ask-tip]',
    bubble: (onDismiss) => <StageAskTipBubble edge={false} onDismiss={onDismiss} />,
  },
  {
    name: "Ask's tour",
    shown: '[data-ask-tour-bubble]',
    bubble: (onDismiss) => <AskTourBubble root={panel} step="teacher" onDismiss={onDismiss} onRoom={() => {}} />,
  },
]

it.each(BUBBLES)('$name hears an Escape pressed the moment it shows', async ({ shown, bubble }) => {
  const onDismiss = vi.fn()
  const pressed = new Promise<void>((resolve) => {
    const watch = new MutationObserver(() => {
      if (!document.querySelector(shown)) return
      watch.disconnect()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      resolve()
    })
    watch.observe(document.body, { subtree: true, childList: true, attributes: true })
  })
  render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <div ref={panel}>
          <button type="button" data-anchor>
            anchor
          </button>
          <div data-help-action>
            <button type="button">teacher</button>
          </div>
          <Arriving>{bubble(onDismiss)}</Arriving>
        </div>
      </MemoryRouter>
    </I18nextProvider>,
  )
  await pressed
  await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1))
})
