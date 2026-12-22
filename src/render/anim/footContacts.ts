/**
 * Where each foot strikes the ground in the locomotion loops, as phases of the loop (0..1), for
 * footsteps (docs/audio/SOUND_ARCHITECTURE.md §3.12; `Animator.locomotionPhase`). Measured from
 * the foot bones of the class GLBs by `tools/measure-foot-contacts.ts` (heel strike: the ankle
 * coming down through 15% of its height range); re-run it by hand after a locomotion clip changes.
 * Pure data: no three.
 */

/** The gait loops' contacts per body model (`PlayerView.body`), sorted by phase. */
export const BODY_FOOT_CONTACTS: Readonly<Record<string, Readonly<Record<string, readonly number[]>>>> = {
  player: { walk: [0.48, 0.979], run: [0.469, 0.967], run_back: [0.46, 0.961], strafe_l: [0.454, 0.96], strafe_r: [0.46, 0.952] },
  player_soldier: { walk: [0.476, 0.974], run: [0.468, 0.967], run_back: [0.463, 0.963], strafe_l: [0.464, 0.958], strafe_r: [0.46, 0.961] },
  player_pepe: { walk: [0.476, 0.974], run: [0.468, 0.966], run_back: [0.463, 0.964], strafe_l: [0.463, 0.958], strafe_r: [0.458, 0.964] },
  player_pepe_warrior: { walk: [0.475, 0.974], run: [0.471, 0.97], run_back: [0.466, 0.966], strafe_l: [0.467, 0.959], strafe_r: [0.46, 0.967] },
};

/** The Wizard's (player.glb) contacts: the default for a body with no row of its own. */
export const FOOT_CONTACTS: Readonly<Record<string, readonly number[]>> = BODY_FOOT_CONTACTS.player;

/** The contacts of `clip` on `body`, falling back to the Wizard's, or none for a clip with no feet. */
export function footContacts(clip: string, body?: string): readonly number[] {
  return (body !== undefined ? BODY_FOOT_CONTACTS[body]?.[clip] : undefined) ?? FOOT_CONTACTS[clip] ?? [];
}

/**
 * The contacts crossed going from phase `from` to phase `to` in a looping clip (forward only; a
 * wrap past 1 counts the contacts on both sides). Half-open: (from, to].
 */
export function contactsCrossed(contacts: readonly number[], from: number, to: number): number {
  if (to === from) return 0;
  let n = 0;
  if (to > from) {
    for (const c of contacts) if (c > from && c <= to) n++;
  } else {
    for (const c of contacts) if (c > from || c <= to) n++;
  }
  return n;
}
