/*
 * 卡 137：首页的星球收藏卡（只在宽屏，卡 139 补），像游戏的成就进度。已收集几颗、最近几枚徽章、
 * 下一颗星球的进度条，文字链接打开 /me 的收藏册。与「继续学习」卡同一风格，不放金色实底按钮。
 */
import type { CSSProperties, Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Fraction } from '@/components/common/Numerals'
import { PlanetBadge } from '@/features/collection/PlanetBadge'
import { badgeTarget, badgesOf, nextToCollect, planetNameOf, type Collection } from '@/features/collection/collection'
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
  /** 窄卡：徽章小一号，不写星球名；改在进度条上方写一句下一颗是谁、还差几颗星（#871）。 */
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
      {/* 宽卡两边各放宽一点，名字才写得下。 */}
      <ul className={`${compact ? 'mx-0' : '-mx-[var(--space-12)]'} my-0 flex list-none justify-between p-0`}>
        {badges.map((progress) => {
          const name = t(progress.region.nameKey)
          // 卡 141：徽章可点，去处与收藏册同一规则（badgeTarget）。
          const label = progress.state === 'done' ? t('collection137.badgeDone', { name }) : t('collection137.badge', { name, lit: progress.lit, total: progress.total })
          return (
            <li key={progress.region.regionId} className="flex min-w-0 flex-1 basis-0">
              <Link
                to={badgeTarget(progress)}
                aria-label={label}
                data-home-collection-badge={progress.region.regionId}
                className="collection-cell min-w-0 flex-1"
              >
                <PlanetBadge progress={progress} size={compact ? 'compact' : 'home'} fresh={fresh.has(progress.region.regionId)} />
                {!compact && (
                  // A long German name takes a third line rather than an ellipsis (#991); the numbers stay in one line at the foot.
                  <span aria-hidden="true" className="collection-cell-words flex-1">
                    <span className="collection-name flex-1">
                      <span className={`t-meta max-w-full font-bold ${progress.state === 'done' ? 'text-type-gold' : progress.state !== 'untouched' ? 'text-type-primary' : 'text-type-dim'}`} title={name}>
                        {planetNameOf(sky, progress, t)}
                      </span>
                    </span>
                    <Fraction done={progress.lit} total={progress.total} />
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
      <div className="mt-auto flex flex-wrap items-center gap-x-[var(--space-12)]">
        {next && nextName && (
          // 窄卡看得见，占一整行，是进度条的说明，写短名；宽卡徽章下已有名字和数字，这句只给读屏（卡 140）。不截断，免得丢了还差几颗。
          <span
            className={compact ? 't-meta t-name basis-full' : 't-meta min-w-0 shrink'}
            title={compact ? nextName : undefined}
            data-home-collection-next={next.region.regionId}
          >
            <span className={compact ? undefined : 'sr-only'}>{t('collection137.next', { name: compact ? planetNameOf(sky, next, t) : nextName, count: left })}</span>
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
