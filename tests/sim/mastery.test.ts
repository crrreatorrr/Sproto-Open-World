import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/content/enemies';
import { MANA_PER_RANK, MASTERY_MAX_RANK, MASTERY_XP, PACHA_MASTERY_MULT, inPacha } from '../../src/content/mastery';
import { LEVEL_CAP, xpForLevel } from '../../src/content/progression';
import { SANDBOX } from '../../src/content/sandbox';
import { migrate } from '../../src/save/migrations';
import { BTN, idleInput, type AimRay, type InputCommand } from '../../src/sim/commands';
import type { Entity } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import { masteryOf, masteryTick, type MasteryCtx } from '../../src/sim/systems/mastery';
import type { SimWorld } from '../../src/sim/SimWorld';
import { combatWorld, step } from './combatHelpers';

/** Magic Mastery (expansion plan §6.4): a magic level from spell kills, 1–10. */

const level = { ...SANDBOX, enemies: [] };
const world = () => combatWorld({ level });

/** A camera behind the player at the origin, looking at `to`. */
function rayTo(to: { x: number; y: number; z: number }): AimRay {
  const from = { x: 0, y: 1.95, z: -4.6 };
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  const l = Math.hypot(d.x, d.y, d.z);
  return { from, dir: { x: d.x / l, y: d.y / l, z: d.z / l } };
}
const cmd = (aim: AimRay | undefined, press = 0): InputCommand => ({ ...idleInput(0), ...(aim ? { aim } : {}), pressed: press, held: press });

/** A grunt one hit from death, `z` m in front of the player at the origin. */
function gruntAt(w: SimWorld, z: number): Entity {
  const g = w.spawnEnemy('grunt', { x: 0, y: 0, z }, Math.PI);
  g.vitals!.hp = 1;
  return g;
}

/** Run until `target` dies, pressing `button` on the first tick; returns every event. */
function killWith(w: SimWorld, target: Entity, button: number, aim?: AimRay): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < 180 && target.combat!.action?.kind !== 'dead'; i++) out.push(...step(w, cmd(aim, i === 0 ? button : 0)));
  expect(target.combat!.action?.kind).toBe('dead');
  return out;
}

/** A bare mastery tick over hand-made entities and events. */
function bare(): { ctx: MasteryCtx; p: Entity; foe: Entity } {
  const p = { id: 1, kind: 'player', owner: 0, tf: { pos: { x: 0, y: 0, z: 0 } }, progress: { level: 1, skills: {} }, vitals: { mana: 100, manaMax: 100 } } as unknown as Entity;
  const foe = { id: 2, kind: 'enemy', tf: { pos: { x: 0, y: 0, z: 3 } }, brain: { def: 'grunt' } } as unknown as Entity;
  const byId = new Map([[p.id, p], [foe.id, foe]]);
  return { p, foe, ctx: { entities: [p, foe], events: [], world: { flags: {}, openedChests: [], killedUniques: [] }, get: (id) => byId.get(id), recompute: () => {} } };
}
const hit = (attacker: Entity, target: Entity, move: string): SimEvent => ({ type: 'hit', attacker: attacker.id, target: target.id, move, damage: 1, kind: move === 'bolt' ? 'arcane' : 'physical', affinity: 'normal', crit: false, heavy: false, pos: { x: 0, y: 0, z: 0 }, hitstop: 0 });
const death = (dead: Entity, killer: Entity): SimEvent => ({ type: 'death', entity: dead.id, killer: killer.id });

describe('Magic Mastery', () => {
  it('a spell kill gives mastery XP and a staff kill gives none', async () => {
    const { w, p } = await world();
    const g = gruntAt(w, 2);
    killWith(w, g, BTN.light);
    expect(masteryOf(p.progress!).xp).toBe(0);
    for (let i = 0; i < 90; i++) step(w);
    const g2 = gruntAt(w, 8);
    killWith(w, g2, BTN.spell1, rayTo({ x: 0, y: 1, z: 8 }));
    expect(masteryOf(p.progress!)).toMatchObject({ rank: 1, xp: ENEMIES.grunt.xp });
    w.dispose();
  });

  it('a spell kill in Pacha gives three times as much', () => {
    const out = bare();
    out.ctx.events.push(hit(out.p, out.foe, 'bolt'), death(out.foe, out.p));
    masteryTick(out.ctx);
    expect(masteryOf(out.p.progress!).xp).toBe(ENEMIES.grunt.xp);
    const pacha = bare();
    expect(inPacha(5300, 200)).toBe(true);
    pacha.p.tf.pos = { x: 5300, y: 0, z: 200 };
    pacha.foe.tf.pos = { x: 5300, y: 0, z: 203 };
    pacha.ctx.events.push(hit(pacha.p, pacha.foe, 'bolt'), death(pacha.foe, pacha.p));
    masteryTick(pacha.ctx);
    expect(PACHA_MASTERY_MULT).toBe(3);
    expect(masteryOf(pacha.p.progress!).xp).toBe(ENEMIES.grunt.xp * 3);
    // It is where the enemy is that counts, wherever the spell came from.
    const across = bare();
    across.foe.tf.pos = { x: 5121, y: 0, z: 200 };
    across.ctx.events.push(hit(across.p, across.foe, 'bolt'), death(across.foe, across.p));
    masteryTick(across.ctx);
    expect(masteryOf(across.p.progress!).xp).toBe(ENEMIES.grunt.xp * 3);
  });

  it('only the killing hit counts: a staff blow after a spell earns nothing', () => {
    const { ctx, p, foe } = bare();
    ctx.events.push(hit(p, foe, 'bolt'), hit(p, foe, 'light1'), death(foe, p));
    masteryTick(ctx);
    expect(masteryOf(p.progress!).xp).toBe(0);
  });

  it('reaching a rank gives one Magic point, +5 % max mana, and sets mastery.<n>', async () => {
    const { w, p } = await world();
    const mana = p.vitals!.manaMax;
    p.progress!.mastery = { rank: 1, xp: MASTERY_XP[1] - 1, points: 0 };
    const g = gruntAt(w, 8);
    const ev = killWith(w, g, BTN.spell1, rayTo({ x: 0, y: 1, z: 8 }));
    expect(masteryOf(p.progress!)).toMatchObject({ rank: 2, points: 1 });
    expect(w.world.flags['mastery.2']).toBe(1);
    expect(ev.filter((e) => e.type === 'masteryRank')).toEqual([{ type: 'masteryRank', entity: p.id, rank: 2, points: 1 }]);
    expect(MANA_PER_RANK).toBe(0.05);
    expect(p.vitals!.manaMax).toBe(Math.round(mana * 1.05));
    // The usual level-up points are untouched.
    expect(p.progress!.points).toBe(0);
    w.dispose();
  });

  it('mastery points can be spent only on the Magic branch', async () => {
    const { w, p } = await world();
    const pr = p.progress!;
    pr.mastery = { rank: 3, xp: MASTERY_XP[2], points: 2 };
    pr.points = 1;
    const spend = (skill: 'spellPower' | 'focus' | 'attack') => step(w, { ...idleInput(0), ui: [{ kind: 'spendSkill', skill }] });
    // Magic spends mastery points first.
    spend('spellPower');
    expect(pr.mastery).toMatchObject({ points: 1 });
    expect(pr.points).toBe(1);
    // Combat never takes them.
    spend('attack');
    expect(pr.points).toBe(0);
    expect(pr.skills.attack).toBe(1);
    const refused = spend('attack').filter((e) => e.type === 'refused');
    expect(refused).toHaveLength(1);
    expect(pr.skills.attack).toBe(1);
    expect(pr.mastery).toMatchObject({ points: 1 });
    spend('focus');
    expect(pr.mastery).toMatchObject({ points: 0 });
    expect(pr.skills).toMatchObject({ spellPower: 1, focus: 1, attack: 1 });
    w.dispose();
  });

  it('a respec gives mastery points back as mastery points', async () => {
    const { w, p } = await world();
    const pr = p.progress!;
    pr.mastery = { rank: 3, xp: MASTERY_XP[2], points: 0 };
    pr.skills.spellPower = 2;
    pr.skills.attack = 1;
    pr.atShrine = 'shrine_x';
    pr.sprouts = 1000;
    step(w, { ...idleInput(0), ui: [{ kind: 'respecSkills' }] });
    expect(pr.mastery).toMatchObject({ points: 2 });
    expect(pr.points).toBe(1);
    w.dispose();
  });

  it('rank stops at 10', () => {
    const { ctx, p, foe } = bare();
    p.progress!.mastery = { rank: 9, xp: MASTERY_XP[9] - 1, points: 0 };
    ctx.events.push(hit(p, foe, 'bolt'), death(foe, p));
    masteryTick(ctx);
    expect(masteryOf(p.progress!).rank).toBe(MASTERY_MAX_RANK);
    expect(MASTERY_MAX_RANK).toBe(10);
    for (let i = 0; i < 50; i++) {
      ctx.events.length = 0;
      ctx.events.push(hit(p, foe, 'bolt'), death(foe, p));
      masteryTick(ctx);
    }
    expect(masteryOf(p.progress!)).toMatchObject({ rank: 10, points: 1 });
    // The XP stops at rank 10's too, in play as on load.
    expect(masteryOf(p.progress!).xp).toBe(MASTERY_XP[9]);
    expect(ctx.world.flags['mastery.10']).toBe(1);
    expect(ctx.world.flags['mastery.11']).toBeUndefined();
  });

  it('a save without mastery loads as rank 1', async () => {
    const { w, p } = await world();
    const mana = p.vitals!.manaMax;
    const save = JSON.parse(JSON.stringify(w.toSave({ savedAt: '2026-12-08T00:00:00.000Z', build: 'test', region: 'sproutvale' })));
    expect(save.player.mastery).toBeUndefined();
    w.applySave(migrate(save));
    expect(masteryOf(w.playerEntity(0)!.progress!)).toEqual({ rank: 1, xp: 0, points: 0 });
    expect(w.playerEntity(0)!.vitals!.manaMax).toBe(mana);
    // A damaged mastery field is let go: rank 1, the save still loads.
    const bad = { ...save, player: { ...save.player, mastery: { rank: 99, xp: -4, points: 'x' } } };
    expect(migrate(bad).player.mastery).toBeUndefined();
    // A sound one is kept.
    const good = { ...save, player: { ...save.player, mastery: { rank: 4, xp: MASTERY_XP[3], points: 1 } } };
    w.applySave(migrate(good));
    expect(masteryOf(w.playerEntity(0)!.progress!)).toEqual({ rank: 4, xp: MASTERY_XP[3], points: 1 });
    expect(w.playerEntity(0)!.vitals!.manaMax).toBe(Math.round(mana * (1 + 3 * MANA_PER_RANK)));
    void p;
    w.dispose();
  });

  it('the table is cumulative and rises every rank', () => {
    expect(MASTERY_XP).toHaveLength(10);
    expect(MASTERY_XP[0]).toBe(0);
    for (let r = 1; r < 10; r++) expect(MASTERY_XP[r]).toBeGreaterThan(MASTERY_XP[r - 1]);
    // Rank 10 is never more XP than Pacha's multiple of the whole level curve (balance Q1: Act Two's
    // spell kills pay three times their XP, so the tuned table passes the curve itself).
    expect(MASTERY_XP[9]).toBeLessThan(PACHA_MASTERY_MULT * xpForLevel(LEVEL_CAP));
  });
});

describe('the rank badge on the Skills tab', () => {
  it('shows the rank beside the level, the XP to the next rank and the Magic points', async () => {
    const { masteryBadge } = await import('../../src/ui/rpgText');
    const base = { level: 12 } as Parameters<typeof masteryBadge>[0];
    expect(masteryBadge(base).text).toBe(`Level 12 · Magic Mastery 1 (0 / ${MASTERY_XP[1]} XP)`);
    expect(masteryBadge({ ...base, mastery: { rank: 3, xp: MASTERY_XP[2] + 50, points: 1 } }).text)
      .toBe(`Level 12 · Magic Mastery 3 (50 / ${MASTERY_XP[3] - MASTERY_XP[2]} XP) · 1 Magic point`);
    expect(masteryBadge({ ...base, mastery: { rank: 10, xp: MASTERY_XP[9], points: 0 } }).text).toBe('Level 12 · Magic Mastery 10 (highest rank)');
  });
});
