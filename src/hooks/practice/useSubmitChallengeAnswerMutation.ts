import { useEffect, useRef } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { submitChallengeAnswer } from '@/services/practice/practiceApi'
import { KNOWLEDGE_MAP_KEY } from '@/hooks/practice/useKnowledgeMapQuery'
import { practiceQueryKeys } from '@/services/practice/practiceQueryKeys'
import type { ChallengeAnswerRequest, KnowledgeMapResponse } from '@/types/practice'

/**
 * One answer, in a lesson or in the review: the one place that says what it
 * puts out of date (#922). A right one can light a small star and the
 * knowledge point, and any answer reschedules review, so the sky and the
 * review read again (#342) -- not the lesson itself, which is on screen.
 *
 * Of the sky, only the stars around the one being practised read again
 * (#503): the skeleton is marked stale and read when the map is back on
 * screen. A backend before stoa-backend#127 has no such stars and sends the
 * sky in full, which then reads again as before.
 *
 * `inReview`: the due list is what is on screen, so it is not read again; the
 * session drops it on leaving (#264).
 */
export function useSubmitChallengeAnswerMutation({ unitId, inReview = false }: { unitId?: string; inReview?: boolean } = {}) {
  const queryClient = useQueryClient()
  // A reply that lands after the student left may find the map back on
  // screen, its arrival read sent too early to have this answer.
  const left = useRef(false)
  useEffect(() => {
    left.current = false
    return () => {
      left.current = true
    }
  }, [])

  return useMutation({
    mutationFn: ({ challengeId, payload }: { challengeId: string; payload: ChallengeAnswerRequest }) =>
      submitChallengeAnswer(challengeId, payload),
    onSuccess: () => {
      const skeleton = queryClient.getQueryData<KnowledgeMapResponse>(KNOWLEDGE_MAP_KEY)?.view === 'skeleton'
      // Every neighbourhood is out of date, but only the one around this
      // point is read again, once, however many screens watch it.
      void queryClient.invalidateQueries({
        queryKey: practiceQueryKeys.knowledgeMapStarsAll(),
        refetchType: 'none',
      })
      // Without a point named (a review over all of them), the one the map is on.
      void queryClient.refetchQueries({
        queryKey: practiceQueryKeys.knowledgeMapStarsAll(),
        type: 'active',
        predicate: (query) => !unitId || query.queryKey[3] === unitId,
      })
      void queryClient.invalidateQueries({
        queryKey: KNOWLEDGE_MAP_KEY,
        exact: true,
        refetchType: skeleton && !left.current ? 'none' : 'active',
      })
      if (!inReview) void queryClient.invalidateQueries({ queryKey: [...practiceQueryKeys.all, 'review-due'] })
      void queryClient.invalidateQueries({ queryKey: practiceQueryKeys.reviewSummary() })
    },
  })
}
