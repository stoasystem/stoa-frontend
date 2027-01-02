/*
 * "About you" (#591, `useAboutYou`): one card on the home, before the galaxy
 * is shown (`HomeFirstRun`). Murmi and a title, then the year group from the
 * backend's list (`ChoiceSelect`, the same dropdown as on /me), and the
 * subjects school is on this term, ticked from the sky's galaxies -- the ones
 * the profile already names, else the ones the student takes. With two ticked
 * or more, one more row: which one to start with (it took the place of plan
 * B's separate question), saved as the first of the subjects. "Done" saves;
 * "Later" (or Escape) goes on, the start then the first subject taken. The
 * card says no more than that (#644: the line on why it asks and the note
 * under the buttons made it too busy).
 *
 * Not a modal: nothing behind it is shut off.
 * The year group takes the focus when it opens. A save that fails says so
 * under the buttons and leaves both ways open.
 */
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { ChoiceSelect } from '@/components/base/ChoiceSelect'
import { MurmiStands } from '@/components/brand/MurmiStands'
import type { Galaxy } from '@/features/starmap/model/starMap'
import { CARD_BAND, CARD_FRAME } from '@/features/starmap/onboarding/cardBand'
import type { AboutYouAnswer } from '@/features/starmap/onboarding/useAboutYou'
import { useTravellingSurface } from '@/motion'
import type { ProfileChoice } from '@/types/student'

export type AboutYouProps = {
  grades: readonly ProfileChoice[]
  /** The galaxies of the sky: the subjects to tick. */
  galaxies: readonly Pick<Galaxy, 'subjectId' | 'name' | 'enrolled'>[]
  /** The subjects the profile already ticks, if any. */
  ticked: readonly string[] | null
  saving: boolean
  failed: boolean
  onSave: (answer: AboutYouAnswer) => void
  onLater: () => void
}

/*
 * A subject chip (#644): the chips' glass over the sky. Not ticked, a faint
 * fill under the 3:1 rule and the body colour; ticked, one step brighter, a
 * thin light ring and the title colour, with a tick before the name. The mark
 * takes the same room either way, so ticking never reflows the row.
 */
const CHIP = [
  'relative inline-flex min-h-[38px] cursor-pointer select-none items-center gap-1.5 rounded-full border border-solid pr-3.5 pl-3 text-[14px]',
  'transition-colors duration-[var(--motion-press)] ease-out',
  'border-[color:var(--on-sky-field-rule)] bg-white/[0.04] text-[color:var(--on-sky-text-body)] hover:bg-[color:var(--on-sky-selected)]',
  'has-[:checked]:border-[color:var(--on-sky-plain)] has-[:checked]:bg-white/[0.16] has-[:checked]:text-[color:var(--on-sky-text)] has-[:checked]:hover:bg-white/[0.2]',
  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring',
].join(' ')

/** Before the name: a tick when the subject is ticked, a faint ring when not. Drawn only; the checkbox says it. */
function ChipMark({ checked }: { checked: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
      {checked ? <path d="M3.5 8.5l3 3 6-7" strokeWidth="1.75" /> : <circle cx="8" cy="8" r="4.5" strokeWidth="1.25" opacity="0.55" />}
    </svg>
  )
}

export function AboutYou({ grades, galaxies, ticked, saving, failed, onSave, onLater }: AboutYouProps) {
  const { t } = useTranslation('starmap')
  const titleId = useId()
  const gradeRef = useRef<HTMLSelectElement>(null)
  const { surfaceRef } = useTravellingSurface({ role: 'companion', linger: 'copy', from: () => null })
  useEffect(() => {
    gradeRef.current?.focus({ preventScroll: true })
  }, [])

  const [grade, setGrade] = useState('')
  const [missingGrade, setMissingGrade] = useState(false)
  const [subjects, setSubjects] = useState<readonly string[]>(() => {
    const named = ticked ? galaxies.filter((galaxy) => ticked.includes(galaxy.subjectId)) : []
    return (named.length > 0 ? named : galaxies.filter((galaxy) => galaxy.enrolled)).map((galaxy) => galaxy.subjectId)
  })

  // "Which one do you want to start with?": asked once two subjects or more are ticked, the first
  // ticked (in the sky's order) chosen to begin with. Saved first among the subjects: the home points
  // to it (`startSubjectOf`).
  const startName = useId()
  const [start, setStart] = useState<string | null>(null)
  const tickedInOrder = galaxies.filter((galaxy) => subjects.includes(galaxy.subjectId))
  const startWith = start !== null && subjects.includes(start) ? start : (tickedInOrder[0]?.subjectId ?? null)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    if (!grade) {
      setMissingGrade(true)
      gradeRef.current?.focus()
      return
    }
    const first = tickedInOrder.length > 1 ? startWith : null
    onSave({ grade, subjects: first ? [first, ...subjects.filter((id) => id !== first)] : subjects })
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    event.preventDefault()
    onLater()
  }

  return (
    // Between the map's controls, never over them (`cardBand.ts`, #625).
    <div data-about-you className={CARD_FRAME}>
      <div className={CARD_BAND}>
        <section
          ref={surfaceRef}
          data-starmap-overlay
          aria-labelledby={titleId}
          onKeyDown={onKeyDown}
          className="murmi-room relative isolate flex max-h-full w-[min(400px,100%)] flex-col text-on-sky"
          data-shown
        >
          <div className="murmi-ground starmap-flat-bubble" />
          <MurmiStands mood="waving" />
          {/* Murmi and the title stay; what is asked scrolls under them where the card is taller than its band. */}
          <div className="pointer-events-auto shrink-0 border border-b-0 border-transparent px-5 pt-4 pb-2">
            <div className="murmi-beside flex items-center">
              <h2 id={titleId} className="m-0 min-w-0 text-[16px] font-semibold leading-snug text-[color:var(--on-sky-text)]">
                {t('aboutYou.title')}
              </h2>
            </div>
          </div>
          <form
            data-about-you-asks
            className="pointer-events-auto flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain border border-t-0 border-transparent px-5 pt-2 pb-4"
            onSubmit={submit}
            noValidate
          >
            <ChoiceSelect
              ref={gradeRef}
              tone="sky"
              label={t('aboutYou.grade')}
              placeholder={t('aboutYou.gradePlaceholder')}
              choices={grades}
              value={grade}
              error={missingGrade && !grade ? t('aboutYou.gradeMissing') : undefined}
              onChange={(code) => {
                setGrade(code)
                setMissingGrade(false)
              }}
            />
            {galaxies.length > 0 && (
              // Still the group's name, read out with the chips; not drawn (#644: the chips say what they are).
              <fieldset className="relative m-0 min-w-0 border-0 p-0">
                <legend className="sr-only">{t('aboutYou.subjects')}</legend>
                <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                  {galaxies.map((galaxy) => {
                    const checked = subjects.includes(galaxy.subjectId)
                    return (
                      <li key={galaxy.subjectId}>
                        <label data-subject={galaxy.subjectId} data-checked={checked || undefined} className={CHIP}>
                          {/* The real checkbox, laid over the whole pill and not drawn: the pill is the toggle, Tab and Space reach it, a screen reader says "checked". */}
                          <input
                            type="checkbox"
                            className="absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-full opacity-0"
                            checked={checked}
                            onChange={() =>
                              setSubjects((before) => (checked ? before.filter((id) => id !== galaxy.subjectId) : [...before, galaxy.subjectId]))
                            }
                          />
                          <ChipMark checked={checked} />
                          {galaxy.name}
                        </label>
                      </li>
                    )
                  })}
                </ul>
              </fieldset>
            )}
            {tickedInOrder.length > 1 && (
              <fieldset data-start-with className="m-0 min-w-0 border-0 p-0">
                <legend className="mb-2 p-0 text-[14px] leading-snug text-[color:var(--on-sky-text-body)]">{t('aboutYou.startWith')}</legend>
                <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                  {tickedInOrder.map((galaxy) => {
                    const checked = galaxy.subjectId === startWith
                    return (
                      <li key={galaxy.subjectId}>
                        <label data-start-subject={galaxy.subjectId} data-checked={checked || undefined} className={CHIP}>
                          {/* One choice of the ticked subjects: a radio over the whole pill, as the chips above. */}
                          <input
                            type="radio"
                            name={startName}
                            value={galaxy.subjectId}
                            className="absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-full opacity-0"
                            checked={checked}
                            onChange={() => setStart(galaxy.subjectId)}
                          />
                          <ChipMark checked={checked} />
                          {galaxy.name}
                        </label>
                      </li>
                    )
                  })}
                </ul>
              </fieldset>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {/* White and flat (#644): still the sky's one filled button, without the press edge that sat heavy on the card. */}
                <Button type="submit" variant="onSky" size="regular" aria-disabled={saving || undefined}>
                  {saving ? t('aboutYou.saving') : t('aboutYou.done')}
                </Button>
                <Button type="button" variant="onSkyPlain" size="small" reach onClick={onLater}>
                  {t('aboutYou.later')}
                </Button>
              </div>
              {/* Always mounted, only its text changes: a live region added together with its words is not announced (#410).
                  In the buttons' block, so while empty it adds no gap under them. */}
              <p role="alert" className="m-0 text-[13px] leading-[1.35] text-red [&:not(:empty)]:mt-2">
                {failed ? t('aboutYou.saveFailed') : null}
              </p>
            </div>
          </form>
        </section>
      </div>
    </div>
  )
}
