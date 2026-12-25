import type { ReactNode } from 'react'
import { Breadcrumbs, type BreadcrumbItem } from '@/components/common/Breadcrumbs'
import { PageContainer } from '@/components/common/PageContainer'
import { PageHeader } from '@/components/common/PageHeader'
import { useReportsTrail } from '@/hooks/parent/useReportsTrail'
import { DashboardLayout } from '@/layouts/DashboardLayout'

/*
 * The one frame of every parent page (#790): the 880 column, the title from
 * `PageHeader`, and on a page below the two segments a breadcrumb as the one
 * way back. Its root is the parent's Overview under its own title, or Reports
 * when the page was opened from there (#411).
 */
export function ParentPage({
  title,
  description,
  trail,
  children,
}: {
  title: string
  description?: string
  /** The breadcrumb after its root, this page last; a segment's own page has none. */
  trail?: BreadcrumbItem[]
  children: ReactNode
}) {
  const { root } = useReportsTrail()
  return (
    <DashboardLayout>
      <PageContainer className="max-w-[880px] space-y-6 p-0">
        <div className="space-y-2">
          {/* The only way back, so its links are tall enough for a thumb. */}
          {trail && <Breadcrumbs items={[root, ...trail]} className="[&_a]:py-2.5" />}
          <PageHeader title={title} description={description} />
        </div>
        {children}
      </PageContainer>
    </DashboardLayout>
  )
}
