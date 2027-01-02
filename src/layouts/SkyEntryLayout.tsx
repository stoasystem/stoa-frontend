import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { TOP_BAR, TOP_BAR_PHONE } from '@/components/base/sizes'
import { LanguageSwitcher } from '@/components/common/LanguageSwitcher'
import { StoaLogo } from '@/components/common/StoaLogo'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { stoaContactInfo } from '@/lib/brandContact'
import { LoginNebula } from '@/pages/login/LoginNebula'

/*
 * The frame of the sign-in page (#53), for every page a reader meets before
 * signing in: sign-in, activation, how to get an account, and the error pages
 * of a signed-out reader (#980). The whole page is a sky surface, so the sky
 * tokens exist everywhere inside it.
 */

// A quiet link (the footer) is caption white and turns white on hover.
const linkClass =
  'inline-flex min-h-11 items-center text-[color:var(--on-sky-text-caption)] hover:text-on-sky md:min-h-0'

/** The layout's own breakpoint (Tailwind `md`); the bar and logo follow it. */
const WIDE_ENTRY_QUERY = '(min-width: 768px)'

/*
 * While the page is up, the document behind it is the sky too, so an iOS
 * overscroll or a short window never shows the light ground at the edges.
 * The colour is read from the surface itself: --sky exists only inside it.
 */
function usePaintDocumentWithSky(surface: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const element = surface.current
    if (!element) return
    const sky = getComputedStyle(element).getPropertyValue('--sky').trim()
    if (!sky) return
    const targets = [document.documentElement, document.body]
    const before = targets.map((target) => target.style.backgroundColor)
    targets.forEach((target) => {
      target.style.backgroundColor = sky
    })
    return () => {
      targets.forEach((target, index) => {
        target.style.backgroundColor = before[index]
      })
    }
  }, [surface])
}

/** Bar, page, footer. The page brings its own `<main>`. */
export function SkyEntryLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation(['auth', 'common'])
  const bar = useMediaQuery(WIDE_ENTRY_QUERY) ? TOP_BAR : TOP_BAR_PHONE
  const surface = useRef<HTMLDivElement>(null)
  usePaintDocumentWithSky(surface)

  return (
    <div
      ref={surface}
      data-surface="sky"
      className="flex min-h-dvh flex-col bg-sky text-[color:var(--on-sky-text)]"
      style={{ fontFamily: 'var(--font-system)' }}
    >
      {/* Placement, top bar: 56 high with 20 at the sides; phone 44, 16 / 8. */}
      <header
        className="flex shrink-0 items-center gap-4 border-b border-[color:var(--sky-glass-border)] pr-2 pl-4 md:px-5"
        style={{ height: bar.height }}
      >
        <Link to="/" className="inline-flex min-h-11 shrink-0 items-center">
          <StoaLogo variant="light" height={bar.logo} />
        </Link>
        <p className="m-0 hidden flex-1 text-center text-[13px] leading-[1.3] text-[color:var(--on-sky-text-caption)] md:block">
          {t('auth:login.audience')}
        </p>
        <LanguageSwitcher variant="sky" className="ml-auto md:ml-0" />
      </header>

      {children}

      <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3 text-[12px] leading-[1.3] text-[color:var(--on-sky-text-caption)] md:px-5 md:py-4">
        <span className="py-2 md:py-0">{t('common:footer.copyright')}</span>
        <nav aria-label={t('common:footer.legal')} className="flex flex-wrap gap-x-4 gap-y-0">
          <Link className={linkClass} to="/support">
            {t('common:accountMenu.help')}
          </Link>
          <Link className={linkClass} to="/privacy">
            {t('common:navigation.privacy')}
          </Link>
          <Link className={linkClass} to="/terms">
            {t('common:navigation.terms')}
          </Link>
          <a className={linkClass} href={stoaContactInfo.homepageUrl}>
            {t('common:footer.backToHomepage')}
          </a>
        </nav>
      </footer>
    </div>
  )
}

/**
 * The page inside that frame for activation, /register (#980) and /unsubscribe: the text and
 * form on the left, the nebula on the right. The nebula holds still here, and
 * on a phone it is a small one above the heading, so the form starts high.
 *
 * `focusTitle` moves the focus to the title, for a page whose form just went
 * and whose title says what came of it (#409, WCAG 2.4.3).
 */
export function SkyEntrySplit({
  eyebrow,
  title,
  focusTitle = false,
  children,
}: {
  /** The small line above the title, where the page has one. */
  eyebrow?: string
  title: string
  focusTitle?: boolean
  children: ReactNode
}) {
  const { t } = useTranslation('auth')
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focusTitle) heading.current?.focus()
  }, [focusTitle])
  return (
    <SkyEntryLayout>
      <main className="mx-auto grid w-full max-w-[1120px] flex-1 content-start gap-10 px-4 pt-4 pb-10 md:grid-cols-[minmax(0,360px)_minmax(0,1fr)] md:content-center md:items-center md:gap-[clamp(48px,8vw,120px)] md:px-12 md:py-9">
        <section aria-labelledby="entry-title" className="w-full max-w-[420px] md:max-w-none">
          {eyebrow && (
            <p className="m-0 mb-3 text-[13px] leading-[1.3] font-medium tracking-[0.4px] text-[color:var(--on-sky-text-caption)] uppercase">
              {eyebrow}
            </p>
          )}
          <h1
            ref={heading}
            tabIndex={focusTitle ? -1 : undefined}
            id="entry-title"
            className="m-0 hyphens-auto break-words text-[color:var(--on-sky-text)]"
            style={{ font: 'var(--t-large)', letterSpacing: 'var(--t-large-tracking)' }}
          >
            {title}
          </h1>
          {children}
        </section>
        <div className="order-first -mb-6 flex justify-center md:order-none md:mb-0 md:flex-col md:items-stretch">
          <LoginNebula still className="w-[120px] shrink-0 md:mx-auto md:w-[min(360px,100%)]" />
          <p className="m-0 hidden border-[color:var(--sky-glass-border)] font-semibold text-[color:var(--on-sky-text-body)] md:mt-8 md:block md:border-t md:pt-6 md:text-[22px] md:leading-[1.25] md:tracking-[-0.3px]">
            {t('login.skyCaption')}
          </p>
        </div>
      </main>
    </SkyEntryLayout>
  )
}
