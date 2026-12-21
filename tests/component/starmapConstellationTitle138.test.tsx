/*
 * 卡 138 补：星座名旁的 ▾ 打开星座列表，行星换学科。
 *
 * - 学科第 1 级（转盘）：正中星座的名字写在它上方，名字下面是星座名、进度格与点亮数；名字连同 ▾ 是按钮，
 *   打开全部星座的列表（当前那座标出），Esc 收起、焦点回到按钮。转盘转一座，标题跟着换。
 * - 工具行里没有单独的「星座」按钮（宽屏、手机都没有）。
 * - 星座近景：右上角的行星（带小 ▾）打开学科切换，星座名连同 ▾ 打开星座列表，两者分开。
 * - 正中星座框从标题块下面起（carouselSlot 的 titleRoom）。
 * - 底部卡的两个按钮按内容宽并排：主按钮带尾随的 ›，「拉近看全部星」是文字按钮，都是 40 高、触屏够到 44。
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onceKey } from '@/features/starmap/onboarding/shownOnce'
import { M3_COMMON_BUTTON } from '@/components/base/sizes'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { regionById } from '@/features/starmap/constellation/regions'
import { ConstellationIndex, INDEX_COMPOSER_GAP } from '@/features/starmap/components/ConstellationIndex'
import { StarMapRoute } from '@/features/starmap/StarMapRoute'
import { KnowledgeMapSourceProvider, projectStarMap } from '@/features/starmap/readModelSource'
import { CAROUSEL, carouselSlot } from '@/features/starmap/view/semanticZoom'
import i18n from '@/i18n'
import de from '@/i18n/locales/de/starmap.json'
import en from '@/i18n/locales/en/starmap.json'
import fr from '@/i18n/locales/fr/starmap.json'
import it_ from '@/i18n/locales/it/starmap.json'
import { getKnowledgeMap } from '@/services/practice/practiceApi'
import { useAuthStore } from '@/store/authStore'

vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/services/practice/practiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/practice/practiceApi')>()),
  getKnowledgeMap: vi.fn(),
}))

beforeEach(async () => {
  await i18n.changeLanguage('en')
  vi.mocked(getKnowledgeMap).mockReset()
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Ada', email: 'ada@example.com', role: 'student', mustChangePassword: false } as never,
    accessToken: 'token',
    isAuthenticated: true,
  })
  localStorage.setItem('stoa.starmap.constellationHint.u-1', '1')
  // 卡 140：学习顺序条与它的一次性提示回来了；这里讲的是标题，提示先算看过。
  localStorage.setItem(onceKey('orderTip', 'u-1'), '1')
  sessionStorage.clear()
})

afterEach(async () => {
  vi.restoreAllMocks()
  await i18n.changeLanguage('en')
})

function stage(width: number, height: number) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height, toJSON: () => ({}),
  } as DOMRect)
}

async function mount(path: string) {
  vi.mocked(getKnowledgeMap).mockResolvedValue(demoKnowledgeMap(1000))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  const view = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <KnowledgeMapSourceProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/map/:subjectId" element={<StarMapRoute />} />
              <Route path="/map/:subjectId/:topicId" element={<StarMapRoute />} />
              <Route path="/map/:subjectId/:topicId/:unitId" element={<StarMapRoute />} />
              <Route path="/map/:subjectId/cluster/:clusterId" element={<StarMapRoute />} />
              <Route path="*" element={null} />
            </Routes>
          </MemoryRouter>
        </KnowledgeMapSourceProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  await waitFor(() => expect(view.container.querySelector('[data-starmap-stage]')).not.toBeNull())
  return view
}

const triggerName = (name: string) => en.index138.trigger.replace('{{name}}', name)

describe('卡 138 补：学科第 1 级，星座名在正中星座上方', () => {
  // 卡 140：第 1 级默认是星座树；转盘（与它的标题）在 ?view=carousel 时直接出来。
  beforeEach(() => window.history.replaceState(null, '', '/?view=carousel'))
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('名字连同 ▾ 是按钮，打开全部星座的列表；Esc 收起，焦点回到按钮', async () => {
    stage(1440, 900)
    const user = userEvent.setup()
    const { container } = await mount('/map/math')
    const title = await waitFor(() => {
      const found = container.querySelector<HTMLElement>('[data-carousel-title]')
      expect(found).not.toBeNull()
      return found!
    })
    const regionId = title.dataset.carouselRegion!
    const name = i18n.t(regionById(regionId)!.nameKey)
    // 标题块与底部的卡说的是同一座；名字只在标题块里。
    expect(container.querySelector<HTMLElement>('[data-carousel-card]')!.dataset.carouselRegion).toBe(regionId)
    expect(within(title).getByRole('heading', { level: 2, name })).toBeInTheDocument()
    expect(title.querySelector('[data-carousel-meta]')).not.toBeNull()

    const button = within(title).getByRole('button', { name: triggerName(name) })
    expect(button).toHaveAttribute('data-starmap-index-button')
    expect(button.parentElement!.querySelector('[data-starmap-index-chevron]')).not.toBeNull()
    expect(button).toHaveAttribute('aria-expanded', 'false')
    const panel = document.getElementById(button.getAttribute('aria-controls')!)!
    expect(title.contains(panel)).toBe(true)
    expect(panel).not.toBeVisible()

    await user.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(panel).toBeVisible()
    expect(panel.querySelector('[aria-current="true"]')).toHaveAttribute('data-index-region', regionId)

    // Tab 进列表，Esc 收起，焦点回到标题按钮。
    const first = panel.querySelector<HTMLButtonElement>('[data-index-region]')!
    first.focus()
    await user.keyboard('{Escape}')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveFocus()
  })

  it('转盘转一座，标题跟着换', async () => {
    stage(1440, 900)
    const { container } = await mount('/map/math')
    const title = () => container.querySelector<HTMLElement>('[data-carousel-title]')
    await waitFor(() => expect(title()).not.toBeNull())
    const step = container.querySelector<HTMLElement>('[data-carousel-step="next"]')!
    const to = step.dataset.carouselTo!
    fireEvent.click(step)
    await waitFor(() => expect(title()!.dataset.carouselRegion).toBe(to))
    expect(title()!.querySelector('h2')!.textContent).toBe(i18n.t(regionById(to)!.nameKey))
    expect(within(title()!).getByRole('button', { name: triggerName(i18n.t(regionById(to)!.nameKey)) })).toBeInTheDocument()
  })

  for (const [label, width, height] of [['宽屏', 1440, 900], ['手机', 390, 844]] as const) {
    it(`没有单独的「星座」按钮（${label}）`, async () => {
      stage(width, height)
      const { container } = await mount('/map/math')
      await waitFor(() => expect(container.querySelector('[data-carousel-title]')).not.toBeNull())
      // 唯一的列表按钮在标题上。
      const buttons = [...container.querySelectorAll('[data-starmap-index-button]')]
      expect(buttons).toHaveLength(1)
      expect(buttons[0].closest('[data-carousel-title]')).not.toBeNull()
      expect(screen.queryByRole('button', { name: 'Constellations' })).toBeNull()
      for (const locale of [de, en, fr, it_]) {
        expect(locale.index138).not.toHaveProperty('open')
        expect(locale.index138.trigger).toContain('{{name}}')
      }
    })
  }

  it('底部的两个按钮按内容宽并排：主按钮带尾随的 ›，另一个是文字按钮；40 高，触屏够到 44', async () => {
    stage(1440, 900)
    const { container } = await mount('/map/math')
    const card = await waitFor(() => {
      const found = container.querySelector<HTMLElement>('[data-carousel-card]')
      expect(found).not.toBeNull()
      return found!
    })
    const row = card.querySelector<HTMLElement>('[data-carousel-actions]')!
    expect(row.className).toContain('flex-wrap')
    expect(row.className).not.toContain('flex-col')
    const primary = row.querySelector<HTMLElement>('[data-carousel-primary]')!
    const zoom = row.querySelector<HTMLElement>('[data-carousel-zoom]')!
    expect(primary.lastElementChild).toHaveAttribute('data-carousel-primary-icon')
    expect(primary.className).not.toContain('w-full')
    expect(zoom).toHaveAttribute('data-variant', 'onSkyText')
    for (const button of [primary, zoom]) {
      expect(button.style.height).toBe(`${M3_COMMON_BUTTON.height}px`)
      expect(button.style.fontSize).toBe(`${M3_COMMON_BUTTON.fontSize}px`)
      expect(button).toHaveAttribute('data-reach', 'true')
    }
    // M3, a trailing icon: 24 before the label, 16 after the icon; the text button 12 each side.
    expect(primary.style.paddingInlineStart).toBe(`${M3_COMMON_BUTTON.filledPaddingX}px`)
    expect(primary.style.paddingInlineEnd).toBe(`${M3_COMMON_BUTTON.iconPaddingX}px`)
    expect(zoom.style.paddingInline).toBe(`${M3_COMMON_BUTTON.textPaddingX}px`)
  })
})

describe('卡 138 补：星座近景，行星换学科、星座名打开列表', () => {
  it('行星（带小 ▾）打开学科切换；星座名连同 ▾ 打开星座列表，两者互不相干', async () => {
    stage(1440, 900)
    const user = userEvent.setup()
    const { container } = await mount('/map/math/cluster/math-counting-to-1000')
    const heading = await waitFor(() => {
      const found = container.querySelector<HTMLElement>('[data-region-heading="math-counting-to-1000"]')
      expect(found).not.toBeNull()
      return found!
    })
    // 卡 143：标题写短名，全名在它的无障碍名里；星座列表按钮也说全名。
    const name = screen.getByRole('heading', { level: 1 }).getAttribute('aria-label')!
    const index = within(heading).getByRole('button', { name: triggerName(name) })
    const planet = container.querySelector<HTMLElement>('[data-planet-toggle]')!
    expect(planet).not.toBeNull()
    expect(heading.contains(planet)).toBe(false)
    expect(index.contains(planet)).toBe(false)
    expect(container.querySelector('[data-starmap-tools-row] [data-starmap-index-button]')).toBeNull()

    await user.click(planet)
    expect(planet).toHaveAttribute('aria-expanded', 'true')
    expect(container.querySelector<HTMLElement>('[data-planet-switcher]')).toBeVisible()
    expect(index).toHaveAttribute('aria-expanded', 'false')

    await user.click(index)
    expect(index).toHaveAttribute('aria-expanded', 'true')
    expect(planet).toHaveAttribute('aria-expanded', 'false')
    const panel = document.getElementById(index.getAttribute('aria-controls')!)!
    expect(panel).toBeVisible()
    expect(panel.querySelector('[aria-current="true"]')).toHaveAttribute('data-index-region', 'math-counting-to-1000')
    await user.keyboard('{Escape}')
    expect(index).toHaveAttribute('aria-expanded', 'false')
    expect(index).toHaveFocus()
  })
})

describe('卡 138 补：打开的星座列表停在 Ask 输入框上方 12', () => {
  for (const wide of [true, false]) {
    it(`列表最高到输入框上方 12，里面自己滚（${wide ? '宽屏' : '手机'}）`, async () => {
      const user = userEvent.setup()
      const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
      // The stage 800 tall with Ask's composer docked over its bottom 68; the panel's top at 200.
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        const top = this.hasAttribute('data-starmap-index-panel') ? 200 : 0
        return { x: 0, y: top, left: 0, top, width: 1280, height: 800 - top, right: 1280, bottom: 800, toJSON: () => ({}) } as DOMRect
      })
      render(
        <I18nextProvider i18n={i18n}>
          <div data-starmap-stage style={{ ['--page-bottom-inset' as string]: '68px' }}>
            <ConstellationIndex map={map} subjectId="math" subjectName="Mathematics" wide={wide} name="Gemini" title={<h2>Gemini</h2>} />
          </div>
        </I18nextProvider>,
      )
      const button = screen.getByRole('button', { name: triggerName('Gemini') })
      await user.click(button)
      const panel = document.getElementById(button.getAttribute('aria-controls')!)!
      expect(panel.className).toContain('overflow-y-auto')
      // 800 - 68 (the composer) - 12 - 200 (the panel's top).
      expect(INDEX_COMPOSER_GAP).toBe(12)
      expect(panel.style.maxHeight).toBe(`min(var(${wide ? '--starmap-index-max-height' : '--starmap-index-max-height-phone'}), 520px)`)
    })
  }
})

describe('卡 138 补：正中星座框让出上方的标题块', () => {
  const viewport = { width: 1280, height: 800, top: 140, bottom: 110 }
  it('标题块从顶栏下沿起，框从标题块下面起', () => {
    const bare = carouselSlot(viewport, CAROUSEL.cardPx)
    const titled = carouselSlot(viewport, CAROUSEL.cardPx, { top: 0, bottom: 0 }, 60)
    expect(bare.titleTop).toBe(140)
    expect(titled.titleTop).toBe(140)
    expect(bare.cy - bare.h / 2).toBe(140 + CAROUSEL.gapPx)
    expect(titled.cy - titled.h / 2).toBe(140 + 60 + CAROUSEL.gapPx)
    expect(titled.cy + titled.h / 2).toBe(bare.cy + bare.h / 2)
  })

  it('贴在上边的气泡更低时，标题块从气泡下沿起', () => {
    const slot = carouselSlot(viewport, CAROUSEL.cardPx, { top: 220, bottom: 0 }, 60)
    expect(slot.titleTop).toBe(220)
    expect(slot.cy - slot.h / 2).toBe(220 + 60 + CAROUSEL.gapPx)
  })
})
