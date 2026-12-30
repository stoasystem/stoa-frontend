import { useCallback, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Group, Panel, Separator, usePanelRef } from 'react-resizable-panels'
import { Button, SegmentedFilter } from '@/components/base'
import { ClassroomTopBar, type ClassroomStatus } from '@/features/classroom/ClassroomTopBar'
import type { ClassroomPassState } from '@/features/classroom/useClassroomPass'
import { useClassroomVoice } from '@/features/classroom/useClassroomVoice'
import { Whiteboard } from '@/features/classroom/Whiteboard'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import '@/features/classroom/classroom.css'

/** The sidebar's width as it opens, and its narrowest, in pixels. */
export const CLASSROOM_SIDEBAR = { width: 400, min: 300, max: '55%' } as const

/**
 * Board and sidebar side by side from this width (#789). Narrower, the board's
 * 40 % and the sidebar's 300 px no longer fit (below about 500 px they
 * overflow the screen), and a board shrunk beside a sidebar is too small to
 * draw on: a phone shows one at a time, switched with tabs.
 */
export const CLASSROOM_SPLIT_QUERY = '(min-width: 768px)'

/**
 * Said in place of the classroom when there is none to enter: not set up yet
 * (503 `classroom_unavailable`), the request over, or a failure -- with the
 * way back to the conversation, which goes on as it was (#696).
 */
function ClassroomUnavailable({
  kind,
  backTo,
  retry,
  retrying,
}: {
  kind: 'unavailable' | 'refused' | 'failed'
  backTo: string
  retry: () => void
  retrying: boolean
}) {
  const { t } = useTranslation('chat')
  // A refusal stays one however often it is asked; a classroom down or a failure may not (#789).
  const retryable = kind !== 'refused'
  return (
    <main className="flex min-h-dvh items-center justify-center bg-fill p-6">
      <section
        role="alert"
        data-classroom-unavailable={kind}
        className="flex max-w-[440px] flex-col items-start gap-3 rounded-[16px] border border-[color:var(--card-border)] bg-surface p-6"
      >
        <h1 className="text-[20px] font-semibold text-ink">
          {kind === 'refused' ? t('classroom.refused.title') : t('classroom.unavailable.title')}
        </h1>
        <p className="text-[15px] leading-[1.45] text-caption">
          {kind === 'refused' ? t('classroom.refused.body') : t('classroom.unavailable.body')}
        </p>
        <div className="flex flex-wrap gap-2">
          {retryable && (
            // Not `disabled` while it runs: a disabled button drops the focus the click put there.
            <Button
              variant="filled"
              onClick={() => {
                if (!retrying) retry()
              }}
              aria-disabled={retrying || undefined}
              aria-busy={retrying}
              data-classroom-retry
            >
              {retrying ? t('classroom.retrying') : t('classroom.retry')}
            </Button>
          )}
          <Button asChild variant={retryable ? 'gray' : 'filled'}>
            <Link to={backTo}>{t('classroom.unavailable.back')}</Link>
          </Button>
        </div>
      </section>
    </main>
  )
}

type PhoneTab = 'board' | 'sidebar'

/**
 * The classroom of one help request (#696; the stage-and-sidebar layout after
 * OpenMAIC): the bar on top, the shared whiteboard filling the stage, and the
 * conversation in a sidebar beside it, resizable and collapsible -- collapsed,
 * the board has the whole width. On a phone (#789) the board and the sidebar
 * take the whole stage in turn, switched by tabs under the bar; both stay
 * mounted, so the board does not reload and the conversation keeps its place.
 */
export function ClassroomShell({
  pass,
  status,
  sidebar,
  sidebarLabel,
  backTo,
}: {
  pass: ClassroomPassState
  status: ClassroomStatus
  sidebar: (controls: { collapse: () => void }) => ReactNode
  sidebarLabel: string
  /** The conversation this classroom is about: where leaving, or a classroom that cannot open, goes. */
  backTo: string
}) {
  const { t } = useTranslation('chat')
  const ready = pass.kind === 'ready' ? pass.pass : undefined
  const voice = useClassroomVoice(ready?.voice)
  const sidebarRef = usePanelRef()
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const split = useMediaQuery(CLASSROOM_SPLIT_QUERY)
  const [tab, setTab] = useState<PhoneTab>('board')

  const collapse = useCallback(() => sidebarRef.current?.collapse(), [sidebarRef])
  // The sidebar's own close button, on a phone: back to the board.
  const showBoard = useCallback(() => setTab('board'), [])
  const toggle = useCallback(() => {
    const panel = sidebarRef.current
    if (!panel) return
    if (panel.isCollapsed()) panel.expand()
    else panel.collapse()
  }, [sidebarRef])

  if (pass.kind === 'unavailable' || pass.kind === 'refused' || pass.kind === 'failed') {
    return <ClassroomUnavailable kind={pass.kind} backTo={backTo} retry={pass.retry} retrying={pass.retrying} />
  }

  const board = (
    <main className="h-full" aria-label={t('classroom.board.title')}>
      {ready ? (
        <Whiteboard url={ready.whiteboardUrl} backTo={backTo} />
      ) : (
        <p role="status" className="flex h-full items-center justify-center text-[14px] text-caption">
          {t('classroom.entering')}
        </p>
      )}
    </main>
  )

  const tabs = !split
  return (
    <div data-classroom data-classroom-layout={tabs ? 'tabs' : 'split'} className="flex h-dvh flex-col overflow-hidden bg-fill">
      <ClassroomTopBar
        status={status}
        voice={voice}
        whiteboardUrl={ready?.whiteboardUrl}
        sidebarOpen={tabs ? tab === 'sidebar' : sidebarOpen}
        onToggleSidebar={tabs ? () => setTab((current) => (current === 'board' ? 'sidebar' : 'board')) : toggle}
        leaveTo={backTo}
        compact={tabs}
      />
      {tabs && (
        <div className="shrink-0 border-b border-separator bg-surface px-3 py-1">
          <SegmentedFilter<PhoneTab>
            label={t('classroom.tabs.label')}
            value={tab}
            onChange={setTab}
            fullWidth
            hitHeight={44}
            options={[
              { value: 'board', label: t('classroom.board.title') },
              { value: 'sidebar', label: sidebarLabel },
            ]}
          />
        </div>
      )}
      {/* One tree for both layouts (classroom.css): the board and the sidebar stay mounted across 768 px. */}
      <Group orientation="horizontal" className="min-h-0 flex-1" data-classroom-stage disabled={tabs}>
        <Panel id="board" minSize="40%" data-classroom-tab-panel="board" hidden={tabs && tab !== 'board'}>
          {board}
        </Panel>
        {!tabs && (
          <Separator
            className="w-1.5 bg-separator transition-colors hover:bg-accent-tint data-[separator=active]:bg-accent-tint"
            aria-label={t('classroom.sidebar.resize')}
          />
        )}
        <Panel
          id="sidebar"
          panelRef={sidebarRef}
          collapsible
          collapsedSize={0}
          defaultSize={CLASSROOM_SIDEBAR.width}
          minSize={CLASSROOM_SIDEBAR.min}
          maxSize={CLASSROOM_SIDEBAR.max}
          onResize={(size) => {
            // Laid out one at a time, a hidden panel measures 0: that is not the student closing it.
            if (!tabs) setSidebarOpen(size.inPixels > 0)
          }}
          hidden={tabs && tab !== 'sidebar'}
        >
          <aside
            aria-label={sidebarLabel}
            data-classroom-sidebar
            data-classroom-tab-panel="sidebar"
            className="h-full min-w-0 overflow-hidden"
            hidden={tabs ? tab !== 'sidebar' : !sidebarOpen}
          >
            {sidebar({ collapse: tabs ? showBoard : collapse })}
          </aside>
        </Panel>
      </Group>
    </div>
  )
}
