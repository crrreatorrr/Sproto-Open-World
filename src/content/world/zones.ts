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
