import { registerExpansion } from '../../src/content/expansionRegistry';

/**
 * The game loads the expansion packs after Play (src/app/expansion.ts). Tests see the whole game,
 * so every test file starts with them registered. A test that needs the base game alone re-imports
 * the registries after `vi.resetModules()` (tests/content/expansion-packs.test.ts).
 */
registerExpansion();
