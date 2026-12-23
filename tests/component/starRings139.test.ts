/*
 * 卡 139 补：一颗星至多一圈环。学习中的星那一圈是进度环（淡金底环 + 金弧）；呼吸是一层淡金的面，
 * 不描环；推荐的虚线环不画在学习中的星上；悬停、选中加粗提亮那一圈，不另加圆。
 */
import { describe, expect, it } from 'vitest'
import { drawLiveMarks, drawStar, MARK, starReach } from '@/features/starmap/render/constellation137'
import { FLAT_INK } from '@/features/starmap/render/flatInk'
import { STATE_GLYPH } from '@/features/starmap/render/glyph'
import { STATE_IN_PROGRESS, STATE_LIT, STATE_READY, type SceneFrame, type StarMapTheme } from '@/features/starmap/render/types'

const THEME = { lit: 'gold', text: 'white', sky: 'sky' } as unknown as StarMapTheme

/** 记下描过边的圆（半径、线宽、是否虚线）与填过的圆。 */
function recorder() {
  const stroked: { r: number; width: number; dashed: boolean }[] = []
  const filled: number[] = []
  let last: number | null = null
  let dash: number[] = []
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    save() {},
    restore() {},
    setLineDash(next: number[]) {
      dash = next
    },
    beginPath() {
      last = null
    },
    arc(_x: number, _y: number, r: number) {
      last = r
    },
    createRadialGradient: () => ({ addColorStop() {} }),
    moveTo() {},
    lineTo() {},
    closePath() {},
    fill() {
      if (last !== null) filled.push(last)
    },
    stroke() {
      if (last !== null) stroked.push({ r: last, width: ctx.lineWidth, dashed: dash.length > 0 })
    },
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, stroked, filled }
}

const rings = (stroked: { r: number }[]) => new Set(stroked.map((s) => Math.round(s.r * 1000)))

describe('one ring per star (card 139 follow-up)', () => {
  it('a star in progress draws one ring: the track and the gold arc on the same circle', () => {
    const { ctx, stroked } = recorder()
    drawStar(ctx, 0, 0, 40, STATE_IN_PROGRESS, false, 1, THEME, FLAT_INK, 0.5)
    expect(rings(stroked).size).toBe(1)
    expect(stroked[0].r).toBeCloseTo(STATE_GLYPH.inProgress.ring * 40)
  })

  it('selected or hovered, it thickens that ring instead of adding another', () => {
    const plain = recorder()
    drawStar(plain.ctx, 0, 0, 40, STATE_IN_PROGRESS, false, 1, THEME, FLAT_INK, 0.5)
    for (const mark of [
      { hover: 0, chosen: true, recommended: false },
      { hover: 1, chosen: false, recommended: true },
    ]) {
      const marked = recorder()
      drawStar(marked.ctx, 0, 0, 40, STATE_IN_PROGRESS, false, 1, THEME, FLAT_INK, 0.5, undefined, mark)
      expect(rings(marked.stroked)).toEqual(rings(plain.stroked))
      expect(marked.stroked[0].width).toBeGreaterThan(plain.stroked[0].width)
    }
  })

  it('a lit star has no ring; selected it gets one thin ring, clear of its points', () => {
    const plain = recorder()
    drawStar(plain.ctx, 0, 0, 40, STATE_LIT, false, 1, THEME, FLAT_INK)
    expect(plain.stroked).toHaveLength(0)
    const chosen = recorder()
    drawStar(chosen.ctx, 0, 0, 40, STATE_LIT, false, 1, THEME, FLAT_INK, 0, undefined, { hover: 0, chosen: true, recommended: false })
    expect(rings(chosen.stroked).size).toBe(1)
    expect(chosen.stroked[0].r).toBeGreaterThan(starReach(40, STATE_LIT, false))
  })

  it('a recommended star ready to learn: no white ring of its own, the dashed ring is its one ring', () => {
    const { ctx, stroked } = recorder()
    drawStar(ctx, 0, 0, 40, STATE_READY, false, 1, THEME, FLAT_INK, 0, undefined, { hover: 0, chosen: false, recommended: true })
    expect(stroked).toHaveLength(0)
  })

  const frame = (still: boolean) =>
    ({ x: Float32Array.from([10]), y: Float32Array.from([10]), attention: { time: 700, still, flashes: [], draws: [], unlocks: [] } }) as unknown as SceneFrame

  it.each([false, true])('breathing draws no ring, only a soft glow (reduced motion: %s)', (still) => {
    const { ctx, stroked, filled } = recorder()
    drawLiveMarks(ctx, frame(still), THEME, { breathe: [0], recommended: [], beacons: [] }, () => 40, () => 1, 1, () => 0, () => STATE_IN_PROGRESS)
    expect(stroked).toHaveLength(0)
    expect(filled.length).toBeGreaterThan(0)
  })

  it('the star to learn next, ready to learn: its own ring turns gold, no second ring', () => {
    const { ctx, stroked } = recorder()
    drawLiveMarks(ctx, frame(true), THEME, { breathe: [0], recommended: [], beacons: [] }, () => 40, () => 1, 1, () => 0, () => STATE_READY)
    expect(stroked.map((s) => s.r)).toEqual([STATE_GLYPH.ready.ring * 40])
    expect(ctx.strokeStyle).toBe(THEME.lit)
  })

  it('the recommended dashed ring is not drawn on a star in progress, and is on one ready to learn', () => {
    for (const [state, rings] of [
      [STATE_IN_PROGRESS, 0],
      [STATE_READY, 1],
    ] as const) {
      const { ctx, stroked } = recorder()
      drawLiveMarks(ctx, frame(true), THEME, { breathe: [], recommended: [0], beacons: [] }, () => 40, () => 1, 1, () => 0, () => state)
      expect(stroked.filter((s) => s.dashed), `${state}`).toHaveLength(rings)
    }
  })

  it('names keep clear of the ring at its thickest', () => {
    const box = 40
    const outer = STATE_GLYPH.inProgress.ring * box + (Math.max(1, STATE_GLYPH.inProgress.width * box) * MARK.thicken) / 2
    expect(starReach(box, STATE_IN_PROGRESS, true)).toBeGreaterThanOrEqual(outer)
    // A star in progress that is also recommended keeps clear of its progress ring, not of a dashed ring it no longer has.
    expect(starReach(box, STATE_IN_PROGRESS, true)).toBeLessThan(STATE_GLYPH.recommended.ring * box)
  })
})
