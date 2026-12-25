/* What the ground of a constellation says without words, for the help star's dialog (#859). */
import { useTranslation } from 'react-i18next'

const LINES = ['places', 'gold', 'road', 'sea', 'free', 'keys'] as const

export function SurfaceLegend() {
  const { t } = useTranslation('starmap')
  return (
    <ul data-surface-legend className="m-0 flex list-none flex-col gap-2 p-0 t-label text-[color:var(--on-sky-text-body)]">
      {LINES.map((line) => (
        <li key={line}>{t(`ground.legend.${line}`)}</li>
      ))}
    </ul>
  )
}
