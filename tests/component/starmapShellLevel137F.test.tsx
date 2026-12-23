/*
 * 卡 137 上线后修复：外壳的级别跟画布走；公告卡里写怎么换学科。
 */
import { act, fireEvent, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { ClusterHintBubble } from '@/features/starmap/onboarding/ClusterHint'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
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
  it('全景上滚轮放大进第 2 级以上：外壳换成画布对准的星座，页头与换星座的导航都在，缩放按钮与换学科的两侧按钮收起；「回到整座」飞回去（#873）', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width: 1440, height: 900, right: 1440, bottom: 900, toJSON: () => ({}),
    } as DOMRect)
    const clock = fakeClock()
    const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
    const view = render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <div data-surface="sky" className="flex">
            <StarMapView map={map} target={{ layer: 'map' }} onNavigate={vi.fn()} scheduler={clock} createRendererFor={() => recordingRenderer()} />
          </div>
        </MemoryRouter>
      </I18nextProvider>,
    )
    act(() => {
      for (let i = 0; i < 20; i += 1) clock.advance(50)
    })
    const root = view.container
    expect(root.querySelector('[data-starmap-zoom]')).not.toBeNull()
    expect(root.querySelector('[data-starmap-whole]')).toBeNull()
    expect(root.querySelector('[data-region-heading]')).toBeNull()
    expect(root.querySelector('[data-subject-heading]')).not.toBeNull()
    const stage = root.querySelector<HTMLElement>('[data-starmap-stage]')!
    for (let i = 0; i < 8; i += 1) {
      fireEvent.wheel(stage, { deltaY: -240, clientX: 720, clientY: 450 })
      act(() => clock.advance(60))
    }
    act(() => {
      for (let i = 0; i < 40; i += 1) clock.advance(100)
    })
    // 第 2 级以上：页头换成星座的；右下那一对缩放收起（#873）。
    expect(root.querySelector('[data-starmap-zoom]')).toBeNull()
    expect(root.querySelector('[data-region-heading]')).not.toBeNull()
    expect(root.querySelector('[data-constellation-nav]')).not.toBeNull()
    expect(root.querySelector('[data-subject-heading]')).toBeNull()
    expect(root.querySelector('[data-subject-edges]')).toBeNull()
    // 放大过了整座：键盘够得着、有名字的一枚按钮；按下回到整座，它收起，焦点落在星图上而不是页面上。
    const back = root.querySelector<HTMLButtonElement>('[data-starmap-whole] button')!
    expect(back).toHaveAccessibleName(en.zoom.whole)
    expect(back.tabIndex).toBe(0)
    back.focus()
    expect(back).toHaveFocus()
    fireEvent.click(back)
    act(() => {
      for (let i = 0; i < 20; i += 1) clock.advance(50)
    })
    expect(root.querySelector('[data-starmap-whole]')).toBeNull()
    expect(root.querySelector('[data-region-heading]')).not.toBeNull()
    expect(stage).toHaveFocus()
    // 键盘 + 再放大，它又出来。
    for (let i = 0; i < 3; i += 1) {
      fireEvent.keyDown(stage, { key: '+' })
      act(() => {
        for (let j = 0; j < 12; j += 1) clock.advance(50)
      })
    }
    expect(root.querySelector('[data-starmap-whole] button')).not.toBeNull()
  })

  it('「回到整座」四种语言都有自己的名字', () => {
    const names = [de, en, fr, it_].map((locale) => locale.zoom.whole)
    expect(new Set(names).size).toBe(4)
    for (const name of names) expect(name.trim()).not.toBe('')
  })
})

describe('公告卡', () => {
  it('讲滚轮、双指放大与点星座进近景，不再讲学习路线；有别的学科时，怎么换写在卡里', () => {
    for (const body of [en.clusterGuide.hintBody, en.clusterGuide.hintBodyChanged]) {
      expect(body).not.toMatch(/route/i)
      expect(body).toMatch(/scroll wheel|two fingers/)
    }
    const view = render(
      <I18nextProvider i18n={i18n}>
        <ClusterHintBubble clusterId="algebra" changed onDismiss={vi.fn()} subjectHint />
      </I18nextProvider>,
    )
    const aside = view.container.querySelector<HTMLElement>('[data-cluster-hint] aside')!
    const subjects = aside.querySelector<HTMLElement>('[data-hint-subjects]')
    expect(subjects).not.toBeNull()
    expect(subjects!.textContent).toContain(en.shell137.keysHint)
    expect(subjects!.textContent).toContain(en.shell137.swipeHint)
    const alone = render(
      <I18nextProvider i18n={i18n}>
        <ClusterHintBubble clusterId="algebra" changed onDismiss={vi.fn()} />
      </I18nextProvider>,
    )
    expect(alone.container.querySelector('[data-hint-subjects]')).toBeNull()
  })
})
