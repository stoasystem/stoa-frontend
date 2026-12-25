/*
 * `/chapter/:unitId`: a knowledge point's chapter, its lessons in order and
 * how far the student is (#13 point 1, #50 point 1).
 *
 * The chapter stays on the sky, like the stage it leads to ("practice stays
 * on the planet"), and is the route flown to the star (card 136): the lessons
 * are stops on the way, the star is the end of it, and the one lit button
 * sits on the stop to go on from. Murmi says in one line what is left; the
 * subject's planet hangs far off behind. Opened from a star, that star flies
 * in and becomes the route's end, or the star in the heading (`flight/`).
 *
 * A lesson open to the student and not done yet also offers 「跳过这一课」
 * beside its row: the short quiz that tests out of it (`quiz.ts`); a lesson
 * done offers none (#81). Nothing is locked (ADR 0004): a point some of whose
 * prerequisites are not lit yet says which to learn first, each a link to its
 * star, and opens like any other.
 *
 * Lit is the star map's word, not the lessons' (#342): every lesson done is
 * not a lit point when some were passed by a quiz, so the card says what the
 * sky says, and only lessons when the sky cannot be read.
 *
 * `?skill=` opens one small star of the point instead (#501): its practice
 * sets in order, stage by stage, the one to do now lit, what it asks to be
 * learned first beside them -- and the sets open all the same (ADR 0004).
 * A small star the point does not have, or one with no practice sets of its
 * own (a ZAP skill), leaves the whole chapter.
 */
import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { Murmi } from '@/components/brand/Murmi'
import { Fraction } from '@/components/common/Numerals'
import { Button } from '@/components/base'
import { CARD_BUTTON, CARD_BUTTON_CSS, CARD_BUTTON_VARS, cardButtonWidth, ICON, M3_COMMON_BUTTON, OPTICAL_PAD_TOP } from '@/components/base/sizes'
import { CLIMB_MAX_STOPS, ConstellationPath, type ChapterIntro } from '@/features/chapter/ConstellationPath'
import { backToCard } from '@/features/chapter/chapterFrom'
import { ChapterStar } from '@/features/chapter/ChapterStar'
import { CHAPTER_PAGE } from '@/features/chapter/flight/flight'
import { chapterPath, isOpenLesson, nextLessonOf, SKILL_PARAM, useChapter, type Chapter } from '@/features/chapter/useChapter'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { planetOf } from '@/features/solarSystem/subjectPlanet'
import { ExtensionTag, SkillHints } from '@/features/starmap/components/SkillHints'
import type { KnowledgeSkill } from '@/features/starmap/model/starMap'
import { isPracticeSetOf, isQuestionType, prerequisiteHints, stageTitle } from '@/features/starmap/model/skillPractice'
import { useKnowledgeMapQuery } from '@/hooks/practice/useKnowledgeMapQuery'
import { pathForTarget } from '@/features/starmap/view/layers'
import { CLUSTER_TABLE, clusterIdOf } from '@/features/starmap/route/clusters'
import { regionOfUnit } from '@/features/starmap/constellation/regions'
import { markShown, shownBefore } from '@/features/starmap/onboarding/shownOnce'
import { isSupportedLanguage } from '@/i18n/languages'
import { usePassage, usePassagePage } from '@/motion'
import { AppLayout } from '@/layouts/AppLayout'
import { useAuthStore } from '@/store/authStore'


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
 * The way back, one step up (card 136): the sky region the star sits in, as
 * the map's trail names it, else its subject, else the map.
 */
export function wayBackOf(
  chapter: Pick<Chapter, 'unitId' | 'subjectId' | 'topicId'>,
  sky:
    | {
        stars: readonly { unitId: string; nebulaId: string }[]
        nebulae: readonly { topicId: string; name: string; subjectId: string }[]
        galaxies?: readonly { subjectId: string; name: string }[]
      }
    | undefined,
  language: string,
): { to: string; name: string } | null {
  // 卡 137：知识点按 unitId 归星座区，不按主题取第一个区。
  const own = regionOfUnit(chapter.unitId)
  const ownNames = own ? CLUSTER_TABLE.find((definition) => definition.clusterId === own.regionId)?.names : undefined
  if (own && ownNames) {
    const name = isSupportedLanguage(language) ? ownNames[language] : ownNames.en
    return { to: pathForTarget(own.subjectId, { layer: 'nebula', nebulaId: own.regionId }), name }
  }
  const topicId = sky?.stars.find((star) => star.unitId === chapter.unitId)?.nebulaId ?? chapter.topicId
  const nebula = sky?.nebulae.find((candidate) => candidate.topicId === topicId)
  const subjectId = nebula?.subjectId ?? chapter.subjectId
  const cluster = CLUSTER_TABLE.find((definition) => definition.topicIds.includes(topicId) || definition.clusterId === topicId)
  const region = (cluster && isSupportedLanguage(language) ? cluster.names[language] : undefined) ?? nebula?.name ?? cluster?.names.en
  if (region) return { to: pathForTarget(subjectId, { layer: 'nebula', nebulaId: clusterIdOf(topicId) }), name: region }
  const subject = sky?.galaxies?.find((galaxy) => galaxy.subjectId === subjectId)?.name
  if (subject) return { to: pathForTarget(subjectId, { layer: 'map' }), name: subject }
  return null
}

/**
 * From a star's card, back is that card, open (`chapterFrom`); a star lit
 * since goes to its constellation, where the lighting plays. The same link
 * either way, and named the same: the constellation is where both are.
 */
function WayBack({ chapter }: { chapter?: Pick<Chapter, 'unitId' | 'subjectId' | 'topicId' | 'star'> }) {
  const { t, i18n } = useTranslation('chapter')
  const passage = usePassage()
  const { state } = useLocation()
  const sky = useKnowledgeMapQuery().data
  const back = chapter ? wayBackOf(chapter, sky, i18n.resolvedLanguage ?? i18n.language) : null
  const to = backToCard(state, chapter?.star?.state === 'lit') ?? back?.to ?? '/'
  // Off at the click, not once the map's page is there. A new tab is the link's own.
  const turnBack = (event: MouseEvent) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (passage?.endAt(to) === 0) passage.turn(0)
  }
  return (
    <Link to={to} onClick={turnBack} className={plainOnSky} data-chapter-back>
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
  const page = useRef<HTMLDivElement>(null)
  usePassagePage(CHAPTER_PAGE, page)

  return (
    <AppLayout surface="sky">
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Its blocks a section apart, 24 on a phone and 32 wide (`.chapter-page`, flightPath.css). */}
        <div
          ref={page}
          data-chapter-state={query.status === 'ready' && skillId ? 'skill' : query.status}
          className="chapter-page relative isolate mx-auto flex w-full max-w-[var(--constellation-page)] flex-col"
        >
          {query.status !== 'ready' ? (
            <ChapterState query={query} />
          ) : skill && query.chapter.lessons.some((lesson) => isPracticeSetOf(lesson.id, skill.skillId, query.chapter.practiceSets)) ? (
            <SkillBody chapter={query.chapter} skill={skill} />
          ) : (
            <ChapterBody chapter={query.chapter} />
          )}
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
 * Murmi's line on a student's first chapter: "finish these stops and the star
 * lights up", on the stop to go on from, until the student clicks that stop
 * (remembered per account, `shownOnce.ts`). Only for a student with no star lit
 * anywhere yet, on a chapter not started (`open`): a student who knew the page
 * before is not told it.
 */
function useChapterIntro(open: boolean): ChapterIntro | null {
  const { t } = useTranslation('chapter')
  const ownerId = useAuthStore((state) => (state.user?.role === 'student' ? state.user.id : null))
  const sky = useKnowledgeMapQuery().data
  const [done, setDone] = useState(() => ownerId === null || shownBefore('chapterIntro', ownerId))
  const firstTime = sky !== undefined && sky.stars.length > 0 && sky.stars.every((star) => star.state !== 'lit')
  const finish = useCallback(() => {
    if (ownerId !== null) markShown('chapterIntro', ownerId)
    setDone(true)
  }, [ownerId])
  return open && !done && ownerId !== null && firstTime ? { line: t('chapter.firstVisit'), done: finish } : null
}

function ChapterBody({ chapter }: { chapter: Chapter }) {
  const { t } = useTranslation('chapter')
  const next = chapter.lessons.find((lesson) => lesson.id === chapter.nextLessonId)
  const allDone = chapter.total > 0 && chapter.done >= chapter.total
  const first = chapter.lessons[0]
  const primary = next
    ? {
        to: chapterPath(chapter.unitId, next.id),
        label: t(chapter.done > 0 ? 'chapter.continue' : 'chapter.start', { title: next.title }),
        short: t(chapter.done > 0 ? 'route136.continue' : 'route136.start'),
      }
    : allDone && first
      ? { to: chapterPath(chapter.unitId, first.id), label: t('chapter.again'), short: t('chapter.again') }
      : null
  const percent = chapter.total > 0 ? Math.round((chapter.done / chapter.total) * 100) : 0
  const progress = chapter.total ? chapter.done / chapter.total : 0
  const climbs = chapter.lessons.length > 0 && chapter.lessons.length <= CLIMB_MAX_STOPS
  const lessonsLabel = t('chapter.lessons', { done: chapter.done, total: chapter.total })
  const remaining = Math.max(0, chapter.total - chapter.done)
  const star = chapter.star
  const lit = star?.state === 'lit'
  const standing = lit
    ? t('chapter.lit')
    : star && star.unmetExercises > 0
      ? t('chapter.unmet', { count: star.unmetExercises })
      : remaining > 0
        ? t('chapter.toGo', { count: remaining })
        : t('chapter.allDone')
  const firstLearn = star?.unlitPrerequisites ?? []
  // The whole chapter: one of Murmi's big moments (#592).
  const whole = lit || (!star && remaining === 0)
  // A student's first chapter: Murmi says its line on the stop to go on from instead.
  const intro = useChapterIntro(Boolean(next) && !lit && chapter.done === 0)

  return (
    <>
      <DistantPlanet subjectId={chapter.subjectId} />

      {/* The way back and the heading: one group, tight inside (`.chapter-head`). */}
      <div className="chapter-head">
        <WayBack chapter={chapter} />
        {/* The star stands in the heading wherever it is not at the top of a climb below. */}
        <header className="chapter-title" data-chapter-title={climbs ? 'climb' : 'column'}>
          <ChapterStar progress={progress} lit={lit} className="chapter-title-star" data-chapter-star />
          <RouteHeader
            title={chapter.title}
            count={<RouteCount done={chapter.done} total={chapter.total} unit={t('chapter.listLabel')} caption={lessonsLabel} />}
          />
        </header>
      </div>

      {/* What is left, in Murmi's one line. The bar's semantics stay: a screen
        * reader still hears a progressbar with its value. */}
      {/* Murmi's line and the stars to learn first: side by side wide, a section apart stacked. */}
      <div className="chapter-standing flex flex-wrap items-end">
        {/* On a first chapter Murmi is on the route (`intro`): one Murmi; the bar stays for a screen reader. */}
        <div className={intro ? 'sr-only' : 'flex items-end gap-2'}>
          {!intro && <Murmi mood={whole ? 'cheering' : 'watching'} size={56} animated={whole} />}
          <p
            role="progressbar"
            aria-label={t('chapter.progress')}
            aria-valuetext={lessonsLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="t-label flight-bubble mb-6 text-type-gold"
          >
            {standing}
          </p>
        </div>

        {firstLearn.length > 0 && (
          // One capsule on the bubble's baseline; its stars are links that look it (flightPath.css).
          <section aria-labelledby="chapter-first-learn" data-chapter-first-learn className="chapter-first-learn">
            <h2 id="chapter-first-learn" className="t-meta m-0">
              {t('chapter.firstLearn')}
            </h2>
            <ul className="m-0 flex min-w-0 list-none flex-wrap gap-x-3 p-0">
              {firstLearn.map((before) => (
                <li key={before.unitId} className="min-w-0">
                  <Link
                    to={pathForTarget(before.subjectId, { layer: 'star', nebulaId: before.nebulaId, unitId: before.unitId })}
                    data-chapter-first-learn-link
                    className="t-label inline-flex min-h-11 min-w-0 items-center gap-1 text-[color:var(--on-sky-plain)] underline decoration-1 underline-offset-4 hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="min-w-0">{before.name}</span>
                    <ChevronRight size={16} strokeWidth={ICON.stroke} aria-hidden="true" className="shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {chapter.lessons.length === 0 ? (
        <p className="t-body m-0">{t('chapter.empty')}</p>
      ) : (
        <ConstellationPath
          unitId={chapter.unitId}
          lessons={chapter.lessons}
          nextLessonId={chapter.nextLessonId}
          intro={intro ?? undefined}
          destination={{ title: chapter.title, progress, lit }}
          primary={
            primary && (
              <GoOn to={primary.to} label={primary.label}>
                {primary.short}
              </GoOn>
            )
          }
        />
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
