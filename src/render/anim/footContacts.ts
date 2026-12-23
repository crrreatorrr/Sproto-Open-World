/**
 * Where each foot strikes the ground in the locomotion loops, as phases of the loop (0..1), for
 * footsteps (docs/audio/SOUND_ARCHITECTURE.md §3.12; `Animator.locomotionPhase`). Measured from
 * the foot bones of the class GLBs by `tools/measure-foot-contacts.ts` (heel strike: the ankle
 * coming down through 15% of its height range); re-run it by hand after a locomotion clip changes.
 * Pure data: no three.
 */

/** The gait loops' contacts per body model (`PlayerView.body`), sorted by phase. */
export const BODY_FOOT_CONTACTS: Readonly<Record<string, Readonly<Record<string, readonly number[]>>>> = {
  player: { walk: [0.447, 0.95], run: [0.437, 0.937], run_back: [0.469, 0.97], strafe_l: [0.484, 0.982], strafe_r: [0.482, 0.983] },
  player_soldier: { walk: [0.459, 0.958], run: [0.441, 0.941], run_back: [0.471, 0.972], strafe_l: [0.484, 0.982], strafe_r: [0.482, 0.984] },
  player_pepe: { walk: [0.456, 0.955], run: [0.433, 0.933], run_back: [0.471, 0.973], strafe_l: [0.483, 0.982], strafe_r: [0.482, 0.983] },
  player_pepe_warrior: { walk: [0.446, 0.95], run: [0.445, 0.946], run_back: [0.474, 0.976], strafe_l: [0.487, 0.983], strafe_r: [0.483, 0.986] },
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
