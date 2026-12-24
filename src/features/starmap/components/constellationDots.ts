import type { CSSProperties } from 'react'
import type { RegionProgress } from '@/features/starmap/constellation/regions'

/** 一座星座的位置圆点：正在看的实心金，收集完的淡一点，学了一部分空心金圈，没开始的灰圈。转盘卡与近景导航同一画法。 */
export function dotLook(p: RegionProgress, here: boolean): CSSProperties {
  if (here) return { background: 'var(--shell136-gold)' }
  if (p.state === 'done') return { background: 'var(--shell136-gold)', opacity: 0.8 }
  return { boxShadow: `inset 0 0 0 1.5px ${p.state === 'untouched' ? 'var(--starmap-label-dim)' : 'var(--shell136-gold)'}` }
}

/** 相邻同一分区的分成一组。 */
export function groupBySector(progress: RegionProgress[]): RegionProgress[][] {
  const groups: RegionProgress[][] = []
  for (const p of progress) {
    const last = groups[groups.length - 1]
    if (last && last[0].region.sector === p.region.sector) last.push(p)
    else groups.push([p])
  }
  return groups
}
