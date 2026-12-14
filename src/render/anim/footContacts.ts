/**
 * Where each foot strikes the ground in the locomotion loops, as phases of the loop (0..1), for
 * footsteps (docs/audio/SOUND_ARCHITECTURE.md §3.12; `Animator.locomotionPhase`). Measured from
 * the foot bones of the class GLBs by `tools/measure-foot-contacts.ts` (heel strike: the ankle
 * coming down through 15% of its height range); re-run it by hand after a locomotion clip changes.
 * Pure data: no three.
 */

/** The run loops' contacts per body model (`PlayerView.body`), left foot first in the measurement. */
export const BODY_FOOT_CONTACTS: Readonly<Record<string, Readonly<Record<string, readonly number[]>>>> = {
  player: { run: [0.253, 0.704], run_back: [0.318, 0.883], strafe_l: [0.435, 0.924], strafe_r: [0.439, 0.923] },
  player_soldier: { run: [0.252, 0.621], run_back: [0.407, 0.998], strafe_l: [0.383, 0.896], strafe_r: [0.387, 0.882] },
  player_pepe: { run: [0.258, 0.731], run_back: [0.292, 0.866], strafe_l: [0.478, 0.903], strafe_r: [0.486, 0.897] },
  player_pepe_warrior: { run: [0.263, 0.724], run_back: [0.291, 0.872], strafe_l: [0.479, 0.901], strafe_r: [0.49, 0.898] },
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
