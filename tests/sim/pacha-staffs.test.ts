import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXPANSION_FILES } from '../../src/assets/expansionFiles';
import { PLAYER_STATS } from '../../src/content/combat';
import { resolveExpansionAsset } from '../../src/content/expansionAssets';
import { ITEMS } from '../../src/content/items';
import { PACHA_TRAIT, PACHA_TRAIT_IDS, PACHA_TRAITS, pachaTraitOf, spellCostMult, staffHasTrait } from '../../src/content/pachaTraits';
import { PACHA_STAFF_ITEMS, PACHA_STAFF_SOURCES } from '../../src/content/packs/pacha/staffs';
import { classSpellCost, SKILL_EFFECT } from '../../src/content/progression';
import { SPELLS, WOVEN, type SpellId } from '../../src/content/spells';
import { STATUS } from '../../src/content/statuses';
import { DT } from '../../src/content/tuning';
import { resolveHit } from '../../src/sim/combat/hits';
import { spellCost, spellPower } from '../../src/sim/combat/spells';
import { applyStatus } from '../../src/sim/combat/statuses';
import type { UiAction } from '../../src/sim/commands';
import type { Entity } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import { advanceVerse, verseMult } from '../../src/sim/systems/staffTraits';
import type { SimWorld } from '../../src/sim/SimWorld';
import { migrate } from '../../src/save/migrations';
import { staffTraitText } from '../../src/ui/rpgText';
import { BTN, combatWorld, idle, press, step } from './combatHelpers';
import { ctxOf } from './m1bHelpers';
import { ui, village } from './m3Helpers';

/** Task P3 (expansion plan §6.9): Pacha's nine staffs and their seven traits. */

const STAFF_IDS = Object.keys(PACHA_STAFF_ITEMS);
const SLOT_BTN = [BTN.spell1, BTN.spell2, BTN.spell3, BTN.spell4] as const;

/** §6.9's table: spell power and trait, by item id. Fennel's traits are the placeholder pick. */
const SPEC: Record<string, { spellPower: number; trait: string }> = {
  itm_staff_glowcap: { spellPower: 1.15, trait: 'lucid' },
  itm_staff_emberbloom: { spellPower: 1.25, trait: 'kindle' },
  itm_staff_rimepetal: { spellPower: 1.25, trait: 'deepfrost' },
  itm_staff_stormthistle: { spellPower: 1.25, trait: 'conductor' },
  itm_staff_bellwood: { spellPower: 1.3, trait: 'echo' },
  itm_staff_dreamers_crook: { spellPower: 1.35, trait: 'verse' },
  itm_staff_heartwood: { spellPower: 1.6, trait: 'finishedSong' },
  itm_staff_fennel_7: { spellPower: 1.4, trait: 'echo' },
  itm_staff_fennel_9: { spellPower: 1.5, trait: 'verse' },
};

/** A yard with `staff` held, every spell off cooldown and lots of mana. */
async function yard(staff: string | null) {
  const { w, p } = await combatWorld({ pos: { x: 0, y: 0, z: 0 }, yaw: 0 });
  if (staff) p.progress!.equipment.staff = staff;
  p.vitals!.mana = p.vitals!.manaMax = 500;
  p.combat!.cooldowns = {};
  return { w, p };
}

/** Put `spell` in slot 0, attuned (as a shrine would). */
function arm(w: SimWorld, p: Entity, spell: SpellId): void {
  const prog = p.progress!;
  if (!prog.attuned.includes(spell)) prog.attuned = [spell, ...prog.loadout.filter((s): s is SpellId => s !== null)];
  const eq: UiAction = { kind: 'equipSpell', slot: 0, spell };
  step(w, ui([eq]));
  p.combat!.cooldowns = {};
}

/** Cast slot 0 and run the cast to its end; every event on the way. */
function cast(w: SimWorld, p: Entity): SimEvent[] {
  const out = [...step(w, press(SLOT_BTN[0]))];
  for (let i = 0; i < 200 && p.combat!.action; i++) out.push(...step(w, idle()));
  return out;
}

/** Spell projectiles of `p` that appear while `run` steps the world: their damage and burst radius, in order. */
function shots(w: SimWorld, p: Entity, run: () => void): { damage: number; explode?: number }[] {
  const seen = new Set(w.entities.map((e) => e.id));
  const out: { damage: number; explode?: number }[] = [];
  const origTick = w.tick.bind(w);
  w.tick = (inputs) => {
    origTick(inputs);
    for (const e of w.entities) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      if (e.projectile && e.projectile.owner === p.id && e.projectile.spell) out.push({ damage: e.projectile.damage, explode: e.projectile.explode });
    }
  };
  try {
    run();
  } finally {
    w.tick = origTick;
  }
  return out;
}

describe('Pacha staffs (§6.9)', () => {
  it('are the nine staffs of the table, with its spell power and trait', () => {
    expect(STAFF_IDS.sort()).toEqual(Object.keys(SPEC).sort());
    for (const id of STAFF_IDS) {
      const item = PACHA_STAFF_ITEMS[id];
      expect(item.id, id).toBe(id);
      expect(item.kind, id).toBe('staff');
      expect(item.staff?.spellPower, id).toBe(SPEC[id].spellPower);
      expect(item.staff?.trait, id).toBe(SPEC[id].trait);
      expect(item.staff!.damage, id).toBeGreaterThan(0);
      // Registered with the game's items once the packs load.
      expect(ITEMS[id], id).toBe(item);
      expect(PACHA_STAFF_SOURCES[id], id).toBeDefined();
    }
  });

  it("every staff's trait exists, and every trait is on a staff", () => {
    for (const id of STAFF_IDS) {
      const trait = PACHA_STAFF_ITEMS[id].staff!.trait!;
      expect(PACHA_TRAIT_IDS, id).toContain(trait);
      expect(PACHA_TRAITS[trait].name.length, id).toBeGreaterThan(0);
      expect(pachaTraitOf(id)).toBe(trait);
    }
    expect(new Set(STAFF_IDS.map((id) => PACHA_STAFF_ITEMS[id].staff!.trait))).toEqual(new Set(PACHA_TRAIT_IDS));
    // The older staffs and outside data have no Pacha trait.
    expect(pachaTraitOf('staff_moonward')).toBeNull();
    expect(pachaTraitOf('constructor')).toBeNull();
    expect(pachaTraitOf(undefined)).toBeNull();
  });

  it('every staff resolves to a placeholder: an existing staff mesh, re-tinted', () => {
    const ASSETS = path.join(__dirname, '../../public/assets');
    for (const id of STAFF_IDS) {
      const r = resolveExpansionAsset(id, EXPANSION_FILES);
      expect(r, id).toBeDefined();
      expect(r!.source, id).toBe('placeholder');
      if (r!.source !== 'placeholder') continue;
      const held = r!.asset.kind === 'I' ? r!.asset.placeholder.held : undefined;
      expect(held?.slot, id).toBe('staff');
      if (held?.slot !== 'staff') continue;
      // The item is drawn with the very mesh its placeholder names (PlayerView tints it by id).
      expect(PACHA_STAFF_ITEMS[id].staff!.model, id).toBe(held.model);
      expect(fs.existsSync(path.join(ASSETS, 'models/staffs', `${held.model}.glb`)), id).toBe(true);
    }
  });

  it('the Gear tab words each trait', () => {
    for (const id of STAFF_IDS) {
      const trait = PACHA_TRAITS[PACHA_STAFF_ITEMS[id].staff!.trait!];
      expect(staffTraitText(PACHA_STAFF_ITEMS[id])).toBe(`${trait.name}: ${trait.text}`);
    }
    // The older staffs keep their words.
    expect(staffTraitText(ITEMS.staff_moonward)).toMatch(/^Moonlit: /);
    expect(staffTraitText(ITEMS.staff_sproto)).toBeNull();
  });
});

describe('the seven traits in the sim', () => {
  it('Lucid: mana comes back twice as fast after 3 s without being hit', async () => {
    const { w, p } = await yard('itm_staff_glowcap');
    const base = PLAYER_STATS.manaRegen * DT * (1 + SKILL_EFFECT.focusRegen * p.progress!.skills.focus);
    const gain = () => {
      p.vitals!.mana = 0;
      step(w);
      return p.vitals!.mana;
    };
    // Just hit: the plain rate.
    p.combat!.hurtAt = w.now;
    expect(gain()).toBeCloseTo(base, 9);
    // 3 s on: twice as fast.
    p.combat!.hurtAt = w.now - PACHA_TRAIT.lucid.quietTicks;
    expect(gain()).toBeCloseTo(base * 2, 9);
    // Another staff never doubles it.
    p.progress!.equipment.staff = 'staff_sproto';
    expect(gain()).toBeCloseTo(base, 9);
    w.dispose();
  });

  it('Lucid counts its quiet from a hit that takes health', async () => {
    const { w, p } = await yard('itm_staff_glowcap');
    const foe = w.spawnEnemy('dummy_passive', { x: 0, y: 0, z: 3 }, Math.PI);
    const ctx = ctxOf(w);
    resolveHit(ctx, foe, p, {
      move: 'test', base: 5, kind: 'physical', poise: 0, hitstun: 10, knockdown: false, pushback: 0, hitstop: 0,
      heavy: false, crit: false, mana: 0, from: foe.tf.pos, projectile: true, unblockable: true,
    });
    expect(p.combat!.hurtAt).toBe(w.now);
    w.dispose();
  });

  it('Kindle: your Burns last 50% longer, and Blast bursts 20% wider', async () => {
    const plain = await yard('staff_sproto');
    arm(plain.w, plain.p, 'blast');
    const before = shots(plain.w, plain.p, () => cast(plain.w, plain.p));
    plain.w.dispose();
    const { w, p } = await yard('itm_staff_emberbloom');
    arm(w, p, 'blast');
    const after = shots(w, p, () => cast(w, p));
    expect(before[0].explode).toBe(SPELLS.blast.projectile!.explodeRadius);
    expect(after[0].explode).toBeCloseTo(SPELLS.blast.projectile!.explodeRadius! * 1.2, 9);
    // A Burn the wielder sets runs 1.5× as long; another's doesn't.
    const foe = w.spawnEnemy('dummy_passive', { x: 0, y: 0, z: 30 }, Math.PI);
    const ctx = ctxOf(w);
    applyStatus(ctx, foe, 'burn', 1, p.id);
    expect(foe.statuses!.burn!.ticks).toBe(Math.round(STATUS.burn.ticks * 1.5));
    applyStatus(ctx, foe, 'burn', 1, foe.id);
    expect(foe.statuses!.burn!.ticks).toBe(STATUS.burn.ticks);
    w.dispose();
  });

  it('Deepfrost: Frost Nova adds 2 more Chill stacks, which freezes', async () => {
    const run = async (staff: string) => {
      const { w, p } = await yard(staff);
      arm(w, p, 'frostNova');
      const foe = w.spawnEnemy('dummy_passive', { x: 0, y: 0, z: 2.5 }, Math.PI);
      const ev = cast(w, p);
      const out = { frozen: ev.some((e) => e.type === 'frozen' && e.entity === foe.id), chill: foe.statuses?.chill?.stacks ?? 0 };
      w.dispose();
      return out;
    };
    expect(await run('staff_sproto')).toEqual({ frozen: false, chill: SPELLS.frostNova.status!.stacks });
    expect((await run('itm_staff_rimepetal')).frozen).toBe(true);
  });

  it('Conductor: Chain Zap jumps 2 more times', async () => {
    const run = async (staff: string) => {
      const { w, p } = await yard(staff);
      arm(w, p, 'chainZap');
      for (let i = 0; i < 8; i++) w.spawnEnemy('dummy_passive', { x: 0, y: 0, z: 4 + i * 4 }, Math.PI);
      const zap = cast(w, p).find((e): e is Extract<SimEvent, { type: 'zap' }> => e.type === 'zap');
      w.dispose();
      return zap!.targets.length;
    };
    const jumps = SPELLS.chainZap.chain!.jumps;
    expect(await run('staff_sproto')).toBe(1 + jumps);
    expect(await run('itm_staff_stormthistle')).toBe(1 + jumps + 2);
  });

  it('Echo: a woven spell repeats once at 40%; an unwoven one does not', async () => {
    const { w, p } = await yard('itm_staff_bellwood');
    arm(w, p, 'bolt');
    w.spawnEnemy('dummy_passive', { x: 0, y: 0, z: 20 }, Math.PI);
    const unwoven = shots(w, p, () => cast(w, p));
    expect(unwoven.length).toBe(1);
    p.combat!.cooldowns = {};
    // A melee hit just landed: the cast is woven.
    p.combat!.lastHitTick = w.now;
    const woven = shots(w, p, () => cast(w, p));
    expect(woven.length).toBe(2);
    expect(woven[0].damage).toBeCloseTo(spellPower('bolt', true, p), 6);
    expect(woven[1].damage / woven[0].damage).toBeCloseTo(PACHA_TRAIT.echo.power, 9);
    // Another staff: a woven cast is one spell.
    p.combat!.cooldowns = {};
    p.progress!.equipment.staff = 'staff_sproto';
    p.combat!.lastHitTick = w.now;
    expect(shots(w, p, () => cast(w, p)).length).toBe(1);
    expect(WOVEN.window).toBeGreaterThan(0);
    w.dispose();
  });

  it('Verse: each different element in a row adds +10% (up to 4); the same element starts over', async () => {
    const { w, p } = await yard('itm_staff_dreamers_crook');
    const row: [SpellId, number][] = [['bolt', 1], ['blast', 1.1], ['frostNova', 1.2], ['chainZap', 1.3], ['bolt', 1.4], ['blast', 1.4], ['blast', 1]];
    for (const [spell, mult] of row) {
      advanceVerse(p, spell);
      expect(verseMult(p), spell).toBeCloseTo(mult, 9);
    }
    // A spell with no element leaves the row alone.
    advanceVerse(p, 'bolt');
    advanceVerse(p, 'mirrorWard');
    expect(verseMult(p)).toBeCloseTo(1.1, 9);
    // In a cast: a Bolt after a fire spell hits 10% harder.
    arm(w, p, 'bolt');
    p.combat!.verse = { last: 'fire', n: 0 };
    const [shot] = shots(w, p, () => cast(w, p));
    expect(shot.damage).toBeCloseTo(spellPower('bolt', false, p) * 1.1, 6);
    // Without the trait the row is forgotten and adds nothing.
    p.progress!.equipment.staff = 'staff_sproto';
    advanceVerse(p, 'blast');
    expect(p.combat!.verse).toBeUndefined();
    expect(verseMult(p)).toBe(1);
    w.dispose();
  });

  it('Finished Song: Lucid, and spells cost 10% less', async () => {
    const { w, p } = await yard('itm_staff_heartwood');
    expect(staffHasTrait('itm_staff_heartwood', 'lucid')).toBe(true);
    expect(spellCostMult('itm_staff_heartwood')).toBeCloseTo(0.9, 9);
    expect(spellCost(p, 'blast', false)).toBeCloseTo(SPELLS.blast.cost * 0.9 * classSpellCost('wizard'), 9);
    arm(w, p, 'blast');
    const base = PLAYER_STATS.manaRegen * DT * (1 + SKILL_EFFECT.focusRegen * p.progress!.skills.focus);
    // Unhurt: the tick's own regen comes back at Lucid's rate.
    delete p.combat!.hurtAt;
    const mana = p.vitals!.mana;
    step(w, press(SLOT_BTN[0]));
    expect(mana - p.vitals!.mana).toBeCloseTo(SPELLS.blast.cost * 0.9 * classSpellCost('wizard') - base * 2, 9);
    // Lucid's regen with it.
    for (let i = 0; i < 40 && p.combat!.action; i++) step(w);
    p.vitals!.mana = 0;
    step(w);
    expect(p.vitals!.mana).toBeCloseTo(base * 2, 9);
    w.dispose();
  });
});

describe('saves', () => {
  it('an old save without trait data loads clean, and a Pacha staff in a save keeps its trait', async () => {
    const { w } = await village();
    // The v7 fixture predates the traits: it migrates and loads as it is.
    const old = JSON.parse(fs.readFileSync(path.join(__dirname, '../save/fixtures/save-v7.json'), 'utf8'));
    const loaded = migrate(structuredClone(old));
    expect(() => w.applySave(loaded)).not.toThrow();
    const p = w.playerEntity(0)!;
    expect(p.progress!.equipment.staff).toBe(old.player.equipment.staff);
    expect(pachaTraitOf(p.progress!.equipment.staff)).toBeNull();
    expect(p.combat!.verse).toBeUndefined();
    // A save holding the Heartwood Staff: no trait field is written, and the trait comes back from the item.
    p.progress!.inventory.itm_staff_heartwood = 1;
    step(w, ui([{ kind: 'equip', item: 'itm_staff_heartwood' }]));
    expect(w.playerEntity(0)!.progress!.equipment.staff).toBe('itm_staff_heartwood');
    const save = JSON.parse(JSON.stringify(w.toSave({ savedAt: '2026-12-10T00:00:00.000Z', build: 'test', region: 'sproutvale' })));
    expect(JSON.stringify(save)).not.toMatch(/"trait"|"verse"|"hurtAt"/);
    w.applySave(migrate(save));
    const q = w.playerEntity(0)!;
    expect(q.progress!.equipment.staff).toBe('itm_staff_heartwood');
    expect(staffHasTrait(q.progress!.equipment.staff, 'finishedSong')).toBe(true);
    w.dispose();
  });
});
