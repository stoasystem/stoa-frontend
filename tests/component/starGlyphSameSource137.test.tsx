/*
 * 卡 137：图例里的星（StarGlyph）与画布上的星（constellation137.ts 的 drawStar）同源：
 * 同一张 STATE_GLYPH，同样的半径、线宽与四芒星顶点。
 */
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { glyphShapes, StarGlyph } from '@/features/starmap/components/StarGlyph'
import { drawStar } from '@/features/starmap/render/constellation137'
import { FLAT_INK } from '@/features/starmap/render/flatInk'
import { STATE_GLYPH } from '@/features/starmap/render/glyph'
import { STATE_IN_PROGRESS, STATE_LIT, STATE_READY, STATE_WAITING, type StarMapTheme } from '@/features/starmap/render/types'
import type { StarLook } from '@/features/starmap/model/starMap'

const THEME = { lit: 'gold', text: 'white', sky: 'sky' } as unknown as StarMapTheme

/** 记下画布画的圆与折线，坐标相对星心。 */
function canvasDraws(state: number, box: number, review: boolean) {
  const circles: { r: number; cx: number; cy: number; lineWidth: number; stroked: boolean }[] = []
  const polys: [number, number][][] = []
  let path: [number, number][] = []
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    setLineDash() {},
    beginPath() {
      path = []
    },
    arc(x: number, y: number, r: number) {
      circles.push({ r, cx: x, cy: y, lineWidth: 0, stroked: false })
    },
    moveTo(x: number, y: number) {
      path.push([x, y])
    },
    lineTo(x: number, y: number) {
      path.push([x, y])
    },
    closePath() {
      polys.push(path)
    },
    fill() {},
    stroke() {
      const last = circles[circles.length - 1]
      if (last) {
        last.stroked = true
        last.lineWidth = ctx.lineWidth
      }
    },
  }
  drawStar(ctx as unknown as CanvasRenderingContext2D, 0, 0, box, state, review, 1, THEME, FLAT_INK)
  return { circles, polys }
}

const LOOKS: [StarLook, number][] = [
  ['waiting', STATE_WAITING],
  ['ready', STATE_READY],
  ['in_progress', STATE_IN_PROGRESS],
  ['lit', STATE_LIT],
]

describe('图例与画布同源', () => {
  it.each(LOOKS)('%s：圆的半径与线宽与画布一致', (look, state) => {
    for (const box of [18, 40, 64]) {
      const review = look === 'lit'
      const shapes = glyphShapes(look, box, { reviewDue: review })
      const drawn = canvasDraws(state, box, review)
      const circles = shapes.flatMap((s) => (s.kind === 'circle' ? [s] : []))
      expect(circles.map((c) => [c.cx, c.cy, c.r])).toEqual(drawn.circles.map((c) => [c.cx, c.cy, c.r]))
      expect(circles.map((c) => c.strokeWidth ?? 0)).toEqual(drawn.circles.map((c) => (c.stroked ? c.lineWidth : 0)))
      const polys = shapes.flatMap((s) => (s.kind === 'polygon' ? [s.points] : []))
      expect(polys).toEqual(drawn.polys)
    }
  })

  it('比例取自 STATE_GLYPH（框 100 px）', () => {
    const g = STATE_GLYPH
    const r = (look: StarLook, part: string, o = {}) => {
      const s = glyphShapes(look, 100, o).find((x) => x.part === part)!
      return s.kind === 'circle' ? [s.r, s.strokeWidth ?? 0] : [s.points[0][1], 0]
    }
    expect(r('waiting', 'dot')[0]).toBeCloseTo(g.waiting.dot * 100)
    expect(r('ready', 'ring')).toEqual([g.ready.ring * 100, g.ready.width * 100])
    expect(r('ready', 'recommended', { recommended: true })).toEqual([g.recommended.ring * 100, g.recommended.width * 100])
    expect(r('in_progress', 'ring')).toEqual([g.inProgress.ring * 100, g.inProgress.width * 100])
    expect(r('in_progress', 'core')[0]).toBeCloseTo(g.inProgress.core * 100)
    expect(r('lit', 'sparkle')[0]).toBeCloseTo(-g.lit.tip * 100)
    const pip = glyphShapes('lit', 100, { reviewDue: true }).find((x) => x.part === 'review')!
    expect(pip.kind === 'circle' && [pip.cx, pip.cy, pip.r]).toEqual([g.review.offset * 100, -g.review.offset * 100, g.review.radius * 100])
  })

  it('SVG 画的就是这些图形', () => {
    const svg = render(<StarGlyph state="ready" size={40} recommended />).container.querySelector('svg')!
    const ring = svg.querySelector('[data-glyph-part="recommended"]')!
    expect(Number(ring.getAttribute('r'))).toBeCloseTo(STATE_GLYPH.recommended.ring * 40)
    expect(ring.getAttribute('stroke-dasharray')).toBe(`${Math.max(2, STATE_GLYPH.recommended.dash[0] * 40)} ${Math.max(2, STATE_GLYPH.recommended.dash[1] * 40)}`)
    // 卡 139 补：一颗星至多一圈环：虚线环之外只有实心底（不描边）与金芯。
    expect([...svg.querySelectorAll('[data-glyph-part]')].map((node) => node.getAttribute('data-glyph-part'))).toEqual(['recommended', 'ring', 'core'])
    expect(svg.querySelector('[data-glyph-part="ring"]')!.getAttribute('stroke-width')).toBeNull()
    // 学习中的星不加虚线环：它的那一圈是进度环。
    expect(glyphShapes('in_progress', 40, { recommended: true }).some((shape) => shape.part === 'recommended')).toBe(false)
  })
})
