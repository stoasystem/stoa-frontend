/*
 * 卡 137：首页的星座收藏卡（只在宽屏，卡 139 补），像游戏的成就进度。已收集几座、最近几枚徽章、
 * 下一个还差几颗，文字链接打开 /me 的收藏册。与「继续学习」卡同一风格，不放金色实底按钮。
 */
import type { CSSProperties, Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Fraction } from '@/components/common/Numerals'
import { ConstellationBadge } from '@/features/collection/ConstellationBadge'
import { badgeTarget, badgesOf, nextToCollect, planetNameOf, starStates, type Collection } from '@/features/collection/collection'
import type { StarMap } from '@/features/starmap/model/starMap'
import { CONSTELLATIONS_PATH } from '@/features/solarSystem/solarHome'
import '@/features/collection/collection.css'

export function HomeCollectionCard({
  collection,
  sky,
  fresh,
  compact = false,
  boxRef,
  style,
}: {
  collection: Collection
  sky: Pick<StarMap, 'stars' | 'nebulae'>
  fresh: ReadonlySet<string>
  /** 窄卡：徽章小一号，不写星球名。 */
  compact?: boolean
  boxRef?: Ref<HTMLElement>
  style?: CSSProperties
}) {
  const { t } = useTranslation('starmap')
  const badges = badgesOf(collection.regions, 5)
  const next = nextToCollect(collection.regions)
  const nextName = next ? t(next.region.nameKey) : null
  const left = next ? next.total - next.lit : 0
  return (
    <aside ref={boxRef} data-home-collection aria-labelledby="home-collection-title" className="collection-scope collection-card px-[var(--space-20)] pt-[var(--space-16)] pb-[var(--space-16)]" style={style}>
      {/* The eyebrow at the card's top edge, level with the continue card's beside it. */}
      <div className="flex items-start justify-between gap-[var(--space-12)]">
        <h2 id="home-collection-title" className="t-eyebrow m-0">
          {t('collection137.title')}
        </h2>
        <span data-home-collection-count={collection.done}>
          <span className="sr-only">{t('collection137.count', { done: collection.done, total: collection.total })}</span>
          <span aria-hidden="true">
            <Fraction done={collection.done} total={collection.total} unit={t('collection137.collectedUnit')} className="t-number" />
          </span>
        </span>
      </div>
      <ul className="m-0 flex list-none justify-between gap-[var(--space-4)] p-0">
        {badges.map((progress) => {
          const name = t(progress.region.nameKey)
          // 卡 141：徽章可点，去处与收藏册同一规则（badgeTarget）。
          const label = progress.state === 'done' ? t('collection137.badgeDone', { name }) : t('collection137.badge', { name, lit: progress.lit, total: progress.total })
          return (
            <li key={progress.region.regionId} className="min-w-0">
              <Link
                to={badgeTarget(progress)}
                aria-label={label}
                data-home-collection-badge={progress.region.regionId}
                className="collection-cell min-w-0"
              >
                <ConstellationBadge progress={progress} states={starStates(sky, progress.region)} size={compact ? 'phone' : 'home'} fresh={fresh.has(progress.region.regionId)} />
                {!compact && (
                  <span aria-hidden="true" className={`t-meta t-clamp-1 max-w-full ${progress.state === 'done' ? 'text-type-gold' : progress.lit > 0 ? '' : 'text-type-dim'}`} title={name}>
                    {planetNameOf(sky, progress, t)}
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
      <div className="mt-auto flex flex-wrap items-center gap-x-[var(--space-12)]">
        {next && nextName && (
          <span className="t-meta min-w-0 shrink" data-home-collection-next={next.region.regionId}>
            {/* 卡 140：下一座还差几颗只给读屏，进度条已说。 */}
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
    </aside>
  )
}
