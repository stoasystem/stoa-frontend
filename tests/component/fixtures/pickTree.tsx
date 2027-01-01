import { render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { vi } from 'vitest'
import { DEMO_HORIZON_CHAPTERS, withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ConstellationTree } from '@/features/starmap/components/ConstellationTree'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'

type Props = Parameters<typeof ConstellationTree>[0]

/** A subject's tree as the page draws it for a ninth grader, in a window this wide. */
export function drawPickTree(subjectId: string, width: number, props: Partial<Props> = {}) {
  const tree = (subjectId: string, width: number, more: Partial<Props> = {}) => {
    const wide = width >= 768
    return (
      <I18nextProvider i18n={i18n}>
        <MapExtrasValue value={{ studentYear: 9, lighthouses: [], horizonChapters: DEMO_HORIZON_CHAPTERS, provided: false }}>
          <ConstellationTree
            map={projectStarMap(withDemoYears(demoKnowledgeMap(1000), 9), { subjectId, language: 'en' })}
            subjectId={subjectId}
            subjectName={subjectId}
            wide={wide}
            width={width}
            top={0}
            bottom={wide ? 580 : 468}
            reducedMotion
            onOpen={vi.fn()}
            onAcross={vi.fn()}
            {...props}
            {...more}
          />
        </MapExtrasValue>
      </I18nextProvider>
    )
  }
  const { rerender, unmount, container } = render(tree(subjectId, width))
  return { container, unmount, again: (subjectId: string, width: number, more: Partial<Props> = {}) => rerender(tree(subjectId, width, more)) }
}
