/*
 * One knowledge point's questions that have come back round.
 *
 * Its star says "review N"; this is where those N are. The server selects by
 * knowledge point before it cuts a page (stoa-backend#70), so the count on
 * the star and the number that open here are the same number — which they
 * were not when the page took whatever was due first across the whole sky.
 */
import { useTranslation } from 'react-i18next'
import { useLocation, useParams } from 'react-router-dom'
import { PageContainer } from '@/components/common/PageContainer'
import { ReviewSession } from '@/components/practice/ReviewSession'
import { reviewReturnPath } from '@/features/starmap/view/reviewReturn'
import { SkyBackLink } from '@/components/shell/TopBar'
import { AppLayout } from '@/layouts/AppLayout'
import { getSubjectLabel } from '@/lib/displayLabels'

/** The star's subject, from the map path it was opened at (`/map/<subject>/...`). */
function subjectOfStarPath(path: string): string | null {
  const segment = path.split('?')[0].split('/')[2]
  return segment ? decodeURIComponent(segment) : null
}

export function ReviewPage() {
  const { t } = useTranslation(['practice', 'chat', 'starmap'])
  const { unitId } = useParams<{ unitId: string }>()
  // Back to the star the review was opened from (#411), named by its subject;
  // the galaxy when the page was reached some other way (card 136).
  const star = reviewReturnPath(useLocation().state)
  const subject = star ? getSubjectLabel(subjectOfStarPath(star), t) : ''
  const back = star
    ? { to: star, label: subject || t('review.backToMap') }
    : { to: '/', label: t('starmap:shell136.galaxy') }

  // Inside the app shell like every other student page: it stood alone, with
  // no bar, no bell and no account menu (app.stoaedu.ch, 2026-10-10).
  //
  // And on the sky, like everything else the student walks through (#125): a
  // star says "review N", and following it landed on a white page. The shell
  // paints the page area dark; the wrapper below is what the token remap in
  // brand-tokens.css selects, so the header, the cards, the options, the
  // fields and the feedback all read their sky values from one rule.
  return (
    <AppLayout surface="sky">
      <div data-surface="sky" data-review-surface>
        <PageContainer className="space-y-6 px-0 py-0 sm:px-6 lg:px-8">
          <SkyBackLink to={back.to} label={back.label} />
          <header className="flex min-w-0 flex-col gap-1.5">
            <p className="t-eyebrow m-0">{t('review.eyebrow')}</p>
            <h1 className="t-display t-name m-0">{t('review.title')}</h1>
            <p className="t-body m-0 max-w-2xl">{t('review.description')}</p>
          </header>
          <ReviewSession unitId={unitId} />
        </PageContainer>
      </div>
    </AppLayout>
  )
}
