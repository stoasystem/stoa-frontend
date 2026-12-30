/**
 * Test doubles for the star map (#47, #72): a frame clock that runs only when
 * a test advances time, a renderer that keeps every frame the engine hands
 * it, and a fake 2D canvas for driving the real Canvas 2D renderer in jsdom.
 */
import type { TFunction } from 'i18next'
import type { FrameScheduler } from '@/features/starmap/engine/starMapEngine'
import type { FixtureSize } from '@/dev/demo/sky/demoSky'
import { demoStarMap, type DemoStarMapOptions } from '@/dev/demo/sky/demoStarMap'
import type { StarMap } from '@/features/starmap/model/starMap'
import type { SceneFrame, StarMapRenderer, StarMapTheme } from '@/features/starmap/render/types'

export const THEME: StarMapTheme = {
  sky: '#0A1020',
  atmosphere: 'rgba(120, 160, 255, 0.16)',
  lit: '#F2C572',
  litCore: '#FFF8EA',
  text: '#FFFFFF',
  textBody: 'rgba(255, 255, 255, 0.75)',
  textCaption: 'rgba(255, 255, 255, 0.65)',
  fontFamily: 'sans-serif',
}

export type FakeClock = FrameScheduler & {
  now: () => number
  /** Run every frame due in the next `ms`, at 60 Hz. */
  advance: (ms: number) => void
  readonly pending: number
}

export function fakeClock(): FakeClock {
  let time = 0
  let next = 1
  const queue = new Map<number, (now: number) => void>()
  return {
    now: () => time,
    request(callback) {
      const handle = next
      next += 1
      queue.set(handle, callback)
      return handle
    },
    cancel(handle) {
      queue.delete(handle)
    },
    advance(ms) {
      const end = time + ms
      while (time < end) {
        time = Math.min(end, time + 1000 / 60)
        const due = [...queue.values()]
        queue.clear()
        for (const callback of due) callback(time)
      }
    },
    get pending() {
      return queue.size
    },
  }
}

/** A frame as the renderer got it, with its arrays copied (the engine reuses them). */
export type RecordedFrame = Omit<SceneFrame, 'x' | 'y' | 'starAlpha' | 'sharpness' | 'nebulaX' | 'nebulaY' | 'nebulaR' | 'galaxyShift'> & {
  galaxyShift?: number[]
  x: number[]
  y: number[]
  starAlpha: number[]
  sharpness: number[]
  nebulaX: number[]
  nebulaY: number[]
  nebulaR: number[]
}

export type RecordingRenderer = StarMapRenderer & { frames: RecordedFrame[]; snapshots: number; ratios: number[]; last: () => RecordedFrame }

export function recordingRenderer(): RecordingRenderer {
  const renderer: RecordingRenderer = {
    kind: 'canvas2d',
    stats: { frames: 0, starDraws: 0, tileDraws: 0, tilePaints: 0, highlightNebula: -1 },
    frames: [],
    snapshots: 0,
    ratios: [],
    last: () => renderer.frames[renderer.frames.length - 1],
    resize(_viewport, dpr) {
      renderer.ratios.push(dpr)
    },
    setTheme() {},
    setData() {},
    draw(frame) {
      renderer.frames.push({
        ...frame,
        x: Array.from(frame.x),
        y: Array.from(frame.y),
        starAlpha: Array.from(frame.starAlpha),
        sharpness: Array.from(frame.sharpness),
        nebulaX: Array.from(frame.nebulaX),
        nebulaY: Array.from(frame.nebulaY),
        nebulaR: Array.from(frame.nebulaR),
        galaxyShift: frame.galaxyShift ? Array.from(frame.galaxyShift) : undefined,
      })
    },
    snapshot() {
      renderer.snapshots += 1
    },
    destroy() {},
  }
  return renderer
}

export type CanvasCounter = {
  drawImage: number
  filterSets: number
  texts?: { text: string; x: number; y: number }[]
  /** 卡 139 补：字下的描边（strokeText）：文字、线宽、颜色。 */
  strokes?: { text: string; x: number; y: number; lineWidth: number; strokeStyle: string }[]
  /** 卡 137：画的次序：'fill' 与 'text:<字>'。 */
  ops?: string[]
  /** 卡 139 补：每一笔路径：直线（moveTo→lineTo）或二次曲线（moveTo→quadraticCurveTo）。 */
  paths?: { kind: 'line' | 'quad'; x0: number; y0: number; x1: number; y1: number }[]
}

/** A 2D context that accepts every call, counts `drawImage`, and counts any `filter` set. */
export function fakeContext(counter: CanvasCounter) {
  const store: Record<string | symbol, unknown> = {}
  const gradient = { addColorStop() {} }
  return new Proxy(store, {
    get(target, prop) {
      if (prop in target) return target[prop]
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => gradient
      if (prop === 'measureText') return (text: string) => ({ width: 7 * String(text).length })
      if (prop === 'drawImage') return () => (counter.drawImage += 1)
      if (prop === 'fillText')
        return (text: string, x: number, y: number) => {
          counter.texts?.push({ text, x, y })
          counter.ops?.push(`text:${text}`)
        }
      if (prop === 'strokeText')
        return (text: string, x: number, y: number) => {
          counter.strokes?.push({ text, x, y, lineWidth: Number(target.lineWidth), strokeStyle: String(target.strokeStyle) })
          counter.ops?.push(`halo:${text}`)
        }
      if (prop === 'fill') return () => counter.ops?.push('fill')
      if (prop === 'moveTo')
        return (x: number, y: number) => {
          target.__at = { x, y }
        }
      if (prop === 'lineTo' || prop === 'quadraticCurveTo')
        return (...args: number[]) => {
          const at = (target.__at as { x: number; y: number } | undefined) ?? { x: NaN, y: NaN }
          const [x1, y1] = args.slice(-2)
          counter.paths?.push({ kind: prop === 'lineTo' ? 'line' : 'quad', x0: at.x, y0: at.y, x1, y1 })
          target.__at = { x: x1, y: y1 }
        }
      return () => undefined
    },
    set(target, prop, value) {
      if (prop === 'filter') counter.filterSets += 1
      target[prop] = value
      return true
    },
    has(target, prop) {
      return prop in target
    },
  }) as unknown as CanvasRenderingContext2D
}

/** A canvas whose context is `fakeContext`. */
export function fakeCanvas(counter: CanvasCounter, width = 1, height = 1): HTMLCanvasElement {
  const context = fakeContext(counter)
  return { width, height, getContext: () => context } as unknown as HTMLCanvasElement
}

/**
 * The star map the tests draw: the design preview's one sky (`demoSky`, #116,
 * #119), with `subjectId` the galaxy in focus. Since #119 there is no other
 * star-map fixture; the renderer, the engine and the bench all read this one.
 */
export function skyMap(size: FixtureSize, subjectId = 'math', options: DemoStarMapOptions = {}): StarMap {
  return demoStarMap(subjectId, size, ((key: string) => key) as unknown as TFunction<'starmap'>, options)
}
