/*
 * The lighthouse chat's contract (#834; on the star map since 2026-12-17), as stoa-backend#756 settled it
 * (`756-contract.md`, branch claude/756-lighthouse-chat-9867ea, not merged),
 * and the lighthouse field's (stoa-backend#757). Local types until #756's
 * `docs/api/openapi.json` reaches main.
 *
 *   POST /students/me/lighthouse-chat
 *     request   {messages: [{role: 'murmi' | 'student', text}]}
 *               The whole conversation so far, oldest first, Murmi's own lines
 *               included; the server keeps none. At most 12, each 1-300
 *               characters; extra fields are refused (422). The language is
 *               the request's (`Accept-Language`). No student line = the
 *               server's opening line (this client keeps its own instead).
 *     200       {reply, recommendations: [{kind, id, subjectId, name, why}],
 *                source: 'opening' | 'no_candidates' | 'model'}
 *               0-2 recommendations; `id` is what the profile's `lighthouses`
 *               takes. `kind` is 'zone' today, 'horizon' once #754 lands:
 *               an unknown kind is tolerated. The server builds the candidate
 *               list (zones outside the view, not lit, not lighthouses) and
 *               drops anything else the model names.
 *     429       detail.code `lighthouse_chat_daily_limit` -- today's replies
 *               are used up (apart from Ask's); not retried.
 *     503       detail.code `lighthouse_chat_unavailable` -- the model or a
 *               read failed, nothing counted; the same turn may be sent again.
 *
 *   PATCH /students/me/profile  {lighthouses: string[]}   (stoa-backend#757)
 *     The whole list, at most two; `[]` clears it. 422 with
 *     `lighthouse_limit_exceeded` or `lighthouse_target_unknown`.
 *
 * Murmi's first line is fixed text in the client and costs no request.
 * Every text the model wrote (`reply`, `why`) is plain text: it is rendered as
 * a React text node, never as HTML, and clipped here as well.
 */

/** At most this many lighthouses (ADR 0008 decision 6, stoa-backend#757). */
export const LIGHTHOUSE_MAX = 2
/** The longest line a student may send. */
export const STUDENT_TEXT_MAX = 200
/** Clip what the model wrote, whatever the server sends. */
export const REPLY_MAX = 300
export const WHY_MAX = 160
/** The longest line the server takes (#756). */
export const LINE_MAX = 300
/** The most messages the server takes (#756); the oldest are left out. */
export const HISTORY_MAX = 12

export const CHAT_PATH = '/students/me/lighthouse-chat'
export const QUOTA_CODE = 'lighthouse_chat_daily_limit'
export const UNAVAILABLE_CODE = 'lighthouse_chat_unavailable'
export const LIMIT_CODE = 'lighthouse_limit_exceeded'
export const UNKNOWN_TARGET_CODE = 'lighthouse_target_unknown'

export type ChatRole = 'murmi' | 'student'
export type ChatLine = { role: ChatRole; text: string }

export type LighthouseChatRequest = { messages: ChatLine[] }

/** One recommendation as #756 sends it. */
export type LighthouseRecommendation = { kind: string; id: string; subjectId: string; name: string; why: string }

export type LighthouseChatResponse = {
  reply: string
  recommendations: LighthouseRecommendation[]
  source: 'opening' | 'no_candidates' | 'model'
}

/** A recommendation as the panel keeps it. */
export type LighthouseSuggestion = { targetId: string; kind: 'zone' | 'horizon'; why: string }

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
 * recommendations of any kind are kept only when their id is one of `candidates` (the
 * client's own list: a second check after the server's), once each, two at
 * most.
 */
export function readChatResponse(body: unknown, candidates: ReadonlySet<string>): ChatOutcome {
  if (!isRecord(body) || typeof body.reply !== 'string') return { kind: 'failed' }
  const reply = clip(body.reply, REPLY_MAX)
  if (!reply) return { kind: 'failed' }
  const suggestions: LighthouseSuggestion[] = []
  const raw = Array.isArray(body.recommendations) ? body.recommendations : []
  for (const item of raw) {
    if (!isRecord(item) || typeof item.id !== 'string') continue
    const targetId = item.id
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
