import { LogOut, PanelRightClose, PanelRightOpen } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Group, Panel, Separator, usePanelRef } from 'react-resizable-panels'
import { Button, IconButton, Pill, SegmentedFilter } from '@/components/base'
import { CLASSROOM_SIDEBAR } from '@/features/classroom/ClassroomShell'
import { DemoBoard } from '@/features/classroom/demo/DemoBoard'
import { DemoChat } from '@/features/classroom/demo/DemoChat'
import { emitDemoClassroomEvent, type DemoClassroomEvent } from '@/features/classroom/demo/demoEvents'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'

/** Board and chat side by side from this width; narrower, one at a time under tabs, as the real classroom on a phone (#789). */
export const DEMO_CLASSROOM_SPLIT_QUERY = '(min-width: 768px)'

type PhoneTab = 'board' | 'chat'

/**
 * The demo classroom (#787): the virtual classroom's layout -- the bar, the
 * board filling the stage, the conversation beside it -- with no teacher and
 * no backend behind it, for the guided tour to show what a classroom is like.
 * The board is a canvas in this tab and the teacher a short script; no pass
 * is asked for, no allowance used, no microphone requested, nothing sent.
 *
 * `onEvent` hears what the student does (`demoEvents.ts`); so does
 * `onDemoClassroomEvent`, for a guide drawn outside this component. The
 * controls carry `data-demo-*` anchors for a guide to point at.
 */
export function DemoClassroom({
  backTo,
  onEvent,
  teacherDelayMs,
}: {
  /** Where leaving goes: the page the student came from, or the map. */
  backTo: string
  onEvent?: (event: DemoClassroomEvent) => void
  /** How long the demo teacher types; 0 answers at once. */
  teacherDelayMs?: number
}) {
  const { t } = useTranslation('chat')
  const split = useMediaQuery(DEMO_CLASSROOM_SPLIT_QUERY)
  const [tab, setTab] = useState<PhoneTab>('board')
  const sidebarRef = usePanelRef()
  const [sidebarOpen, setSidebarOpen] = useState(true)

  const onEventRef = useRef(onEvent)
  useEffect(() => {
    onEventRef.current = onEvent
  }, [onEvent])
  const emit = useCallback((event: DemoClassroomEvent) => {
    onEventRef.current?.(event)
    emitDemoClassroomEvent(event)
  }, [])

  const pickTab = useCallback(
    (next: PhoneTab) => {
      setTab(next)
      emit({ type: 'tab', tab: next })
    },
    [emit],
  )
  const collapse = useCallback(() => sidebarRef.current?.collapse(), [sidebarRef])
  const toggle = useCallback(() => {
    const panel = sidebarRef.current
    if (!panel) return
    if (panel.isCollapsed()) panel.expand()
    else panel.collapse()
  }, [sidebarRef])

  const badge = (
    <Pill tone="gold">
      <span data-demo-badge>{t('classroom.demo.badge')}</span>
    </Pill>
  )

  const bar = (
    <header data-demo-bar className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-separator bg-surface px-4 py-2 text-ink">
      <div className="flex min-w-0 items-center gap-2">
        <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-gold" />
        <h1 className="truncate text-[15px] font-semibold">{t('classroom.demo.title')}</h1>
        {split && badge}
      </div>
      <div className="ml-auto flex items-center gap-2">
        {split && (
          <IconButton
            label={sidebarOpen ? t('classroom.sidebar.hide') : t('classroom.sidebar.show')}
            icon={sidebarOpen ? PanelRightClose : PanelRightOpen}
            variant="gray"
            aria-expanded={sidebarOpen}
            onClick={toggle}
            data-demo-sidebar-toggle
          />
        )}
        <Button asChild variant="gray" size="small">
          <Link to={backTo} data-demo-leave>
            <LogOut size={16} aria-hidden="true" />
            {t('classroom.demo.leave')}
          </Link>
        </Button>
      </div>
    </header>
  )

  const notice = (
    <div role="note" data-demo-notice className="shrink-0 border-b border-separator bg-gold-tint px-4 py-1.5 text-[13px] leading-[1.4] text-ink">
      {/* A phone's bar has no room for the badge beside the title: it heads the notice instead. */}
      {!split && <div className="mb-1">{badge}</div>}
      <p>{t('classroom.demo.notice')}</p>
    </div>
  )

  const board = (
    <main className="h-full" aria-label={t('classroom.board.title')}>
      <DemoBoard emit={emit} />
    </main>
  )

  if (!split) {
    return (
      <div data-demo-classroom data-demo-classroom-layout="tabs" className="flex h-dvh flex-col overflow-hidden bg-fill">
        {bar}
        {notice}
        <div className="shrink-0 border-b border-separator bg-surface px-3 py-1">
          <SegmentedFilter<PhoneTab>
            label={t('classroom.demo.tabs')}
            value={tab}
            onChange={pickTab}
            fullWidth
            hitHeight={44}
            options={[
              { value: 'board', label: <span data-demo-tab="board">{t('classroom.board.title')}</span> },
              { value: 'chat', label: <span data-demo-tab="chat">{t('classroom.demo.chat.tab')}</span> },
            ]}
          />
        </div>
        {/* Both stay mounted, so the drawing and the conversation survive a switch. */}
        <div className="min-h-0 flex-1" data-demo-tab-panel="board" hidden={tab !== 'board'}>
          {board}
        </div>
        <aside
          aria-label={t('classroom.demo.chat.title')}
          data-demo-tab-panel="chat"
          className="min-h-0 min-w-0 flex-1 overflow-hidden"
          hidden={tab !== 'chat'}
        >
          <DemoChat emit={emit} teacherDelayMs={teacherDelayMs} onClose={() => pickTab('board')} />
        </aside>
      </div>
    )
  }

  return (
    <div data-demo-classroom data-demo-classroom-layout="split" className="flex h-dvh flex-col overflow-hidden bg-fill">
      {bar}
      {notice}
      <Group orientation="horizontal" className="min-h-0 flex-1">
        <Panel id="board" minSize="40%">
          {board}
        </Panel>
        <Separator
          className="w-1.5 bg-separator transition-colors hover:bg-accent-tint data-[separator=active]:bg-accent-tint"
          aria-label={t('classroom.sidebar.resize')}
        />
        <Panel
          id="sidebar"
          panelRef={sidebarRef}
          collapsible
          collapsedSize={0}
          defaultSize={CLASSROOM_SIDEBAR.width}
          minSize={CLASSROOM_SIDEBAR.min}
          maxSize={CLASSROOM_SIDEBAR.max}
          onResize={(size) => setSidebarOpen(size.inPixels > 0)}
        >
          <aside aria-label={t('classroom.demo.chat.title')} className="h-full min-w-0 overflow-hidden" hidden={!sidebarOpen}>
            <DemoChat emit={emit} teacherDelayMs={teacherDelayMs} onClose={collapse} />
          </aside>
        </Panel>
      </Group>
    </div>
  )
}
