import { AlertTriangle, CheckCircle2, ShieldAlert, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { BackButton } from '@/components/common/BackButton'
import { Breadcrumbs } from '@/components/common/Breadcrumbs'
import { PageActions } from '@/components/common/PageActions'
import { PageContainer } from '@/components/common/PageContainer'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { NameAndEmail } from '@/components/parent/NameAndEmail'
import { ParentLoadError } from '@/components/parent/ParentLoadError'
import { ParentNotificationSettingsCard } from '@/components/parent/ParentNotificationSettingsCard'
import { VerificationRecoveryEvidence } from '@/components/parent/VerificationRecoveryEvidence'
import { DeleteAccountGroup } from '@/features/account/DeleteAccountGroup'
import {
  getAccountStateLabel,
  getIssueLabel,
  getParentUsageNote,
  getQuotaPeriodLabel,
  getUsageActionLabel,
  getUsageSupportActionLabel,
  supportStateTone,
} from '@/components/parent/accountOperationsView'
import { useParentAccountOperationsQuery } from '@/hooks/parent/useParentAccountOperationsQuery'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { useAuthStore } from '@/store/authStore'
import type { AccountOperationsChild, AccountOperationsUsage, ParentAccountOperations } from '@/types/parentAccountOperations'

/*
 * A parent's account and family page (#790). One name everywhere a parent
 * meets it -- the Overview row, the browser tab and this header all say
 * "Account and family". The order is what a parent comes here for: is the
 * account all right, the account number an administrator needs to link
 * another child, then the two things they can change themselves (the email
 * settings and deleting the account), and only then the details: each child's
 * link, the parent's own sign-in, and the usage figures.
 */
export function ParentAccountOperationsPage() {
  const { t } = useTranslation('parent')
  const query = useParentAccountOperationsQuery()

  return (
    <DashboardLayout>
      <PageContainer className="space-y-6 p-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Breadcrumbs items={[{ label: t('dashboardTitle'), to: '/parent' }, { label: t('accountOps.title') }]} />
          <PageActions secondary={<BackButton label={t('dashboardTitle')} to="/parent" />} />
        </div>
        <PageHeader title={t('accountOps.title')} description={t('accountOps.description')} />

        {query.isLoading && <LoadingPanel />}
        {query.isError && (
          <ParentLoadError message={t('accountOps.loadFailed')} onRetry={() => query.refetch()} />
        )}
        {query.data && <AccountSummary data={query.data} />}

        {/* Its own read: shown whether or not the account's status loads (#621). */}
        <ParentNotificationSettingsCard />
        <DeleteAccountGroup />

        {query.data && <AccountDetails data={query.data} />}
      </PageContainer>
    </DashboardLayout>
  )
}

function AccountSummary({ data }: { data: ParentAccountOperations }) {
  const { t } = useTranslation('parent')
  const accountNumber = useAuthStore((state) => state.user?.accountNumber ?? '')
  const state = data.supportState.state
  const Icon = state === 'blocked' ? ShieldAlert : state === 'attention' ? AlertTriangle : CheckCircle2
  const issues = [...data.supportState.blockers, ...data.supportState.warnings]

  return (
    <>
      <section className={`rounded-lg border p-5 ${supportStateTone(state)}`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-3">
            <Icon className="mt-1 h-6 w-6 shrink-0" aria-hidden="true" />
            <div>
              <p className="brand-section-kicker">{t('accountOps.supportState')}</p>
              <h2 className="mt-2 text-2xl font-semibold text-foreground">{getAccountStateLabel(state, t)}</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
                {state === 'ready' ? t('accountOps.ready') : t('accountOps.attention')}
              </p>
            </div>
          </div>
          <Badge variant={state === 'ready' ? 'secondary' : 'outline'}>
            {t('accountOps.issueCount', { count: issues.length })}
          </Badge>
        </div>
        {issues.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {issues.map((issue) => (
              <Badge key={issue} variant={data.supportState.blockers.includes(issue) ? 'destructive' : 'outline'}>
                {getIssueLabel(issue, t)}
              </Badge>
            ))}
          </div>
        )}
      </section>

      {/* Two facts, two columns (#790: the grid had three, one left empty by card 007's billing card). */}
      <div className="grid gap-4 sm:grid-cols-2" data-account-facts>
        {/* The number an administrator needs to link a child -- the second as much as the first (#790). */}
        <AccountFactCard
          title={t('accountOps.accountNumber')}
          value={accountNumber || t('accountOps.accountNumberMissing')}
          detail={t('accountOps.accountNumberHint')}
          testId="parent-account-number"
        />
        {/* Card 007: frozen. To unfreeze, restore the billing fact card and widen the grid to three:
          * <AccountFactCard title={t('accountOps.billing')}
          *   value={formatStatus(data.billing.status)}
          *   detail={t('accountOps.billingDetail', { tier: formatStatus(data.billing.subscriptionTier) })} /> */}
        <AccountFactCard
          title={t('accountOps.linkedChildren')}
          value={String(data.children.length)}
          detail={
            data.children.length === 0
              ? t('accountOps.noChildLinked')
              : t('accountOps.childAccessVisible')
          }
        />
      </div>
    </>
  )
}

function AccountDetails({ data }: { data: ParentAccountOperations }) {
  const { t } = useTranslation('parent')
  return (
    <>
      {data.children.length === 0 ? (
        <Card>
          <CardContent className="p-5 text-sm text-muted-foreground">
            {t('accountOps.noChildLinkedYet')}
          </CardContent>
        </Card>
      ) : (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-foreground">{t('accountOps.childOperations')}</h2>
          <div className="grid gap-3">
            {data.children.map((child) => (
              <ChildOperationsRow key={child.studentId} child={child} />
            ))}
          </div>
        </section>
      )}

      {/* The parent's own sign-in only: each child's verification is on its row above, once (#790). */}
      <VerificationRecoveryEvidence parent={data.parent} children={[]} title={t('accountOps.evidence.ownTitle')} />

      <UsageSection usage={data.usage} children={data.children} />
    </>
  )
}

function AccountFactCard({ title, value, detail, testId }: { title: string; value: string; detail: string; testId?: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-2xl font-semibold text-foreground" data-testid={testId}>{value}</p>
        <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
      </CardContent>
    </Card>
  )
}

function ChildOperationsRow({ child }: { child: AccountOperationsChild }) {
  const { t } = useTranslation('parent')
  const usage = child.usage
  const usageLabel = usage
    ? t('accountOps.usageUsed', { consumed: usage.consumed, limit: usage.limit })
    : t('accountOps.usageUnavailable')
  const verification = child.profile.verification ?? child.verification
  return (
    <Card data-child-operations-row>
      {/* The name and four figures: five columns, every one of them drawn (#790). */}
      <CardContent className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.1fr)_repeat(4,minmax(8rem,0.7fr))]">
        <div className="flex min-w-0 items-start gap-3 sm:col-span-2 lg:col-span-1">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[hsl(var(--stoa-brand-burgundy-soft))] text-primary">
            <UserRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <NameAndEmail name={child.profile.name} email={child.profile.email} />
        </div>
        <ChildMetric label={t('accountOps.binding')} value={getAccountStateLabel(child.binding.status, t)} />
        <ChildMetric label={t('accountOps.verification')} value={getAccountStateLabel(verification?.emailVerificationStatus, t)} />
        <ChildMetric label={t('accountOps.recovery')} value={getAccountStateLabel(verification?.supportAction, t)} />
        {/* Card 007: frozen. To unfreeze, restore the plan metric and widen the grid to repeat(5, ...):
          * <ChildMetric label={t('accountOps.plan')}
          *   value={formatStatus(child.entitlement?.effectivePlan)} /> */}
        <ChildMetric label={t('accountOps.usage')} value={usageLabel} muted={Boolean(usage?.unreconciled)} />
      </CardContent>
    </Card>
  )
}

function ChildMetric({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="rounded-md border border-border/70 bg-background/80 p-3">
      <p className="text-xs uppercase text-muted-foreground">{label}</p>
      <p className={`mt-1 text-sm font-semibold ${muted ? 'text-amber-700' : 'text-foreground'}`}>{value}</p>
    </div>
  )
}

function UsageSection({ usage, children }: { usage: AccountOperationsUsage[]; children: AccountOperationsChild[] }) {
  const { t, i18n } = useTranslation('parent')
  // Each card says whose usage it counts; with two children the cards were
  // otherwise indistinguishable (#340).
  const childName = (studentId: string) =>
    children.find((child) => child.studentId === studentId)?.profile.name || t('child')

  if (usage.length === 0) {
    return (
      <Card>
        <CardContent className="p-5 text-sm text-muted-foreground">{t('accountOps.noUsage')}</CardContent>
      </Card>
    )
  }
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold text-foreground">{t('accountOps.usageSummary')}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {usage.map((item) => {
          const note = getParentUsageNote(item, t)
          return (
            <Card key={`${item.studentId}-${item.quotaPeriod}-${item.action}`}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">{childName(item.studentId)}</p>
                    <p className="font-semibold text-foreground">{getUsageActionLabel(item.action, t)}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{getQuotaPeriodLabel(item.quotaPeriod, t, i18n.language)}</p>
                  </div>
                  <Badge variant={item.unreconciled ? 'outline' : 'secondary'}>
                    {item.unreconciled ? t('accountOps.reconciling') : t('accountOps.matched')}
                  </Badge>
                </div>
                <p className="mt-4 text-2xl font-semibold text-foreground">
                  {t('accountOps.remaining', { count: item.remaining })}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t('accountOps.consumedOfLimit', { consumed: item.consumed, limit: item.limit })}
                </p>
                {item.supportAction && (
                  <p className="mt-3 text-sm font-medium text-foreground">
                    {t('accountOps.support', { action: getUsageSupportActionLabel(item.supportAction, t) })}
                  </p>
                )}
                {/* In a parent's words, never the operator's (#790). */}
                {note && <p className="mt-1 text-sm text-muted-foreground" data-usage-note>{note}</p>}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </section>
  )
}

function LoadingPanel() {
  return (
    <Card aria-busy="true">
      <CardContent className="space-y-3 p-5">
        <div className="h-4 w-40 rounded bg-muted" />
        <div className="h-4 w-full max-w-xl rounded bg-muted" />
        <div className="h-4 w-2/3 rounded bg-muted" />
      </CardContent>
    </Card>
  )
}
