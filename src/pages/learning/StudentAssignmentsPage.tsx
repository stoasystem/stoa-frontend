import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { PageContainer } from '@/components/common/PageContainer'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { AssignmentExplanationCard, assignmentLink, type AssignmentLinkPending } from '@/features/assignments/AssignmentExplanationCard'
import { useMyAssignmentsQuery } from '@/hooks/learning/useLearningOperationsQueries'
import { useCurriculumCatalogQuery } from '@/hooks/practice/useCurriculumCatalogQuery'
import { toUserFacingError } from '@/lib/userFacingText'
import { SkyBackLink } from '@/components/shell/TopBar'
import { AppLayout } from '@/layouts/AppLayout'

/*
 * Card 136: the student's assignments are on the sky with the rest of their
 * side. The cards are shared with the teacher's view, so they are not
 * restyled; the review's remap points their light names at sky values, and
 * the classes below flatten them here only: a solid card with the hard offset
 * shadow, the inner boxes without their outlines.
 */
const flatCards = [
  '[&_.stoa-card]:rounded-[var(--corner-card)]',
  '[&_.stoa-card]:shadow-[var(--shadow-hard)]',
  '[&_.stoa-card_.rounded-md.border]:border-transparent',
  '[&_.stoa-card_.rounded-md.border]:bg-fill',
].join(' ')

export function StudentAssignmentsPage() {
  const { t } = useTranslation(['practice', 'starmap'])
  const assignmentsQuery = useMyAssignmentsQuery()
  const assignments = assignmentsQuery.data?.items ?? []
  // The chapter's own catalog read: opening one finds it already loaded.
  const catalogQuery = useCurriculumCatalogQuery()
  const catalog = catalogQuery.data
  // Until the catalog is here a card cannot say where its work is: it says it
  // is looking, or that it could not, rather than showing no way in (#788).
  const { refetch: refetchCatalog } = catalogQuery
  const linkPending: AssignmentLinkPending | undefined = catalog
    ? undefined
    : catalogQuery.isError
      ? { kind: 'failed', retry: () => void refetchCatalog() }
      : catalogQuery.isPending
        ? { kind: 'loading' }
        : undefined

  return (
    <AppLayout surface="sky">
      <div data-surface="sky" data-review-surface data-student-assignments className={`mx-auto w-full min-w-0 max-w-6xl ${flatCards}`}>
        <PageContainer size="wide" className="p-0">
          <SkyBackLink to="/" label={t('starmap:shell136.galaxy')} />
          <header className="flex min-w-0 flex-col gap-1.5">
            <p className="t-eyebrow m-0">{t('assignments.eyebrow')}</p>
            <h1 className="t-display t-name m-0">{t('assignments.title')}</h1>
            <p className="t-body m-0 max-w-2xl">{t('assignments.description')}</p>
          </header>

          {assignmentsQuery.isLoading && <LoadingState message={t('assignments.loading')} />}
          {assignmentsQuery.error && (
            <ErrorState
              title={t('assignments.failed')}
              message={toUserFacingError(assignmentsQuery.error, t('assignments.failedBody'))}
              action={
                <Button type="button" variant="onSkyPlain" onClick={() => void assignmentsQuery.refetch()}>
                  {t('starmap:skyError.retry')}
                </Button>
              }
            />
          )}
          {assignments.length === 0 && assignmentsQuery.isSuccess && (
            <Card>
              <CardContent className="pt-6">
                <EmptyState message={t('assignments.empty')} />
              </CardContent>
            </Card>
          )}
          <div className="grid gap-4 xl:grid-cols-2">
            {assignments.map((assignment) => (
              <AssignmentExplanationCard
                key={assignment.assignmentId}
                assignment={assignment}
                link={assignmentLink(assignment, catalog)}
                linkPending={linkPending}
              />
            ))}
          </div>
        </PageContainer>
      </div>
    </AppLayout>
  )
}
