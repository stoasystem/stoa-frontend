/*
 * 卡 137 上线后修复：外壳的级别跟画布走。（公告卡已随新手引导删除。）
 */
import { act, fireEvent, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import type { LayerTarget } from '@/features/starmap/view/layers'
import i18n from '@/i18n'
import de from '@/i18n/locales/de/starmap.json'
import en from '@/i18n/locales/en/starmap.json'
import fr from '@/i18n/locales/fr/starmap.json'
import it_ from '@/i18n/locales/it/starmap.json'
import { fakeClock, recordingRenderer } from './starmapHarness'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('外壳的级别', () => {
  it.each(['math', 'german'])('转盘上滚轮放大进第 2 级：打开画布对准的那座星座，落到它的地面（#859），只打开一次（%s）', (subjectId) => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width: 1440, height: 900, right: 1440, bottom: 900, toJSON: () => ({}),
    } as DOMRect)
    const clock = fakeClock()
    const map = projectStarMap(demoKnowledgeMap(1000), { subjectId, language: 'en' })
    const opened = vi.fn()
    const page = (target: LayerTarget) => (
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <div data-surface="sky" className="flex">
            <StarMapView map={map} target={target} onNavigate={vi.fn()} onOpenCluster={opened} scheduler={clock} createRendererFor={() => recordingRenderer()} />
          </div>
        </MemoryRouter>
      </I18nextProvider>
    )
    const view = render(page({ layer: 'map' }))
    act(() => {
      for (let i = 0; i < 20; i += 1) clock.advance(50)
    })
    const root = view.container
    expect(root.querySelector('[data-starmap-zoom]')).not.toBeNull()
    expect(root.querySelector('[data-region-heading]')).toBeNull()
    expect(root.querySelector('[data-subject-heading]')).not.toBeNull()
    const stage = root.querySelector<HTMLElement>('[data-starmap-stage]')!
    // 星座树上滚轮不缩放（starmapTreeWheel.test.tsx），先切到转盘。
    fireEvent.click(root.querySelector('[data-tree-to-carousel]')!)
    act(() => clock.advance(500))
    for (let i = 0; i < 8; i += 1) {
      fireEvent.wheel(stage, { deltaY: -240, clientX: 720, clientY: 450 })
      act(() => clock.advance(60))
    }
    act(() => {
      for (let i = 0; i < 40; i += 1) clock.advance(100)
    })
    expect(opened).toHaveBeenCalledTimes(1)
    const nebulaId = opened.mock.calls[0][0] as string
    // 页面换了地址：地面、星座的页头都在，没有换星座的导航（#859），缩放按钮收起（#873），也没有「回到整座」。
    view.rerender(page({ layer: 'nebula', nebulaId }))
    act(() => clock.advance(100))
    expect(root.querySelector(`[data-region-surface="${nebulaId}"]`)).not.toBeNull()
    expect(root.querySelector('[data-region-heading]')).not.toBeNull()
    expect(root.querySelector('[data-constellation-nav]')).toBeNull()
    for (const gone of ['[data-starmap-zoom]', '[data-starmap-whole]', '[data-subject-heading]', '[data-subject-edges]']) expect(root.querySelector(`${gone}:not([data-motion-copy] *)`)).toBeNull()
    // 地面上滚轮只滚地面，不缩放画布、不再打开别的。
    fireEvent.wheel(stage, { deltaY: -240, clientX: 720, clientY: 450 })
    act(() => clock.advance(500))
    expect(opened).toHaveBeenCalledTimes(1)
  })

  it('「回到整座」四种语言都有自己的名字', () => {
    const names = [de, en, fr, it_].map((locale) => locale.zoom.whole)
    expect(new Set(names).size).toBe(4)
    for (const name of names) expect(name.trim()).not.toBe('')
  })
})
