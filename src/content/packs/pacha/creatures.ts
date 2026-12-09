/** Pacha's creatures and their drops. Pure data; only `import type` from the registries. */
import type { EnemyDef } from '../../enemies';
import type { DropTable } from '../../loot';

export const PACHA_CREATURES: Record<string, EnemyDef> = {};
export const PACHA_CREATURE_DROPS: Record<string, DropTable> = {};
