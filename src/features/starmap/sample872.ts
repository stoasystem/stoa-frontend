/*
 * 样稿开关（#872 #873），不入 main：预览地址加
 *   wrap=A|B|C   A 回折线，B 行尾行首带箭头的线头，C 不折行（宽屏一行，手机一条自上而下的曲折路）
 *   ctrl=off|fit 去掉 Level 与星座里的缩放钮；fit：只在放大离开整座时出一枚「回到整座」
 *   tall=1       手机路线用满标题以下、底部导航以上
 */
const query = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search)
export const SAMPLE = {
  wrap: (query.get('wrap') ?? '') as '' | 'A' | 'B' | 'C',
  ctrl: (query.get('ctrl') ?? '') as '' | 'off' | 'fit',
  tall: query.get('tall') === '1',
  /** 页头下有「先学哪座」的提示时，路线再让出这么多；样稿里手动给。 */
  drop: Number(query.get('drop') ?? 0),
  phone: typeof window !== 'undefined' && window.innerWidth < 768,
}
/** 手机满画布时星所在区域的宽高，CSS px（375×812 上量出来的，正式实现应从 clusterRoom 算）。 */
export const TALL = { w: 295, h: 310, maxRow: 200 }
