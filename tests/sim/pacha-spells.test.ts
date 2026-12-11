import { describe, expect, it } from 'vitest';
import { ATTUNE_SLOTS, SPELLS, type SpellId } from '../../src/content/spells';
import { MERCHANTS } from '../../src/content/loot';
import { masteryFlag } from '../../src/content/mastery';
import { PACHA_TOMES } from '../../src/content/packs/pacha/shop';
import { PACHA_SPELL_IDS } from '../../src/content/packs/pacha/spells';
import { sigilConstruct, sigilItem } from '../../src/content/packs/pacha/lessons';
import type { SigilLesson } from '../../src/content/enemies';
import { resolveHit, type HitInfo } from '../../src/sim/combat/hits';
import { applyStatus } from '../../src/sim/combat/statuses';
import type { UiAction } from '../../src/sim/commands';
import type { Entity } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import type { SimWorld } from '../../src/sim/SimWorld';
import { applyEffects } from '../../src/sim/systems/rpg';
import { BTN, combatWorld, press, stepN, type TickEvents } from './combatHelpers';
import { ctxOf } from './m1bHelpers';
import { evs, rpgCtx, tick1, ui, village } from './m3Helpers';

/** Pacha's spells, the Spellbook and the lessons (expansion plan §6.5, §6.10; implementation plan P2). */

const WIZARD = 'grand_wizard';
const buy = (item: string, merchant = WIZARD): UiAction => ({ kind: 'buy', merchant, item });
const tomeOf = (spell: SpellId) => PACHA_TOMES.find((t) => t.spell === spell)!;

/** A village player at the Grand Wizard's open shop, rich, at Mastery 10. */
async function atSpellbook(known: readonly SpellId[] = []) {
  const v = await village();
  applyEffects(rpgCtx(v.w), v.p, known.map((s) => ({ learnSpell: s })));
  v.prog().sprouts = 100_000;
  for (let n = 2; n <= 10; n++) v.w.world.flags[masteryFlag(n)] = 1;
  v.prog().shop = WIZARD;
  return v;
}

describe('the Spellbook', () => {
  it('each tome teaches its spell when bought, and only at the Grand Wizard', async () => {
    const { w, prog } = await atSpellbook();
    for (const t of PACHA_TOMES) {
      // Sold nowhere else: the village merchant has none of it.
      prog().shop = 'merchant_village';
      expect(evs(tick1(w, ui([buy(t.tome, 'merchant_village')])), 'refused')).toMatchObject([{ action: 'buy', reason: 'Sold out.' }]);
      expect(prog().spells).not.toContain(t.spell);
      prog().shop = WIZARD;
      const before = prog().sprouts;
      const e = tick1(w, ui([buy(t.tome)]));
      expect(evs(e, 'bought')).toMatchObject([{ merchant: WIZARD, item: t.tome, price: t.price }]);
      expect(evs(e, 'spellLearned')).toMatchObject([{ spell: t.spell }]);
      expect(prog().spells).toContain(t.spell);
      // A tome is read at once: nothing goes in the bags.
      expect(prog().inventory[t.tome]).toBeUndefined();
      expect(prog().sprouts).toBe(before - t.price);
      // And once: the shop has one of each.
      expect(evs(tick1(w, ui([buy(t.tome)])), 'refused')).toMatchObject([{ action: 'buy' }]);
    }
    expect(PACHA_SPELL_IDS.every((s) => prog().spells.includes(s))).toBe(true);
    w.dispose();
  });

  it('a tome is not for sale before its Mastery rank', async () => {
    const { w, prog } = await atSpellbook();
    const starfall = tomeOf('starfall');
    delete w.world.flags[masteryFlag(starfall.rank)];
    expect(evs(tick1(w, ui([buy(starfall.tome)])), 'refused')).toMatchObject([{ action: 'buy', reason: 'Not for sale yet.' }]);
    expect(prog().spells).not.toContain('starfall');
    w.world.flags[masteryFlag(starfall.rank)] = 1;
    expect(evs(tick1(w, ui([buy(starfall.tome)])), 'spellLearned')).toMatchObject([{ spell: 'starfall' }]);
    expect(MERCHANTS[WIZARD].after?.[starfall.tome]).toBe('mastery.9');
    w.dispose();
  });

  it('a learned Pacha spell joins the attuned set when there is room', async () => {
    const { w, prog } = await atSpellbook();
    expect(prog().attuned.length).toBeLessThan(ATTUNE_SLOTS);
    tick1(w, ui([buy(tomeOf('iceLance').tome)]));
    expect(prog().attuned).toContain('iceLance');
    expect(prog().loadout).toContain('iceLance');
    w.dispose();
  });

  it('with the attuned set full, a bought spell waits in the spell book', async () => {
    const base = (Object.keys(SPELLS) as SpellId[]).filter((s) => !PACHA_SPELL_IDS.includes(s));
    const { w, prog } = await atSpellbook(base.slice(0, ATTUNE_SLOTS));
    expect(prog().attuned).toHaveLength(ATTUNE_SLOTS);
    tick1(w, ui([buy(tomeOf('moonstep').tome)]));
    expect(prog().spells).toContain('moonstep');
    expect(prog().attuned).not.toContain('moonstep');
    w.dispose();
  });
});

// ---------------------------------------------------------------- the spells in a fight

/** A sandbox player with `spell` on the first button and a full mana bar. */
async function caster(spell: SpellId) {
  const { w, p } = await combatWorld();
  const pr = p.progress!;
  if (!pr.spells.includes(spell)) pr.spells.push(spell);
  pr.loadout[0] = spell;
  p.vitals!.mana = p.vitals!.manaMax;
  return { w, p };
}

const cast = (w: SimWorld, n: number): TickEvents[] => stepN(w, n, (i) => (i === 0 ? press(BTN.spell1) : press(0)));
const hitsBy = (events: readonly TickEvents[], move: string, target?: number) =>
  events.map((x) => x.ev).filter((e): e is Extract<SimEvent, { type: 'hit' }> => e.type === 'hit' && e.move === move && (target === undefined || e.target === target));
const dummy = (w: SimWorld, z: number, x = 0): Entity => w.spawnEnemy('dummy_passive', { x, y: 0, z }, Math.PI);

describe("Pacha's spells", () => {
  it('Ice Lance flies through every foe in a line, chilling each', async () => {
    const { w } = await caster('iceLance');
    const ds = [4, 7, 10].map((z) => dummy(w, z));
    const events = cast(w, 60);
    for (const d of ds) {
      expect(hitsBy(events, 'iceLance', d.id).length, `dummy at z ${d.tf.pos.z}`).toBe(1);
      expect(d.statuses?.chill?.stacks).toBe(2);
    }
    w.dispose();
  });

  it('Thunderclap knocks down and shocks what is near, and not what is far', async () => {
    const { w } = await caster('thunderclap');
    const near = dummy(w, 2);
    const far = dummy(w, 9);
    const events = cast(w, 30);
    expect(hitsBy(events, 'thunderclap', near.id)).toHaveLength(1);
    expect(hitsBy(events, 'thunderclap', far.id)).toHaveLength(0);
    expect(events.some((x) => x.ev.type === 'status' && x.ev.entity === near.id && x.ev.status === 'shock')).toBe(true);
    w.dispose();
  });

  it('Emberfall rains on its target for 4 s, a strike every 20 ticks, and burns', async () => {
    const { w } = await caster('emberfall');
    const d = dummy(w, 6);
    const effect = SPELLS.emberfall.effect as { ticks: number; every: number };
    const events = cast(w, SPELLS.emberfall.release + effect.ticks + 30);
    expect(hitsBy(events, 'emberfall', d.id)).toHaveLength(effect.ticks / effect.every);
    expect(events.some((x) => x.ev.type === 'status' && x.ev.entity === d.id && x.ev.status === 'burn')).toBe(true);
    expect(events.filter((x) => x.ev.type === 'spellFx' && x.ev.fx === 'emberfall').length).toBeGreaterThanOrEqual(effect.ticks / effect.every);
    expect(w.entities.some((e) => e.pachaArea)).toBe(false);
    w.dispose();
  });

  it('Starfall strikes again and again across its circle, then is gone', async () => {
    const { w } = await caster('starfall');
    const d = dummy(w, 10);
    const events = cast(w, SPELLS.starfall.release + 240);
    expect(hitsBy(events, 'starfall', d.id).length).toBeGreaterThanOrEqual(2);
    expect(w.entities.some((e) => e.pachaArea)).toBe(false);
    w.dispose();
  });

  it('Moonstep carries you 7 m and nothing touches you as you go', async () => {
    const { w, p } = await caster('moonstep');
    const events = cast(w, SPELLS.moonstep.release + 1);
    const blink = events.map((x) => x.ev).find((e) => e.type === 'blink');
    expect(blink).toBeDefined();
    expect(p.tf.pos.z).toBeGreaterThan(5);
    expect(p.tf.pos.z).toBeLessThanOrEqual(7.01);
    expect(p.combat!.action?.kind).toBe('blink');
    const attacker = dummy(w, p.tf.pos.z + 1.5);
    const out = resolveHit(ctxOf(w), attacker, p, blow());
    expect(out).toBe('dodged');
    w.dispose();
  });

  it('Petal Ward takes 30% of max health in blows, then wears off', async () => {
    const { w, p } = await caster('petalWard');
    cast(w, SPELLS.petalWard.release + 1);
    const ward = p.petalWard!;
    expect(ward.hp).toBeCloseTo(p.vitals!.hpMax * 0.3, 9);
    const attacker = dummy(w, 2);
    const full = ward.hp;
    const hp = p.vitals!.hp;
    const hitDamage = (ctx: ReturnType<typeof ctxOf>) => ctx.events.find((e): e is Extract<SimEvent, { type: 'hit' }> => e.type === 'hit')!.damage;
    const warded = ctxOf(w);
    resolveHit(warded, attacker, p, blow(10));
    // The ward took it all: the health bar didn't move, and the hit shows nothing through.
    expect(hitDamage(warded)).toBe(0);
    expect(p.vitals!.hp).toBe(hp);
    const absorbed = full - p.petalWard!.hp;
    expect(absorbed).toBeGreaterThan(0);
    stepN(w, 360);
    expect(p.petalWard).toBeUndefined();
    // Without it, the same blow lands in full: what the ward took.
    p.combat!.action = null;
    const bare = ctxOf(w);
    resolveHit(bare, attacker, p, blow(10));
    expect(hitDamage(bare)).toBeCloseTo(absorbed, 9);
    w.dispose();
  });

  it('Arcane Orb pulses on a foe again and again as it drifts past', async () => {
    const { w } = await caster('arcaneOrb');
    const d = dummy(w, 6);
    const events = cast(w, 300);
    expect(hitsBy(events, 'arcaneOrb', d.id).length).toBeGreaterThanOrEqual(2);
    expect(w.entities.some((e) => e.pachaArea)).toBe(false);
    w.dispose();
  });

  it('Mote Familiar shoots Bolts of its own for 20 s, then goes', async () => {
    const { w, p } = await caster('moteFamiliar');
    const d = dummy(w, 8);
    const events = cast(w, 300);
    expect(w.entities.filter((e) => e.pachaArea?.owner === p.id)).toHaveLength(1);
    expect(hitsBy(events, 'moteFamiliar', d.id).length).toBeGreaterThanOrEqual(3);
    stepN(w, 1200);
    expect(w.entities.some((e) => e.pachaArea)).toBe(false);
    w.dispose();
  });
});

// ---------------------------------------------------------------- the lessons

/** An enemy blow (or a spell, by `move`) at the target. */
function blow(base = 30, over: Partial<HitInfo> = {}): HitInfo {
  return {
    move: 'swing', base, kind: 'physical', poise: 10, hitstun: 0, knockdown: false, pushback: 0, hitstop: 0,
    unblockable: false, heavy: false, crit: false, mana: 0, from: { x: 0, y: 0, z: 0 }, projectile: false, ...over,
  };
}
const spell = (move: string, over: Partial<HitInfo> = {}) => blow(30, { move, kind: 'arcane', projectile: true, unblockable: true, ...over });
const melee = (heavy: boolean) => blow(30, { move: heavy ? 'heavy1' : 'light1', melee: true, heavy });

async function construct(lesson: SigilLesson) {
  const { w, p } = await combatWorld();
  const c = w.spawnEnemy(sigilConstruct(lesson), { x: 0, y: 0, z: 1.5 }, Math.PI);
  /** The damage of one hit on the construct. */
  const dmg = (info: HitInfo): number => {
    const ctx = ctxOf(w);
    resolveHit(ctx, p, c, info);
    return ctx.events.find((e): e is Extract<SimEvent, { type: 'hit' }> => e.type === 'hit')?.damage ?? 0;
  };
  return { w, p, c, dmg };
}

describe('the Sigil Constructs', () => {
  it('Light: only Arcane Bolt breaks it', async () => {
    const { w, dmg } = await construct('light');
    expect(dmg(melee(true))).toBe(0);
    expect(dmg(spell('blast'))).toBe(0);
    expect(dmg(spell('chainZap'))).toBe(0);
    expect(dmg(spell('bolt'))).toBeGreaterThan(0);
    w.dispose();
  });

  it('Embers: only fire, and its Burn', async () => {
    const { w, p, c, dmg } = await construct('embers');
    expect(dmg(spell('bolt'))).toBe(0);
    expect(dmg(melee(false))).toBe(0);
    expect(dmg(spell('blast'))).toBeGreaterThan(0);
    expect(dmg(spell('emberfall'))).toBeGreaterThan(0);
    const ctx = ctxOf(w);
    applyStatus(ctx, c, 'chill', 3, p.id);
    expect(c.combat!.action?.kind).not.toBe('frozen');
    applyStatus(ctx, c, 'burn', 1, p.id);
    expect(c.statuses?.burn).toBeDefined();
    const hp = c.vitals!.hp;
    stepN(w, 30);
    expect(c.vitals!.hp).toBeLessThan(hp);
    w.dispose();
  });

  it('Frost: freeze it, then shatter it with a heavy blow', async () => {
    const { w, p, c, dmg } = await construct('frost');
    expect(dmg(melee(true))).toBe(0);
    expect(dmg(spell('frostNova'))).toBe(0);
    // Chill-weak: Frost Nova's two stacks and one for the weakness freeze it.
    applyStatus(ctxOf(w), c, 'chill', 2, p.id);
    expect(c.combat!.action?.kind).toBe('frozen');
    expect(dmg(melee(false))).toBe(0);
    expect(dmg(melee(true))).toBeGreaterThan(0);
    w.dispose();
  });

  it('Storms: only Chain Zap', async () => {
    const { w, dmg } = await construct('storms');
    expect(dmg(spell('bolt'))).toBe(0);
    expect(dmg(spell('thunderclap'))).toBe(0);
    expect(dmg(spell('chainZap'))).toBeGreaterThan(0);
    w.dispose();
  });

  it('Weaving: only a spell woven after a melee hit', async () => {
    const { w, dmg } = await construct('weaving');
    expect(dmg(melee(true))).toBe(0);
    expect(dmg(spell('bolt'))).toBe(0);
    expect(dmg(spell('bolt', { woven: true }))).toBeGreaterThan(0);
    w.dispose();
  });

  it('a woven Bolt carries its weaving to the Weaving construct', async () => {
    const { w, p } = await caster('bolt');
    const c = w.spawnEnemy(sigilConstruct('weaving'), { x: 0, y: 0, z: 5 }, Math.PI);
    p.combat!.lastHitTick = w.now;
    const events = cast(w, 40);
    const hits = hitsBy(events, 'bolt', c.id);
    expect(hits).toHaveLength(1);
    expect(hits[0].damage).toBeGreaterThan(0);
    w.dispose();
  });

  it('broken, a construct drops its sigil', async () => {
    const { w } = await caster('bolt');
    const c = w.spawnEnemy(sigilConstruct('light'), { x: 0, y: 0, z: 4 }, Math.PI);
    c.vitals!.hp = 1;
    const events = cast(w, 60);
    expect(events.some((x) => x.ev.type === 'death' && x.ev.entity === c.id)).toBe(true);
    expect(w.entities.some((e) => e.pickup?.item === sigilItem('light'))).toBe(true);
    w.dispose();
  });
});
