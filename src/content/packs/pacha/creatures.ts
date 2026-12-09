/** Pacha's creatures and their drops. Pure data; only `import type` from the registries. */
import type { EnemyDef } from '../../enemies';
import type { DropTable } from '../../loot';
import type { SpellElement } from '../../spells';

export const PACHA_CREATURES: Record<string, EnemyDef> = {};
/** Each creature's element (null is neutral); every id in PACHA_CREATURES needs one. */
export const PACHA_CREATURE_ELEMENTS: Record<string, SpellElement | null> = {};
export const PACHA_CREATURE_SIZES: Record<string, number> = {};
export const PACHA_CREATURE_AI_STYLES: Record<string, string> = {};
export const PACHA_CREATURE_DROPS: Record<string, DropTable> = {};
