import { useTranslation } from 'react-i18next'
import { Group, Row } from '@/components/base'
import { Caption, GroupText, Wrapped } from '@/components/parent/rowText'
import type { ChildStarAnswers } from '@/types/parent'

/**
 * Per star, the exercises the child answered right on their own and those
 * answered right after asking AI about them first (stoa-backend#449). Both
 * light the star alike; this only lets the parent see the difference.
 *
 * `starAnswers` is undefined from a backend before stoa-backend#460: then the
 * group is not drawn at all, rather than claiming nothing was answered right.
 */
export function ChildStarAnswersCard({ starAnswers }: { starAnswers: ChildStarAnswers[] | undefined }) {
  const { t } = useTranslation('parent')
  if (!Array.isArray(starAnswers)) return null

  return (
    <div data-child-star-answers className="space-y-2">
      <Group title={t('summary.starAnswers')}>
        {starAnswers.length === 0 && <GroupText>{t('summary.starAnswersNone')}</GroupText>}
        {starAnswers.map((star) => (
          <Row
            key={star.unitId}
            title={<Wrapped>{star.title || star.unitId}</Wrapped>}
            subtitle={
              <Wrapped>
                <span>{t('summary.starAnswersIndependent', { count: star.independent })}</span>
                {' · '}
                <span>{t('summary.starAnswersAskedAi', { count: star.askedAi })}</span>
              </Wrapped>
            }
          />
        ))}
      </Group>
      <Caption>{t('summary.starAnswersDescription')}</Caption>
    </div>
  )
}
