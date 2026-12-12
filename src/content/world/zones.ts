/**
 * The world's three zones by position: the overworld, the Rootdeep cave (x 4096 up to Pacha) and
 * Pacha (the square starting at x 5120). Pure data and functions, so the sim, render and UI agree.
 */
export type Zone = 'overworld' | 'rootdeep' | 'pacha';

/** World x of the cave's local x 0 (the cave sits east of Sproutvale, cell column 64). */
export const ROOTDEEP_X = 4096;

/** Pacha's south-west corner, and its side length in metres. */
export const PACHA_X = 5120;
export const PACHA_Z = 0;
export const PACHA_SIZE = 768;

export function zoneAt(x: number, z: number): Zone {
  if (x >= PACHA_X && x < PACHA_X + PACHA_SIZE && z >= PACHA_Z && z < PACHA_Z + PACHA_SIZE) return 'pacha';
  if (x >= ROOTDEEP_X && x < PACHA_X) return 'rootdeep';
  return 'overworld';
}

/**
 * The flag that opens the way to Pacha: The Deep Door's reward, the Dreamgate staying open in the
 * waking world (`packs/rootdeep.ts` DREAMGATE_OPEN_FLAG is this flag).
 */
export const PACHA_OPEN_FLAG = 'act1.done';

/**
 * Whether a player standing at `from` can get to `to` yet. The overworld and the Rootdeep (Hedge
 * North is always open) can always be walked to. Pacha waits for the Dreamgate, unless the player is
 * there already (the Waystone, a god's warp).
 */
export function zoneReachable(to: { x: number; z: number }, from: { x: number; z: number }, flags: Readonly<Record<string, number>>): boolean {
  if (zoneAt(to.x, to.z) !== 'pacha') return true;
  return zoneAt(from.x, from.z) === 'pacha' || (flags[PACHA_OPEN_FLAG] ?? 0) !== 0;
}
