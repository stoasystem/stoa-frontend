/* 学科星图脚下那颗行星的地平线。自成一个文件：首页降落的转场也要它，而不必带上画星座的代码。 */

/** 地平线：高度占视口比例与上限，拉近到 out 时退场。 */
export const HORIZON = { share: 0.1, maxPx: 96, minPx: 40, rim: 5, out: [1.4, 2.2] as readonly [number, number], radius: 2.4, smoothPx: 1 } as const

/**
 * 地平线正中（最高处）离画布底边多高，CSS px：本色面升起的高度加外圈暗边，再加暗边反走样淡出的那一像素。
 * 页面拿它让底部的轮播卡停在行星边缘之上（StarMapView 写进 `--starmap-horizon`）。
 */
export function horizonReach(height: number): number {
  return horizonRise(height) + HORIZON.rim + HORIZON.smoothPx
}

/** 行星本色面在正中升起多高，CSS px。 */
function horizonRise(height: number): number {
  return Math.max(HORIZON.minPx, Math.min(HORIZON.maxPx, height * HORIZON.share))
}

/** 地平线那颗行星的圆：圆心与本色面的半径（外圈暗边再大 `HORIZON.rim`），画布 CSS px。 */
export function horizonCircle(width: number, height: number): { cx: number; cy: number; r: number; rise: number } {
  const rise = horizonRise(height)
  const r = Math.max(width, height) * HORIZON.radius
  return { cx: width / 2, cy: height - rise + r, r, rise }
}

/**
 * 地平线在横坐标 x 处离画布底多高，CSS px（含暗边与它反走样的一像素）：它是一段弧，正中最高（= horizonReach），
 * 往两边低下去。页面拿它把角上的按钮停在它们底下那段弧之上（StarMapView 的 placeCornerControl）。
 */
export function horizonReachAt(x: number, width: number, height: number): number {
  const { cx, cy, r } = horizonCircle(width, height)
  const outer = r + HORIZON.rim
  const dx = Math.min(Math.abs(x - cx), outer)
  return Math.max(0, height - (cy - Math.sqrt(outer * outer - dx * dx)) + HORIZON.smoothPx)
}
