/*
 * `/me/album`, the constellation collection (card 138). Split off /me so the
 * account settings and the collection each get a page of their own; the
 * header's two links switch between them.
 */
import { useTranslation } from 'react-i18next'
import { SkyBackLink } from '@/components/shell/TopBar'
import { CollectionAlbum } from '@/features/collection/CollectionAlbum'
import { AppLayout } from '@/layouts/AppLayout'
import { MeHeader } from '@/pages/me/MeTabs'
import { useAuthStore } from '@/store/authStore'

export function MeAlbumPage() {
  const { t } = useTranslation('starmap')
  const user = useAuthStore((state) => state.user)
  if (!user) return null
  return (
    <AppLayout surface="sky">
      <div data-surface="sky" data-review-surface className="me-page mx-auto flex w-full flex-col gap-[var(--space-20)]">
        <SkyBackLink to="/" label={t('shell136.galaxy')} />
        <MeHeader user={user} />
        <CollectionAlbum />
      </div>
    </AppLayout>
  )
}
