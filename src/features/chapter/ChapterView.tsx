/*
 * `/chapter/:unitId`: a knowledge point's chapter, its lessons in order and
 * how far the student is (#13 point 1, #50 point 1). The chapter is an island
 * (#859, `island/IslandPage`). Nothing is locked (ADR 0004), and lit is the
 * star map's word, not the lessons' (#342).
 *
 * `?skill=` opens one small star of the point instead (#501): its practice
 * sets in order, stage by stage, on the sky as the route flown to it (card
 * 136), the one to do now lit, what it asks to be learned first beside them
 * -- and the sets open all the same (ADR 0004). A small star the point does
 * not have, or one with no practice sets of its own (a ZAP skill), leaves the
 * whole chapter.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { Murmi } from '@/components/brand/Murmi'
import { Fraction } from '@/components/common/Numerals'
import { Button } from '@/components/base'
import { CARD_BUTTON, CARD_BUTTON_CSS, CARD_BUTTON_VARS, cardButtonWidth, ICON, M3_COMMON_BUTTON, OPTICAL_PAD_TOP } from '@/components/base/sizes'
import { ConstellationPath } from '@/features/chapter/ConstellationPath'
import { backToCard } from '@/features/chapter/chapterFrom'
import { CHAPTER_PAGE, chapterPath, isOpenLesson, nextLessonOf, SKILL_PARAM, useChapter, type Chapter } from '@/features/chapter/useChapter'
import { IslandPage } from '@/features/chapter/island/IslandPage'
import { wayBackOf } from '@/features/chapter/wayBack'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { planetOf } from '@/features/solarSystem/subjectPlanet'
import { ExtensionTag, SkillHints } from '@/features/starmap/components/SkillHints'
import type { KnowledgeSkill } from '@/features/starmap/model/starMap'
import { isPracticeSetOf, isQuestionType, prerequisiteHints, stageTitle } from '@/features/starmap/model/skillPractice'
import { useKnowledgeMapQuery } from '@/hooks/practice/useKnowledgeMapQuery'
import { placeOfStar } from '@/hooks/practice/useKnowledgeMapStars'
import { pathForTarget } from '@/features/starmap/view/layers'
import { regionOfUnit } from '@/features/starmap/constellation/regions'
import { usePassagePage } from '@/motion'
import { AppLayout } from '@/layouts/AppLayout'


/** The subject's planet, small and dim, far off behind the route. */
function DistantPlanet({ subjectId }: { subjectId: string }) {
  const body = planetOf(subjectId)
  return body ? <PlanetGlyph body={body} size="var(--constellation-planet)" className="flight-planet" /> : null
}

/** How far along, as a count beside a segmented bar; the sentence is for a screen reader. */
function RouteCount({ done, total, unit, caption }: { done: number; total: number; unit: string; caption: string }) {
  return (
    <p className="m-0 flex min-w-0 items-center gap-3" data-route-count>
      {total > 0 && (
        <span aria-hidden="true" className="t-segments w-40 shrink">
          {Array.from({ length: total }, (_, index) => (
            <span key={index} data-on={index < done ? '' : undefined} />
          ))}
        </span>
      )}
      <span aria-hidden="true">
        <Fraction done={done} total={total} unit={unit} />
      </span>
      <span className="sr-only">{caption}</span>
    </p>
  )
}

/** The page's eyebrow, title and how far along: the name and the count on lines of their own (card 137). */
function RouteHeader({ title, count, children }: { title: string; count: ReactNode; children?: ReactNode }) {
  const { t } = useTranslation('chapter')
  return (
    <div className="flex min-w-0 flex-col gap-2 pr-[var(--constellation-planet-small)]">
      <span className="t-eyebrow text-type-gold">{t('route136.eyebrow')}</span>
      <h1 className="t-display t-name m-0">{title}</h1>
      {count}
      {children}
    </div>
  )
}

/** The route's one lit button: gold, on its hard gold edge (card 136). */
const LIT_BUTTON =
  'bg-lit hover:bg-[color-mix(in_srgb,var(--lit),black_8%)] shadow-[0_var(--press-depth)_0_var(--lit-deep)]'

/**
 * The route's one lit button ("Continue ›"), gold: the star map's way on
 * (Material 3's filled button with a trailing chevron, reaching 44 on a touch
 * screen), drawn as part of its lesson card (`CARD_BUTTON`): its label,
 * height, chevron and width are shares of the card's inner width, so a zoom
 * or a narrower card keeps the proportion. 1/φ² of the card wide, unless its
 * label would not fit; then its content × φ. "Skip this lesson" stands beside
 * it as a text button while both fit (`ConstellationPath`).
 */
function GoOn({ to, label, children }: { to: string; label: string; children: ReactNode }) {
  const content = useRef<HTMLSpanElement>(null)
  const [measured, setMeasured] = useState<{ content: number; inner: number; inCard: boolean } | null>(null)
  useLayoutEffect(() => {
    const node = content.current
    const row = node?.closest('a')?.parentElement
    if (!node || !row) return
    // Layout widths (offsetWidth, clientWidth), not drawn ones: the same units under a zoom.
    // The content is its natural width (scrollWidth), not what a narrow button squeezed it to.
    const measure = () => {
      const width = node.scrollWidth
      if (width > 0) setMeasured({ content: width, inner: row.clientWidth, inCard: Boolean(row.closest('.flight-card')) })
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    observer.observe(row)
    return () => observer.disconnect()
  }, [])
  const sized = measured ? cardButtonWidth(measured.inner, measured.content) : null
  return (
    <Button
      asChild
      variant="onSky"
      size="regular"
      lift="edge"
      reach
      data-flight-go-on
      data-card-button={sized?.by}
      className={LIT_BUTTON}
      style={
        {
          ...CARD_BUTTON_VARS,
          fontSize: 'var(--card-button-label)',
          lineHeight: CARD_BUTTON_CSS.lineHeight,
          height: 'var(--card-button-height)',
          fontWeight: M3_COMMON_BUTTON.fontWeight,
          paddingInline: CARD_BUTTON.sideMin,
          // In a card, its share in `cqi` (the card is the container); at the star, which is
          // no container, the same share of what was measured.
          width: sized
            ? sized.by === 'card'
              ? measured?.inCard
                ? 'var(--card-button-width)'
                : `${sized.width}px`
              : `min(100%, ${sized.width}px)`
            : undefined,
          '--touch-reach': 'max(0px, calc((44px - var(--card-button-height)) / 2))',
        } as CSSProperties
      }
    >
      <Link to={to} aria-label={label}>
        <span ref={content} data-card-button-content className="inline-flex items-center" style={{ gap: CARD_BUTTON_CSS.gap }}>
          {children}
          {/* The face's middle, not the label's: Button lowers the label by `OPTICAL_PAD_TOP` / 2. */}
          <ChevronRight
            aria-hidden="true"
            strokeWidth={1.8}
            className="shrink-0"
            style={{ width: CARD_BUTTON_CSS.icon, height: CARD_BUTTON_CSS.icon, marginTop: `calc(${OPTICAL_PAD_TOP} * -1)` }}
          />
        </span>
      </Link>
    </Button>
  )
}

const plainOnSky =
  't-label inline-flex min-h-11 min-w-0 max-w-full items-center gap-1 self-start text-[color:var(--on-sky-plain)] no-underline hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

/**
 * From a star's card, back is that card, open (`chapterFrom`); a star lit
 * since goes to its constellation, where the lighting plays. The same link
 * either way, and named the same: the constellation is where both are.
 */
function WayBack({ chapter }: { chapter?: Pick<Chapter, 'unitId' | 'subjectId' | 'topicId' | 'star'> }) {
  const { t, i18n } = useTranslation('chapter')
  const { state } = useLocation()
  const sky = useKnowledgeMapQuery().data
  const back = chapter ? wayBackOf(chapter, sky, i18n.resolvedLanguage ?? i18n.language) : null
  const to = backToCard(state, chapter?.star?.state === 'lit') ?? back?.to ?? '/'
  return (
    <Link to={to} className={plainOnSky} data-chapter-back>
      <ChevronLeft size={18} strokeWidth={ICON.stroke} aria-hidden="true" className="shrink-0" />
      <span className="t-clamp-1 min-w-0" title={back?.name}>
        {back?.name ?? t('chapter.backToMap')}
      </span>
    </Link>
  )
}

export function ChapterView({ unitId }: { unitId: string | undefined }) {
  const [params] = useSearchParams()
  const skillId = params.get(SKILL_PARAM)
  // A small star's page waits for the small stars, or it would open as the whole chapter first.
  const query = useChapter(unitId, { waitForSkills: Boolean(skillId) })
  const skill =
    query.status === 'ready' && skillId
      ? query.chapter.skills.find((candidate) => candidate.skillId === skillId && isQuestionType(candidate, query.chapter.unitId))
      : undefined
  const ofSkill = skill && query.status === 'ready' && query.chapter.lessons.some((lesson) => isPracticeSetOf(lesson.id, skill.skillId, query.chapter.practiceSets)) ? skill : null
  const page = useRef<HTMLDivElement>(null)
  usePassagePage(CHAPTER_PAGE, page)
  const sky = useKnowledgeMapQuery().data

  // Where the subject is known at all: a point nobody knows says so on the sky.
  const subjectId =
    query.status === 'ready' ? query.chapter.subjectId : unitId ? (placeOfStar(sky, unitId)?.subjectId ?? regionOfUnit(unitId)?.subjectId) : undefined
  if (!(query.status === 'ready' ? ofSkill : skillId) && subjectId !== undefined) return <IslandPage unitId={unitId} query={query} />

  return (
    <AppLayout surface="sky">
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Its blocks a section apart, 24 on a phone and 32 wide (`.chapter-page`, flightPath.css). */}
        <div
          ref={page}
          data-chapter-state={query.status === 'ready' ? 'skill' : query.status}
          className="chapter-page relative isolate mx-auto flex w-full max-w-[var(--constellation-page)] flex-col"
        >
          {query.status !== 'ready' ? <ChapterState query={query} /> : ofSkill && <SkillBody chapter={query.chapter} skill={ofSkill} />}
        </div>
      </div>
    </AppLayout>
  )
}

function ChapterState({ query }: { query: Exclude<ReturnType<typeof useChapter>, { status: 'ready' }> }) {
  const { t } = useTranslation('chapter')
  return (
    <>
      <WayBack />
      {query.status === 'loading' ? (
        <div className="flex items-center gap-2">
          <Murmi mood="reading" size="var(--murmi-inline)" />
          <p role="status" className="t-body m-0">
            {t('chapter.loading')}
          </p>
        </div>
      ) : query.status === 'error' ? (
        <div className="flex flex-col items-start gap-3">
          <Murmi mood="thinking" size="var(--murmi-state)" />
          <p role="alert" className="t-body m-0">
            {t('chapter.failed')}
          </p>
          <Button variant="onSkyPlain" onClick={query.retry}>
            {t('chapter.retry')}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <Murmi mood="curious" size="var(--murmi-state)" />
          <p role="alert" className="t-body m-0">
            {t('chapter.missing')}
          </p>
        </div>
      )}
    </>
  )
}

/**
 * One small star (#501): its practice sets in `order`, each titled by its
 * stage ("Stufe 2") under the small star's name, done ones ticked and the one
 * to do now lit -- the chapter's own constellation, narrowed to them.
 */
function SkillBody({ chapter, skill }: { chapter: Chapter; skill: KnowledgeSkill }) {
  const { t } = useTranslation('chapter')
  const sky = useKnowledgeMapQuery().data
  const sets = chapter.lessons
    .filter((lesson) => isPracticeSetOf(lesson.id, skill.skillId, chapter.practiceSets))
    // The page itself says when the small star is an extension; its sets are numbered as any others.
    .map((lesson) => ({ ...lesson, extension: undefined, title: stageTitle(lesson.title, skill.name) }))
  const done = sets.filter((lesson) => lesson.status === 'completed').length
  const nextId = nextLessonOf(sets)
  const next = sets.find((lesson) => lesson.id === nextId)
  const remaining = sets.length - done
  const lit = skill.lit || (sets.length > 0 && remaining === 0)
  const setsLabel = t('skill.setsDone', { done, total: sets.length })
  const percent = sets.length > 0 ? Math.round((done / sets.length) * 100) : 0
  const hints = prerequisiteHints(skill, chapter.unitId, sky ?? { stars: [], nebulae: [] })

  return (
    <>
      <DistantPlanet subjectId={chapter.subjectId} />

      <div className="chapter-head">
        <WayBack chapter={chapter} />
        <header data-skill-page={skill.skillId}>
          <RouteHeader title={skill.name} count={<RouteCount done={done} total={sets.length} unit={t('skill.sets')} caption={setsLabel} />}>
            <p className="t-body m-0 inline-flex flex-wrap items-center gap-2">
              <Link
                to={chapterPath(chapter.unitId)}
                className="text-[color:var(--on-sky-plain)] underline decoration-white/30 underline-offset-2 hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {t('skill.inStar', { star: chapter.title })}
              </Link>
              {skill.extension && <ExtensionTag />}
            </p>
          </RouteHeader>
        </header>
      </div>

      <div className="flex items-end gap-2">
        <Murmi mood={lit ? 'delighted' : 'watching'} size={56} />
        <div className="flight-bubble mb-6 flex min-w-0 flex-col gap-1">
          <p
            role="progressbar"
            aria-label={t('skill.progress')}
            aria-valuetext={setsLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="t-label m-0 text-type-gold"
          >
            {lit ? t('skill.lit') : t('skill.toGo', { count: remaining })}
          </p>
          {skill.extension && <p className="t-meta m-0">{t('skill.extensionNote')}</p>}
        </div>
      </div>

      <SkillHints
        hints={hints}
        stillOpen={sets.some((lesson) => isOpenLesson(lesson.status))}
        to={(target) =>
          target.nebulaId && target.subjectId
            ? pathForTarget(target.subjectId, { layer: 'star', nebulaId: target.nebulaId, unitId: target.unitId })
            : null
        }
      />

      <ConstellationPath
        unitId={chapter.unitId}
        lessons={sets}
        nextLessonId={nextId}
        label={t('skill.sets')}
        destination={{ title: skill.name, progress: sets.length ? done / sets.length : 0, lit }}
        primary={
          next && (
            <GoOn to={chapterPath(chapter.unitId, next.id)} label={t(done > 0 ? 'chapter.continue' : 'chapter.start', { title: next.title })}>
              {t(done > 0 ? 'route136.continue' : 'route136.start')}
            </GoOn>
          )
        }
      />
    </>
  )
}
