/*
 * 卡 138 D：搜索面板、星座列表、缩放按钮的图标、读屏星座列表只列当前学科。
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConstellationIndex } from '@/features/starmap/components/ConstellationIndex'
import { ConstellationSearch, SEARCH_FIRST_SHOWN } from '@/features/starmap/components/ConstellationSearch'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { progressInOrder, regionsOf } from '@/features/starmap/constellation/regions'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import i18n from '@/i18n'
import en from '@/i18n/locales/en/starmap.json'
import { fakeClock, recordingRenderer } from './starmapHarness'

const mathMap = () => projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })

function wrap(node: React.ReactNode) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <div data-surface="sky">{node}</div>
      </MemoryRouter>
    </I18nextProvider>,
  )
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('ConstellationSearch', () => {
  it('/ 打开，输入后 ↓ 与回车把选中的知识点交给 onJump；Esc 关上，焦点回到按钮', async () => {
    const map = mathMap()
    const target = map.stars.find((s) => s.name.length > 6)!
    const onJump = vi.fn()
    wrap(<ConstellationSearch map={map} subjectId="math" wide onJump={onJump} />)
    const button = screen.getByRole('button', { name: en.search138.open })
    expect(button).toHaveAttribute('aria-keyshortcuts', '/')

    act(() => {
      fireEvent.keyDown(document.body, { key: '/' })
    })
    const dialog = screen.getByRole('dialog', { name: en.search138.label })
    const input = within(dialog).getByRole('combobox', { name: en.search138.label })
    expect(input).toHaveFocus()
    fireEvent.change(input, { target: { value: target.name.toUpperCase() } })
    const listbox = within(dialog).getByRole('listbox')
    expect(input).toHaveAttribute('aria-controls', listbox.id)
    const options = within(listbox).getAllByRole('option')
    expect(options.length).toBeGreaterThan(0)
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
    expect(input).toHaveAttribute('aria-activedescendant', options[0].id)
    const at = options.findIndex((o) => o.getAttribute('data-search-id') === target.unitId)
    expect(at).toBeGreaterThanOrEqual(0)
    for (let i = 0; i < at; i += 1) fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(input).toHaveAttribute('aria-activedescendant', options[at].id)
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onJump).toHaveBeenCalledTimes(1)
    expect(onJump.mock.calls[0][0]).toMatchObject({ subjectId: 'math', unitId: target.unitId })
    expect(typeof onJump.mock.calls[0][0].regionId).toBe('string')
    expect(screen.queryByRole('dialog')).toBeNull()

    act(() => {
      fireEvent.click(button)
    })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    act(() => {
      fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })
    })
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(button).toHaveFocus())
  })

  it('点星座只带 regionId；先显示 8 条并写总数，可展开全部；没有结果时一句话', () => {
    const map = mathMap()
    const onJump = vi.fn()
    wrap(<ConstellationSearch map={map} subjectId="math" wide onJump={onJump} />)
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: en.search138.open }))
    })
    const input = screen.getByRole('combobox')
    fireEvent.change(input, { target: { value: 'a' } })
    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(SEARCH_FIRST_SHOWN)
    // 星球前面是它自己的画，知识点前面是一颗星（#871）。
    const drawn = (list: HTMLElement[]) => {
      for (const option of list) {
        const id = option.getAttribute('data-search-id')
        const region = option.getAttribute('data-search-result') === 'region'
        expect(option.querySelector('[data-region-planet]')?.getAttribute('data-region-planet') ?? null, id!).toBe(region ? id : null)
        expect(option.querySelectorAll('.lucide-star'), id!).toHaveLength(region ? 0 : 1)
      }
    }
    drawn(options)
    const count = document.querySelector('[data-starmap-search-count]')!
    expect(count.textContent).toMatch(new RegExp(`^${SEARCH_FIRST_SHOWN} of \\d+ shown$`))
    fireEvent.click(screen.getByRole('button', { name: /^Show all \d+$/ }))
    expect(screen.getAllByRole('option').length).toBeGreaterThan(SEARCH_FIRST_SHOWN)
    drawn(screen.getAllByRole('option'))
    expect(new Set(screen.getAllByRole('option').map((o) => o.getAttribute('data-search-result')))).toEqual(new Set(['region', 'unit']))

    fireEvent.change(input, { target: { value: 'fractions' } })
    const region = screen.getAllByRole('option').find((o) => o.getAttribute('data-search-result') === 'region')!
    fireEvent.click(region)
    expect(onJump).toHaveBeenCalledWith({ subjectId: 'math', regionId: region.getAttribute('data-search-id') })

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: en.search138.open }))
    })
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'qqqxz' } })
    expect(screen.queryAllByRole('option')).toHaveLength(0)
    expect(document.querySelector('[data-starmap-search-empty]')!.textContent).toBe('No results for “qqqxz”.')
  })

  it('在输入框里按 / 不会再开一次', () => {
    const map = mathMap()
    wrap(
      <>
        <input aria-label="other" />
        <ConstellationSearch map={map} subjectId="math" wide />
      </>,
    )
    const other = screen.getByRole('textbox', { name: 'other' })
    other.focus()
    act(() => {
      fireEvent.keyDown(other, { key: '/' })
    })
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('ConstellationIndex', () => {
  it('星座名连同 ▾ 是按钮，展开收起；按编号列出本学科的星座，当前那座标出；点一项跳过去', () => {
    const map = mathMap()
    const onJump = vi.fn()
    const regions = regionsOf('math')
    wrap(
      <ConstellationIndex
        map={map}
        subjectId="math"
        subjectName="Mathematics"
        wide
        currentRegionId={regions[1].regionId}
        onJump={onJump}
        name="Fractions"
        title={<h2>Fractions</h2>}
      />,
    )
    // The heading stays a heading; the button laid over it and its ▾ is named after it.
    expect(screen.getByRole('heading', { name: 'Fractions' })).toBeInTheDocument()
    const button = screen.getByRole('button', { name: en.index138.trigger.replace('{{name}}', 'Fractions') })
    expect(button.parentElement!.querySelector('[data-starmap-index-chevron]')).not.toBeNull()
    expect(button).toHaveAttribute('aria-expanded', 'false')
    const panel = document.getElementById(button.getAttribute('aria-controls')!)!
    expect(panel).not.toBeVisible()
    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(panel).toBeVisible()
    expect(within(panel).getByRole('heading', { name: 'Mathematics: planets' })).toBeInTheDocument()
    const items = [...panel.querySelectorAll<HTMLButtonElement>('[data-index-region]')]
    const listed = items.map((b) => b.dataset.indexRegion)
    // One list, in the order of their numbers (#859).
    expect(listed).toEqual(progressInOrder(map, 'math').map(({ region }) => region.regionId))
    expect(panel.querySelectorAll('ul')).toHaveLength(1)
    const current = items.find((b) => b.getAttribute('aria-current') === 'true')!
    expect(current.dataset.indexRegion).toBe(regions[1].regionId)

    fireEvent.click(items[2])
    expect(onJump).toHaveBeenCalledWith({ subjectId: 'math', regionId: listed[2] })
    expect(button).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(button)
    fireEvent.keyDown(items[0], { key: 'Escape' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveFocus()
  })
})

describe('StarMapView 的右上角与读屏列表', () => {
  function showView(subjectId: string, language: string, onJump = vi.fn(), onNavigate = vi.fn(), layer: 'map' | 'nebula' = 'map') {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width: 1440, height: 900, right: 1440, bottom: 900, toJSON: () => ({}),
    } as DOMRect)
    const clock = fakeClock()
    const map = projectStarMap(demoKnowledgeMap(1000), { subjectId, language: language as 'en' })
    const view = wrap(<StarMapView map={map} target={layer === 'map' ? { layer: 'map' } : { layer: 'nebula', nebulaId: 'math-counting-to-1000' }} onNavigate={onNavigate} onJump={onJump} scheduler={clock} createRendererFor={() => recordingRenderer()} />)
    act(() => {
      for (let i = 0; i < 10; i += 1) clock.advance(50)
    })
    return { ...view, map }
  }

  it('缩放是右下角常驻的 + 与 −，没有折叠开关；放大镜只在搜索按钮上', () => {
    const { container } = showView('math', 'en')
    expect(container.querySelector('[data-starmap-zoom-toggle]')).toBeNull()
    const zoom = container.querySelector<HTMLElement>('[data-starmap-zoom]')!
    expect(zoom).toHaveAttribute('aria-label', en.zoom.group)
    expect(zoom.querySelector('[data-starmap-zoom-step="in"] svg.lucide-plus')).not.toBeNull()
    expect(zoom.querySelector('[data-starmap-zoom-step="out"] svg.lucide-minus')).not.toBeNull()
    expect(zoom.querySelector('svg.lucide-search')).toBeNull()
    const search = container.querySelector<HTMLElement>('[data-starmap-search-button]')!
    expect(search.querySelector('svg.lucide-search')).not.toBeNull()
    // 卡 138 补：没有单独的「星座」按钮；星座列表在转盘标题的 ▾ 上（jsdom 里转盘不出现，就一个也没有）。
    expect(container.querySelector('[data-starmap-tools-row] [data-starmap-index-button]')).toBeNull()
  })

  it('德语页的读屏星座列表只列德语的星座区', async () => {
    await i18n.changeLanguage('de')
    const { container } = showView('german', 'de')
    // Over the whole view the tree is the list (#976): the sky's own links are not under it.
    expect(container.querySelector('nav li[data-nebula]')).toBeNull()
    const listed = [...container.querySelectorAll<HTMLElement>('[data-tree-node]:not([data-motion-copy] *)')].map((node) => node.dataset.treeNode!)
    expect(listed.length).toBeGreaterThan(0)
    const german = new Set(regionsOf('german').map((region) => region.regionId))
    expect(listed.every((id) => german.has(id))).toBe(true)
  })

  it('搜索选中一项经 StarMapView 的 onJump 交出去', () => {
    const onJump = vi.fn()
    const { container } = showView('math', 'en', onJump)
    act(() => {
      fireEvent.click(container.querySelector<HTMLElement>('[data-starmap-search-button]')!)
    })
    // 按星球自己的名字搜（#871）。
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'numbers to 1000' } })
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' })
    expect(onJump).toHaveBeenCalledWith({ subjectId: 'math', regionId: 'math-counting-to-1000' })
  })

  it('在星座近景里，搜索框里的 Esc 只关搜索，不退出星座', () => {
    const onNavigate = vi.fn()
    const { container } = showView('math', 'en', vi.fn(), onNavigate, 'nebula')
    act(() => {
      fireEvent.click(container.querySelector<HTMLElement>('[data-starmap-search-button]')!)
    })
    act(() => {
      fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })
    })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onNavigate).not.toHaveBeenCalled()
  })
})
