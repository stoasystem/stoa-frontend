/*
 * 卡 137：/me 的星座收藏册（画板 Album）。四科进度、快收集到了、全部星座的徽章墙。
 * 只列在修学科，与首页太阳同一口径。数据与星图同源（useStarMap）。
 */
import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronRight } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { Fraction } from '@/components/common/Numerals'
import { ConstellationBadge, MiniConstellation } from '@/features/collection/ConstellationBadge'
import { badgeTarget, collectionOf, nearlyDone, starStates, type Collection, type SubjectCollection } from '@/features/collection/collection'
import { useNewlyCollected } from '@/features/collection/useNewlyCollected'
import { regionById, type RegionProgress } from '@/features/starmap/constellation/regions'
import type { StarMap } from '@/features/starmap/model/starMap'
import { useStarMapSource } from '@/features/starmap/starMapSource'
import { DEFAULT_SUBJECT_ID, DEMO_STAR_COUNT, fixtureSizeFrom, useStarMap } from '@/features/starmap/useStarMap'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { CONSTELLATIONS_SECTION_ID } from '@/features/solarSystem/solarHome'
import { useAuthStore } from '@/store/authStore'
import '@/features/collection/collection.css'

type Sky = Pick<StarMap, 'stars'>

function Segments({ done, total }: { done: number; total: number }) {
  return (
    <span aria-hidden="true" className="collection-bar">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} data-lit={i < done || undefined} />
      ))}
    </span>
  )
}

/** 快收集到了：不够三张时用推荐的起点补上，一颗都没动时整段就是「从这里开始」。 */
function picksOf(collection: Collection): { started: boolean; picks: RegionProgress[] } {
  const near = nearlyDone(collection.regions, 3)
  const fill = collection.regions.filter((r) => r.state === 'untouched' && r.startUnitId && !near.includes(r))
  // 每个学科先给一个起点，再按顺序补。
  const firsts = collection.subjects.map((s) => fill.find((r) => r.region.subjectId === s.planet.subjectId)).filter((r): r is RegionProgress => Boolean(r))
  const rest = fill.filter((r) => !firsts.includes(r))
  return { started: near.length > 0, picks: [...near, ...firsts, ...rest].slice(0, 3) }
}

function NearCard({ progress, sky, subjectName }: { progress: RegionProgress; sky: Sky; subjectName: string }) {
  const { t } = useTranslation('starmap')
  const { region, lit, total, state } = progress
  const target = badgeTarget(sky, progress)
  const startName = state === 'untouched' && progress.startUnitId ? sky.stars.find((s) => s.unitId === progress.startUnitId)?.name : undefined
  const blocked = target.blockedBy ? regionById(target.blockedBy) : null
  const hint = blocked
    ? t('collection137.firstLearn', { name: t(blocked.constellationNameKey) })
    : startName
      ? t('collection137.startAt', { star: startName })
      : t('collection137.left', { count: total - lit })
  return (
    <li className="collection-card min-w-0 pb-[var(--space-8)]" data-collection-near={region.regionId} data-state={state}>
      <div className="flex items-center gap-[var(--space-12)]">
        <MiniConstellation constellation={region.constellation} states={starStates(sky, region)} className="collection-mini w-[var(--collection-mini-near)] shrink-0" />
        <div className="flex min-w-0 flex-col gap-[var(--space-4)]">
          <span className="t-eyebrow t-clamp-1">
            {t(region.constellationNameKey)} · {subjectName}
          </span>
          <h4 className="t-title-3 t-name t-clamp-2 m-0" title={t(region.nameKey)}>
            {t(region.nameKey)}
          </h4>
        </div>
      </div>
      <div className="flex items-center gap-[var(--space-12)]">
        <Segments done={lit} total={total} />
        <Fraction done={lit} total={total} />
      </div>
      <div className="flex items-center justify-between gap-[var(--space-12)]">
        <span className="t-meta min-w-0" data-collection-hint>
          {hint}
        </span>
        <Link to={target.to} className="collection-link t-label" data-collection-go aria-label={`${t('collection137.light')}: ${t(region.nameKey)}`}>
          {t('collection137.light')}
          <ChevronRight aria-hidden="true" className="collection-chevron" />
        </Link>
      </div>
    </li>
  )
}

function WallCell({ progress, sky, fresh }: { progress: RegionProgress; sky: Sky; fresh: boolean }) {
  const { t } = useTranslation('starmap')
  const { region, lit, total, state } = progress
  const target = badgeTarget(sky, progress)
  const name = t(region.constellationNameKey)
  const blocked = target.blockedBy ? regionById(target.blockedBy) : null
  const startName = state === 'untouched' && progress.startUnitId ? sky.stars.find((s) => s.unitId === progress.startUnitId)?.name : undefined
  const parts = [
    state === 'done' ? t('collection137.badgeDone', { name }) : t('collection137.badge', { name, lit, total }),
    t(region.nameKey),
    blocked ? t('collection137.firstLearn', { name: t(blocked.constellationNameKey) }) : startName ? t('collection137.startAt', { star: startName }) : null,
  ]
  const tone = state === 'done' ? 'text-type-gold' : lit > 0 ? 'text-type-primary' : 'text-type-dim'
  return (
    <li>
      <Link to={target.to} className="collection-cell" aria-label={parts.filter(Boolean).join('. ')} title={t(region.nameKey)} data-collection-cell={region.regionId}>
        <ConstellationBadge progress={progress} states={starStates(sky, region)} fresh={fresh} />
        <span className="collection-cell-words">
          <span className={`t-meta t-clamp-1 max-w-full font-bold ${tone}`}>{name}</span>
          {blocked ? (
            <span className="t-meta t-clamp-1 max-w-full text-type-dim" data-collection-blocked={blocked.regionId}>
              {t('collection137.firstLearn', { name: t(blocked.constellationNameKey) })}
            </span>
          ) : (
            <Fraction done={lit} total={total} />
          )}
        </span>
      </Link>
    </li>
  )
}

function SubjectWall({ subject, sky, fresh }: { subject: SubjectCollection; sky: Sky; fresh: ReadonlySet<string> }) {
  const { planet, regions, done } = subject
  const { t } = useTranslation('starmap')
  return (
    <div className="flex flex-col gap-[var(--space-12)] sm:flex-row sm:gap-[var(--space-20)]" data-collection-wall={planet.subjectId}>
      <div className="flex shrink-0 items-baseline gap-[var(--space-8)] sm:w-[var(--collection-badge-cell)] sm:flex-col sm:gap-[var(--space-4)] sm:pt-[var(--space-12)]">
        <h4 className="t-eyebrow m-0">{planet.name}</h4>
        <span aria-label={t('collection137.subject', { subject: planet.name, done, total: regions.length })}>
          <Fraction done={done} total={regions.length} />
        </span>
      </div>
      <ul className="collection-wall min-w-0 flex-1">
        {regions.map((progress) => (
          <WallCell key={progress.region.regionId} progress={progress} sky={sky} fresh={fresh.has(progress.region.regionId)} />
        ))}
      </ul>
    </div>
  )
}

function Album({ collection, sky, fresh }: { collection: Collection; sky: Sky; fresh: ReadonlySet<string> }) {
  const { t } = useTranslation('starmap')
  const { started, picks } = picksOf(collection)
  const subjectName = (subjectId: string) => collection.subjects.find((s) => s.planet.subjectId === subjectId)?.planet.name ?? subjectId
  return (
    <>
      <ul className="collection-card collection-subjects m-0 grid list-none gap-[var(--space-16)] p-[var(--space-16)]" style={{ '--collection-cols': collection.subjects.length } as CSSProperties} data-collection-subjects>
        {collection.subjects.map(({ planet, regions, done }) => (
          <li key={planet.subjectId} className="flex min-w-0 items-center gap-[var(--space-8)]" data-collection-subject={planet.subjectId}>
            <PlanetGlyph body={planet.body} size="var(--control-h)" className="shrink-0" />
            <div className="flex min-w-0 flex-1 flex-col gap-[var(--space-8)]">
              <div className="flex items-baseline justify-between gap-[var(--space-8)]">
                <span className="t-title-3 t-clamp-1">{planet.name}</span>
                <span aria-label={t('collection137.subject', { subject: planet.name, done, total: regions.length })}>
                  <Fraction done={done} total={regions.length} />
                </span>
              </div>
              <Segments done={done} total={regions.length} />
            </div>
          </li>
        ))}
      </ul>
      {picks.length > 0 && (
        <div className="flex flex-col gap-[var(--space-12)]">
          <h3 className="t-eyebrow m-0">{started ? t('collection137.nearly') : t('collection137.startHere')}</h3>
          <ul className="m-0 grid list-none grid-cols-1 gap-[var(--space-16)] p-0 sm:grid-cols-3">
            {picks.map((progress) => (
              <NearCard key={progress.region.regionId} progress={progress} sky={sky} subjectName={subjectName(progress.region.subjectId)} />
            ))}
          </ul>
        </div>
      )}
      <div className="collection-card gap-[var(--space-20)] py-[var(--space-20)]">
        <h3 className="t-eyebrow m-0">{t('collection137.all', { count: collection.total })}</h3>
        {collection.subjects.map((subject) => (
          <SubjectWall key={subject.planet.subjectId} subject={subject} sky={sky} fresh={fresh} />
        ))}
      </div>
    </>
  )
}

/** /me 的收藏册：保留 #sternbilder 锚点，首页的太阳与收藏卡都链到这里。 */
export function CollectionAlbum() {
  const { t } = useTranslation(['starmap', 'common'])
  const location = useLocation()
  const [search] = useSearchParams()
  const heading = useRef<HTMLHeadingElement>(null)
  const map = useStarMap(DEFAULT_SUBJECT_ID, fixtureSizeFrom(search, DEMO_STAR_COUNT))
  const { status = 'success' } = useStarMapSource()
  const ownerId = useAuthStore((state) => state.user?.id) ?? 'demo'
  const collection = useMemo(() => collectionOf(map, map.subjects), [map])
  const ready = status === 'success' && collection.total > 0
  const collectedIds = useMemo(() => collection.regions.filter((r) => r.state === 'done').map((r) => r.region.regionId), [collection])
  const fresh = useNewlyCollected('album', ownerId, ready ? collectedIds : null)

  useEffect(() => {
    if (location.hash !== `#${CONSTELLATIONS_SECTION_ID}`) return
    heading.current?.scrollIntoView?.({ block: 'start' })
    heading.current?.focus({ preventScroll: true })
  }, [location.hash])

  let body: ReactNode
  if (status === 'pending') body = <p className="t-body m-0">{t('common:me136.loading')}</p>
  else if (status === 'error') body = <p className="t-body m-0">{t('common:me136.failed')}</p>
  else if (!ready) body = <p className="t-body m-0">{t('collection137.none')}</p>
  else body = <Album collection={collection} sky={map} fresh={fresh} />

  return (
    <section id={CONSTELLATIONS_SECTION_ID} aria-labelledby="me-collection-heading" data-me-collection className="collection-scope collection-album flex scroll-mt-20 flex-col gap-[var(--space-20)]">
      <div className="flex flex-wrap items-end justify-between gap-[var(--space-12)]">
        <div className="flex min-w-0 flex-col gap-[var(--space-4)]">
          <h2 id="me-collection-heading" ref={heading} tabIndex={-1} className="t-title-1 m-0 scroll-mt-20">
            {t('collection137.title')}
          </h2>
          <p className="t-body m-0">{t('collection137.lead')}</p>
        </div>
        {ready && (
          <div className="flex flex-col items-end gap-[var(--space-8)]" data-collection-total={collection.done}>
            <span aria-label={t('collection137.count', { done: collection.done, total: collection.total })}>
              <Fraction done={collection.done} total={collection.total} className="t-number-lg" />
            </span>
            <span className="t-meta">{t('collection137.summaryLit', { count: collection.lit })}</span>
          </div>
        )}
      </div>
      {body}
    </section>
  )
}
