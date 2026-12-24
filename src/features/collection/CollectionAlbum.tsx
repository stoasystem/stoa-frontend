/*
 * 卡 137：星座收藏册（画板 Album）。快收集到了、每个学科全部星座的徽章墙。
 * 总数只算在修学科，与首页太阳同一口径；卡 138 起未选修的学科也列出并标注。数据与星图同源（useStarMap）。
 */
import { useEffect, useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronRight } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { Fraction } from '@/components/common/Numerals'
import { Button } from '@/components/ui/button'
import { ConstellationBadge, MiniConstellation } from '@/features/collection/ConstellationBadge'
import { badgeTarget, collectionOf, firstTargetOf, nearlyDone, starStates, type Collection, type FirstTarget, type SubjectCollection } from '@/features/collection/collection'
import { useNewlyCollected } from '@/features/collection/useNewlyCollected'
import { regionById, type RegionProgress } from '@/features/starmap/constellation/regions'
import type { StarMap } from '@/features/starmap/model/starMap'
import { useStarMapSource } from '@/features/starmap/starMapSource'
import { DEFAULT_SUBJECT_ID, DEMO_STAR_COUNT, fixtureSizeFrom, useStarMap } from '@/features/starmap/useStarMap'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { CONSTELLATIONS_SECTION_ID } from '@/features/solarSystem/solarHome'
import { useAuthStore } from '@/store/authStore'
import { useStarMapStore } from '@/store/starMapStore'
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
          <h3 className="t-title-3 t-name t-clamp-2 m-0" title={t(region.nameKey)}>
            {t(region.nameKey)}
          </h3>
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

/** 空状态本身就是引导（不另弹气泡）：一张卡，点了直接进那个星座。 */
function FirstConstellation({ target, sky, subjectName }: { target: FirstTarget; sky: Sky; subjectName: string }) {
  const { t } = useTranslation('starmap')
  const { region, lit, total } = target.progress
  const started = target.progress.state !== 'untouched'
  return (
    <div className="flex flex-col gap-[var(--space-12)]" data-album-empty={started ? 'closest' : 'start'}>
      {/* 卡 139 补：分组标题只给读屏，看的人靠卡片本身分组。 */}
      <h2 className="sr-only">{started ? t('emptyStates.album.closest') : t('emptyStates.album.start')}</h2>
      <Link
        to={target.to}
        data-album-first={region.regionId}
        className="collection-card min-w-0 pb-[var(--space-16)] no-underline hover:border-[color:var(--lit)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <div className="flex items-center gap-[var(--space-16)]">
          <MiniConstellation constellation={region.constellation} states={starStates(sky, region)} className="collection-mini w-[var(--collection-mini-near)] shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-[var(--space-4)]">
            <span className="t-eyebrow t-clamp-1">
              {t(region.constellationNameKey)} · {subjectName}
            </span>
            <h3 className="t-title-3 t-name t-clamp-2 m-0">{t(region.nameKey)}</h3>
            <span className="t-body" data-album-to-go={total - lit}>
              {t('emptyStates.album.toGo', { count: total - lit })}
            </span>
            {target.startName && <span className="t-meta">{t('emptyStates.album.startAt', { star: target.startName })}</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-[var(--space-12)]">
          <span className="flex min-w-0 flex-1 items-center gap-[var(--space-12)] sm:max-w-[60%]">
            <Segments done={lit} total={total} />
            <Fraction done={lit} total={total} />
          </span>
          <span className="collection-link t-label">
            {t('emptyStates.album.go')}
            <ChevronRight aria-hidden="true" className="collection-chevron" />
          </span>
        </div>
      </Link>
    </div>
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

/** 一个学科：行星、名字、收集数，未选修的加一个小标签，下面是它全部星座的徽章。 */
function SubjectBlock({ subject, sky, fresh }: { subject: SubjectCollection; sky: Sky; fresh: ReadonlySet<string> }) {
  const { planet, regions, done } = subject
  const { t } = useTranslation('starmap')
  return (
    <section className="flex min-w-0 flex-col gap-[var(--space-12)]" aria-labelledby={`collection-subject-${planet.subjectId}`} data-collection-subject={planet.subjectId} data-taken={planet.taken}>
      <div className="flex flex-wrap items-center gap-[var(--space-8)]">
        <PlanetGlyph body={planet.body} size="var(--collection-subject-planet)" className="shrink-0" />
        <h3 id={`collection-subject-${planet.subjectId}`} className="t-title-3 m-0">
          {planet.name}
        </h3>
        <span>
          <span className="sr-only">{t('collection137.subject', { subject: planet.name, done, total: regions.length })}</span>
          <span aria-hidden="true">
            <Fraction done={done} total={regions.length} />
          </span>
        </span>
        {!planet.taken && (
          <span className="collection-tag t-meta" data-collection-not-taken>
            {t('collection138.notTaken')}
          </span>
        )}
      </div>
      <ul className="collection-wall min-w-0" data-collection-wall={planet.subjectId}>
        {regions.map((progress) => (
          <WallCell key={progress.region.regionId} progress={progress} sky={sky} fresh={fresh.has(progress.region.regionId)} />
        ))}
      </ul>
    </section>
  )
}

function Album({ collection, sky, fresh, first }: { collection: Collection; sky: Sky; fresh: ReadonlySet<string>; first: FirstTarget | null }) {
  const { t } = useTranslation('starmap')
  const { started, picks } = picksOf(collection)
  const subjectName = (subjectId: string) => collection.subjects.find((s) => s.planet.subjectId === subjectId)?.planet.name ?? subjectId
  return (
    <>
      {first ? (
        <FirstConstellation target={first} sky={sky} subjectName={subjectName(first.progress.region.subjectId)} />
      ) : picks.length > 0 && (
        <div className="flex flex-col gap-[var(--space-12)]">
          <h2 className="sr-only">{started ? t('collection137.nearly') : t('collection137.startHere')}</h2>
          <ul className="m-0 grid list-none grid-cols-1 gap-[var(--space-16)] p-0 sm:grid-cols-3">
            {picks.map((progress) => (
              <NearCard key={progress.region.regionId} progress={progress} sky={sky} subjectName={subjectName(progress.region.subjectId)} />
            ))}
          </ul>
        </div>
      )}
      {/* 卡 139：「全部」与页头同一口径，只数在修学科；未选修的另起一组，不计数。卡 139 补：两组的标题只给读屏，未选修那组隔一条线。 */}
      <div className="collection-card gap-[var(--space-20)] py-[var(--space-20)]">
        <h2 className="sr-only" data-collection-all={collection.total}>
          {t('collection137.all', { count: collection.total })}
        </h2>
        <div className="collection-subjects" data-collection-subjects>
          {collection.subjects.map((subject) => (
            <SubjectBlock key={subject.planet.subjectId} subject={subject} sky={sky} fresh={fresh} />
          ))}
        </div>
        {collection.others.length > 0 && (
          <>
            <h2 className="sr-only" data-collection-others>
              {t('collection139.others')}
            </h2>
            <div className="collection-subjects border-t border-solid border-x-0 border-b-0 border-[color:var(--collection-line)] pt-[var(--space-20)]" data-collection-subjects="others">
              {collection.others.map((subject) => (
                <SubjectBlock key={subject.planet.subjectId} subject={subject} sky={sky} fresh={fresh} />
              ))}
            </div>
          </>
        )}
      </div>
    </>
  )
}

/** /me/album 的收藏册（卡 138 从 /me 拆出）。首页的太阳与收藏卡都链到这里。 */
export function CollectionAlbum() {
  const { t } = useTranslation(['starmap', 'common'])
  const [search] = useSearchParams()
  const map = useStarMap(DEFAULT_SUBJECT_ID, fixtureSizeFrom(search, DEMO_STAR_COUNT))
  const { status = 'success', retry, arrive } = useStarMapSource()
  // 卡 139：练习后回到收藏册，同星图与首页一样重读天空。
  useEffect(() => arrive?.(), [arrive])
  const ownerId = useAuthStore((state) => state.user?.id) ?? 'demo'
  const collection = useMemo(() => collectionOf(map, map.subjects), [map])
  const ready = status === 'success' && collection.total > 0
  const collectedIds = useMemo(() => collection.regions.filter((r) => r.state === 'done').map((r) => r.region.regionId), [collection])
  const fresh = useNewlyCollected('album', ownerId, ready ? collectedIds : null)
  const lastSubject = useStarMapStore((state) => state.lastSubjects[ownerId])
  // 一个都还没收集：顶部换成空状态那一张卡。
  const first = useMemo(() => (ready && collection.done === 0 ? firstTargetOf(map, collection, lastSubject) : null), [ready, collection, map, lastSubject])

  let body: ReactNode
  if (status === 'pending') body = <p role="status" className="t-body m-0">{t('common:me136.loading')}</p>
  else if (status === 'error')
    body = (
      <div className="flex flex-col items-start gap-[var(--space-12)]">
        <p role="alert" className="t-body m-0">{t('common:me136.failed')}</p>
        {retry && (
          <Button type="button" variant="onSkyPlain" onClick={retry}>
            {t('skyError.retry')}
          </Button>
        )}
      </div>
    )
  else if (!ready) body = <p className="t-body m-0">{t('collection137.none')}</p>
  else body = <Album collection={collection} sky={map} fresh={fresh} first={first} />

  return (
    <section id={CONSTELLATIONS_SECTION_ID} aria-labelledby="me-collection-heading" data-me-collection className="collection-scope flex flex-col gap-[var(--space-20)]">
      <div className="flex flex-wrap items-end justify-between gap-[var(--space-12)]">
        <h1 id="me-collection-heading" className="t-title-1 m-0 min-w-0">
          {t('collection137.title')}
        </h1>
        {ready && (
          <div className="flex flex-col items-end gap-[var(--space-8)]" data-collection-total={collection.done}>
            <span>
              <span className="sr-only">{t('collection137.count', { done: collection.done, total: collection.total })}</span>
              <span aria-hidden="true">
                <Fraction done={collection.done} total={collection.total} className="t-number-lg" />
              </span>
            </span>
            <span className="t-meta">{t('collection137.summaryLit', { count: collection.lit })}</span>
          </div>
        )}
      </div>
      {body}
    </section>
  )
}
