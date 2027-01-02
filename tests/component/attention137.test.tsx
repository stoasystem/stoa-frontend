/**
 * 卡 137 提醒动效库：attention.ts 与 brand-tokens.css 的 --attn-* 同源，
 * DOM 类在减少动态效果时全部静止，一次性提醒同会话只播一次。
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, renderHook, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NotificationCenter } from '@/components/notifications/NotificationCenter'
import { ATTN, SPARK_SHARE, attnCssVars, markSeenInSession, prefersReducedMotion, seenInSession, swayPeriod, useMotionPaused, useOnceInSession } from '@/lib/attention'

const bell = vi.hoisted(() => ({ unread: 0 }))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}))
vi.mock('@/hooks/notifications/useNotificationsQuery', () => ({
  useNotificationsQuery: () => ({ data: { items: [] }, isLoading: false, isError: false }),
  useUnreadNotificationCountQuery: () => ({ data: bell.unread }),
  useMarkNotificationReadMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useArchiveNotificationMutation: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/hooks/notifications/useRealtimeNotifications', () => ({
  useRealtimeNotifications: () => ({ status: 'disabled', isLive: false }),
}))

const read = (file: string) => readFileSync(path.resolve(__dirname, '../../src', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const tokens = read('styles/brand-tokens.css')
const css = read('styles/attention.css')

/** 一个选择器块里的自定义属性。 */
function block(source: string, selector: string): Map<string, string> {
  const at = source.indexOf(`${selector} {`)
  if (at < 0) throw new Error(`no block ${selector}`)
  const body = source.slice(source.indexOf('{', at) + 1, source.indexOf('}', at))
  return new Map([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
}

function allAttnDeclarations(): Map<string, string> {
  return new Map([...tokens.matchAll(/(--attn-[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
}

afterEach(() => {
  vi.restoreAllMocks()
  sessionStorage.clear()
})

describe('--attn-* 与 attention.ts 同源', () => {
  it('brand-tokens.css 的 --attn-* 与 attnCssVars() 逐项相等，不多不少', () => {
    expect(Object.fromEntries(allAttnDeclarations())).toEqual(attnCssVars())
  })

  it('attention.css 用到的 --attn-* 都有定义', () => {
    const defined = allAttnDeclarations()
    const used = new Set([...css.matchAll(/var\((--attn-[\w-]+)/g)].map((m) => m[1]))
    expect(used.size).toBeGreaterThan(10)
    for (const name of used) expect(defined.has(name), name).toBe(true)
  })

  it('推荐星的闪按 flash / period 写进关键帧', () => {
    const spark = css.slice(css.indexOf('@keyframes attn-spark'))
    const percents = [...spark.slice(0, spark.indexOf('}\n}')).matchAll(/([\d.]+)%/g)].map((m) => Number(m[1]))
    expect(percents).toContain(Number((SPARK_SHARE * 100).toFixed(4)))
    expect(percents).toContain(Number(((SPARK_SHARE * 100) / 2).toFixed(4)))
  })

  it('摆动周期按轨道槽循环取 16/19/21/24 秒', () => {
    expect([0, 1, 2, 3, 4].map(swayPeriod)).toEqual([16000, 19000, 21000, 24000, 16000])
    expect(ATTN.sway.deg).toBe(5)
  })
})

describe('减少动态效果', () => {
  const classes = ['attn-breathe', 'attn-spark', 'attn-ripple', 'attn-blink3', 'attn-pop', 'attn-beacon']

  it('六个提醒类都在，且在 reduce 下 animation: none', () => {
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
    const still = reduced.slice(0, reduced.indexOf('}'))
    for (const name of classes) {
      expect(css, name).toMatch(new RegExp(`\\.${name}\\s*\\{[^}]*animation:`))
      expect(still, name).toContain(`.${name}`)
    }
    expect(still).toMatch(/animation:\s*none/)
  })

  it('环在 reduce 下改成加粗的静态描边', () => {
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
    expect(reduced).toMatch(/stroke-width:\s*var\(--attn-still-stroke\)/)
    expect(reduced).toMatch(/outline:\s*var\(--attn-still-stroke\)/)
  })

  it('只动 transform 与 opacity', () => {
    const frames = [...css.matchAll(/@keyframes[^{]+\{([\s\S]*?)\n\}/g)].map((m) => m[1])
    expect(frames.length).toBeGreaterThan(5)
    for (const frame of frames) {
      const props = [...frame.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1])
      for (const prop of props) expect(['transform', 'opacity'], prop).toContain(prop)
    }
  })

  it('prefersReducedMotion 读系统设置', () => {
    const match = (matches: boolean) => vi.spyOn(window, 'matchMedia').mockReturnValue({ matches } as MediaQueryList)
    match(true)
    expect(prefersReducedMotion()).toBe(true)
    vi.restoreAllMocks()
    match(false)
    expect(prefersReducedMotion()).toBe(false)
  })
})

describe('只提醒一次', () => {
  it('同一会话第一次挂载返回 true，之后的挂载返回 false', () => {
    const first = renderHook(() => useOnceInSession('home-review-due', true))
    expect(first.result.current).toBe(true)
    expect(seenInSession('home-review-due')).toBe(true)
    // 这次挂载里保持 true，动画播完自然静止
    first.rerender()
    expect(first.result.current).toBe(true)
    const second = renderHook(() => useOnceInSession('home-review-due', true))
    expect(second.result.current).toBe(false)
  })

  it('不活跃时不记为已播', () => {
    const idle = renderHook(({ active }) => useOnceInSession('k', active), { initialProps: { active: false } })
    expect(idle.result.current).toBe(false)
    expect(seenInSession('k')).toBe(false)
    act(() => idle.rerender({ active: true }))
    expect(idle.result.current).toBe(true)
    expect(seenInSession('k')).toBe(true)
  })

  it('sessionStorage 不可用时照样提醒，不抛错', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(seenInSession('x')).toBe(false)
    expect(() => markSeenInSession('x')).not.toThrow()
  })
})

describe('天空页上的 sonner 提示', () => {
  it('照抄的值与 [data-surface="sky"] 段相等', () => {
    const sky = block(tokens, '[data-surface="sky"]')
    const toast = block(tokens, ':root:has([data-surface="sky"]) [data-sonner-toaster]')
    const copied: Record<string, string> = {
      '--normal-bg': '--sky-card',
      '--normal-border': '--sky-glass-border',
      '--normal-text': '--on-sky-text',
      '--success-bg': '--sky-card',
      '--success-border': '--lit',
      '--success-text': '--on-sky-text',
    }
    for (const [name, from] of Object.entries(copied)) expect(toast.get(name), name).toBe(sky.get(from))
    expect(toast.size).toBe(Object.keys(copied).length)
  })
})

describe('铃铛红点', () => {
  it('未读数涨了才重新弹入一次，读掉不弹', () => {
    const view = (unread: number) => {
      bell.unread = unread
      return (
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter>
            <NotificationCenter />
          </MemoryRouter>
        </QueryClientProvider>
      )
    }
    const { rerender } = render(view(0))
    expect(document.querySelector('[data-bell-dot]')).toBeNull()
    rerender(view(2))
    const first = document.querySelector('[data-bell-dot]')!
    expect(first.classList.contains('attn-pop')).toBe(true)
    rerender(view(1))
    expect(document.querySelector('[data-bell-dot]')).toBe(first)
    rerender(view(3))
    const again = document.querySelector('[data-bell-dot]')!
    expect(again).not.toBe(first)
    expect(again.classList.contains('attn-pop')).toBe(true)
  })
})

describe('被盖住时停下', () => {
  it('祖先带 inert（问答页盖在上面）就算暂停，拿掉又恢复 (#983)', async () => {
    const page = document.createElement('main')
    const section = document.createElement('section')
    page.append(section)
    document.body.append(page)
    const { result } = renderHook(() => useMotionPaused({ current: section }))
    expect(result.current).toBe(false)
    act(() => page.setAttribute('inert', ''))
    await waitFor(() => expect(result.current).toBe(true))
    act(() => page.removeAttribute('inert'))
    await waitFor(() => expect(result.current).toBe(false))
    page.remove()
  })
})
