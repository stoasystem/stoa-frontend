/*
 * "More about this" (stoa-frontend#859): what a point's card offers besides
 * its lessons, now that tapping an island comes straight inside. The card's
 * own pieces (review, star quiz, small stars, what to learn first), how the
 * point stands, and the quiz to skip a lesson. A panel; a sheet on a phone.
 */
import { ChevronRight } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { standingOf } from '@/features/chapter/standing'
import { isOpenLesson, quizPath, type Chapter } from '@/features/chapter/useChapter'
import { StarCardDetails } from '@/features/starmap/components/StarCard'
import '@/features/starmap/starmap.css'
import { useStarMapSource } from '@/features/starmap/starMapSource'
import { DEMO_STAR_COUNT, fixtureSizeFrom, useStarMap } from '@/features/starmap/useStarMap'
import { pathForTarget } from '@/features/starmap/view/layers'

const ROW =
  'flex min-h-11 items-center gap-2 rounded-[var(--corner-list)] border border-solid border-[color:var(--shell136-line)] bg-[color:var(--shell136-chip)] px-3 py-1.5 t-label text-on-sky no-underline hover:border-[color:var(--shell136-line-strong)]'

function Ways({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h2 className="m-0 text-[13px] font-semibold text-[color:var(--on-sky-text-body)]">{title}</h2>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">{children}</ul>
    </section>
  )
}

const Way = ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
  <li>
    <Link to={to} className={ROW} {...rest}>
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
    </Link>
  </li>
)

export function IslandMore({ chapter }: { chapter: Chapter }) {
  const { t } = useTranslation('chapter')
  const [open, setOpen] = useState(false)
  const { focus } = useStarMapSource()
  const { subjectId, unitId } = chapter
  // Its small stars, in full, once they are asked for (#503).
  useEffect(() => {
    if (open) focus?.({ subjectId, unitId })
  }, [open, focus, subjectId, unitId])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="isle-head__more" data-island-more>
        {t('island859.more')}
      </DialogTrigger>
      <DialogContent
        data-surface="sky"
        data-island-panel
        aria-describedby={undefined}
        className="starmap-flat flex bg-[color:var(--shell136-panel)] max-w-md flex-col gap-4 rounded-[var(--corner-card)] text-on-sky max-sm:bottom-0 max-sm:top-auto max-sm:max-h-[78dvh] max-sm:w-full max-sm:max-w-none max-sm:translate-y-0 max-sm:rounded-b-none"
      >
        <DialogTitle className="t-title-1 t-name m-0 pr-8">{chapter.title}</DialogTitle>
        <Details chapter={chapter} />
      </DialogContent>
    </Dialog>
  )
}

function Details({ chapter }: { chapter: Chapter }) {
  const { t } = useTranslation('chapter')
  const [search] = useSearchParams()
  const { demo } = useStarMapSource()
  const map = useStarMap(chapter.subjectId, fixtureSizeFrom(search, DEMO_STAR_COUNT))
  const star = map.stars.find((candidate) => candidate.unitId === chapter.unitId)
  const open = chapter.lessons.filter((lesson) => isOpenLesson(lesson.status))
  // The card says this one itself.
  const said = star?.state === 'in_progress' && star.unmetExercises > 0
  const first = star ? [] : (chapter.star?.unlitPrerequisites ?? [])
  return (
    <>
      {!said && <p className="t-body m-0">{standingOf(t, chapter)}</p>}
      {star && <StarCardDetails map={map} demo={demo} star={star} />}
      {first.length > 0 && (
        <Ways title={t('chapter.firstLearn')}>
          {first.map((before) => (
            <Way key={before.unitId} to={pathForTarget(before.subjectId, { layer: 'star', nebulaId: before.nebulaId, unitId: before.unitId })} data-chapter-first-learn-link>
              {before.name}
            </Way>
          ))}
        </Ways>
      )}
      {open.length > 0 && (
        <Ways title={t('island859.skip')}>
          {open.map((lesson) => (
            <Way key={lesson.id} to={quizPath(chapter.unitId, lesson.id)} data-test-out={lesson.id}>
              {t('quiz.testOut.label', { title: lesson.title })}
            </Way>
          ))}
        </Ways>
      )}
    </>
  )
}
