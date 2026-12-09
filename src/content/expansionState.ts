/**
 * Whether the expansion packs' content has joined the shared tables yet, and where it lives. Tiny on
 * purpose: the base game reads it without pulling in a pack. The packs themselves load after Play in
 * their own chunk (src/app/expansion.ts → expansionRegistry.ts). Pure.
 */
import { regionAt } from './world/regions';
import { zoneAt } from './world/zones';

let registered = false;

/** True once `registerExpansion()` has merged every pack into the shared tables. */
export const isExpansionRegistered = (): boolean => registered;

/** For expansionRegistry.ts alone. */
export function markExpansionRegistered(): void {
  registered = true;
}

/**
 * The regions the expansion adds its own places to: the four overworld regions past Sproutvale, the
 * Veilfalls and Pacha. Sproutvale and the Rootdeep are the base game's (packs only add to them).
 */
const EXPANSION_REGIONS: ReadonlySet<string> = new Set(['town', 'zen', 'river', 'mountains', 'waterfalls']);

/** Whether this world point is in a region the expansion's content fills. */
export function inExpansionRegion(x: number, z: number): boolean {
  if (zoneAt(x, z) === 'pacha') return true;
  if (zoneAt(x, z) === 'rootdeep') return false;
  return EXPANSION_REGIONS.has(regionAt(x, z).id);
}
