/* What the ground of a constellation says without words, for the help star's dialog (#859). */
import { useTranslation } from 'react-i18next'

const LINES = ['places', 'gold', 'road', 'sea', 'free', 'keys'] as const
/** Of Saturn's map (`planetMap/`). */
const ISLAND_LINES = ['islands', 'learned', 'now', 'ahead', 'free', 'keys'] as const

export function SurfaceLegend({ islands = false }: { islands?: boolean }) {
  const { t } = useTranslation('starmap')
  return (
    <ul data-surface-legend className="m-0 flex list-none flex-col gap-2 p-0 t-label text-[color:var(--on-sky-text-body)]">
      {islands ? ISLAND_LINES.map((line) => <li key={line}>{t(`ground.map.legend.${line}`)}</li>) : LINES.map((line) => <li key={line}>{t(`ground.legend.${line}`)}</li>)}
    </ul>
  )
}
