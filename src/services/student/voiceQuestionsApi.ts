import { ApiError, httpClient } from '@/services/api/httpClient'
import { VOICE_FAILURE_CODES, VoiceFailure, type VoiceFailureKind } from '@/lib/voiceRecording'

/** Whether this student may ask by voice: off until they or a linked parent turn it on (#697, stoa-backend#722). */
export type StudentVoiceQuestions = { allowed: boolean }

export async function getMyVoiceQuestions() {
  const response = await httpClient.get<StudentVoiceQuestions>('/students/me/voice-questions')
  return response.data
}

/** The student turns it on or off for themselves (stoa-backend#722); what the server answers stands. */
export async function setMyVoiceQuestions(allowed: boolean) {
  const response = await httpClient.put<StudentVoiceQuestions>('/students/me/voice-questions', { allowed })
  return response.data
}

/*
 * Far longer than the backend can take: the gateway ends the request within
 * 30 seconds, and 20 seconds of speech take about 21 to come back as text
 * (stoa-backend#732). Until then the child sees "turning it into text" and can
 * stop waiting by typing.
 */
const TRANSCRIPTION_TIMEOUT_MS = 90_000

/**
 * What the child said, as text. The request body is the recording itself,
 * declared with the type the recorder made it in (the backend checks the
 * declared type against the bytes). Any refusal comes back as a
 * `VoiceFailure` with its kind.
 */
export async function transcribeVoiceQuestion(recording: Blob, signal?: AbortSignal): Promise<string> {
  try {
    const response = await httpClient.post<{ text: string }>(
      '/students/me/voice-questions/transcriptions',
      recording,
      { headers: { 'Content-Type': recording.type }, timeout: TRANSCRIPTION_TIMEOUT_MS, signal },
    )
    return typeof response.data?.text === 'string' ? response.data.text : ''
  } catch (error) {
    throw new VoiceFailure(voiceFailureOf(error))
  }
}

/** The kind of a refused transcription, by the backend's code first, then its status. */
export function voiceFailureOf(error: unknown): VoiceFailureKind {
  if (error instanceof VoiceFailure) return error.kind
  if (!(error instanceof ApiError)) return 'failed'
  const known = error.code ? VOICE_FAILURE_CODES[error.code] : undefined
  if (known) return known
  if (error.status === undefined) return 'offline'
  if (error.status === 503 || error.status === 502 || error.status === 504 || error.status === 429) return 'unavailable'
  if (error.status === 415) return 'unsupported'
  if (error.status === 413) return 'tooLarge'
  return 'failed'
}
