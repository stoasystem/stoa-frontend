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
 */
import { X } from 'lucide-react'
import { useEffect, useRef, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ICON } from '@/components/base/sizes'
import type { Rect } from '@/features/learningNetwork/route/routeScene'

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
      className={`absolute ${rect ? 'gap-1.5 overflow-y-auto p-3' : `${AT_TOP} gap-2 p-4`} flex flex-col rounded-[var(--corner-card)] border border-[color:var(--sky-glass-border)] bg-[color:var(--sky-card-raised)] text-[color:var(--on-sky-text)] shadow-lg outline-none`}
    >
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="t-label text-[color:var(--on-sky-text-caption)]">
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
          className="-mt-1 -mr-1 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[color:var(--on-sky-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <X size={18} strokeWidth={ICON.stroke} aria-hidden="true" />
        </button>
      </div>
      <p className="m-0 text-[14px] text-[color:var(--on-sky-text-body)]">{t('learningNetwork.horizon.notEnterable')}</p>
      {dependsOn.length > 0 && (
        <div data-horizon-depends>
          <h3 className="m-0 t-label text-[color:var(--on-sky-text-caption)]">{t('learningNetwork.horizon.dependsOn')}</h3>
          <ul className="m-0 mt-1 flex list-none flex-wrap gap-1.5 p-0">
            {dependsOn.map((zone) => (
              <li key={zone} className="rounded-full border border-[color:var(--sky-glass-border)] px-2.5 py-0.5 text-[13px]">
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
        className="mt-1 min-h-11 cursor-not-allowed rounded-full border border-[color:var(--sky-glass-border)] bg-transparent px-4 text-[14px] font-semibold text-[color:var(--on-sky-text)] opacity-60"
      >
        {t('learningNetwork.horizon.setLighthouse')}
      </button>
      <p id="horizon-card-soon" className="m-0 text-[12px] text-[color:var(--on-sky-text-caption)]">
        {t('learningNetwork.horizon.lighthouseSoon')}
      </p>
    </aside>
  )
}
