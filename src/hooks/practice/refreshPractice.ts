import { matchQuery, type QueryClient } from '@tanstack/react-query'
import { practiceQueryKeys } from '@/services/practice/practiceQueryKeys'

/**
 * Read again every practice query the student's work may have moved. Not the
 * curriculum catalog: it is about 1 MB and says nothing of the student, so
 * finishing a lesson changes none of it (stoa-backend#844).
 */
export function refreshPractice(queryClient: QueryClient) {
  return queryClient.invalidateQueries({
    queryKey: practiceQueryKeys.all,
    predicate: (query) => !matchQuery({ queryKey: practiceQueryKeys.curriculumCatalogAll() }, query),
  })
}
