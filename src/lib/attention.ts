/*
 * 提醒动效目录（卡 137）：全站共用的时长、缓动与幅度。
 * 这里是源头；brand-tokens.css 的 --attn-* 段与 attnCssVars() 逐项相等，由 attention137 测试守着。
 * Canvas 读这里的常量，DOM 用 src/styles/attention.css 的 .attn-* 类。
 */
import { useCallback, useEffect, useState, useSyncExternalStore, type RefObject } from 'react'

const EASE_OUT_FAST = 'cubic-bezier(0.2, 0.6, 0.3, 1)'
const EASE_STANDARD = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
const EASE_JUMP = 'cubic-bezier(0.3, 0.8, 0.2, 1)'

export const ATTN = {
  /** 进行中的星：金环半径 1→1.35，透明 0.9→0。 */
  breathe: { period: 2400, ease: EASE_OUT_FAST, scale: 1.35, opacity: 0.9 },
  /** 推荐下一颗：虚线环转一圈。 */
  turn: { period: 12000 },
  /** 推荐下一颗：每个周期闪一次四角星光芒。 */
  spark: { period: 6000, flash: 500, ease: EASE_STANDARD },
  /** 上次学到的行星：金环扩散到 2.4 倍后消失。 */
  ripple: { period: 2800, ease: EASE_OUT_FAST, scale: 2.4, opacity: 0.9 },
  /** 星座收集完成的描金描完后，亮着退下的那一下（一颗星怎么点亮在 src/motion 的 IGNITE_ROLES）。 */
  flare: { duration: 900, ease: EASE_STANDARD },
  /**
   * 卡 137 补：点亮一颗星后它解锁的星亮起来：等点亮过了最亮（delay），金线从点亮的星描向它（draw），
   * 到了它亮起来（ignite：从等待的小点放大成它的样子，一圈金环向外散开）。只播一次。
   */
  unlock: { delay: 600, draw: 450, ignite: 900, ease: EASE_STANDARD },
  /** 星座收集完成：连线按星序逐段描金。 */
  collect: { step: 120 },
  /** 到期复习：闪三下后静止，同一会话不重复。 */
  blink: { duration: 600, count: 3, dim: 0.15 },
  /** 新通知：红点弹入一次。 */
  pop: { duration: 400, ease: EASE_JUMP, from: 0.4 },
  /** 未开始星座的起点：金色脉冲点加两圈向外的细环。 */
  beacon: { period: 2000, ease: EASE_OUT_FAST, rings: 2, scale: 2.2, opacity: 0.8, dot: 1.25 },
  /** 首页太阳光芒层自转。 */
  sun: { period: 90000 },
  /** 首页行星沿轨道摆动 ±deg 度，按轨道槽取周期。 */
  sway: { deg: 5, periods: [16000, 19000, 21000, 24000], ease: 'ease-in-out' },
  /** 可点图形：指针移上与按下。 */
  hover: { scale: 1.08, duration: 180, ease: EASE_STANDARD },
  press: { offset: 2, scale: 1.04, duration: 90 },
  /** 减少动态效果时的静态加粗环。 */
  still: { stroke: 2.5, gap: 2 },
} as const

/** 一屏同时持续在动的提醒最多几类。 */
export const ATTN_MAX_LIVE = 2

/**
 * DOM 上常驻的提醒按这个先后抢 ATTN_MAX_LIVE 个名额（#982）：「从这里开始」的脉冲、飞往下一座的飞船、
 * 沿路线走的光、下一座的虚线圈。数大的先得；同样大的先来先得。
 */
export const ATTN_PRIORITY = { beacon: 30, ship: 20, flow: 10, turn: 0 } as const

type LiveClaim = { priority: number; order: number }
const liveClaims = new Map<symbol, LiveClaim>()
const liveListeners = new Set<() => void>()
let liveOrder = 0
let liveGranted: ReadonlySet<symbol> = new Set()

function regrantLive() {
  const ranked = [...liveClaims].sort(([, a], [, b]) => b.priority - a.priority || a.order - b.order)
  liveGranted = new Set(ranked.slice(0, ATTN_MAX_LIVE).map(([id]) => id))
  for (const listener of liveListeners) listener()
}

/**
 * 想持续动的一类提醒先来要名额：`wanted` 为真时排队，返回这会儿能不能动。没拿到就画静止的样子。
 * 一个组件里的一类只要一个名额，不论画了几处（两座灯塔的两束光算一类）。减弱动效时传 `wanted` 为假。
 */
export function useLiveAttention(priority: number, wanted: boolean): boolean {
  const [id] = useState(() => Symbol('attention'))
  const subscribe = useCallback((listener: () => void) => {
    liveListeners.add(listener)
    return () => {
      liveListeners.delete(listener)
    }
  }, [])
  const granted = useSyncExternalStore(subscribe, () => liveGranted.has(id), () => false)
  useEffect(() => {
    if (!wanted) return
    liveClaims.set(id, { priority, order: liveOrder++ })
    regrantLive()
    return () => {
      liveClaims.delete(id)
      regrantLive()
    }
  }, [id, priority, wanted])
  return wanted && granted
}

/** 推荐星「闪」在一个周期里占的份额，attention.css 的关键帧按它写。 */
export const SPARK_SHARE = ATTN.spark.flash / ATTN.spark.period

/** 第 orbit 条轨道的摆动周期，ms。 */
export function swayPeriod(orbit: number): number {
  const periods = ATTN.sway.periods
  return periods[((orbit % periods.length) + periods.length) % periods.length]
}

const ms = (value: number) => `${value}ms`
const px = (value: number) => `${value}px`

/** --attn-* 变量表：brand-tokens.css 必须逐项写成这样。 */
export function attnCssVars(): Record<string, string> {
  return {
    '--attn-breathe-period': ms(ATTN.breathe.period),
    '--attn-breathe-ease': ATTN.breathe.ease,
    '--attn-breathe-scale': String(ATTN.breathe.scale),
    '--attn-breathe-opacity': String(ATTN.breathe.opacity),
    '--attn-turn-period': ms(ATTN.turn.period),
    '--attn-spark-period': ms(ATTN.spark.period),
    '--attn-spark-ease': ATTN.spark.ease,
    '--attn-ripple-period': ms(ATTN.ripple.period),
    '--attn-ripple-ease': ATTN.ripple.ease,
    '--attn-ripple-scale': String(ATTN.ripple.scale),
    '--attn-ripple-opacity': String(ATTN.ripple.opacity),
    '--attn-flare-duration': ms(ATTN.flare.duration),
    '--attn-flare-ease': ATTN.flare.ease,
    '--attn-blink-duration': ms(ATTN.blink.duration),
    '--attn-blink-count': String(ATTN.blink.count),
    '--attn-blink-dim': String(ATTN.blink.dim),
    '--attn-pop-duration': ms(ATTN.pop.duration),
    '--attn-pop-ease': ATTN.pop.ease,
    '--attn-pop-from': String(ATTN.pop.from),
    '--attn-beacon-period': ms(ATTN.beacon.period),
    '--attn-beacon-ease': ATTN.beacon.ease,
    '--attn-beacon-scale': String(ATTN.beacon.scale),
    '--attn-beacon-opacity': String(ATTN.beacon.opacity),
    '--attn-beacon-dot': String(ATTN.beacon.dot),
    '--attn-sun-period': ms(ATTN.sun.period),
    '--attn-sway-ease': ATTN.sway.ease,
    '--attn-hover-scale': String(ATTN.hover.scale),
    '--attn-hover-duration': ms(ATTN.hover.duration),
    '--attn-hover-ease': ATTN.hover.ease,
    '--attn-press-offset': px(ATTN.press.offset),
    '--attn-press-scale': String(ATTN.press.scale),
    '--attn-press-duration': ms(ATTN.press.duration),
    '--attn-still-stroke': px(ATTN.still.stroke),
    '--attn-still-gap': px(ATTN.still.gap),
  }
}

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)'

/** 系统是否要求减少动态效果；没有 matchMedia 时按否。 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia(REDUCED_QUERY).matches
}

const SESSION_PREFIX = 'stoa.attn.'

/** 这条一次性提醒本会话是否已播过；sessionStorage 不可用时按没播过。 */
export function seenInSession(key: string): boolean {
  try {
    return window.sessionStorage.getItem(SESSION_PREFIX + key) === '1'
  } catch {
    return false
  }
}

/** 记下这条一次性提醒本会话已播过。 */
export function markSeenInSession(key: string): void {
  try {
    window.sessionStorage.setItem(SESSION_PREFIX + key, '1')
  } catch {
    // 隐私模式等写不进去：下次照样提醒
  }
}

/**
 * 一次性提醒：本次挂载时还没播过、且 active 才返回 true；
 * 一旦 active 就记为已播，同会话之后的挂载都返回 false。
 */
export function useOnceInSession(key: string, active: boolean): boolean {
  const [fresh] = useState(() => !seenInSession(key))
  useEffect(() => {
    if (active && fresh) markSeenInSession(key)
  }, [active, fresh, key])
  return fresh && active
}

/** 页面是否不可见。 */
export function pageHidden(): boolean {
  return typeof document !== 'undefined' && document.hidden
}

/** 订阅页面可见性变化，返回退订函数。 */
export function onPageVisibility(listener: (hidden: boolean) => void): () => void {
  if (typeof document === 'undefined') return () => {}
  const handle = () => listener(document.hidden)
  document.addEventListener('visibilitychange', handle)
  return () => document.removeEventListener('visibilitychange', handle)
}

/** 常驻动效该不该停：页面不可见，target 离开视口，或被盖住（它或祖先 `inert`：Ask 升起盖住首页时，#983）。 */
export function useMotionPaused(target: RefObject<Element | null>): boolean {
  const [hidden, setHidden] = useState(pageHidden)
  const [away, setAway] = useState(false)
  const [covered, setCovered] = useState(false)
  useEffect(() => onPageVisibility(setHidden), [])
  useEffect(() => {
    const element = target.current
    if (!element || typeof MutationObserver === 'undefined') return
    const check = () => setCovered(element.closest('[inert]') !== null)
    const watch = new MutationObserver(check)
    for (let node: Element | null = element; node; node = node.parentElement) watch.observe(node, { attributes: true, attributeFilter: ['inert'] })
    check()
    return () => watch.disconnect()
  }, [target])
  useEffect(() => {
    const element = target.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => setAway(entries.every((entry) => !entry.isIntersecting)))
    observer.observe(element)
    return () => observer.disconnect()
  }, [target])
  return hidden || away || covered
}
