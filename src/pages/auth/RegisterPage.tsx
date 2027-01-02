import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { SkyEntryButton } from '@/components/auth/SkyEntryParts'
import { skyLinkClass } from '@/components/auth/skyFields'
import { SkyEntrySplit } from '@/layouts/SkyEntryLayout'

/* Accounts are not opened here; the page says how to get one (#980 drew it on the sign-in page's sky). */
export function RegisterPage() {
  const { t } = useTranslation('auth')

  return (
    <SkyEntrySplit eyebrow={t('register.closed.eyebrow')} title={t('register.closed.title')}>
      <p className="mt-3 mb-0 text-[17px] leading-[1.45] text-[color:var(--on-sky-text-body)]">
        {t('register.closed.body')}
      </p>
      <ul className="mt-6 mb-0 list-none border-t border-[color:var(--sky-glass-border)] p-0 text-[15px] leading-[1.45] text-[color:var(--on-sky-text-body)]">
        <li className="border-b border-[color:var(--sky-glass-border)] py-3.5">{t('register.closed.studentParent')}</li>
        <li className="border-b border-[color:var(--sky-glass-border)] py-3.5">{t('register.closed.teacher')}</li>
      </ul>
      <p className="mt-4 mb-0 text-[15px] leading-[1.45] text-[color:var(--on-sky-text-body)]">
        {t('register.closed.contact')}{' '}
        <a className={skyLinkClass} href="mailto:info@stoaedu.ch">
          info@stoaedu.ch
        </a>
      </p>
      <div className="mt-7 space-y-1">
        <SkyEntryButton asChild>
          <Link to="/login">{t('register.closed.signInCta')}</Link>
        </SkyEntryButton>
        <p className="m-0 text-center text-[15px]">
          <Link className="inline-flex min-h-11 items-center text-[color:var(--on-sky-plain)] hover:opacity-70" to="/support">
            {t('register.closed.supportCta')}
          </Link>
        </p>
      </div>
    </SkyEntrySplit>
  )
}
