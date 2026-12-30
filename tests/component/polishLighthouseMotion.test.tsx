/**
 * How Murmi's lighthouse panel comes and goes: out of its button, or on a phone
 * up from the bottom; simply there the time it opens by itself; and off the page
 * at once when put aside, while a copy sees itself out.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeLighthouseServer } from '@/dev/demo/lighthouseChat'
import { LighthousePanel } from '@/features/starmap/lighthouse/LighthousePanel'
import { LighthouseServerProvider } from '@/features/starmap/lighthouse/lighthouseServer'
import i18n from '@/i18n'
import { fakeLayout } from '../fakes/layout'

let layout: ReturnType<typeof fakeLayout>
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const guide = () => document.querySelector<HTMLElement>('#starmap-lighthouse-guide')
const copy = () => document.querySelector<HTMLElement>('[data-motion-copy]')
const toggle = () => document.querySelector<HTMLElement>('[data-lighthouse-toggle]')!

function Host({ wide, offered }: { wide: boolean; offered: boolean }) {
  const [open, setOpen] = useState(offered)
  return (
    <LighthousePanel
      targets={new Map([['math-vectors', { name: 'Vectors', kind: 'zone', subjectName: 'Mathematics' }]])}
      lighthouses={[]}
      onSaved={() => {}}
      open={open}
      onOpenChange={setOpen}
      wide={wide}
      reducedMotion={false}
    />
  )
}

function draw(wide: boolean, offered = false) {
  render(
    <I18nextProvider i18n={i18n}>
      <LighthouseServerProvider value={fakeLighthouseServer()}>
        <Host wide={wide} offered={offered} />
      </LighthouseServerProvider>
    </I18nextProvider>,
  )
}

beforeAll(async () => {
  await i18n.changeLanguage('en')
})
beforeEach(() => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as never
  layout = fakeLayout({
    '[data-lighthouse-guide]': [20, 400, 360, 300],
    '[data-lighthouse-toggle]': [330, 720, 44, 44],
  })
})
afterEach(() => {
  cleanup()
  layout.restore()
  vi.restoreAllMocks()
})

describe('the lighthouse panel coming and going', () => {
  it.each([
    ['wide, out of its button', true, 'corner'],
    ['on a phone, up from the bottom', false, 'height'],
  ])('%s, and leaves a copy when put aside', async (_, wide, way) => {
    draw(wide)
    fireEvent.click(toggle())
    expect(guide()).toHaveAttribute('data-motion-moving', way)
    await pass(1000)
    expect(guide()).not.toHaveAttribute('data-motion-moving')
    expect(guide()!.getAttribute('style') ?? '').toBe('')

    fireEvent.click(document.querySelector('[data-lighthouse-later]')!)
    expect(guide()).toBeNull()
    await pass(20)
    expect(copy()).toHaveAttribute('data-motion-moving', way)
    expect(toggle()).toHaveFocus()
    await pass(1000)
    expect(copy()).toBeNull()
  })

  it('is simply there the time it opens by itself', () => {
    draw(false, true)
    expect(guide()).not.toBeNull()
    expect(guide()).not.toHaveAttribute('data-motion-moving')
  })
})
