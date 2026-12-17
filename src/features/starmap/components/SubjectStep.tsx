/*
 * 卡 137 切换学科：键盘左右方向键（全景两侧的圆按钮已不用，#835 删掉）；
 * 画布上的横滑（Z 包的 onSubjectSwipe）也走 useSubjectStep 的 go。
 * 首尾循环（regions.ts 的 nextSubject）；替换当前地址，不堆历史，后退回首页。
 * 换过去的方向放在导航状态里，页头据此从那一侧平移进来（shell137.css）。
 */
import { useCallback, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { nextSubject } from '@/features/starmap/constellation/regions'
import type { Galaxy, StarMap } from '@/features/starmap/model/starMap'
import { pathForTarget } from '@/features/starmap/view/layers'
import '@/features/starmap/components/shell137.css'

/** 导航状态：从哪个方向换过来的学科。 */
export type SubjectStepState = { subjectStep: 1 | -1 }

export function subjectStepOf(state: unknown): 1 | -1 | null {
  const dir = typeof state === 'object' && state !== null ? (state as Partial<SubjectStepState>).subjectStep : undefined
  return dir === 1 || dir === -1 ? dir : null
}

export type SubjectStep = {
  prev: Galaxy | null
  next: Galaxy | null
  /** 当前学科在循环里排第几、共几个，从 1 数。 */
  index: number
  count: number
  go: (dir: 1 | -1) => void
}

export function useSubjectStep(map: Pick<StarMap, 'subject' | 'subjects'>): SubjectStep {
  const navigate = useNavigate()
  const { search } = useLocation()
  const ids = map.subjects.map((s) => s.subjectId)
  const current = map.subject.subjectId
  const find = (id: string) => map.subjects.find((s) => s.subjectId === id) ?? null
  const many = ids.length > 1
  const prev = many ? find(nextSubject(current, -1, ids)) : null
  const next = many ? find(nextSubject(current, 1, ids)) : null
  const ordered = ids.length > 0 ? orderedCycle(ids) : [current]
  const index = Math.max(0, ordered.indexOf(current)) + 1
  const idsKey = ids.join('|')
  const go = useCallback(
    (dir: 1 | -1) => {
      const target = many ? nextSubject(current, dir, idsKey.split('|')) : current
      if (target === current) return
      const state: SubjectStepState = { subjectStep: dir }
      navigate({ pathname: pathForTarget(target, { layer: 'map' }), search }, { replace: true, state })
    },
    [many, current, idsKey, navigate, search],
  )
  return { prev, next, index, count: ordered.length, go }
}

/** 循环的固定顺序：从 SUBJECT_CYCLE 的第一个开始绕一圈。 */
function orderedCycle(ids: readonly string[]): string[] {
  const start = nextSubject('', 1, ids)
  const out = [start]
  for (let id = nextSubject(start, 1, ids); id !== start && out.length < ids.length; id = nextSubject(id, 1, ids)) out.push(id)
  return out
}

/** 焦点在星图上：没有焦点，或在舞台里、不在它上面的控件里。提问框、按钮、对话框里的方向键归它们自己。 */
function onMap(target: EventTarget | null): boolean {
  if (target === null || target === document.body || target === document.documentElement) return true
  if (!(target instanceof Element)) return false
  return Boolean(target.closest('[data-starmap-stage]')) && !target.closest('[data-starmap-overlay], [role="dialog"], input, textarea, select, [contenteditable]')
}

/** 全景时，焦点在星图上，左右方向键换学科；按键已被别处处理（星座链接之间的方向键）时不管。 */
export function useSubjectArrows(active: boolean, go: (dir: 1 | -1) => void) {
  useEffect(() => {
    if (!active) return
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      if (!onMap(event.target)) return
      event.preventDefault()
      go(event.key === 'ArrowLeft' ? -1 : 1)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [active, go])
}
