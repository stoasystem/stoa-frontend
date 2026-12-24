import { useTranslation } from 'react-i18next'

/** `/` while it is still read which home it shows: the dark the home will be drawn on, and a word for a screen reader. */
export function SolarHomeLoading() {
  const { t } = useTranslation('starmap')
  return (
    <section data-solar-loading aria-busy="true" className="flex h-full min-h-0 w-full flex-1 items-center justify-center p-6">
      <span aria-hidden="true" className="block size-3 rounded-full bg-[color:var(--on-sky-text-caption)] opacity-60 motion-safe:animate-pulse" />
      <p role="status" className="sr-only">{t('loadingSky')}</p>
    </section>
  )
}
