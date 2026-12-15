import type { SupportedLanguage } from '@/i18n/languages'

/** 一个真实星座的精简数据，坐标按星座自身 viewBox 宽度归一，y 向下、东在左。 */
export type ConstellationData = {
  /** IAU 三字母缩写。 */
  id: string
  /** 拉丁名。 */
  la: string
  names: Record<SupportedLanguage, string>
  /** 连线星 x,y 交替，按星表顺序，即星序：第 i 个知识点占第 i 颗。 */
  stars: number[]
  mag: number[]
  /** 每段连线是 stars 的下标序列。 */
  lines: number[][]
  /** 界内暗星 x,y 交替，从亮到暗；只给星座区之外的知识点兜底。 */
  field: number[]
  fieldMag: number[]
}

/** 卡 137：一个学科里的分区（星座列表按它分组；画布上不再写，卡 138 补）。 */
export type SectorData = {
  id: string
  subjectId: string
  names: Record<SupportedLanguage, string>
}

/** 卡 137：一个星座区，知识点按星序一一落在星座的连线星上。 */
export type RegionData = {
  regionId: string
  subjectId: string
  /** SectorData.id */
  sector: string
  /** 星座缩写，见 CONSTELLATIONS。 */
  constellation: string
  /** 知识点来自的主题，按字母序。 */
  topics: string[]
  /** 按推荐学习顺序。 */
  units: string[]
  names: Record<SupportedLanguage, string>
  /** 卡 140：星座树的父星座、次要依赖与层级。 */
  parent: string | null
  also: string[]
  level: number
  /** 每个知识点占的星下标，孤星为 -1。 */
  star: number[]
  /** 孤星的 x,y,星等，三个一组，按 units 里孤星的次序。 */
  lone: number[]
  /** 连线，星下标两两一组：seq 是推荐路线，从先到后；shape 是图形其余的线；deco 连到装饰星。 */
  seq: number[]
  shape: number[]
  deco: number[]
}

/** 星座图上的一个点。 */
export type FigurePoint = {
  x: number
  y: number
  mag: number
  /** 占用它的知识点，没有则为 null：空星，不可点。 */
  unitId: string | null
  /** line 连线星；field 界内暗星；loose 兜底散点。 */
  kind: 'line' | 'field' | 'loose'
}

/** 一个星座区在天空里的星座图，坐标与星的 x/y 同一套归一单位。 */
export type ConstellationFigure = {
  /** 卡 137 起与 nebulaId 相同，即星座区 id；保留此名以免改动渲染层。 */
  topicId: string
  /** 所在天区，即星的 nebulaId。 */
  nebulaId: string
  /** 所在分区 id，全景按它分组；表外的天区为 null。 */
  sector: string | null
  /** 分区在当前语言的名字。 */
  sectorName: string | null
  /** 星座缩写；表外的天区为 null。 */
  constellationId: string | null
  /** 拉丁名与当前语言的星座名。 */
  latin: string | null
  name: string | null
  /** 星座区名。 */
  topicName: string
  points: FigurePoint[]
  /** 连线段，points 下标对。 */
  segments: [number, number][]
  /** 卡 140：每段连线的种类，与 segments 等长：0 推荐路线（a 先 b 后），1 图形，2 装饰。缺省全是推荐路线。 */
  kinds?: number[]
  /** 借星挂到最近连线星的细线，points 下标对。 */
  tethers: [number, number][]
  /** 图形外框，标签放在下沿。 */
  box: { x0: number; y0: number; x1: number; y1: number }
}
