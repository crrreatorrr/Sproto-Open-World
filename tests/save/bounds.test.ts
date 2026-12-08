import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LEVEL_CAP, SKILL_IDS, SKILL_MAX_RANK } from '../../src/content/progression';
import { SAVE_LIMITS, migrate } from '../../src/save/migrations';
import type { SaveFile } from '../../src/save/schema';
import { WEAPON_SLOTS } from '../../src/sim/entity';
import { idleInput } from '../../src/sim/commands';
import { village } from '../sim/m3Helpers';

/**
 * Hostile saves (QA OW-018): a hand-edited local save, or a cloud save written by a tampered client,
 * is still a sound save by shape. Every number and every list in it is held to a sane maximum on
 * load, so it plays on as a believable save instead of carrying 9999 tonics or 1e15 Sprouts.
 */
type Raw = Record<string, unknown> & { player: Record<string, unknown>; world: Record<string, unknown> };
const v6 = (): Raw => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'save-v6.json'), 'utf8'));
const hostile = (edit: (s: Raw) => void): SaveFile => {
  const s = v6();
  edit(s);
  // Through JSON as storage and the cloud deliver it. JSON has no Infinity: the string "INF" is
  // written as 1e999, which reads back as one.
  return migrate(JSON.parse(JSON.stringify(s).replaceAll('"INF"', '1e999')));
};
const many = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

describe('a hostile save is held to sane maxima (QA OW-018)', () => {
  it('the limits are believable: above anything play can reach, far below what breaks the game', () => {
    expect(SAVE_LIMITS.sprouts).toBeGreaterThanOrEqual(1e8);
    expect(SAVE_LIMITS.sprouts).toBeLessThan(Number.MAX_SAFE_INTEGER);
    expect(SAVE_LIMITS.xp).toBeGreaterThanOrEqual(1e8);
    expect(SAVE_LIMITS.xp).toBeLessThan(Number.MAX_SAFE_INTEGER);
    expect(SAVE_LIMITS.tonics).toBeGreaterThanOrEqual(5); // 3, +1 Second Wind, +1 the flask upgrade
  });

  it('tonic charges: never more than the flask holds, and the flask never more than the gear allows', () => {
    expect(hostile((s) => (s.player.tonics = { charges: 9999, max: 3 })).player.tonics).toMatchObject({ charges: 3, max: 3 });
    const big = hostile((s) => (s.player.tonics = { charges: 500, max: 500, owed: 400 })).player.tonics;
    expect(big.max).toBe(SAVE_LIMITS.tonics);
    expect(big.charges).toBe(SAVE_LIMITS.tonics);
    expect(big.owed).toBeLessThanOrEqual(SAVE_LIMITS.tonics);
  });

  it('a tonic debt that is not a count is a damaged save, not NaN charges later', () => {
    expect(() => hostile((s) => (s.player.tonics = { charges: 1, max: 3, owed: 'lots' }))).toThrow();
  });

  it('Sprouts, XP and skill points', () => {
    const s = hostile((x) => Object.assign(x.player, { sprouts: 1e15, xp: 1e15, points: 1_000_000 }));
    expect(s.player.sprouts).toBe(SAVE_LIMITS.sprouts);
    expect(s.player.xp).toBe(SAVE_LIMITS.xp);
    // No more points than ranks left to buy (the fixture has 3 ranks spent).
    expect(s.player.points).toBe(SKILL_IDS.length * SKILL_MAX_RANK - 3);
  });

  it('an ordinary save is unchanged', () => {
    const s = hostile(() => {});
    const raw = v6();
    expect(s.player.sprouts).toBe(raw.player.sprouts);
    expect(s.player.xp).toBe(raw.player.xp);
    expect(s.player.points).toBe(raw.player.points);
    expect(s.player.tonics).toEqual(raw.player.tonics);
    expect(s.player.inventory).toEqual(raw.player.inventory);
    expect(s.player.ammo).toEqual(raw.player.ammo);
    expect(s.player.discoveredShrines).toEqual(raw.player.discoveredShrines);
    expect(s.world).toEqual(raw.world);
  });

  it('item stacks and ammo reserves', () => {
    const s = hostile((x) => {
      (x.player.inventory as Record<string, number>).staff_sproto = 1e12;
      x.player.ammo = { light: 1e9, shells: 1e9, sniper: 1e9, rockets: 1e9 };
    });
    expect(s.player.inventory.staff_sproto).toBe(SAVE_LIMITS.stack);
    expect(Object.values(s.player.ammo!).every((n) => n === SAVE_LIMITS.ammo)).toBe(true);
  });

  it('found shrines: names only, each once, a bounded list; a last shrine that is not a name is none', () => {
    expect(hostile((s) => (s.player.discoveredShrines = [1, null, { a: 1 }, 'shrine_first_light', 'shrine_first_light'])).player.discoveredShrines)
      .toEqual(['shrine_first_light']);
    const s = hostile((x) => {
      x.player.discoveredShrines = many(100_000, (i) => `shrine_${i}`);
      x.player.lastShrine = 42;
    });
    expect(s.player.discoveredShrines.length).toBe(SAVE_LIMITS.ids);
    expect(s.player.lastShrine).toBeNull();
    expect(hostile((x) => (x.player.discoveredShrines = ['x'.repeat(100_000)])).player.discoveredShrines).toEqual([]);
  });

  it('world flags: numbers only, a bounded table of short names, bounded values', () => {
    const s = hostile((x) => {
      const flags: Record<string, unknown> = { keep: 1, text: 'x', nothing: null, inf: 'INF', big: 1e300, low: -1e300 };
      for (let i = 0; i < 50_000; i++) flags[`junk.${i}`] = i;
      flags['y'.repeat(10_000)] = 1;
      x.world.flags = flags;
    });
    const flags = s.world.flags;
    expect(Object.keys(flags).length).toBeLessThanOrEqual(SAVE_LIMITS.flags);
    expect(flags.keep).toBe(1);
    expect(flags).not.toHaveProperty('text');
    expect(flags).not.toHaveProperty('nothing');
    expect(flags).not.toHaveProperty('inf');
    expect(flags.big).toBe(SAVE_LIMITS.flagValue);
    expect(flags.low).toBe(-SAVE_LIMITS.flagValue);
    expect(Object.keys(flags).every((k) => k.length <= SAVE_LIMITS.idLength)).toBe(true);
    expect(Object.values(flags).every((v) => typeof v === 'number' && Number.isFinite(v))).toBe(true);
  });

  it('opened chests and killed uniques: names only, each once, bounded lists', () => {
    const s = hostile((x) => {
      x.world.openedChests = ['chest_training', 'chest_training', 7, null, ...many(50_000, (i) => `chest_${i}`)];
      x.world.killedUniques = [{}, 'boss_a', 'boss_a', ...many(50_000, (i) => `u_${i}`)];
    });
    expect(s.world.openedChests.slice(0, 2)).toEqual(['chest_training', 'chest_0']);
    expect(s.world.openedChests.length).toBe(SAVE_LIMITS.ids);
    expect(s.world.killedUniques.slice(0, 2)).toEqual(['boss_a', 'u_0']);
    expect(s.world.killedUniques.length).toBe(SAVE_LIMITS.ids);
    expect(s.world.openedChests.every((c) => typeof c === 'string')).toBe(true);
  });

  it('known spells are each kept once', () => {
    expect(hostile((s) => (s.player.spells = [...many(10_000, () => 'bolt'), 'blast', 'frostNova'])).player.spells).toEqual(['bolt', 'blast', 'frostNova']);
  });

  it('the gun stash and its numbers', () => {
    const gun = (i: number, over: Record<string, unknown> = {}) => ({
      uid: `g${i}`, seed: i, level: 3, type: 'pistol', quality: 'common', element: null, parts: {}, wacky: null, ammoInMag: 6, ...over,
    });
    const s = hostile((x) => (x.player.guns = [gun(0, { level: 1e9, ammoInMag: 1e9 }), ...many(5_000, (i) => gun(i + 1))]));
    expect(s.player.guns!.length).toBe(SAVE_LIMITS.guns);
    expect(s.player.guns![0].level).toBe(LEVEL_CAP);
    expect(s.player.guns![0].ammoInMag).toBe(SAVE_LIMITS.ammo);
  });

  it('magazines: one per bar slot, each a gun and a count, garbage is a full magazine', () => {
    expect(hostile((s) => (s.player.mags = 'x')).player.mags).toEqual([]);
    const mags = hostile((s) => (s.player.mags = [{ id: 'gun_mg', n: -50 }, 'x', { id: 5 }, { id: 'gun_mg', n: 1e9 }, ...many(1000, () => ({ id: 'gun_mg', n: 3 }))])).player.mags!;
    expect(mags.length).toBe(WEAPON_SLOTS);
    expect(mags.slice(0, 4)).toEqual([{ id: 'gun_mg', n: 0 }, null, null, { id: 'gun_mg', n: SAVE_LIMITS.ammo }]);
  });

  it('dungeon progress: only the dungeons the game has, with a bounded best time', () => {
    const s = hostile((x) => {
      const dp: Record<string, unknown> = { L01: { cleared: true, bestTimeTicks: 1e300 }, L02: { cleared: true, bestTimeTicks: 3600 } };
      for (let i = 0; i < 10_000; i++) dp[`X${i}`] = { cleared: true };
      x.player.dungeonProgress = dp;
    });
    expect(Object.keys(s.player.dungeonProgress!).sort()).toEqual(['L01', 'L02']);
    expect(s.player.dungeonProgress!.L01.bestTimeTicks).toBe(SAVE_LIMITS.ticks);
    expect(s.player.dungeonProgress!.L02.bestTimeTicks).toBe(3600);
  });

  it("an active quest's progress is never past its objective", () => {
    const s = hostile((x) => (x.player.quests = { q_wake_up: { status: 'active', step: 1, progress: [1e9] } }));
    expect(s.player.quests.q_wake_up.progress).toEqual([3]); // Step 1: "Break three straw dummies."
    // Step 0 is a place to reach: done is 1.
    expect(hostile((x) => (x.player.quests = { q_wake_up: { status: 'active', step: 0, progress: [1e9] } })).player.quests.q_wake_up.progress).toEqual([1]);
  });

  it('the worst of it at once still loads into the sim and plays', async () => {
    const s = hostile((x) => {
      Object.assign(x.player, { sprouts: 1e15, xp: 1e15, points: 1e6, tonics: { charges: 9999, max: 9999 }, mags: 'x', discoveredShrines: [1, null], lastShrine: 5 });
      x.world.flags = { a: 'b', c: 'INF' };
      x.world.openedChests = [null, 3];
    });
    const { w, prog } = await village();
    w.applySave(s);
    for (let i = 0; i < 30; i++) w.tick(new Map([[0, idleInput(0)]]));
    expect(prog().tonics.charges).toBeLessThanOrEqual(prog().tonics.max);
    expect(prog().sprouts).toBe(SAVE_LIMITS.sprouts);
    const again = w.toSave({ savedAt: '2026-12-08T00:00:00.000Z', build: 'test', region: 'sproutvale' });
    expect(() => migrate(JSON.parse(JSON.stringify(again)))).not.toThrow();
    w.dispose();
  });
});
