/*
 * A horizon chapter, clicked (#831, ADR 0008 decision 5): it cannot be
 * entered, it has no exercises. The card says only its name, what it builds
 * on, and offers to set it as a lighthouse.
 *
 * The lighthouse is a stub for now: the field is stoa-backend#757 (not
 * merged) and choosing one is Murmi's conversation (#834). The button is
 * there, disabled, with a line saying it is coming, so the card's shape is
 * the final one.
 *
 * On the network a horizon chapter is selected like a zone (#830) and this
 * card takes the zone card's place (`rect`, from the route's scene, so it
 * stays off the route). Without `rect` it sits at the top, in the middle.
 *
 * It wears the star map's card (card 136/137): the flat panel, the eyebrow,
 * the map's chips and its outline button. The lighthouse button is the slot
 * Murmi's lighthouse panel (#834) fills.
 */
import { X } from 'lucide-react'
import { useEffect, useRef, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ICON } from '@/components/base/sizes'
import type { Rect } from '@/features/learningNetwork/route/routeScene'
import { STATUS_BUTTON } from '@/features/starmap/components/MapShellParts'
import '@/features/starmap/components/shell137.css'
import { cn } from '@/lib/utils'

type Props = {
  chapterId: string
  name: string
  subjectName: string
  /** The names of the zones it builds on, in network order. */
  dependsOn: readonly string[]
  onClose: () => void
  /** Where the route's scene docks it (#830); none: top middle. */
  rect?: Rect
}

const AT_TOP = 'top-3 left-1/2 w-[min(22rem,calc(100%-1.5rem))] -translate-x-1/2'

export function HorizonCard({ chapterId, name, subjectName, dependsOn, onClose, rect }: Props) {
  const { t } = useTranslation('starmap')
  const card = useRef<HTMLElement>(null)

  useEffect(() => {
    card.current?.focus()
  }, [chapterId])

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    onClose()
  }

  return (
    <aside
      ref={card}
      tabIndex={-1}
      role="dialog"
      aria-modal="false"
      aria-labelledby="horizon-card-title"
      data-horizon-card={chapterId}
      onKeyDown={onKeyDown}
      style={rect ? { left: rect.x, top: rect.y, width: rect.width, height: rect.height } : undefined}
      className={cn('starmap-flat absolute flex flex-col rounded-[var(--corner-card)] text-on-sky outline-none', rect ? 'gap-1.5 overflow-y-auto p-3' : `${AT_TOP} gap-2 p-4`)}
    >
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="t-eyebrow text-type-secondary">
            {t('learningNetwork.horizon.kind', { subject: subjectName })}
          </span>
          <h2 id="horizon-card-title" className="m-0 t-title-2 t-name">
            {name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('learningNetwork.horizon.close')}
          title={t('learningNetwork.horizon.close')}
          className={cn(STATUS_BUTTON, '-mt-1 -mr-1')}
        >
          <X size={18} strokeWidth={ICON.stroke} aria-hidden="true" />
        </button>
      </div>
      <p className="m-0 text-[14px] text-[color:var(--on-sky-text-body)]">{t('learningNetwork.horizon.notEnterable')}</p>
      {dependsOn.length > 0 && (
        <div data-horizon-depends>
          <h3 className="m-0 t-eyebrow text-type-secondary">{t('learningNetwork.horizon.dependsOn')}</h3>
          <ul className="m-0 mt-1 flex list-none flex-wrap gap-1.5 p-0">
            {dependsOn.map((zone) => (
              <li key={zone} className="rounded-[var(--corner-pill)] border border-solid border-[color:var(--shell136-line-strong)] px-2 t-meta text-[color:var(--on-sky-text-body)]">
                {zone}
              </li>
            ))}
          </ul>
        </div>
      )}
      <button
        type="button"
        disabled
        aria-describedby="horizon-card-soon"
        data-horizon-lighthouse
        className="starmap-outline mt-1 min-h-11 cursor-not-allowed rounded-[var(--corner-pill)] border-0 px-4 text-[15px] font-bold opacity-60"
      >
        {t('learningNetwork.horizon.setLighthouse')}
      </button>
      <p id="horizon-card-soon" className="m-0 text-[12px] text-[color:var(--on-sky-text-caption)]">
        {t('learningNetwork.horizon.lighthouseSoon')}
      </p>
    </aside>
  )
}
