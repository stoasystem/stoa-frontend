/*
 * 卡 137 切换学科：全景两侧各一个圆按钮，写明上一科、下一科与它的行星；键盘左右方向键；
 * 画布上的横滑（Z 包的 onSubjectSwipe）也走 useSubjectStep 的 go。
 * 首尾循环（regions.ts 的 nextSubject）；替换当前地址，不堆历史，后退回首页。
 * 换过去的方向放在导航状态里，页头据此从那一侧平移进来（shell137.css）。
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { subjectPlanet } from '@/features/starmap/components/PlanetSwitcher'
import { nextSubject } from '@/features/starmap/constellation/regions'
import type { Galaxy, StarMap } from '@/features/starmap/model/starMap'
import { pathForTarget } from '@/features/starmap/view/layers'
import { cn } from '@/lib/utils'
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

/** 一侧的圆按钮：箭头在圆里，下面是那一科的行星与名字。 */
function EdgeButton({ side, galaxy, onStep }: { side: 'prev' | 'next'; galaxy: Galaxy; onStep: () => void }) {
  const { t } = useTranslation('starmap')
  const Chevron = side === 'prev' ? ChevronLeft : ChevronRight
  return (
    <button
      type="button"
      data-subject-step={side}
      data-subject-step-to={galaxy.subjectId}
      data-canvas-keepout
      aria-label={t(side === 'prev' ? 'shell137.prevSubject' : 'shell137.nextSubject', { name: galaxy.name })}
      onClick={onStep}
      className={cn(
        'group pointer-events-auto absolute top-1/2 flex w-24 -translate-y-1/2 cursor-pointer flex-col items-center gap-1.5 border-0 bg-transparent p-0 text-on-sky focus-visible:outline-none',
        side === 'prev' ? 'left-0' : 'right-0',
      )}
    >
      <span className="starmap-flat inline-flex size-[var(--starmap-edge-button)] items-center justify-center rounded-full group-hover:border-[color:var(--shell136-line-strong)] group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-ring">
        <Chevron size={22} strokeWidth={1.8} aria-hidden="true" />
      </span>
      <PlanetGlyph body={subjectPlanet(galaxy.subjectId, galaxy.name)} size="var(--starmap-edge-planet)" />
      <span aria-hidden="true" className="t-meta t-name max-w-full text-center text-type-secondary">
        {galaxy.name}
      </span>
    </button>
  )
}

/** 全景两侧的上一科、下一科（宽屏）。 */
export function SubjectEdges({ step }: { step: SubjectStep }) {
  if (!step.prev || !step.next) return null
  return (
    <div data-starmap-overlay data-subject-edges className="pointer-events-none absolute inset-0">
      <EdgeButton side="prev" galaxy={step.prev} onStep={() => step.go(-1)} />
      <EdgeButton side="next" galaxy={step.next} onStep={() => step.go(1)} />
    </div>
  )
}

/** 怎么换学科的一行小字：宽屏说方向键，手机说横滑。 */
export function SubjectStepHint({ wide }: { wide: boolean }) {
  const { t } = useTranslation('starmap')
  return (
    <p
      data-starmap-overlay
      data-canvas-keepout
      data-subject-step-hint
      className={cn(
        'pointer-events-none absolute m-0 t-meta text-type-dim',
        // 手机上全景竖着滚，星座从它下面经过：垫一块纯色底，画布上的名字也避开它。
        wide
          ? 'right-6 bottom-[calc(var(--space-24)+var(--page-bottom-inset,0px))]'
          : 'starmap-flat inset-x-4 bottom-[calc(var(--space-8)+var(--page-bottom-inset,0px))] mx-auto w-fit rounded-[var(--corner-pill)] px-3 py-1 text-center',
      )}
    >
      {t(wide ? 'shell137.keysHint' : 'shell137.swipeHint')}
    </p>
  )
}
