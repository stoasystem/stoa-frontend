import { useQuery } from '@tanstack/react-query'
import { getChildLearningProgress } from '@/services/parent/parentApi'
import { parentQueryKeys } from '@/services/parent/parentQueryKeys'

export function useChildLearningProgressQuery(childId: string | undefined) {
  return useQuery({
    queryKey: parentQueryKeys.childLearningProgress(childId ?? ''),
    queryFn: () => getChildLearningProgress(childId ?? ''),
    enabled: Boolean(childId),
  })
}
