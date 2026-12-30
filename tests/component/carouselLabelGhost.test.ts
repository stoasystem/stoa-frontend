/**
 * 卡 138 A 补：转盘上不写区名。镜头停在转盘倍率稍外一点（carouselAmount 略小于 1）时，
 * 以前区名按 1 - amount 还剩一层淡字（「Trigonometry · 1 / 54」压在信息卡标题上面）。
 * 现在转盘效果过半就是 0，拉近到第 2 级（amount 为 0）仍是全名。
 */
import { describe, expect, it } from 'vitest'
import { carouselLabelAlpha } from '@/features/starmap/engine/starMapEngine'

describe('region names on the carousel', () => {
  it('are not drawn while the carousel holds, even settled a little short of it', () => {
    for (const amount of [1, 0.95, 0.85, 0.7, 0.5]) expect(carouselLabelAlpha(amount)).toBe(0)
  })

  it('come back as the camera leaves the carousel, whole once it has gone', () => {
    expect(carouselLabelAlpha(0.25)).toBeCloseTo(0.5)
    expect(carouselLabelAlpha(0)).toBe(1)
  })
})
