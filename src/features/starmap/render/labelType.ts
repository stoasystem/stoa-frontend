/**
 * 卡 139 补：画布上所有文字标签的字型，一处定。
 *
 * 依据：M3 字阶（Title Small 14/500、Label Large 14/500、Body Small 12）取近，地图标注的惯例（名字在星旁、
 * 左右对齐、垂直居中、一圈底色描边让开穿过的线），WCAG 1.4.3（正文对比度 ≥ 4.5:1）。
 * 字号是 CSS px，固定在屏上，不随画布缩放；画布按 devicePixelRatio 放大，所以清晰。
 */

/** 一种标签的字号与字重。 */
export type LabelFace = { readonly px: number; readonly weight: number }

export const LABEL_TYPE = {
  /** 选中的、下一步（推荐）的、在学的星名：卡 143 定为 13 / 700，与其余同号，只加粗。 */
  strong: { px: 13, weight: 700 },
  /** 其余的星名：13 / 500。 */
  name: { px: 13, weight: 500 },
  /** 去向弯线在屏幕边上的名字：13 / 500。 */
  edge: { px: 13, weight: 500 },
  /** 卡 143：推荐星名字胶囊后的「Next」小字：11 / 600，金色。 */
  next: { px: 11, weight: 600 },
  /** 卡 143：星前两位序号写在小圆片里：11 / 500（数字字）；与名字的间距。 */
  number: { px: 11, weight: 500 },
  numberGapPx: 6,
  /** 画布上的文字一般不小于这个字号（星座名的第二行等）。 */
  minPx: 12,
  /** 卡 143 的序号圆片与「Next」小字是 11px：星名标签的字号下限。 */
  floorPx: 11,
  /** 行高，字号的倍数。 */
  lineHeight: 1.35,
  /** 字下一圈天空色的描边：宽、不透明度；圆角连接。先画在字后面，像地图标注的挖空，穿过字的线在字处断开。 */
  halo: { widthPx: 4, alpha: 1 },
  /** 名字离星形外缘的距离。 */
  gapPx: 10,
  /** 排位器把名字挪得比这远时，才从星拉一条细引线到名字。 */
  leaderBeyondPx: 24,
  /** 放好之后仍然压到别的东西时，名字截到这么多字符加省略号；悬停、聚焦时写全。 */
  truncateCh: 22,
  /** 每个标签对天空底色的最低对比度。 */
  minContrast: 4.5,
} as const

/** 等字体到位时探的字：星名用到的最重一档。 */
export const LABEL_FONT_PROBE_PX = 13
export const LABEL_FONT_PROBE_WEIGHT = 700

/** Canvas 的 font 串：字重、字号（不小于 `floorPx`）、字族。 */
export function labelFont(face: LabelFace, family: string): string {
  return `${face.weight} ${Math.max(LABEL_TYPE.floorPx, face.px)}px ${family}`
}

/** 一行 `face` 字的行高，px。 */
export function labelLineHeight(face: LabelFace): number {
  return Math.round(Math.max(LABEL_TYPE.floorPx, face.px) * LABEL_TYPE.lineHeight)
}

type Rgba = { r: number; g: number; b: number; a: number }

/** `#rgb`、`#rrggbb`、`#rrggbbaa`、`rgb()`、`rgba()`；读不懂时当不透明白色。 */
export function parseColour(value: string): Rgba {
  const v = value.trim()
  if (v.startsWith('#')) {
    const hex = v.slice(1)
    const full = hex.length === 3 || hex.length === 4 ? [...hex].map((c) => c + c).join('') : hex
    const n = (i: number) => parseInt(full.slice(i, i + 2), 16)
    return { r: n(0), g: n(2), b: n(4), a: full.length >= 8 ? n(6) / 255 : 1 }
  }
  const parts = v.match(/-?[\d.]+/g)?.map(Number) ?? []
  if (parts.length >= 3) return { r: parts[0], g: parts[1], b: parts[2], a: parts.length >= 4 ? parts[3] : 1 }
  return { r: 255, g: 255, b: 255, a: 1 }
}

/** `fg` 按自身不透明度盖在不透明的 `bg` 上的颜色。 */
function over(fg: Rgba, bg: Rgba): Rgba {
  const a = Math.max(0, Math.min(1, fg.a))
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 }
}

function luminance({ r, g, b }: Rgba): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** WCAG 对比度：`fg`（按它的不透明度盖在 `bg` 上）对 `bg`。 */
export function contrastRatio(fg: string, bg: string): number {
  const back = over(parseColour(bg), { r: 0, g: 0, b: 0, a: 1 })
  const front = over(parseColour(fg), back)
  const [hi, lo] = [luminance(front), luminance(back)].sort((a, b) => b - a)
  return (hi + 0.05) / (lo + 0.05)
}

const css = ({ r, g, b }: Rgba) => `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`

/**
 * 标签的字色，不透明：`colour` 盖在天空上，再按 `keep`（0..1，星退后时的压暗）向天空靠，
 * 但不低于 `LABEL_TYPE.minContrast`。压暗的名字是一种仍然读得清的淡色，不是一层低不透明度的灰。
 */
export function readableInk(colour: string, sky: string, keep = 1): string {
  const back = over(parseColour(sky), { r: 0, g: 0, b: 0, a: 1 })
  const full = over(parseColour(colour), back)
  const mix = (t: number): Rgba => ({ r: back.r + (full.r - back.r) * t, g: back.g + (full.g - back.g) * t, b: back.b + (full.b - back.b) * t, a: 1 })
  const passes = (t: number) => contrastRatio(css(mix(t)), css(back)) >= LABEL_TYPE.minContrast
  let t = Math.max(0, Math.min(1, keep))
  if (!passes(t)) {
    // 找最淡的一档仍然够的：对比度随 t 单调升。
    let lo = t
    let hi = 1
    for (let k = 0; k < 16; k += 1) {
      const mid = (lo + hi) / 2
      if (passes(mid)) hi = mid
      else lo = mid
    }
    t = hi
  }
  return css(mix(t))
}

/** 字下描边的颜色：天空色，`LABEL_TYPE.halo.alpha` 的不透明度。 */
export function haloInk(sky: string): string {
  const { r, g, b } = over(parseColour(sky), { r: 0, g: 0, b: 0, a: 1 })
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${LABEL_TYPE.halo.alpha})`
}

/** 截到 `ch` 个字符（按字素，不切开组合字），末尾加省略号；本来就不长时原样。 */
export function truncateLabel(text: string, ch: number = LABEL_TYPE.truncateCh): string {
  const chars = [...text]
  if (chars.length <= ch) return text
  return `${chars.slice(0, Math.max(1, ch - 1)).join('').trimEnd()}…`
}

type FontSet = { load(font: string): Promise<unknown>; check?(font: string): boolean; addEventListener?(type: string, listener: () => void): void; removeEventListener?(type: string, listener: () => void): void }

/**
 * 卡 139 补：等标签的网络字体到位。`family` 是 CSS 字族串（例如 `--font-system`）。
 * 已经到位（或没有 `document.fonts`，比如测试环境）时 `ready` 为 true、不回调；否则 `document.fonts.load`
 * 完成（成功或失败）时回调 `onChange`，此后每次 `loadingdone`（又一种字重到了）也回调，让画布重量重画。
 * 返回停止监听的函数。
 */
export function watchLabelFont(family: string, onChange: () => void, fonts: FontSet | undefined = typeof document !== 'undefined' ? (document as Document & { fonts?: FontSet }).fonts : undefined): { ready: boolean; stop: () => void } {
  if (!fonts || typeof fonts.load !== 'function') return { ready: true, stop: () => {} }
  const probe = `${LABEL_FONT_PROBE_WEIGHT} ${LABEL_FONT_PROBE_PX}px ${family}`
  let stopped = false
  const changed = () => {
    if (!stopped) onChange()
  }
  fonts.addEventListener?.('loadingdone', changed)
  const stop = () => {
    stopped = true
    fonts.removeEventListener?.('loadingdone', changed)
  }
  let ready = false
  try {
    ready = Boolean(fonts.check?.(probe))
  } catch {
    ready = false
  }
  // check() 对还没开始下的字也会说 true（没有要下的就算到位），所以总是 load 一次，到了再重画一遍。
  fonts.load(probe).then(changed, changed)
  return { ready, stop }
}
