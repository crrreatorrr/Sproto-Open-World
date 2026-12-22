/**
 * Where each foot strikes the ground in the locomotion loops, as phases of the loop (0..1), for
 * footsteps (docs/audio/SOUND_ARCHITECTURE.md §3.12; `Animator.locomotionPhase`). Measured from
 * the foot bones of the class GLBs by `tools/measure-foot-contacts.ts` (heel strike: the ankle
 * coming down through 15% of its height range); re-run it by hand after a locomotion clip changes.
 * Pure data: no three.
 */

/** The gait loops' contacts per body model (`PlayerView.body`), sorted by phase. */
export const BODY_FOOT_CONTACTS: Readonly<Record<string, Readonly<Record<string, readonly number[]>>>> = {
  player: { walk: [0.432, 0.932], run: [0.409, 0.907], run_back: [0.404, 0.906], strafe_l: [0.385, 0.911], strafe_r: [0.406, 0.885] },
  player_soldier: { walk: [0.435, 0.932], run: [0.408, 0.907], run_back: [0.406, 0.907], strafe_l: [0.4, 0.897], strafe_r: [0.402, 0.896] },
  player_pepe: { walk: [0.433, 0.93], run: [0.406, 0.906], run_back: [0.406, 0.908], strafe_l: [0.398, 0.896], strafe_r: [0.396, 0.899] },
  player_pepe_warrior: { walk: [0.434, 0.934], run: [0.409, 0.91], run_back: [0.412, 0.914], strafe_l: [0.404, 0.903], strafe_r: [0.402, 0.904] },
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
