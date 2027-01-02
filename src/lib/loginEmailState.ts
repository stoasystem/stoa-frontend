/*
 * What an activation page tells the sign-in page about the account it just
 * activated: that it is new, so the page does not say "welcome back" (#980),
 * and its address, if it has one, for the form to open with. Carried in the
 * navigation's state rather than the URL, so the address stays out of the
 * address bar, the history list and every log that records a URL (#626).
 *
 * The activation pages leave one when they send a newly activated account to
 * the sign-in: signing out the account the browser was still signed in as,
 * or straight to the form when it was signed in as nobody.
 */

export type ActivatedLoginState = { justActivated: true; loginEmail?: string }

/** The state that opens the sign-in page for an account just activated, on its address if it has one. */
export function activatedLoginState(email: string | undefined): ActivatedLoginState {
  const value = email?.trim()
  return value ? { justActivated: true, loginEmail: value } : { justActivated: true }
}

/** Whether a navigation's state says the account was just activated. */
export function justActivatedFromState(state: unknown): boolean {
  return (state as Partial<ActivatedLoginState> | null | undefined)?.justActivated === true
}

/** The address a navigation's state asks the sign-in form to open with, if any. */
export function loginEmailFromState(state: unknown): string | undefined {
  const value = (state as Partial<ActivatedLoginState> | null | undefined)?.loginEmail
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}
