/*
 * The one seam between the lighthouse panel (#834) and the backend: the
 * Murmi chat (stoa-backend#756, not built yet) and saving the lighthouses
 * (stoa-backend#757, the profile's `lighthouses`). Same shape as Ask's seam
 * (`askServer.ts`): a React context whose default is the real server, so the
 * application mounts no provider; a test or the preview puts a fake in its
 * place (`fakeLighthouseServer.ts`).
 *
 * Neither function throws: every refusal, failure or odd body becomes an
 * outcome the panel can say plainly (`contract.ts`).
 */
import { createContext, useContext } from 'react'
import { queryClient } from '@/app/query/queryClient'
import {
  CHAT_PATH,
  LIMIT_CODE,
  lighthousesOf,
  QUOTA_CODE,
  readChatResponse,
  UNKNOWN_TARGET_CODE,
  type ChatOutcome,
  type LighthouseChatRequest,
  type SaveOutcome,
} from '@/features/learningNetwork/lighthouse/contract'
import { ApiError, httpClient } from '@/services/api/httpClient'
import { studentQueryKeys } from '@/services/student/studentQueryKeys'
import type { StudentProfile } from '@/types/student'

export type LighthouseServer = {
  /** One turn of the chat. `candidates`: the ids the client itself accepts back. */
  chat: (request: LighthouseChatRequest, candidates: ReadonlySet<string>, signal?: AbortSignal) => Promise<ChatOutcome>
  /** Stores the whole list (at most two). */
  save: (lighthouses: string[]) => Promise<SaveOutcome>
}

function codeOf(error: unknown): string | undefined {
  return error instanceof ApiError ? error.code : undefined
}

export const serverLighthouseServer: LighthouseServer = {
  async chat(request, candidates, signal) {
    try {
      const response = await httpClient.post<unknown>(CHAT_PATH, request, { signal })
      return readChatResponse(response.data, candidates)
    } catch (error) {
      if (codeOf(error) === QUOTA_CODE || (error instanceof ApiError && error.status === 429)) return { kind: 'over_quota' }
      return { kind: 'failed' }
    }
  },
  async save(lighthouses) {
    try {
      const response = await httpClient.patch<StudentProfile>('/students/me/profile', { lighthouses })
      const stored = lighthousesOf(response.data)
      // The profile everyone else reads holds the new list at once.
      queryClient.setQueryData<StudentProfile>(studentQueryKeys.profile(), (held) => held && { ...held, lighthouses: stored })
      return { kind: 'saved', lighthouses: stored }
    } catch (error) {
      const code = codeOf(error)
      if (code === LIMIT_CODE) return { kind: 'limit' }
      if (code === UNKNOWN_TARGET_CODE) return { kind: 'unknown_target' }
      return { kind: 'failed' }
    }
  },
}

const LighthouseServerContext = createContext<LighthouseServer>(serverLighthouseServer)

export const LighthouseServerProvider = LighthouseServerContext.Provider

export function useLighthouseServer(): LighthouseServer {
  return useContext(LighthouseServerContext)
}
