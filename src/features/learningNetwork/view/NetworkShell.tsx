/*
 * The star map's shell round the learning network (#829, the user's restyle
 * of 2026-12-17): the same top line as `StarMapView` -- the way back to the
 * galaxy, the subject's planet, name and lit count, the planets to switch
 * subject, the constellation list and search, and the status strip with the
 * streak and the points -- built from the same parts (`MapShellParts`,
 * `PlanetSwitcher`, `ConstellationIndex`, `ConstellationSearch`).
 *
 * A planet goes to that subject's network, as the map's planets go to its
 * map; the network then fits that subject's lane. The zoom sits in the status
 * strip behind the map's ± button. On a phone the planets and the lit count
 * show on the whole network only; with a zone selected the first row stays
 * (`compact`), as the map's phone top line does past its whole view (card 139).
 */
import { Diff, Maximize2, Minus, Plus } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { ConstellationIndex } from '@/features/starmap/components/ConstellationIndex'
import { ConstellationSearch, FIND_BUTTON } from '@/features/starmap/components/ConstellationSearch'
import { GalaxyLink, LitCount, STATUS_BUTTON, StatusTally, SubjectHeading } from '@/features/starmap/components/MapShellParts'
import { PlanetSwitcher } from '@/features/starmap/components/PlanetSwitcher'
import '@/features/starmap/components/shell137.css'
import type { StarMap } from '@/features/starmap/model/starMap'
import type { JumpTarget } from '@/features/starmap/search/searchIndex'
import { pathForTarget } from '@/features/starmap/view/layers'
import { cn } from '@/lib/utils'

type Props = {
  map: StarMap
  subjectId: string
  wide: boolean
  /** A zone is selected: on a phone, only the first row. */
  compact?: boolean
  /** A constellation or star chosen in the list or the search. */
  onJump: (target: JumpTarget) => void
  zoom: { zoomIn: () => void; zoomOut: () => void; fit: () => void }
}

export function NetworkShell({ map, subjectId, wide, compact = false, onJump, zoom }: Props) {
  const { t } = useTranslation('starmap')
  const { search } = useLocation()
  const here = (path: string) => path + search
  const [zoomOpen, setZoomOpen] = useState(false)
  const zoomId = useId()
  const subjects = map.subjects
  const activeSubject = Math.max(0, subjects.findIndex((subject) => subject.subjectId === subjectId))
  const name = map.subject.name

  const switcher =
    subjects.length > 1 ? (
      <PlanetSwitcher
        label={t('subjects.label')}
        items={subjects.map((subject) => ({ to: here(pathForTarget(subject.subjectId, { layer: 'map' })), label: subject.name, key: subject.subjectId, subjectId: subject.subjectId }))}
        activeIndex={activeSubject}
        wide={wide}
        nameActive
      />
    ) : null

  const statusStrip = (
    <div data-starmap-status className="starmap-flat flex max-w-full items-center gap-1 rounded-[var(--corner-pill)] p-0.5">
      {wide && <StatusTally streakDays={map.summary.streakDays} score={map.summary.score} />}
      <button
        type="button"
        data-starmap-zoom-toggle
        aria-expanded={zoomOpen}
        aria-controls={zoomId}
        aria-label={t('shell136.zoomMenu')}
        title={t('shell136.zoomMenu')}
        onClick={() => setZoomOpen((open) => !open)}
        className={cn(STATUS_BUTTON, zoomOpen && 'bg-[color:var(--shell136-chip)]')}
      >
        <Diff size={18} strokeWidth={1.8} aria-hidden="true" />
      </button>
      <div id={zoomId} role="group" aria-label={t('zoom.group')} data-learning-network-zoom hidden={!zoomOpen} className="flex items-center gap-0.5">
        {[
          { key: 'zoomIn', Icon: Plus, onClick: zoom.zoomIn },
          { key: 'zoomOut', Icon: Minus, onClick: zoom.zoomOut },
          { key: 'fit', Icon: Maximize2, onClick: zoom.fit },
        ].map(({ key, Icon, onClick }) => (
          <button key={key} type="button" aria-label={t(`learningNetwork.${key}`)} title={t(`learningNetwork.${key}`)} onClick={onClick} className={STATUS_BUTTON}>
            <Icon size={key === 'fit' ? 16 : 18} strokeWidth={1.8} aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  )

  const findTools =
    map.stars.length > 0 ? (
      <>
        <ConstellationIndex map={map} subjectId={subjectId} subjectName={name} wide={wide} onJump={onJump} triggerClassName={FIND_BUTTON} />
        <ConstellationSearch map={map} subjectId={subjectId} wide={wide} onJump={onJump} triggerClassName={FIND_BUTTON} />
      </>
    ) : null

  return wide ? (
    <div data-starmap-overlay data-learning-network-shell className="pointer-events-none absolute inset-x-6 top-4 z-10 flex items-start justify-between gap-4">
      <div className="pointer-events-auto flex min-w-0 flex-col" data-starmap-where>
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5">
          <GalaxyLink to={here('/')} />
        </div>
        <SubjectHeading subjectId={subjectId} name={name} lit={map.summary.lit} total={map.summary.total} />
      </div>
      <div className="pointer-events-auto flex shrink-0 flex-col items-end gap-2">
        {switcher}
        <div className="flex items-center gap-2">
          {findTools}
          {statusStrip}
        </div>
      </div>
    </div>
  ) : (
    <div data-starmap-overlay data-starmap-phone-top data-learning-network-shell className="absolute inset-x-4 top-2 z-10 flex flex-col gap-1">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <GalaxyLink to={here('/')} />
        <div className="flex shrink-0 items-center gap-1">
          {findTools}
          {statusStrip}
        </div>
      </div>
      {!compact && switcher}
      <div data-starmap-where className={cn('flex min-w-0 items-baseline gap-x-1.5', compact && 'sr-only')}>
        <h1 className={subjects.length > 1 || compact ? 'sr-only' : 'm-0 min-w-0 truncate t-title-2'}>{name}</h1>
        <span className="shrink-0 whitespace-nowrap t-meta">
          <LitCount lit={map.summary.lit} total={map.summary.total} />
        </span>
      </div>
    </div>
  )
}
