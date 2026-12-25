import { hasSections } from '@/features/ask/AskAnswerSections'
import type { StepPlaces } from '@/features/ask/stepsSeen'
import type { ChatMessage } from '@/types/chat'

/** The answer's steps, when it is whole and has something to go through one step at a time (#905). */
function stepsOf(message: ChatMessage): string[] | null {
  if (message.role !== 'assistant' || message.status === 'streaming' || message.status === 'failed') return null
  if (!hasSections(message.structured)) return null
  const { steps, answer } = message.structured
  if (!steps?.length) return null
  // One step and nothing after it: it is all there already.
  return steps.length > 1 || answer?.trim() ? steps : null
}

/** Which step of this answer is up, from 0, and of how many; `null` when it is shown whole. */
export function stepUp(message: ChatMessage, places: StepPlaces): { at: number; total: number; text: string } | null {
  const place = places[message.id]
  if (place === undefined) return null
  const steps = stepsOf(message)
  if (!steps) return null
  const at = Math.min(place, steps.length - 1)
  return { at, total: steps.length, text: steps[at] }
}

/**
 * The answer the student left at one of its steps to ask about it, when the
 * thread's newest message is what they got for that (#905): the way back to it
 * stands under the newest one. Asked about again, or in their own words, it is
 * still that answer; a new question answered with steps of its own is not.
 */
export function leftAtStep(messages: readonly ChatMessage[], places: StepPlaces): { underMessageId: string; messageId: string; at: number; text: string } | null {
  let index = messages.length - 1
  while (index >= 0 && messages[index].role === 'system') index -= 1
  const latest = messages[index]
  if (!latest || latest.role !== 'assistant' || latest.status === 'streaming' || latest.status === 'failed') return null
  if (stepUp(latest, places)) return null

  let ownSteps = stepsOf(latest) !== null
  for (index -= 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (message.role === 'student') {
      const about = message.quote?.source.part?.section === 'steps' ? message.quote.source.id : null
      if (about) {
        const asked = messages.findIndex((candidate) => candidate.id === about)
        if (asked >= 0 && asked < index) {
          index = asked + 1
          ownSteps = false
          continue
        }
      }
      if (ownSteps) return null
    } else if (message.role === 'assistant') {
      const up = stepUp(message, places)
      if (up) return { underMessageId: latest.id, messageId: message.id, at: up.at, text: up.text }
      ownSteps = stepsOf(message) !== null
    }
  }
  return null
}
