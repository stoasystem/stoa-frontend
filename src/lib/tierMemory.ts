/*
 * The interface tier (ADR 0009) this browser last saw an account in, kept per
 * account like the last sky (#757, `lib/skyCache.ts`), so a reload draws the
 * right tier at once instead of waiting for the profile.
 *
 * The same rules as the sky's: the key names the account, and every entry goes
 * when this browser's tab signs out, or when a sign-in here replaces another
 * account's (ADR 0003; `lib/tabAccount.ts` calls both). An entry that does not
 * read as one is no memory; storage that refuses is none either.
 *
 * Only the tier is kept, not the year group it came from. `byGrade` says
 * whether the year group had a say when it was written: turning that rule on
 * (#900) makes the older entries no memory, or a primary student would be
 * drawn the secondary tier from one and then moved.
 */
const PREFIX = 'stoa.interface-tier.'

type Tier = 'simple' | 'full'

const keyFor = (accountId: string) => `${PREFIX}${accountId}`

/** The tier this account was last in, under the same rules; null when none is kept. */
export function readTier(accountId: string, byGrade: boolean): Tier | null {
  try {
    const entry = JSON.parse(localStorage.getItem(keyFor(accountId)) ?? 'null') as { tier?: unknown; byGrade?: unknown } | null
    return entry?.byGrade === byGrade && (entry.tier === 'simple' || entry.tier === 'full') ? entry.tier : null
  } catch {
    return null
  }
}

export function writeTier(accountId: string, tier: Tier, byGrade: boolean): void {
  try {
    localStorage.setItem(keyFor(accountId), JSON.stringify({ tier, byGrade }))
  } catch {
    // Storage refused or full: the next visit has no memory.
  }
}

/** Forget every account's tier but `keep`'s (signing out: every one). */
export function forgetTiers(keep?: string): void {
  try {
    const kept = keep === undefined ? null : keyFor(keep)
    const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
    for (const key of keys) if (key?.startsWith(PREFIX) && key !== kept) localStorage.removeItem(key)
  } catch {
    // Storage refused: it holds none either.
  }
}
