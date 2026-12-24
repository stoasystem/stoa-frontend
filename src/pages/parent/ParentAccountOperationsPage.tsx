import type { TFunction } from 'i18next'
import { AlertTriangle, CheckCircle2, Hash, Mail, ShieldAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Group, Pill, Row } from '@/components/base'
import { PageSkeleton } from '@/components/common/PageSkeleton'
import {
  getAccountStateLabel,
  getIssueLabel,
  getParentUsageNote,
  getQuotaPeriodLabel,
  getUsageActionLabel,
  getUsageSupportActionLabel,
  parentSupportState,
} from '@/components/parent/accountOperationsView'
import { ParentLoadError } from '@/components/parent/ParentLoadError'
import { ParentNotificationSettingsCard } from '@/components/parent/ParentNotificationSettingsCard'
import { ParentPage } from '@/components/parent/ParentPage'
import { GroupText, Wrapped } from '@/components/parent/rowText'
import { DeleteAccountGroup } from '@/features/account/DeleteAccountGroup'
import { formattingLocale } from '@/i18n/languages'
import { useParentAccountOperationsQuery } from '@/hooks/parent/useParentAccountOperationsQuery'
import { useAuthStore } from '@/store/authStore'
import type {
  AccountOperationsChild,
  AccountOperationsProfile,
  AccountOperationsUsage,
  AccountOperationsVerification,
  ParentAccountOperations,
} from '@/types/parentAccountOperations'

/*
 * A parent's account and family page (#790). One name everywhere a parent
 * meets it -- the Overview row, the browser tab and this header all say
 * "Account and family". The order: the parent's own account with the number
 * an administrator needs to link another child, the children, what they have
 * used, the email settings, and last of all, as on /me, deleting the account
 * (#651).
 */
export function ParentAccountOperationsPage() {
  const { t } = useTranslation('parent')
  const query = useParentAccountOperationsQuery()

  return (
    <ParentPage
      title={t('accountOps.title')}
      description={t('accountOps.description')}
      trail={[{ label: t('accountOps.title') }]}
    >
      {query.isLoading && <PageSkeleton rows={3} />}
      {query.isError && (
        <ParentLoadError message={t('accountOps.loadFailed')} onRetry={() => query.refetch()} />
      )}
      <OwnAccount data={query.data} />
      {query.data && <Children accounts={query.data.children} />}
      {query.data && <Usage usage={query.data.usage} accounts={query.data.children} />}
      {/* Their own reads: shown whether or not the account's status loads (#621). */}
      <ParentNotificationSettingsCard />
      <DeleteAccountGroup />
    </ParentPage>
  )
}

/** The account's state, its number and the parent's own sign-in. The number is known without the account read. */
function OwnAccount({ data }: { data: ParentAccountOperations | undefined }) {
  const { t } = useTranslation('parent')
  const accountNumber = useAuthStore((state) => state.user?.accountNumber ?? '')

  return (
    <div data-own-account>
      <Group title={t('accountOps.yourAccount')}>
        {data && <StateRow data={data} />}
        {/* The number an administrator needs to link a child -- the second as much as the first (#790). */}
        <Row
          leading={{ kind: 'icon', icon: Hash }}
          title={<Wrapped>{t('accountOps.accountNumber')}</Wrapped>}
          subtitle={<Wrapped>{t('accountOps.accountNumberHint')}</Wrapped>}
          trailing={
            <span className="font-medium text-ink" data-testid="parent-account-number">
              {accountNumber || t('accountOps.accountNumberMissing')}
            </span>
          }
        />
        {/* Card 007: frozen. To unfreeze, restore the billing row:
          * <Row title={t('accountOps.billing')} trailing={formatStatus(data.billing.status)}
          *   subtitle={t('accountOps.billingDetail', { tier: formatStatus(data.billing.subscriptionTier) })} /> */}
        {data && <SignInRow parent={data.parent} />}
        {data && needsVerification(data.parent.verification) && (
          <SignInDetails verification={data.parent.verification} />
        )}
      </Group>
    </div>
  )
}

function StateRow({ data }: { data: ParentAccountOperations }) {
  const { t } = useTranslation('parent')
  const { state, blockers, warnings } = parentSupportState(data.supportState)
  const issues = [...blockers, ...warnings]
  const icon = state === 'blocked' ? ShieldAlert : state === 'attention' ? AlertTriangle : CheckCircle2

  return (
    <Row
      leading={{ kind: 'icon', icon, tone: state === 'ready' ? 'accent' : 'neutral' }}
      title={t('accountOps.supportState')}
      subtitle={
        issues.length > 0 ? (
          issues.map((issue) => (
            <Wrapped key={issue}>{getIssueLabel(issue, t)}</Wrapped>
          ))
        ) : (
          <Wrapped>{t(state === 'ready' ? 'accountOps.ready' : 'accountOps.attention')}</Wrapped>
        )
      }
      trailing={
        <Pill tone={state === 'blocked' ? 'danger' : state === 'attention' ? 'gold' : 'green'}>
          {getAccountStateLabel(state, t)}
        </Pill>
      }
    />
  )
}

const VERIFIED = new Set(['verified', 'admin_marked_verified'])

/** Whether an email still has to be verified, so somebody has something to do about it. */
function needsVerification(verification: AccountOperationsVerification | undefined) {
  if (!verification?.emailVerificationStatus || VERIFIED.has(verification.emailVerificationStatus)) return false
  return verification.emailVerificationRequired !== false
}

// Long words while unverified: the pill then stands under the address, not beside it.
function VerificationPill({ verification }: { verification: AccountOperationsVerification | undefined }) {
  const { t } = useTranslation('parent')
  const status = verification?.emailVerificationStatus
  if (!status) return null
  // Who verified it is the administrator's matter: to the family it is verified.
  if (VERIFIED.has(status)) return <Pill tone="green">{getAccountStateLabel('verified', t)}</Pill>
  return <Pill tone={needsVerification(verification) ? 'gold' : 'neutral'}>{getAccountStateLabel(status, t)}</Pill>
}

/** "Next step: …" for an unverified email, or null when there is none. */
function nextStep(verification: AccountOperationsVerification | undefined, t: TFunction) {
  const action = verification?.supportAction
  if (!needsVerification(verification) || !action || action === 'none') return null
  return t('parent:accountOps.nextStep', { step: getAccountStateLabel(action, t) })
}

function SignInRow({ parent }: { parent: AccountOperationsProfile }) {
  const { t } = useTranslation('parent')
  const step = nextStep(parent.verification, t)
  const unverified = needsVerification(parent.verification)
  return (
    <Row
      leading={{ kind: 'icon', icon: Mail }}
      title={t('accountOps.evidence.ownTitle')}
      subtitle={
        <>
          <Wrapped>{parent.email}</Wrapped>
          {unverified && <VerificationPill verification={parent.verification} />}
          {step && <Wrapped className="mt-0.5 font-medium text-ink">{step}</Wrapped>}
        </>
      }
      trailing={unverified ? undefined : <VerificationPill verification={parent.verification} />}
    />
  )
}

/** How the verification stands, drawn only while there is something to do about it (#790). */
function SignInDetails({ verification }: { verification: AccountOperationsVerification | undefined }) {
  const { t, i18n } = useTranslation('parent')
  const updated = verification?.emailVerificationLastResendAt ?? verification?.emailVerifiedAt
  const items = [
    ['activation', getAccountStateLabel(verification?.accountActivationStatus, t)],
    ['recovery', getAccountStateLabel(verification?.supportRecoveryState, t)],
    ['resend', t(verification?.resendAllowed ? 'accountOps.evidence.resendAllowed' : 'accountOps.evidence.resendNotAvailable')],
    ['resendCount', String(verification?.emailVerificationResendCount ?? 0)],
    ['updated', formatMoment(updated, i18n.resolvedLanguage) ?? t('accountOps.evidence.noDate')],
  ] as const
  return (
    <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-3 px-4 py-3 sm:grid-cols-3" data-sign-in-details>
      {items.map(([key, value]) => (
        <div key={key}>
          <dt className="text-[13px] text-caption">{t(`accountOps.evidence.${key}`)}</dt>
          <dd className="m-0 text-[15px] text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function formatMoment(value: string | null | undefined, locale: string | undefined) {
  const date = value ? new Date(value) : null
  if (!date || Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(formattingLocale(locale), { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date)
}

function Children({ accounts }: { accounts: AccountOperationsChild[] }) {
  const { t } = useTranslation('parent')
  return (
    <Group title={t('accountOps.childOperations')}>
      {accounts.length === 0 && <GroupText>{t('accountOps.noChildLinkedYet')}</GroupText>}
      {accounts.map((child) => (
        <ChildAccountRow key={child.studentId} child={child} />
      ))}
    </Group>
  )
}

function ChildAccountRow({ child }: { child: AccountOperationsChild }) {
  const { t } = useTranslation('parent')
  const { usage } = child
  const verification = child.profile.verification ?? child.verification
  // The name over the email, or the email alone: never the same address twice (#790).
  const name = child.profile.name?.trim()
  const step = nextStep(verification, t)
  const unverified = needsVerification(verification)
  const link = child.binding.status === 'active' ? t('accountOps.linked') : getAccountStateLabel(child.binding.status, t)

  return (
    <div data-child-operations-row>
      <Row
        leading={{ kind: 'avatar', name: name || child.profile.email, tone: 'accent' }}
        title={name || child.profile.email}
        subtitle={
          <>
            {name && child.profile.email && <Wrapped>{child.profile.email}</Wrapped>}
            <Wrapped>
              <span>{link}</span>
              {' · '}
              <span>
                {usage
                  ? t('accountOps.usageUsed', { consumed: usage.consumed, limit: usage.limit })
                  : t('accountOps.usageUnavailable')}
              </span>
            </Wrapped>
            {/* Card 007: frozen. To unfreeze, restore the child's plan:
              * <Wrapped>{t('accountOps.plan')}: {formatStatus(child.entitlement?.effectivePlan)}</Wrapped> */}
            {unverified && <VerificationPill verification={verification} />}
            {step && <Wrapped className="mt-0.5 font-medium text-ink">{step}</Wrapped>}
          </>
        }
        trailing={unverified ? undefined : <VerificationPill verification={verification} />}
      />
    </div>
  )
}

function Usage({ usage, accounts }: { usage: AccountOperationsUsage[]; accounts: AccountOperationsChild[] }) {
  const { t, i18n } = useTranslation('parent')
  // Each row says whose usage it counts; with two children they were
  // otherwise indistinguishable (#340).
  const childName = (studentId: string) =>
    accounts.find((child) => child.studentId === studentId)?.profile.name || t('child')

  return (
    <Group title={t('accountOps.usageSummary')}>
      {usage.length === 0 && <GroupText>{t('accountOps.noUsage')}</GroupText>}
      {usage.map((item) => {
        const note = getParentUsageNote(item, t)
        return (
          <div key={`${item.studentId}-${item.quotaPeriod}-${item.action}`} data-usage-row>
            <Row
              title={childName(item.studentId)}
              subtitle={
                <>
                  <Wrapped>
                    <span>{getUsageActionLabel(item.action, t)}</span>
                    {' · '}
                    <span>{getQuotaPeriodLabel(item.quotaPeriod, t, i18n.language)}</span>
                  </Wrapped>
                  <Wrapped>{t('accountOps.consumedOfLimit', { consumed: item.consumed, limit: item.limit })}</Wrapped>
                  {/* In a parent's words, never the operator's (#790). */}
                  {note && (
                    <Wrapped>
                      <span data-usage-note>{note}</span>
                    </Wrapped>
                  )}
                  {item.supportAction && item.supportAction !== 'none' && (
                    <Wrapped>{getUsageSupportActionLabel(item.supportAction, t)}</Wrapped>
                  )}
                </>
              }
              trailing={
                <span className="flex flex-col items-end gap-1.5">
                  <span className="font-medium text-ink">{t('accountOps.remaining', { count: item.remaining })}</span>
                  {item.unreconciled && <Pill tone="neutral">{t('accountOps.reconciling')}</Pill>}
                </span>
              }
            />
          </div>
        )
      })}
    </Group>
  )
}
