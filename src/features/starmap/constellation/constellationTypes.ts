import type { SupportedLanguage } from '@/i18n/languages'

/** 一个真实星座的精简数据，坐标按星座自身 viewBox 宽度归一，y 向下、东在左。 */
export type ConstellationData = {
  /** IAU 三字母缩写。 */
  id: string
  /** 拉丁名。 */
  la: string
  names: Record<SupportedLanguage, string>
  /** 连线星 x,y 交替，按知识点占用顺序。 */
  stars: number[]
  mag: number[]
  /** 每段连线是 stars 的下标序列。 */
  lines: number[][]
  /** 界内暗星 x,y 交替：先借星，后备用，从亮到暗。 */
  field: number[]
  fieldMag: number[]
}

/** 星座图上的一个点。 */
export type FigurePoint = {
  x: number
  y: number
  mag: number
  /** 占用它的知识点，没有则为 null。 */
  unitId: string | null
  /** line 连线星；field 界内暗星（借星）；loose 兜底散点。 */
  kind: 'line' | 'field' | 'loose'
}

/** 一个主题在天空里的星座图，坐标与星的 x/y 同一套归一单位。 */
export type ConstellationFigure = {
  topicId: string
  /** 所在天区，即星的 nebulaId。 */
  nebulaId: string
  /** 星座缩写；mapping 里没有的主题为 null。 */
  constellationId: string | null
  /** 拉丁名与当前语言的星座名。 */
  latin: string | null
  name: string | null
  /** 主题名。 */
  topicName: string
  points: FigurePoint[]
  /** 连线段，points 下标对。 */
  segments: [number, number][]
  /** 借星挂到最近连线星的细线，points 下标对。 */
  tethers: [number, number][]
  /** 图形外框，标签放在下沿。 */
  box: { x0: number; y0: number; x1: number; y1: number }
}
