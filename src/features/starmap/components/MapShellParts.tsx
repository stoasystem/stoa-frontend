/*
 * Pieces of the subject map's top line (card 136), shared by the star map
 * (`StarMapView`) and the learning network (#829, ADR 0008) so the two pages
 * wear one shell: the way back to the galaxy, the subject's heading with its
 * lit count, the streak-and-points tally, and the round status button.
 */
import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Fraction } from '@/components/common/Numerals'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { subjectPlanet } from '@/features/starmap/components/PlanetSwitcher'
import { formattingLocale } from '@/i18n/languages'
import { cn } from '@/lib/utils'

export const OVERLAY_LINK =
  'inline-flex min-h-11 items-center text-on-sky hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

/** A round button in the status strip. */
export const STATUS_BUTTON =
  'relative inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-[color:var(--on-sky-plain)] hover:bg-[color:var(--shell136-chip)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

/** Back to the galaxy home. */
export function GalaxyLink({ to }: { to: string }) {
  const { t } = useTranslation('starmap')
  return (
    <Link
      to={to}
      aria-label={t('shell136.backToGalaxy')}
      data-starmap-galaxy-link
      className={cn(OVERLAY_LINK, 'shrink-0 gap-1 whitespace-nowrap text-[15px] font-bold text-[color:var(--on-sky-text-body)]')}
    >
      <ChevronLeft size={18} strokeWidth={1.8} aria-hidden="true" />
      <span aria-hidden="true">{t('shell136.galaxy')}</span>
    </Link>
  )
}

/** The lit count, said in full for a screen reader. */
export function LitCount({ lit, total }: { lit: number; total: number }) {
  const { t } = useTranslation('starmap')
  return (
    <>
      <span className="sr-only">{t('summary.lit', { lit, total })}</span>
      <span aria-hidden="true" className="inline-flex items-baseline gap-1.5">
        <Fraction done={lit} total={total} />
      </span>
    </>
  )
}

/** The subject's heading on a wide screen: its planet, its name and how many stars are lit. */
export function SubjectHeading({
  subjectId,
  name,
  lit,
  total,
  badge,
  stepDir,
}: {
  subjectId: string
  name: string
  lit: number
  total: number
  /** Beside the name: the not-enrolled tag. */
  badge?: ReactNode
  stepDir?: number | null
}) {
  return (
    <div key={subjectId} data-step-dir={stepDir ?? undefined} data-subject-heading={subjectId} className="starmap-subject-in flex min-w-0 items-center gap-3.5">
      <PlanetGlyph body={subjectPlanet(subjectId, name)} size="64px" className="shrink-0" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <h1 className="m-0 t-title-1">{name}</h1>
        {badge}
        <p className="m-0 flex flex-wrap items-baseline gap-x-1.5 t-meta">
          <LitCount lit={lit} total={total} />
        </p>
      </div>
    </div>
  )
}

/** The streak and the points, in the status strip; nothing when there is neither (card 136, round 3). */
export function StatusTally({ streakDays, score }: { streakDays: number; score: number }) {
  const { t, i18n } = useTranslation('starmap')
  const numberFormat = useMemo(() => new Intl.NumberFormat(formattingLocale(i18n.language)), [i18n.language])
  if (streakDays <= 0 && score <= 0) return null
  return (
    <div data-starmap-tally className="flex items-center gap-3 px-3 text-[13px] font-bold">
      {streakDays > 0 && <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[color:var(--shell136-gold)]">{t('summary.streak', { count: streakDays })}</span>}
      {/* A score only when there is one to show: the read model has no source for it yet (stoa-backend#59). */}
      {score > 0 ? <span className="whitespace-nowrap text-[color:var(--on-sky-text-body)]">{t('summary.score', { count: score, formatted: numberFormat.format(score) })}</span> : null}
    </div>
  )
}
