import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getChildVoiceQuestions, setChildVoiceQuestions } from '@/services/parent/parentApi'
import { parentQueryKeys } from '@/services/parent/parentQueryKeys'

/**
 * Whether this child may ask by voice (#697): off until the child or a linked
 * parent turns it on. With `enabled: false` it reads nothing and answers only
 * what is already known.
 */
export function useChildVoiceQuestionsQuery(childId: string | undefined, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: parentQueryKeys.childVoiceQuestions(childId ?? ''),
    queryFn: () => getChildVoiceQuestions(childId ?? ''),
    enabled: enabled && Boolean(childId),
  })
}

/** Turn it on or off; what the server answers stands, also who changed it and when. */
export function useSetChildVoiceQuestionsMutation(childId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (allowed: boolean) => setChildVoiceQuestions(childId ?? '', allowed),
    onSuccess: (saved) => {
      queryClient.setQueryData(parentQueryKeys.childVoiceQuestions(childId ?? ''), saved)
    },
  })
}
