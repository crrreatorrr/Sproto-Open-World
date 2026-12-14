import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLAYER_MOVES } from '../../src/content/combat';
import { ENEMY_ELEMENTS } from '../../src/content/elements';
import { creatureModelFor } from '../../src/content/creatureModels';
import { ENEMIES, type PlaceholderShape } from '../../src/content/enemies';
import { ENEMY_SIZES } from '../../src/content/enemyScale';
import { EXPANSION_CONTENT } from '../../src/content/expansionRegistry';
import { ITEMS } from '../../src/content/items';
import { DROPS } from '../../src/content/loot';
import { AI_STYLES } from '../../src/content/packs/aiStyles';
import { PACHA_DROPS, PACHA_ENEMIES, PACHA_ITEMS, PACHA_REGION } from '../../src/content/packs/pacha';
import {
  PACHA_BOSS_IDS, PACHA_BOSS_TROPHIES, PACHA_CREATURE_AI_STYLES, PACHA_CREATURE_CAMPS, PACHA_CREATURE_ELEMENTS, PACHA_CREATURES, PACHA_LEVEL_BAND,
} from '../../src/content/packs/pacha/creatures';
import { PACHA_BOUNDS, PACHA_PLACES } from '../../src/content/packs/pacha/region';
import { SPELLS } from '../../src/content/spells';
import { decodeCellBin, sampleHeight } from '../../src/content/world/codec';
import { cellOf, type RegionManifest } from '../../src/content/world/format';
import { KCC } from '../../src/content/tuning';
import { computeDamage, type HitInfo } from '../../src/sim/combat/hits';
import { spellPower } from '../../src/sim/combat/spells';
import type { Entity } from '../../src/sim/entity';
import { combatWorld } from '../sim/combatHelpers';

/** Pacha's creatures and bosses (expansion plan §6.8, §10.7; P4). */

const ids = Object.keys(PACHA_CREATURES);
const bosses: readonly string[] = PACHA_BOSS_IDS;
const creatures = ids.filter((id) => !bosses.includes(id));
const SHAPES: readonly PlaceholderShape[] = ['blob', 'biped', 'quadruped', 'floater', 'serpent', 'crystal', 'rootedPlant', 'swarmMote'];

describe("Pacha's creatures", () => {
  it('are §6.8\'s fifteen creatures (the Sigil Construct is the lessons\') and its eight bosses, registered', () => {
    expect(creatures.sort()).toEqual([
      'ashbloom', 'bog_sleeper', 'cinderling', 'conductor_totem', 'frostmoth', 'glacier_shell', 'glass_moth', 'inkling', 'kiln_toad', 'mote',
      'nightmare_sprout', 'page_wraith', 'puffcap', 'static_kite', 'thistle_imp',
    ]);
    expect([...bosses].sort()).toEqual(['ink_tyrant', 'nightcap', 'old_winterbloom', 'spark_of_the_herd', 'stormherd', 'thrice_burnt', 'unsung', 'unwritten']);
    for (const id of ids) {
      expect(PACHA_ENEMIES[id], id).toBe(PACHA_CREATURES[id]);
      expect(ENEMIES[id]?.id, id).toBe(id);
      expect(DROPS[id], id).toBe(PACHA_DROPS[id]);
    }
  });

  it('every one is warded, drawn with its batch 5 model, and has an element and an AI style', () => {
    for (const id of ids) {
      const def = ENEMIES[id];
      expect(def.profile.damage.physical, id).toBe('warded');
      // Spells always land: nothing here is warded or immune to magic.
      expect(['weak', 'normal'], id).toContain(def.profile.damage.arcane);
      for (const a of Object.values(def.profile.status)) expect(['weak', 'normal', 'resist'], `${id} status`).toContain(a);
      expect(def.model, id).toBe(creatureModelFor(id) ?? 'placeholder');
      expect(SHAPES, id).toContain(def.placeholder?.shape);
      expect(def.placeholder!.color, id).toBeGreaterThan(0);
      expect(PACHA_CREATURE_ELEMENTS[id], id).toBeTruthy();
      expect(ENEMY_ELEMENTS[id], id).toBe(PACHA_CREATURE_ELEMENTS[id]);
      const style = PACHA_CREATURE_AI_STYLES[id];
      expect(style, id).toBeTruthy();
      expect(AI_STYLES[id], id).toBe(AI_STYLES[style]);
    }
  });

  it("its levels sit in Pacha's band, 20–30", () => {
    const [lo, hi] = PACHA_LEVEL_BAND;
    expect([lo, hi]).toEqual([20, 30]);
    for (const id of ids) {
      expect(ENEMIES[id].level, id).toBeGreaterThanOrEqual(lo);
      expect(ENEMIES[id].level, id).toBeLessThanOrEqual(hi);
    }
    // The final boss is the top of the band.
    expect(ENEMIES.unsung.level).toBe(hi);
  });

  it('every boss is an elite with a size, a crown, and its heart or trophy every time', () => {
    for (const id of bosses) {
      const def = ENEMIES[id];
      expect(def.elite, id).toBe(true);
      expect(def.placeholder?.boss, id).toBe(true);
      expect(ENEMY_SIZES[id], id).toBe(1.5);
      expect(def.size, id).toBe(1.5);
      const trophy = PACHA_BOSS_TROPHIES[id as (typeof PACHA_BOSS_IDS)[number]];
      expect(DROPS[id].items, id).toContainEqual({ item: trophy, chance: 1 });
      expect(ITEMS[trophy], trophy).toBe(PACHA_ITEMS[trophy]);
    }
    // §6.8's Drops column, one each.
    expect(new Set(Object.values(PACHA_BOSS_TROPHIES)).size).toBe(bosses.length);
    // Every elite has a size, and only the bosses are elites.
    for (const id of ids) expect(ENEMIES[id].elite, id).toBe(bosses.includes(id));
  });

  it('every creature drops Sprouts, and drops nothing that is not an item', () => {
    for (const id of ids) {
      const t = DROPS[id];
      expect(t.sprouts[0], id).toBeGreaterThan(0);
      expect(t.sprouts[1], id).toBeGreaterThanOrEqual(t.sprouts[0]);
      for (const it of t.items ?? []) expect(ITEMS[it.item], `${id} drops ${it.item}`).toBeDefined();
    }
  });
});

describe('the magic-only rule on them (§6.3)', () => {
  /** A level-25 player with a good spell staff (Moonward, 1.35) and 10 ranks of Spell Power, against each creature at its own level. */
  async function setup(id: string) {
    const { w, p } = await combatWorld();
    p.combat!.level = ENEMIES[id].level;
    p.progress!.equipment.staff = 'staff_moonward';
    p.progress!.skills.spellPower = 10;
    const e = w.spawnEnemy(id, { x: 0, y: 0, z: 3 }, Math.PI);
    return { w, p, e };
  }
  const hit = (over: Partial<HitInfo>): HitInfo => ({
    move: 'light1', base: 20, kind: 'physical', poise: 10, hitstun: 0, knockdown: false, pushback: 0, hitstop: 0,
    unblockable: false, heavy: false, crit: false, mana: 0, from: { x: 0, y: 0, z: 0 }, projectile: false, ...over,
  });
  const boltHit = (p: Entity) => hit({ move: 'bolt', base: spellPower('bolt', false, p), kind: 'arcane', projectile: true });
  /** Arcane Bolt as fast as it goes: its release and recovery, or its cooldown if that is longer (ticks). */
  const boltTicks = Math.max(SPELLS.bolt.release + SPELLS.bolt.recovery, SPELLS.bolt.cooldown);

  it('a staff hit does a tenth of what it would on an unwarded creature', async () => {
    for (const id of ids) {
      const { w, p, e } = await setup(id);
      const swing = hit({ base: 26 * PLAYER_MOVES.light1.mv, melee: true });
      const warded = computeDamage(p, e, swing);
      expect(warded.affinity, id).toBe('warded');
      const profile = ENEMIES[id].profile;
      ENEMIES[id].profile = { ...profile, damage: { ...profile.damage, physical: 'normal' } };
      const plain = computeDamage(p, e, swing).damage;
      ENEMIES[id].profile = profile;
      // Rounded to whole points: within one of a tenth.
      expect(Math.abs(warded.damage - plain * 0.1), id).toBeLessThanOrEqual(1);
      w.dispose();
    }
  });

  it('a spell kills a creature in seconds and a boss in a couple of minutes; the staff alone takes many times longer', async () => {
    /** Seconds to kill `id` with Bolt-sized hits of `dmg`, cast as fast as Bolt goes. */
    const killSeconds = (id: string, dmg: number) => (Math.ceil(ENEMIES[id].hp / dmg) * boltTicks) / 60;
    for (const id of ids) {
      const { w, p, e } = await setup(id);
      const bolt = computeDamage(p, e, boltHit(p));
      expect(bolt.affinity, id).not.toBe('warded');
      if (bosses.includes(id)) {
        // A Warden is fought with the element that suits it (the Unwritten resists a pure Bolt by design),
        // so: a Bolt's power in the best of the four first spells' elements.
        const best = Math.max(...(['bolt', 'blast', 'frostNova', 'chainZap'] as const).map((move) => computeDamage(p, e, { ...boltHit(p), move }).damage));
        expect(killSeconds(id, best), id).toBeGreaterThan(30);
        expect(killSeconds(id, best), id).toBeLessThan(150);
      } else {
        // An ordinary creature falls to Arcane Bolt alone, even in the Library, which resists it.
        expect(killSeconds(id, bolt.damage), id).toBeLessThan(12);
      }
      // The staff alone, warded, is many times the work, even where the land resists the Bolt.
      const swing = computeDamage(p, e, hit({ base: 26 * PLAYER_MOVES.light1.mv, melee: true })).damage;
      expect(ENEMIES[id].hp / swing, id).toBeGreaterThan((ENEMIES[id].hp / bolt.damage) * (bolt.elemental === 'resist' ? 1.5 : 3));
      w.dispose();
    }
  });

  it('one Arcane Bolt pops a Mote, even from the first staff at level 1', async () => {
    const { w, p } = await combatWorld();
    const e = w.spawnEnemy('mote', { x: 0, y: 0, z: 3 }, Math.PI);
    expect(computeDamage(p, e, boltHit(p)).damage).toBeGreaterThanOrEqual(ENEMIES.mote.hp);
    w.dispose();
  });
});

describe("where Pacha's creatures live", () => {
  const PUBLIC = path.resolve(__dirname, '../../public');
  const manifest = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'world/pacha/region.json'), 'utf8')) as RegionManifest;
  const cells = new Map(manifest.cells.map((c) => [`${c.cx},${c.cz}`, decodeCellBin(fs.readFileSync(path.join(PUBLIC, c.bin)), manifest.heightRange).heights]));
  const ground = (x: number, z: number): number => {
    const [cx, cz] = cellOf(x, z);
    return sampleHeight(cells.get(`${cx},${cz}`)!, cx, cz, x, z);
  };
  const place = (id: string) => PACHA_PLACES.find((p) => p.id === id)!;

  /** Floods the baked ground at 1 m from (x, z), as tests/content/pacha-region.test.ts does: walkable where it is no steeper than the climb limit. */
  const { minX, minZ, maxX, maxZ } = PACHA_BOUNDS;
  const W = maxX - minX, D = maxZ - minZ;
  const h = new Float32Array((W + 1) * (D + 1));
  for (let z = 0; z <= D; z++) for (let x = 0; x <= W; x++) h[z * (W + 1) + x] = ground(Math.min(minX + x, maxX - 0.01), Math.min(minZ + z, maxZ - 0.01));
  const step = Math.tan((KCC.maxSlopeDeg * Math.PI) / 180);
  const index = (x: number, z: number) => (Math.round(z) - minZ) * (W + 1) + Math.round(x) - minX;
  function flood(x0: number, z0: number): (x: number, z: number) => boolean {
    const seen = new Uint8Array(h.length);
    const queue = new Int32Array(h.length);
    let head = 0, tail = 0;
    seen[index(x0, z0)] = 1;
    queue[tail++] = index(x0, z0);
    while (head < tail) {
      const i = queue[head++];
      const x = i % (W + 1), z = (i - x) / (W + 1);
      for (const [nx, nz] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
        if (nx < 0 || nz < 0 || nx > W || nz > D) continue;
        const j = nz * (W + 1) + nx;
        if (seen[j] || Math.abs(h[j] - h[i]) > step) continue;
        seen[j] = 1;
        queue[tail++] = j;
      }
    }
    return (x, z) => seen[index(x, z)] === 1;
  }

  /** §6.8's Land column: where each creature's camp may be, by the place it is walked to from. */
  const LAND: Record<string, string> = {
    mote: 'pacha_waking_glade|pacha_spellcourt', puffcap: 'pacha_waking_glade',
    cinderling: 'pacha_emberbloom_fields', ashbloom: 'pacha_emberbloom_fields', kiln_toad: 'pacha_emberbloom_fields',
    frostmoth: 'pacha_rimepetal_mire', bog_sleeper: 'pacha_rimepetal_mire', glacier_shell: 'pacha_rimepetal_mire',
    thistle_imp: 'pacha_stormthistle_heights', static_kite: 'pacha_stormthistle_heights', conductor_totem: 'pacha_stormthistle_heights',
    inkling: 'pacha_moonlit_library', glass_moth: 'pacha_moonlit_library', page_wraith: 'pacha_moonlit_library',
  };
  const reach = new Map<string, (x: number, z: number) => boolean>();
  const reachFrom = (land: string) => {
    if (!reach.has(land)) reach.set(land, flood(place(land).pos[0], place(land).pos[2]));
    return reach.get(land)!;
  };

  it('every camp holds only ordinary Pacha creatures, and reaches the world through the lazy registry', () => {
    expect(PACHA_CREATURE_CAMPS.length).toBeGreaterThan(0);
    for (const c of PACHA_CREATURE_CAMPS) {
      expect(PACHA_REGION.camps, c.id).toContain(c);
      expect(EXPANSION_CONTENT.camps, c.id).toContain(c);
      for (const m of c.members) {
        expect(LAND[m.def], `${c.id}: ${m.def}`).toBeDefined();
        expect(m.unique, `${c.id}: ${m.def} comes back`).toBeUndefined();
      }
    }
    // Every ordinary creature but the Heartwood's is met somewhere; the bosses and the Sprouts wait for their quests.
    const placed = new Set(PACHA_CREATURE_CAMPS.flatMap((c) => c.members.map((m) => m.def)));
    expect([...placed].sort()).toEqual(Object.keys(LAND).sort());
    expect(new Set(PACHA_CREATURE_CAMPS.map((c) => c.id)).size).toBe(PACHA_CREATURE_CAMPS.length);
  });

  it("every camp member stands on its own land's walkable ground, clear of the Warden's ring", () => {
    const rings = PACHA_PLACES.filter((p) => p.id.startsWith('pacha_ring_'));
    for (const c of PACHA_CREATURE_CAMPS) {
      for (const m of c.members) {
        const x = c.pos[0] + m.at[0], z = c.pos[2] + m.at[1];
        const land = LAND[m.def].split('|').map(place).find((l) => Math.hypot(x - l.pos[0], z - l.pos[2]) < l.radius);
        expect(land, `${c.id}: ${m.def} in ${LAND[m.def]}`).toBeDefined();
        expect(reachFrom(land!.id)(x, z), `${c.id}: ${m.def} walks to ${land!.id}`).toBe(true);
        for (const r of rings) expect(Math.hypot(x - r.pos[0], z - r.pos[2]), `${c.id} by ${r.id}`).toBeGreaterThan(r.radius + 10);
      }
    }
  });
});
