/**
 * The two Murmi bubbles outside the star map that end in one dismiss button
 * (the galaxy reveal on the home, the "stuck?" tip on the practice stage) use
 * the same Material 3 common button as the star-map bubbles (`WAY_FIRST`),
 * not the old small one.
 */
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it } from 'vitest'
import { M3_COMMON_BUTTON } from '@/components/base/sizes'
import { StageAskTipBubble } from '@/features/chapter/StageAskTip'
import { GalaxyRevealBubble } from '@/features/solarSystem/HomeFirstRun'
import i18n from '@/i18n'
import chat from '@/i18n/locales/en/chat.json'
import starmap from '@/i18n/locales/en/starmap.json'

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

describe('Murmi bubbles: the dismiss button is the M3 common button', () => {
  it('the galaxy reveal on the home', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <GalaxyRevealBubble onDismiss={() => {}} />
      </I18nextProvider>,
    )
    const button = screen.getByRole('button', { name: starmap.clusterGuide.gotIt })
    expect(button.style.height).toBe(`${M3_COMMON_BUTTON.height}px`)
  })

  it('the "stuck?" tip on the practice stage', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <StageAskTipBubble edge onDismiss={() => {}} />
      </I18nextProvider>,
    )
    const button = screen.getByRole('button', { name: chat.ask.stageTip.close })
    expect(button.style.height).toBe(`${M3_COMMON_BUTTON.height}px`)
  })
})
