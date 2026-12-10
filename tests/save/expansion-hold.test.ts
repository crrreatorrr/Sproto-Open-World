import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SaveFile } from '../../src/save/schema';

/**
 * The expansion packs load after Play (src/app/expansion.ts). Before then, a save naming one of their
 * ids must come through the title's load (and any write back to disk or the cloud) whole, and a world
 * started from it must wait for the packs. Each test runs in a fresh module graph: the base game alone,
 * as it is before the packs load. Its own "pack" content is put in by hand, standing in for a pack.
 */
type Raw = Record<string, unknown> & { player: Record<string, unknown>; world: Record<string, unknown> };
const v7 = (): Raw => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v7.json'), 'utf8'));

/** A save holding a pack's staff (worn, on the bar), a pack quest in progress and tracked. */
function packSave(): Raw {
  const s = v7();
  const p = s.player as Record<string, unknown> & { inventory: Record<string, number>; equipment: Record<string, string | null>; quests: Record<string, unknown> };
  p.inventory.staff_packwood = 1;
  p.equipment.staff = 'staff_packwood';
  p.weapons = ['staff_packwood', 'gun_mg', null, null];
  p.quests.q_pack_errand = { status: 'active', step: 1, progress: [2] };
  p.tracked = 'q_pack_errand';
  return s;
}

async function base() {
  const migrations = await import('../../src/save/migrations');
  const hold = await import('../../src/save/expansionHold');
  const state = await import('../../src/content/expansionState');
  const { ITEMS } = await import('../../src/content/items');
  const { QUESTS } = await import('../../src/content/quests');
  return { ...migrations, ...hold, ...state, ITEMS, QUESTS };
}

describe('saves before the expansion loads', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.resetModules());

  it('a save naming pack ids loads whole, and needs the expansion before play', async () => {
    const m = await base();
    expect(m.isExpansionRegistered()).toBe(false);
    const s = m.migrate(packSave());
    expect(s.player.inventory.staff_packwood).toBe(1);
    expect(s.player.equipment.staff).toBe('staff_packwood');
    expect(s.player.weapons).toEqual(['staff_packwood', 'gun_mg', null, null]);
    expect(s.player.quests.q_pack_errand).toEqual({ status: 'active', step: 1, progress: [2] });
    expect(s.player.tracked).toBe('q_pack_errand');
    expect(s.player.attuned).toEqual(['bolt', 'blast', 'frostNova']);
    // As the title writes it back (disk file, cloud): nothing is lost on the way round.
    expect(m.migrate(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(m.saveNeedsExpansion(s)).toBe(true);
  });

  it('once the packs are in, the same save migrates in full and keeps what they define', async () => {
    const m = await base();
    const held = m.migrate(packSave());
    // Stand-ins for a pack's staff and quest, as registerExpansion would merge them.
    m.ITEMS.staff_packwood = { ...m.ITEMS.staff_sproto, id: 'staff_packwood' };
    m.QUESTS.q_pack_errand = {
      ...m.QUESTS.q_wake_up,
      id: 'q_pack_errand',
      steps: [m.QUESTS.q_wake_up.steps[0], { id: 'two', text: 'Two.', objectives: [{ kind: 'kill', enemy: 'grunt', count: 3 }] }],
    } as (typeof m.QUESTS)[string];
    m.markExpansionRegistered();
    expect(m.saveNeedsExpansion(held)).toBe(false);
    const s = m.migrate(held);
    expect(s.player.inventory.staff_packwood).toBe(1);
    expect(s.player.equipment.staff).toBe('staff_packwood');
    expect(s.player.quests.q_pack_errand).toEqual({ status: 'active', step: 1, progress: [2] });
    expect(s.player.tracked).toBe('q_pack_errand');
  });

  it("a save that knows one of Pacha's spells loads whole, and needs the expansion before play", async () => {
    const m = await base();
    const { SPELLS } = await import('../../src/content/spells');
    const raw = v7();
    const p = raw.player as Record<string, unknown> & { spells: string[]; loadout: (string | null)[]; attuned: string[] };
    p.spells = [...p.spells, 'starfall'];
    p.loadout = [p.loadout[0], p.loadout[1], p.loadout[2], 'starfall'];
    p.attuned = [...p.attuned, 'starfall'];
    const s = m.migrate(raw);
    expect(s.player.spells).toContain('starfall');
    expect(s.player.loadout[3]).toBe('starfall');
    expect(s.player.attuned).toContain('starfall');
    expect(m.migrate(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(m.saveNeedsExpansion(s)).toBe(true);
    // Once the packs are in (a stand-in for Pacha's spell), it plays on, spell and all.
    (SPELLS as Record<string, unknown>).starfall = { ...SPELLS.bolt, id: 'starfall', slot: 4 };
    m.markExpansionRegistered();
    expect(m.saveNeedsExpansion(s)).toBe(false);
    const after = m.migrate(s);
    expect(after.player.spells).toContain('starfall');
    expect(after.player.attuned).toContain('starfall');
  });

  it('after registration, a spell nobody defines makes the save fail as before', async () => {
    const m = await base();
    m.markExpansionRegistered();
    const raw = v7();
    (raw.player as { spells: string[] }).spells.push('no_such_spell');
    expect(() => m.migrate(raw)).toThrow();
  });

  it('after registration, ids nobody defines are let go as before', async () => {
    const m = await base();
    m.markExpansionRegistered();
    const s = m.migrate(packSave());
    expect(s.player.inventory.staff_packwood).toBeUndefined();
    expect(s.player.equipment.staff).toBe('staff_sproto');
    expect(s.player.quests.q_pack_errand).toBeUndefined();
    expect(s.player.tracked).toBeNull();
  });

  it('a base save starts at once, unless it wakes in a region the expansion fills', async () => {
    const m = await base();
    const at = (shrine: string | null): SaveFile => {
      const s = v7();
      (s.player as Record<string, unknown>).lastShrine = shrine;
      return m.migrate(s);
    };
    expect(m.saveNeedsExpansion(at('shrine_first_light'))).toBe(false);
    expect(m.saveNeedsExpansion(at(null))).toBe(false);
    // A shrine of the base network out in Bellmere: its region is the expansion's.
    const { WORLD_CONTENT } = await import('../../src/content/world/worldContent');
    const { regionAt } = await import('../../src/content/world/regions');
    const bellmere = WORLD_CONTENT.shrines.find((x) => regionAt(x.pos[0], x.pos[2]).id === 'town');
    expect(bellmere, 'a base shrine in Bellmere').toBeDefined();
    expect(m.saveNeedsExpansion(at(bellmere!.id))).toBe(true);
    // A shrine the base world doesn't have may be a pack's.
    expect(m.saveNeedsExpansion(at('shrine_pack_glade'))).toBe(true);
    // A dungeon page's own shrine is the dungeon's, not the expansion's.
    const { DUNGEON_LIST } = await import('../../src/content/dungeons/catalog');
    expect(m.saveNeedsExpansion(at(DUNGEON_LIST[0].shrines[0].id))).toBe(false);
  });

  it('the tonic limit counts the charms the expansion adds once loaded', async () => {
    const m = await base();
    const before = m.SAVE_LIMITS.tonics;
    m.ITEMS.charm_pack_flask = { ...m.ITEMS.charm_second_wind, id: 'charm_pack_flask', charm: { ...m.ITEMS.charm_second_wind.charm!, tonicCharges: 9 } };
    expect(m.SAVE_LIMITS.tonics).toBeGreaterThan(before);
  });
});
