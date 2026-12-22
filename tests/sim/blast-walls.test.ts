import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/content/enemies';
import { SANDBOX, type LevelDef } from '../../src/content/sandbox';
import { SPELLS, type SpellId } from '../../src/content/spells';
import type { SpawnSpellProjectile } from '../../src/sim/combat/spells';
import { releaseSurge } from '../../src/sim/combat/powers/surge';
import type { Entity } from '../../src/sim/entity';
import { BTN, combatWorld, press, step } from './combatHelpers';
import { ctxOf } from './m1bHelpers';

/** Walls stop every blast, not only a gun's: a spell's, a rain's, a wave's and an enemy's circle (QA SIM-11). */

const OPEN: LevelDef = { ...SANDBOX, enemies: [], shapes: [] };
const box = (z: number, half: number, h: number): LevelDef => ({ ...OPEN, shapes: [{ kind: 'box', pos: [0, h / 2, z], half: [8, h / 2, half] }] });
/** 0.6 m of wall across the way, from z 1.7 to 2.3. */
const WALL = box(2, 0.3, 4);
/** The same, knee high. */
const KERB = box(2, 0.3, 0.5);
/** The foe behind it. */
const FOE = { x: 0, y: 0, z: 3.1 };

/** What the foe lost to `act`, over `ticks`. */
async function lost(level: LevelDef, act: (w: Awaited<ReturnType<typeof combatWorld>>, foe: Entity) => void, ticks = 260): Promise<number> {
  const c = await combatWorld({ level });
  const foe = c.w.spawnEnemy('dummy_passive', FOE);
  foe.vitals!.hp = foe.vitals!.hpMax = 1e6;
  step(c.w);
  act(c, foe);
  for (let i = 0; i < ticks; i++) step(c.w);
  const out = 1e6 - foe.vitals!.hp;
  c.w.dispose();
  return out;
}

const cast = (id: SpellId) => ({ w, p }: Awaited<ReturnType<typeof combatWorld>>): void => {
  const pr = p.progress!;
  if (!pr.spells.includes(id)) pr.spells.push(id);
  pr.loadout[0] = id;
  p.vitals!.mana = p.vitals!.manaMax = 1000;
  step(w, press(BTN.spell1));
};
/** A rain's middle, put down on the caster's side of the wall. */
const rain = (id: SpellId) => ({ w, p }: Awaited<ReturnType<typeof combatWorld>>): void => {
  const at = { x: 0, y: 0, z: 1.4 };
  (w as unknown as { spawnSpellProjectile: SpawnSpellProjectile }).spawnSpellProjectile({
    kind: 'area', tf: { pos: at, prevPos: { ...at }, yaw: 0, prevYaw: 0, vel: { x: 0, y: 0, z: 0 } },
    pachaArea: { spell: id, owner: p.id, age: 0, damage: 50, woven: false }, view: { model: 'pacha_rain' },
  });
};
const surge = ({ w, p }: Awaited<ReturnType<typeof combatWorld>>): void =>
  releaseSurge(ctxOf(w), p, 50, (e) => (w as unknown as { spawnSpellProjectile: SpawnSpellProjectile }).spawnSpellProjectile(e));

describe("a player's blast", () => {
  it.each<[string, Parameters<typeof lost>[1]]>([
    ['Blast', cast('blast')], ['Frost Nova', cast('frostNova')], ['Thunderclap', cast('thunderclap')], ['Emberfall', rain('emberfall')], ['Sprout Surge', surge],
  ])('%s: stopped by a wall, not by a kerb or by nothing', async (_, act) => {
    expect(await lost(OPEN, act), 'in the open').toBeGreaterThan(0);
    expect(await lost(KERB, act), 'over a kerb').toBeGreaterThan(0);
    expect(await lost(WALL, act), 'behind the wall').toBe(0);
  });

  it('a ring leaves no Chill through the wall either', async () => {
    const { w, p } = await combatWorld({ level: WALL });
    const g = w.spawnEnemy('dummy_passive', FOE);
    step(w);
    cast('frostNova')({ w, p });
    for (let i = 0; i < SPELLS.frostNova.release + 5; i++) step(w);
    expect(g.statuses?.chill).toBeUndefined();
    w.dispose();
  });
});

describe("an enemy's circle on the ground", () => {
  const [def, move] = Object.values(ENEMIES).flatMap((d) => d.moves.filter((m) => m.area && !m.projectile && !m.noHit && !m.burrow && m.area.radius >= 2.5).map((m) => [d, m] as const))[0];
  const hurt = async (level: LevelDef, circleZ: number): Promise<number> => {
    const { w, p } = await combatWorld({ level, pos: FOE });
    const e = w.spawnEnemy(def.id, { x: 0, y: 0, z: -4 });
    step(w);
    p.vitals!.hp = p.vitals!.hpMax = 1e5;
    const was = p.vitals!.hp;
    e.combat!.action = { kind: 'attack', move: move.id, t: move.windup - 1, clipT: 0, hit: [], charged: false, connected: false, aim: { x: 0, y: 0, z: circleZ } } as never;
    for (let i = 0; i < move.active + 3; i++) step(w);
    w.dispose();
    return was - p.vitals!.hp;
  };

  it('does not reach a player behind a wall from its middle, and still lands past a wall that only its caster is behind', async () => {
    expect(await hurt(OPEN, 1.4), 'in the open').toBeGreaterThan(0);
    expect(await hurt(WALL, 1.4), 'the wall between').toBe(0);
    // Its circle is on the player's own side: the caster's wall saves nobody.
    expect(await hurt(WALL, 3.6), 'on their side').toBeGreaterThan(0);
  });
});
