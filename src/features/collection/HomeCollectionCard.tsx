/*
 * 卡 137：首页的星座收藏卡，像游戏的成就进度。已收集几座、最近几枚徽章、
 * 下一个还差几颗，文字链接打开 /me 的收藏册。与「继续学习」卡同一风格，不放金色实底按钮。
 */
import type { CSSProperties, Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Fraction } from '@/components/common/Numerals'
import { ConstellationBadge } from '@/features/collection/ConstellationBadge'
import { badgeTarget, badgesOf, nextToCollect, starStates, type Collection } from '@/features/collection/collection'
import type { StarMap } from '@/features/starmap/model/starMap'
import { CONSTELLATIONS_PATH } from '@/features/solarSystem/solarHome'
import '@/features/collection/collection.css'

export function HomeCollectionCard({
  collection,
  sky,
  fresh,
  phone,
  compact = phone,
  boxRef,
  style,
}: {
  collection: Collection
  sky: Pick<StarMap, 'stars'>
  fresh: ReadonlySet<string>
  phone: boolean
  /** 窄卡：徽章小一号，不写星座名。 */
  compact?: boolean
  boxRef?: Ref<HTMLElement>
  style?: CSSProperties
}) {
  const { t } = useTranslation('starmap')
  const badges = badgesOf(collection.regions, 5)
  const next = nextToCollect(collection.regions)
  const nextName = next ? t(next.region.constellationNameKey) : null
  const left = next ? next.total - next.lit : 0
  return (
    <aside ref={boxRef} data-home-collection aria-labelledby="home-collection-title" className="collection-scope collection-card" style={style}>
      <div className="flex items-center justify-between gap-[var(--space-12)]">
        <h2 id="home-collection-title" className="t-eyebrow m-0">
          {t('collection137.title')}
        </h2>
        <span aria-label={t('collection137.count', { done: collection.done, total: collection.total })} data-home-collection-count={collection.done}>
          <Fraction done={collection.done} total={collection.total} unit={t('collection137.collectedUnit')} className="t-number" />
        </span>
      </div>
      <ul className="m-0 flex list-none justify-between gap-[var(--space-4)] p-0">
        {badges.map((progress) => {
          const name = t(progress.region.constellationNameKey)
          // 卡 141：徽章可点，去处与收藏册同一规则（badgeTarget）。
          const label = progress.state === 'done' ? t('collection137.badgeDone', { name }) : t('collection137.badge', { name, lit: progress.lit, total: progress.total })
          return (
            <li key={progress.region.regionId} className="min-w-0">
              <Link
                to={badgeTarget(sky, progress).to}
                aria-label={label}
                data-home-collection-badge={progress.region.regionId}
                className="collection-cell min-w-0"
              >
                <ConstellationBadge progress={progress} states={starStates(sky, progress.region)} size={compact ? 'phone' : 'home'} fresh={fresh.has(progress.region.regionId)} />
                {!compact && (
                  <span aria-hidden="true" className={`t-meta t-clamp-1 max-w-full ${progress.state === 'done' ? 'text-type-gold' : progress.lit > 0 ? '' : 'text-type-dim'}`} title={name}>
                    {name}
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
      {phone ? (
        <div className="flex items-center gap-[var(--space-8)]">
          {next && nextName && (
            <span className="t-meta t-clamp-1 min-w-0 flex-1" data-home-collection-next={next.region.regionId}>
              <span className="sr-only">{t('collection137.next', { name: nextName, count: left })}</span>
            </span>
          )}
          <Link to={CONSTELLATIONS_PATH} className="collection-link t-label ml-auto" data-home-collection-link aria-label={t('collection137.open')}>
            <ChevronRight aria-hidden="true" className="collection-chevron" />
          </Link>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-[var(--space-12)]">
          {next && nextName && (
            <span className="t-meta min-w-0 shrink" data-home-collection-next={next.region.regionId}>
              <span className="sr-only">{t('collection137.next', { name: nextName, count: left })}</span>
            </span>
          )}
          {next && (
            <span aria-hidden="true" className="collection-meter min-w-[var(--space-32)] flex-1">
              <span style={{ width: `${next.total > 0 ? (next.lit / next.total) * 100 : 0}%` }} />
            </span>
          )}
          <Link to={CONSTELLATIONS_PATH} className="collection-link t-label ml-auto" data-home-collection-link>
            {t('collection137.open')}
            <ChevronRight aria-hidden="true" className="collection-chevron" />
          </Link>
        </div>
      )}
    </aside>
  )
}
