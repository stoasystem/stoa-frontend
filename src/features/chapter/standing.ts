import type { TFunction } from 'i18next'
import type { Chapter } from '@/features/chapter/useChapter'

/** What is left to do, in one sentence: what the sky says of the point, and only the lessons when it cannot be read (#342). */
export function standingOf(t: TFunction<'chapter'>, { star, done, total }: Pick<Chapter, 'star' | 'done' | 'total'>): string {
  const remaining = Math.max(0, total - done)
  if (star?.state === 'lit') return t('chapter.lit')
  if (star && star.unmetExercises > 0) return t('chapter.unmet', { count: star.unmetExercises })
  return remaining > 0 ? t('chapter.toGo', { count: remaining }) : t('chapter.allDone')
}
