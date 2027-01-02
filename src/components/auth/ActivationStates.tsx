import { useEffect, useRef, type ReactNode } from 'react'
import { CircleCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { SkyNotice } from '@/components/auth/SkyEntryParts'
import { skyLinkClass } from '@/components/auth/skyFields'

/*
 * What an activation page shows once its form is gone (#980). Each takes the
 * focus the form had, which would otherwise go down with it to the page
 * (#409, WCAG 2.4.3).
 */

// Nothing typed into the form can help a link refused with one of these.
const DEAD_LINK_CODES: ReadonlySet<string> = new Set([
  'invitation_invalid',
  'invitation_expired',
  'invitation_already_used',
])

export function isDeadLink(code: string | undefined): boolean {
  return code !== undefined && DEAD_LINK_CODES.has(code)
}

/** The invitation went through. The sign-in button comes next after it. */
export function ActivationDone({ children }: { children: ReactNode }) {
  const sentence = useRef<HTMLSpanElement>(null)
  useEffect(() => sentence.current?.focus(), [])
  return (
    <p className="mt-3 mb-0 flex items-start gap-2.5 text-[17px] leading-[1.45] text-[color:var(--on-sky-text-body)]">
      <CircleCheck aria-hidden="true" size={22} strokeWidth={1.8} className="mt-px shrink-0 text-[color:var(--lit)]" />
      <span ref={sentence} tabIndex={-1}>{children}</span>
    </p>
  )
}

/** The link cannot be used: why, and how to get an account. `afterSubmit` when a form stood here. */
export function ActivationDeadLink({ afterSubmit, children }: { afterSubmit: boolean; children: ReactNode }) {
  const { t } = useTranslation('auth')
  const notice = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (afterSubmit) notice.current?.focus()
  }, [afterSubmit])
  return (
    <>
      <SkyNotice ref={notice} id="activation-dead-link" role="alert" tabIndex={-1}>{children}</SkyNotice>
      <p className="mt-6 mb-0 text-[15px]">
        <Link className={`${skyLinkClass} inline-flex min-h-11 items-center`} to="/register">
          {t('login.howToGetAccount', { context: 'formal' })}
        </Link>
      </p>
    </>
  )
}
