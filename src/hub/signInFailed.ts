/**
 * Why a page that began with a ticket, or with the visit of this tab, has no account. It imports nothing:
 * App says the last of these when the hub's own code is what did not load.
 * - `refused`: the hub said no, for example to a used ticket. Only a new sign-in helps.
 * - `no-answer`: nobody knows. The SDK has put the ticket back into the address, or keeps this tab's session.
 * - `not-loaded`: without the hub's code there is no Sign in button either.
 */
export type SignInFailure = 'refused' | 'no-answer' | 'not-loaded';

/** What the title and the pause menu say about it. `here`: this browser keeps the save. */
export function signInFailedText(why: SignInFailure, here: boolean): string {
  return [
    why === 'no-answer' ? 'The hub did not answer.' : 'The sign-in did not work.',
    here ? 'You are playing without your account: what you play now stays on this browser.'
      : 'You are playing without your account, and this browser keeps no progress: what you play now is lost when you leave.',
    why === 'not-loaded' ? 'Reload the page to try again.' : 'Sign in to try again.',
  ].join(' ');
}
