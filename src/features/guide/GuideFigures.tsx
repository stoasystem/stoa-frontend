/*
 * Small still pictures inside Murmi's bubble (#787), for a guide step whose
 * control is not on the page now: "Ask a teacher" (only under an AI answer),
 * the two ways a teacher helps, the review reminder in the map's corner, a
 * star's "Review" button. Pictures, not controls: nothing in them can be
 * pressed, and they are hidden from a screen reader -- the step's own line
 * says what they show.
 */
import { GraduationCap, MessageSquareText, Presentation, RotateCcw } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

function Picture({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div aria-hidden="true" data-guide-figure={name} className="flex flex-wrap items-center gap-2 pt-0.5">
      {children}
    </div>
  )
}

/** A still drawing of a button: a pill with an icon and its words. */
function Pill({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-solid border-[color:var(--sky-glass-border)] bg-white/10 px-3 text-[13px] font-medium text-[color:var(--on-sky-text)]">
      {icon}
      {children}
    </span>
  )
}

/** "Ask a teacher", as it stands under an answer. */
export function TeacherButtonFigure() {
  const { t } = useTranslation('chat')
  return (
    <Picture name="teacher">
      <Pill icon={<GraduationCap size={16} strokeWidth={1.8} />}>{t('ask.help.request')}</Pill>
    </Picture>
  )
}

/** The two ways a teacher helps: a text answer, the online classroom. */
export function TeacherWaysFigure() {
  const { t } = useTranslation('chat')
  return (
    <Picture name="ways">
      <Pill icon={<MessageSquareText size={16} strokeWidth={1.8} />}>{t('ask.help.mode.text')}</Pill>
      <Pill icon={<Presentation size={16} strokeWidth={1.8} />}>{t('ask.help.mode.classroom')}</Pill>
    </Picture>
  )
}

/** The review reminder in the map's bottom-right corner, with reviews due. */
export function ReviewReminderFigure() {
  const { t } = useTranslation('starmap')
  return (
    <Picture name="review">
      <Pill icon={<RotateCcw size={16} strokeWidth={1.8} />}>{t('marker.reviewDue', { count: 3 })}</Pill>
    </Picture>
  )
}

/** A star's "Review" button on its card. */
export function ReviewButtonFigure() {
  const { t } = useTranslation('starmap')
  return (
    <Picture name="mistakes">
      <Pill icon={<RotateCcw size={16} strokeWidth={1.8} />}>{t('star.review', { count: 3 })}</Pill>
    </Picture>
  )
}
