import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/content/enemies';
import { SANDBOX } from '../../src/content/sandbox';
import { idleInput } from '../../src/sim/commands';
import type { Entity } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import type { SimWorld } from '../../src/sim/SimWorld';
import { bossWorld, moveOf, startFight } from './bossHelpers';
import { combatWorld, forceEnemyAttack, step } from './combatHelpers';

/**
 * BOSS-10: a boss's phase steps the tick its health crosses a line, not when its current attack ends,
 * and one phase at a time: a burst from phase 1 to under the phase-3 line plays phase 2 (and its
 * roar), then phase 3 (and its roar).
 */

const YARD = { ...SANDBOX, enemies: [], shapes: [], ground: { size: 400, color: 0 } };

async function yardFight(id: string): Promise<{ w: SimWorld; p: Entity; boss: Entity }> {
  const { w, p } = await combatWorld({ level: YARD, pos: { x: 0, y: 0, z: 9 } });
  const boss = w.spawnEnemy(id, { x: 0, y: 0, z: 0 }, 0);
  for (let i = 0; i < 900 && boss.boss!.state !== 'fight'; i++) tick(w, p);
  expect(boss.boss!.state).toBe('fight');
  return { w, p, boss };
}

function tick(w: SimWorld, p: Entity): SimEvent[] {
  p.vitals!.hp = p.vitals!.hpMax;
  return step(w, idleInput(p.tf.yaw));
}

const phases = (evs: readonly SimEvent[]) => evs.flatMap((e) => (e.type === 'bossPhase' ? [e.phase] : []));
const roars = (evs: readonly SimEvent[], boss: Entity) =>
  evs.filter((e) => e.type === 'telegraph' && e.entity === boss.id && e.move === ENEMIES[boss.brain!.def].boss!.roar).length;

describe('boss phase changes (BOSS-10)', () => {
  it.each(['scrapjaw', 'glowie'])('%s: the phase changes the tick its line is crossed mid-attack, and the roar follows the attack', async (id) => {
    const { w, p, boss } = await yardFight(id);
    const cfg = ENEMIES[id].boss!;
    // A long move, so the line is crossed with most of it to go.
    const move = ENEMIES[id].moves.filter((m) => !m.chainOnly && m.weight > 0 && (!m.phases || m.phases.includes(1))).sort((a, b) => b.windup - a.windup)[0];
    forceEnemyAttack(boss, move.id);
    tick(w, p);
    expect(moveOf(boss)).toBe(move.id);
    boss.vitals!.hp = boss.vitals!.hpMax * cfg.phase2 - 1;
    const evs = tick(w, p);
    expect(phases(evs), 'the phase changes at once').toEqual([2]);
    expect(boss.boss!.phase).toBe(2);
    expect(moveOf(boss), 'the attack under way goes on').toBe(move.id);
    // The next thing it does when the attack is over is roar.
    const after: SimEvent[] = [];
    for (let i = 0; i < 600 && moveOf(boss) === move.id; i++) after.push(...tick(w, p));
    for (let i = 0; i < 600 && !moveOf(boss); i++) after.push(...tick(w, p));
    expect(moveOf(boss)).toBe(cfg.roar);
    expect(phases(after)).toEqual([]);
    w.dispose();
  }, 60_000);

  it.each(['scrapjaw', 'glowie', 'sproto_beast'])('%s: a burst from phase 1 past the phase-3 line plays phase 2 and its roar, then phase 3 and its roar', async (id) => {
    const { w, p, boss } = await yardFight(id);
    const cfg = ENEMIES[id].boss!;
    const move = ENEMIES[id].moves.find((m) => !m.chainOnly && m.weight > 0 && (!m.phases || m.phases.includes(1)))!;
    forceEnemyAttack(boss, move.id);
    tick(w, p);
    boss.vitals!.hp = boss.vitals!.hpMax * cfg.phase3 - 1;
    const evs: SimEvent[] = [];
    for (let i = 0; i < 1800 && roars(evs, boss) < 2; i++) evs.push(...tick(w, p));
    expect(phases(evs)).toEqual([2, 3]);
    expect(roars(evs, boss)).toBe(2);
    // Phase 3 comes only once phase 2's roar has played.
    const second = evs.findIndex((e) => e.type === 'bossPhase' && e.phase === 3);
    const firstRoar = evs.findIndex((e) => e.type === 'telegraph' && e.entity === boss.id && e.move === cfg.roar);
    expect(firstRoar).toBeGreaterThanOrEqual(0);
    expect(second).toBeGreaterThan(firstRoar);
    expect(boss.boss!.phase).toBe(3);
    w.dispose();
  }, 60_000);

  it('the Skyfire Drake also steps one phase at a time', async () => {
    const { w, p, boss } = await bossWorld('skyfire_drake');
    startFight(w, p, boss);
    const cfg = ENEMIES.skyfire_drake.boss!;
    boss.vitals!.hp = boss.vitals!.hpMax * cfg.phase3 - 1;
    const evs: SimEvent[] = [];
    for (let i = 0; i < 3000 && roars(evs, boss) < 2; i++) evs.push(...tick(w, p));
    expect(phases(evs)).toEqual([2, 3]);
    expect(roars(evs, boss)).toBe(2);
    w.dispose();
  }, 120_000);
});
