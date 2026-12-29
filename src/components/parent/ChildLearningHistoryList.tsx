import { useTranslation } from 'react-i18next'
import { Group } from '@/components/base'
import { ActivityRow } from '@/components/parent/ActivityRow'
import { GroupText } from '@/components/parent/rowText'
import type { ParentChildActivity } from '@/types/parent'

export function ChildLearningHistoryList({ items }: { items: ParentChildActivity[] }) {
  const { t } = useTranslation(['parent', 'practice'])

  return (
    <Group label={t('history.title')}>
      {items.length === 0 && <GroupText>{t('practice:progress.history.empty')}</GroupText>}
      {items.map((item) => (
        <ActivityRow key={item.id} activity={item} />
      ))}
    </Group>
  )
}
