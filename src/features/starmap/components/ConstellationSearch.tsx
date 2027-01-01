/*
 * 卡 138 D：星图搜索。右上角的按钮或键盘 / 打开，Esc 关上，焦点回到按钮。
 * 星图在应用外壳里时，按钮在顶部导航那一行（铃铛左边，`TopBarSlotContext`），面板仍在舞台里，
 * 宽屏靠右贴在按钮下面。
 * 四科的星座与知识点一起搜，先星座后知识点，当前学科与已开始的在前；
 * ↑ ↓ 选、回车或点击跳过去，跳转只交给 onJump，镜头由页面去动。
 */
import * as Dialog from '@radix-ui/react-dialog'
import { Search, Star, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { TOUCH_REACH } from '@/components/base/Button'
import { Fraction } from '@/components/common/Numerals'
import type { StarMap } from '@/features/starmap/model/starMap'
import { RegionPlanetGlyph } from '@/features/starmap/regionPlanet/RegionPlanetGlyph'
import { buildSearchIndex, jumpTargetOf, searchEntries, searchExamples, type JumpTarget, type SearchEntry } from '@/features/starmap/search/searchIndex'
import { cn } from '@/lib/utils'
import { useMotionSurface } from '@/motion'

/** 卡 139：星座列表与搜索按钮的样子，星图与首页同用。 */
// Material 3's common button (M3_COMMON_BUTTON): 40 drawn, an 18 px icon 8 before a 14 px label, 16 each side; 44 to a finger (TOUCH_REACH).
export const FIND_BUTTON =
  `${TOUCH_REACH} [--touch-reach:2px] inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-solid border-[color:var(--shell136-line)] bg-[color:var(--shell136-panel)] p-0 text-[color:var(--on-sky-plain)] shadow-[var(--shell136-cast)] hover:bg-[color:var(--shell136-chip)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`

/** 先显示几条。 */
export const SEARCH_FIRST_SHOWN = 8

/**
 * 名字前面的小图：星球是它自己的画，知识点是一颗星（#871）。两种占一样宽，名字对齐；
 * 星球的画比占的地方大，环和卫星伸到外面，不撑高这一行。
 */
function EntryMark({ entry, size }: { entry: SearchEntry; size: 'row' | 'chip' }) {
  const row = size === 'row'
  return (
    <span aria-hidden="true" className={cn('flex shrink-0 items-center justify-center', row ? 'size-6' : 'size-5')}>
      {entry.kind === 'region' ? (
        <RegionPlanetGlyph regionId={entry.regionId} size={row ? '36px' : '34px'} className="max-w-none shrink-0" />
      ) : (
        <Star size={row ? 16 : 14} strokeWidth={1.8} className="text-type-dim" />
      )}
    </span>
  )
}

export type ConstellationSearchProps = {
  map: StarMap
  /** 当前学科，排在前面。 */
  subjectId: string
  wide: boolean
  onJump?: (target: JumpTarget) => void
  /** 面板挂在哪里：星图舞台，天空的 token 在里面才有值。 */
  getContainer?: () => HTMLElement | null
  /** 触发按钮的样式，与状态条一致。 */
  triggerClassName?: string
  /** 按钮在哪：星图顶栏里（默认），或应用顶部导航那一行；后者宽屏面板靠右贴在按钮下面。 */
  place?: 'stage' | 'topBar'
}

/** 焦点不在可输入的地方、也没有别的对话框开着时，/ 打开搜索。 */
function slashOpens(event: globalThis.KeyboardEvent): boolean {
  if (event.key !== '/' || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return false
  const target = event.target
  if (target instanceof Element && target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="dialog"]')) return false
  return true
}

export function ConstellationSearch({ map, subjectId, wide, onJump, getContainer, triggerClassName, place = 'stage' }: ConstellationSearchProps) {
  const { t } = useTranslation('starmap')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [showAll, setShowAll] = useState(false)
  // 面板从搜索按钮长出、收回；用 / 打开、用回车或 Esc 关上时立即出现、消失。结果列表随打字变化，不加动画。
  // 关上的那一刻面板就不在了（退场的是一份副本），焦点归还和镜头跳转都不等它。
  const button = useRef<HTMLButtonElement>(null)
  const scrim = useRef<HTMLDivElement>(null)
  const motion = useMotionSurface({ role: 'menu', lead: 'corner', open, origin: button, backdrop: scrim, linger: 'copy', onClose: () => {} })
  const baseId = useId()
  const listId = `${baseId}-list`
  const optionId = (index: number) => `${baseId}-opt-${index}`

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!slashOpens(event)) return
      event.preventDefault()
      setOpen(true)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // 名字跟界面语言走：t 随语言换，索引跟着重建。
  const entries = useMemo(() => (open ? buildSearchIndex(map, (key) => t(key)) : []), [open, map, t])
  const hits = useMemo(() => searchEntries(entries, query, subjectId), [entries, query, subjectId])
  const examples = useMemo(() => searchExamples(entries, subjectId), [entries, subjectId])
  const shown = showAll ? hits : hits.slice(0, SEARCH_FIRST_SHOWN)
  const current = shown.length > 0 ? Math.min(active, shown.length - 1) : -1

  const changeOpen = (next: boolean) => {
    setOpen(next)
    if (!next) {
      setQuery('')
      setActive(0)
      setShowAll(false)
    }
  }
  const choose = (entry: SearchEntry) => {
    changeOpen(false)
    onJump?.(jumpTargetOf(entry))
  }

  const onInputKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (shown.length === 0) return
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((current + step + shown.length) % shown.length)
    } else if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      if (current >= 0) choose(shown[current])
    }
  }

  useEffect(() => {
    if (current < 0) return
    document.getElementById(optionId(current))?.scrollIntoView?.({ block: 'nearest' })
  })

  const statusText = (entry: SearchEntry) => {
    if (entry.status.kind === 'count') return t('summary.lit', { lit: entry.status.lit, total: entry.status.total })
    switch (entry.status.look) {
      case 'lit':
        return t('canvas137.state.lit')
      case 'in_progress':
        return t('canvas137.state.inProgress')
      case 'ready':
        return t('canvas137.state.ready')
      default:
        return t('canvas137.state.waiting')
    }
  }
  const whereText = (entry: SearchEntry) =>
    [entry.subjectName, entry.constellation].filter(Boolean).join(' · ')

  const groups = [
    { kind: 'region' as const, label: t('search138.groupRegions') },
    { kind: 'unit' as const, label: t('search138.groupUnits') },
  ]
  const folded = query.trim()
  // 空状态：点一个例子就把它填进框里，照常搜出来；焦点留在输入框，↑ ↓ 回车接着用。
  const tryExample = (entry: SearchEntry) => {
    setQuery(entry.name)
    setActive(0)
    setShowAll(false)
    document.getElementById(`${baseId}-input`)?.focus()
  }
  const countText = hits.length > shown.length ? t('search138.shownOf', { shown: shown.length, count: hits.length }) : t('search138.count', { count: hits.length })

  const container = open ? (getContainer?.() ?? undefined) : undefined

  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger asChild>
        <button
          ref={button}
          type="button"
          data-starmap-search-button
          data-search-place={place}
          aria-keyshortcuts="/"
          aria-label={t('search138.open')}
          title={t('search138.open')}
          className={cn(triggerClassName)}
        >
          <Search size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal container={container}>
        <Dialog.Overlay ref={scrim} className="absolute inset-0 z-30 bg-[color:var(--starmap-search-scrim)]" />
        <Dialog.Content
          ref={motion.surfaceRef}
          data-starmap-overlay
          data-starmap-search
          onKeyDown={(event) => event.stopPropagation()}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            document.getElementById(`${baseId}-input`)?.focus()
          }}
          className={cn(
            'starmap-flat absolute z-30 flex flex-col overflow-hidden rounded-[var(--corner-card)] text-on-sky focus-visible:outline-none',
            !wide
              ? 'inset-x-3 top-3 max-h-[var(--starmap-search-max-height-phone)]'
              : place === 'topBar'
                ? 'top-3 right-5 w-[var(--starmap-search-width)] max-h-[var(--starmap-search-max-height-phone)]'
                : 'left-1/2 top-[var(--starmap-search-top)] w-[var(--starmap-search-width)] max-h-[var(--starmap-search-max-height)] -translate-x-1/2',
          )}
        >
          <Dialog.Title className="sr-only">{t('search138.label')}</Dialog.Title>
          <Dialog.Description className="sr-only">{t('search138.keys')}</Dialog.Description>
          <div className="flex h-16 shrink-0 items-center gap-3 border-b border-[color:var(--shell136-line)] pr-2 pl-5 focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-ring">
            <Search size={20} strokeWidth={2} aria-hidden="true" className="shrink-0 text-[color:var(--lit)]" />
            <label htmlFor={`${baseId}-input`} className="sr-only">
              {t('search138.label')}
            </label>
            <input
              id={`${baseId}-input`}
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={shown.length > 0}
              aria-controls={listId}
              aria-activedescendant={current >= 0 ? optionId(current) : undefined}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              data-starmap-search-input
              value={query}
              placeholder={t('search138.placeholder')}
              onChange={(event) => {
                setQuery(event.target.value)
                setActive(0)
                setShowAll(false)
              }}
              onKeyDown={onInputKey}
              className="h-11 min-w-0 flex-1 border-0 bg-transparent t-body text-type-primary outline-none placeholder:text-type-dim max-sm:text-[16px]"
            />
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={t('help.close')}
                title={t('help.close')}
                className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--corner-small)] border-0 bg-transparent p-0 text-[color:var(--on-sky-plain)] hover:bg-[color:var(--shell136-chip)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring"
              >
                <X size={18} strokeWidth={1.6} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2">
            <div id={listId} role="listbox" aria-label={t('search138.label')} data-starmap-search-results hidden={shown.length === 0}>
              {groups.map((group) => {
                const rows = shown.map((entry, index) => ({ entry, index })).filter(({ entry }) => entry.kind === group.kind)
                if (rows.length === 0) return null
                return (
                  <div key={group.kind} role="group" aria-label={group.label} className="flex flex-col pb-1">
                    <div aria-hidden="true" className="px-3 pt-2 pb-1 t-eyebrow">
                      {group.label}
                    </div>
                    {rows.map(({ entry, index }) => (
                      <div
                        key={`${entry.kind}:${entry.id}`}
                        id={optionId(index)}
                        role="option"
                        aria-selected={index === current}
                        data-search-result={entry.kind}
                        data-search-id={entry.id}
                        onPointerMove={() => {
                          if (index !== current) setActive(index)
                        }}
                        onClick={() => choose(entry)}
                        className={cn(
                          'flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--corner-list)] px-3 py-2',
                          index === current && 'bg-[color:var(--shell136-chip)]',
                        )}
                      >
                        <EntryMark entry={entry} size="row" />
                        <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-baseline sm:gap-3">
                          <span className="min-w-0 truncate t-label sm:flex-1" title={entry.name}>
                            {entry.name}
                          </span>
                          <span className="min-w-0 truncate t-meta sm:max-w-[var(--starmap-search-where-width)]">{whereText(entry)}</span>
                        </span>
                        {entry.status.kind === 'count' ? (
                          <span className="shrink-0">
                            <span className="sr-only">{statusText(entry)}</span>
                            <span aria-hidden="true">
                              <Fraction done={entry.status.lit} total={entry.status.total} />
                            </span>
                          </span>
                        ) : (
                          <span className={cn('shrink-0 t-meta', entry.started ? 'text-type-gold' : 'text-type-secondary')} data-search-status={entry.status.look}>
                            {statusText(entry)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )
              })}
            </div>
            {!folded && examples.length > 0 && (
              <div data-starmap-search-examples className="flex flex-col gap-2 px-3 pt-2 pb-3">
                <span className="t-eyebrow">{t('emptyStates.search.examples')}</span>
                <div className="flex flex-wrap gap-2">
                  {examples.map((entry) => (
                    <button
                      key={`${entry.kind}:${entry.id}`}
                      type="button"
                      data-search-example={entry.kind}
                      data-search-id={entry.id}
                      aria-label={t('emptyStates.search.try', { term: entry.name })}
                      onClick={() => tryExample(entry)}
                      className="inline-flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-full border border-solid border-[color:var(--shell136-line)] bg-transparent px-3.5 text-[color:var(--on-sky-plain)] hover:bg-[color:var(--shell136-chip)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring"
                    >
                      <EntryMark entry={entry} size="chip" />
                      <span className="min-w-0 truncate t-label">{entry.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <p data-starmap-search-empty aria-live="polite" className="m-0 px-3 py-6 t-body empty:hidden">
              {folded && hits.length === 0 ? t('search138.empty', { query: folded }) : ''}
            </p>
          </div>
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[color:var(--shell136-line)] px-5 py-2">
            <span aria-hidden="true" className="hidden t-meta text-type-dim sm:inline">
              {t('search138.keys')}
            </span>
            <span className="ml-auto flex items-center gap-3">
              <span role="status" className="t-meta text-type-dim" data-starmap-search-count>
                {hits.length > 0 ? countText : ''}
              </span>
              {hits.length > shown.length && (
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="inline-flex min-h-11 cursor-pointer items-center rounded-[var(--corner-small)] border-0 bg-transparent px-2 t-label text-[color:var(--lit)] hover:bg-[color:var(--shell136-chip)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring"
                >
                  {t('search138.showAll', { count: hits.length })}
                </button>
              )}
            </span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
