/*
 * 样稿开关（#872 #873），不入 main：预览地址加
 *   wrap=A|B|C   A 回折线，B 行尾行首带箭头的线头，C 不折行（宽屏一行，手机一条自上而下的曲折路）
 *   ctrl=off|fit 去掉 Level 与星座里的缩放钮；fit：只在放大离开整座时出一枚「回到整座」
 *   flow=1|2|3   光沿路线流动：1 接力，2 线自己起伏，3 进来时走一遍、之后只递给眼下那颗（角色见 src/motion/roles.ts）；减弱动效时改画箭头
 *   tall=1       手机路线用满标题以下、底部导航以上
 */
import type { LightRole } from '@/motion'

const query = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search)
const FLOWS = { 1: 'relay', 2: 'swell', 3: 'guide' } as const
export const SAMPLE = {
  flow: (FLOWS[query.get('flow') as unknown as 1 | 2 | 3] ?? null) as LightRole | null,
  wrap: (query.get('wrap') ?? '') as '' | 'A' | 'B' | 'C',
  ctrl: (query.get('ctrl') ?? '') as '' | 'off' | 'fit',
  tall: query.get('tall') === '1',
  /** 页头下有「先学哪座」的提示时，路线再让出这么多；样稿里手动给。 */
  drop: Number(query.get('drop') ?? 0),
  phone: typeof window !== 'undefined' && window.innerWidth < 768,
}
/** 手机满画布时星所在区域的宽高，CSS px（375×812 上量出来的，正式实现应从 clusterRoom 算）。 */
export const TALL = { w: 295, h: 310, maxRow: 200 }
/** 光流的颜色：冷白的光、冷蓝的尾巴（同 --starmap-ice）。金线上也是它：金色只说学过，光只说先后。正式实现从 token 读。 */
export const FLOW_INK = { core: 'rgb(238, 245, 255)', glow: 'rgb(196, 220, 255)' }
/** 量开销用：光流一共画了多少毫秒、多少帧。 */
export const FLOW_COST = { ms: 0, frames: 0 }
if (typeof window !== 'undefined') (window as unknown as { flowCost: typeof FLOW_COST }).flowCost = FLOW_COST
