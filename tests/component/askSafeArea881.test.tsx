/**
 * #881: on a phone Ask's composer keeps one bottom, `max(34px, safe area)`, docked and in Ask alike, and what reads
 * `--page-bottom-inset` in code still gets a number once that is a `calc()`. Real layout and a simulated safe area:
 * `tests/e2e-dist/askSafeArea881.spec.ts`.
 */
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DOCKED_COMPOSER, pageBottomInset, PHONE_COMPOSER_BOTTOM, PHONE_COMPOSER_FLOOR } from '@/features/ask/askLayout'

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('the phone composer bottom', () => {
  it('is the floor, or the safe area where that is more: one value for every phone composer', () => {
    expect(PHONE_COMPOSER_FLOOR).toBe(34)
    expect(PHONE_COMPOSER_BOTTOM).toBe('max(34px, env(safe-area-inset-bottom, 0px))')
    expect(DOCKED_COMPOSER.phone.bottom).toBe(PHONE_COMPOSER_BOTTOM)
  })

  it('is what the chapter stage docks its composer by, not a number of its own', () => {
    const stage = readFileSync('src/features/chapter/StageAsk.tsx', 'utf8')
    expect(stage).not.toMatch(/pb-\[34px\]/)
    expect(stage).toMatch(/PHONE_COMPOSER_BOTTOM/)
  })

  it('is read through pageBottomInset wherever code needs it as a number', () => {
    for (const file of ['src/features/starmap/components/ConstellationIndex.tsx', 'src/features/starmap/components/StarMapView.tsx']) {
      const source = readFileSync(file, 'utf8')
      expect(source, file).not.toMatch(/parseFloat\([^)]*--page-bottom-inset/)
      expect(source, file).toMatch(/pageBottomInset\(/)
    }
  })
})

describe('pageBottomInset', () => {
  it('reads a plain length as it is', () => {
    const stage = document.createElement('div')
    stage.style.setProperty('--page-bottom-inset', '68px')
    document.body.append(stage)
    expect(pageBottomInset(stage)).toBe(68)
  })

  it('measures a calc() the way the page lays it out, and leaves nothing behind', () => {
    const stage = document.createElement('div')
    stage.style.setProperty('--page-bottom-inset', `calc(${PHONE_COMPOSER_BOTTOM} + 56px)`)
    document.body.append(stage)
    // jsdom lays nothing out: the probe's height stands in for what a browser computes (50 px of safe area + 56).
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { height: this.style.height.includes('--page-bottom-inset') ? 106 : 0 } as DOMRect
    })
    expect(pageBottomInset(stage)).toBe(106)
    expect(stage.children).toHaveLength(0)
  })

  it('is 0 where nothing sets it', () => {
    const stage = document.createElement('div')
    document.body.append(stage)
    expect(pageBottomInset(stage)).toBe(0)
  })
})
