/*
 * `/me/album`, the constellation collection (card 138). Split off /me so the
 * account settings and the collection each get a page of their own.
 */
import { CollectionAlbum } from '@/features/collection/CollectionAlbum'
import { AppLayout } from '@/layouts/AppLayout'

export function MeAlbumPage() {
  return (
    <AppLayout surface="sky">
      <div data-surface="sky" data-review-surface className="mx-auto flex w-full max-w-5xl flex-col gap-[18px]">
        <CollectionAlbum />
      </div>
    </AppLayout>
  )
}
