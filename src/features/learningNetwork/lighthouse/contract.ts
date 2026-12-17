/*
 * The lighthouse chat's contract (#834, stoa-backend#756), and the lighthouse
 * field's (stoa-backend#757).
 *
 * PROVISIONAL. The chat endpoint is not built yet: these types are what this
 * client proposes, written from #756, so the backend can build to match (the
 * same text is in the PR and in the hand-over note `834-murmi.md`). When #756
 * lands, its `docs/api/openapi.json` replaces this file, not the other way
 * round.
 *
 *   POST /students/me/lighthouse-chat
 *     request   {subjectId, locale, messages: [{role: 'murmi' | 'student', text}]}
 *               The whole conversation so far, Murmi's fixed first line
 *               included, the student's newest line last. The server keeps no
 *               conversation; nothing personal is asked or sent.
 *     200       {reply, suggestions: [{targetId, kind: 'zone' | 'horizon', why}]}
 *               `suggestions` empty while Murmi asks back, 1-2 when it
 *               recommends. The server builds the candidate list itself
 *               (zones and horizon chapters outside the student's view, not
 *               lit, not already lighthouses) and drops any id the model gives
 *               that is not on it.
 *     429       detail.code `lighthouse_chat_quota_exceeded` -- counted apart
 *               from Ask's quota.
 *     502       detail.code `lighthouse_chat_model_failed` -- the model failed,
 *               timed out or answered in the wrong shape.
 *
 *   PATCH /students/me/profile  {lighthouses: string[]}   (stoa-backend#757)
 *     The whole list, at most two; `[]` clears it. 422 with
 *     `lighthouse_limit_exceeded` or `lighthouse_target_unknown`.
 *
 * Murmi's first line is fixed text in the client and costs no model call.
 * Every text the model wrote (`reply`, `why`) is plain text: it is rendered as
 * a React text node, never as HTML, and clipped here.
 */

/** At most this many lighthouses (ADR 0008 decision 6, stoa-backend#757). */
export const LIGHTHOUSE_MAX = 2
/** The longest line a student may send. */
export const STUDENT_TEXT_MAX = 200
/** Clip what the model wrote, whatever the server sends. */
export const REPLY_MAX = 300
export const WHY_MAX = 160
/** The most messages sent back with a request (the oldest go first). */
export const HISTORY_MAX = 20

export const CHAT_PATH = '/students/me/lighthouse-chat'
export const QUOTA_CODE = 'lighthouse_chat_quota_exceeded'
export const MODEL_FAILED_CODE = 'lighthouse_chat_model_failed'
export const LIMIT_CODE = 'lighthouse_limit_exceeded'
export const UNKNOWN_TARGET_CODE = 'lighthouse_target_unknown'

export type ChatRole = 'murmi' | 'student'
export type ChatLine = { role: ChatRole; text: string }

export type LighthouseChatRequest = {
  /** The subject whose network is open: a hint for the model, not a filter. */
  subjectId: string
  locale: string
  messages: ChatLine[]
}

export type LighthouseSuggestion = { targetId: string; kind: 'zone' | 'horizon'; why: string }

export type LighthouseChatResponse = { reply: string; suggestions: LighthouseSuggestion[] }

/** What the client makes of one request: never thrown, always one of these. */
export type ChatOutcome =
  | { kind: 'reply'; reply: string; suggestions: LighthouseSuggestion[] }
  | { kind: 'over_quota' }
  | { kind: 'failed' }

export type SaveOutcome =
  | { kind: 'saved'; lighthouses: string[] }
  | { kind: 'limit' }
  | { kind: 'unknown_target' }
  | { kind: 'failed' }

function clip(text: string, max: number): string {
  const trimmed = text.trim()
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Reads a 200 body defensively. A body without a text reply is a failure;
 * suggestions are kept only when their id is one of `candidates` (the
 * client's own list: a second check after the server's), once each, two at
 * most.
 */
export function readChatResponse(body: unknown, candidates: ReadonlySet<string>): ChatOutcome {
  if (!isRecord(body) || typeof body.reply !== 'string') return { kind: 'failed' }
  const reply = clip(body.reply, REPLY_MAX)
  if (!reply) return { kind: 'failed' }
  const suggestions: LighthouseSuggestion[] = []
  const raw = Array.isArray(body.suggestions) ? body.suggestions : []
  for (const item of raw) {
    if (!isRecord(item) || typeof item.targetId !== 'string') continue
    const targetId = item.targetId
    if (!candidates.has(targetId) || suggestions.some((kept) => kept.targetId === targetId)) continue
    suggestions.push({
      targetId,
      kind: item.kind === 'horizon' ? 'horizon' : 'zone',
      why: typeof item.why === 'string' ? clip(item.why, WHY_MAX) : '',
    })
    if (suggestions.length === LIGHTHOUSE_MAX) break
  }
  return { kind: 'reply', reply, suggestions }
}

/** The stored lighthouses as the profile gives them: strings, once each, two at most. */
export function lighthousesOf(profile: unknown): string[] {
  const list = isRecord(profile) && Array.isArray(profile.lighthouses) ? profile.lighthouses : []
  const out: string[] = []
  for (const id of list) {
    if (typeof id === 'string' && id && !out.includes(id)) out.push(id)
  }
  return out.slice(0, LIGHTHOUSE_MAX)
}
