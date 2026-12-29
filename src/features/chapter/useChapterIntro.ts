import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { markShown, shownBefore } from '@/features/starmap/onboarding/shownOnce'
import { useKnowledgeMapQuery } from '@/hooks/practice/useKnowledgeMapQuery'
import { useAuthStore } from '@/store/authStore'

/** Murmi's line, and what remembers that it was heeded. */
export type ChapterIntro = { line: string; done: () => void }

/**
 * Murmi's line on a student's first chapter: "finish these stops and the star
 * lights up", on the stop to go on from, until the student clicks that stop
 * (remembered per account, `shownOnce.ts`). Only for a student with no star lit
 * anywhere yet, on a chapter not started (`open`): a student who knew the page
 * before is not told it.
 */
export function useChapterIntro(open: boolean): ChapterIntro | null {
  const { t } = useTranslation('chapter')
  const ownerId = useAuthStore((state) => (state.user?.role === 'student' ? state.user.id : null))
  const sky = useKnowledgeMapQuery().data
  const [done, setDone] = useState(() => ownerId === null || shownBefore('chapterIntro', ownerId))
  const firstTime = sky !== undefined && sky.stars.length > 0 && sky.stars.every((star) => star.state !== 'lit')
  const finish = useCallback(() => {
    if (ownerId !== null) markShown('chapterIntro', ownerId)
    setDone(true)
  }, [ownerId])
  return open && !done && ownerId !== null && firstTime ? { line: t('chapter.firstVisit'), done: finish } : null
}
