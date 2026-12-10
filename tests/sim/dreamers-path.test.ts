import { describe, expect, it } from 'vitest';
import { DIALOGUE } from '../../src/content/dialogue';
import { DREAMCATCHER, LUCIDITY_BONUS, LUCIDITY_BONUS_FLAG, LUCIDITY_DRAIN_PER_S, LUCIDITY_START } from '../../src/content/dream';
import { DREAM_QUESTS, ECHO_PIT_SHRINE } from '../../src/content/packs/dreamersPath';
import { CELL_RES, CELL_SIZE, type CellColliders } from '../../src/content/world/format';
import type { RegionContent } from '../../src/content/world/sproutvaleContent';
import { SIM_HZ } from '../../src/sim/combat/ballistics';
import { resolveHit, type HitInfo } from '../../src/sim/combat/hits';
import { checkAll } from '../../src/sim/systems/rpg';
import type { SimWorld } from '../../src/sim/SimWorld';
import { evs, interact, stand, standBy, tick1, ui, village, VILLAGE_Y, type Village } from './m3Helpers';

/**
 * Act One's rules in the sim (expansion plan §4.3–4.4): a quest step done by falling asleep at a
 * shrine, the Echo Pit shrine that dreams only with the Dream Incense, the Fadeling's touch that takes
 * lucidity, the grub's drowsy bite, and the Voice's +30 lucidity.
 */

const ECHO_AT: [number, number, number] = [4231, 0, 262];
const CONTENT: RegionContent = {
  npcs: [],
  shrines: [{ id: 'shrine_first_light', pos: [240, VILLAGE_Y, 62], yaw: 0 }, { id: ECHO_PIT_SHRINE, pos: ECHO_AT, yaw: 0 }],
  chests: [],
  objects: [],
  enemies: [],
  triggers: [],
};

const sleep = () => ui([{ kind: 'sleep' }]);

async function world(): Promise<Village> {
  const v = await village({ content: structuredClone(CONTENT) });
  // The Rootdeep's floor round the Echo Pit (y 0).
  const [x, , z] = ECHO_AT;
  for (let cx = Math.floor(x / CELL_SIZE) - 1; cx <= Math.floor(x / CELL_SIZE) + 1; cx++) {
    for (let cz = Math.floor(z / CELL_SIZE) - 1; cz <= Math.floor(z / CELL_SIZE) + 1; cz++) {
      v.w.loadCell({ cx, cz, heights: new Float32Array(CELL_RES * CELL_RES).fill(0), shapes: [] } satisfies CellColliders);
    }
  }
  v.prog().inventory[DREAMCATCHER] = 1;
  return v;
}

/** Open the shrine's menu and ask to sleep. */
function sleepAt(w: SimWorld, shrine: string) {
  const at = w.locate(shrine)!;
  if (shrine === ECHO_PIT_SHRINE) {
    w.teleportPlayer(0, { x: at.x, y: 0.05, z: at.z - 1.5 });
    const e = w.playerEntity(0)!;
    e.tf.yaw = e.tf.prevYaw = 0;
  } else standBy(w, shrine);
  for (let i = 0; i < 3; i++) tick1(w);
  tick1(w, interact());
  expect(w.playerEntity(0)!.progress!.atShrine).toBe(shrine);
  return tick1(w, sleep());
}

const hit = (w: SimWorld, attacker: ReturnType<SimWorld['spawnEnemy']>, move: string) => {
  const events: ReturnType<typeof tick1> = [];
  const p = w.playerEntity(0)!;
  resolveHit({ now: w.now, entities: w.entities, get: (id) => w.get(id), events, motion: new Map(), frozen: new Set() }, attacker, p, {
    move, base: 20, kind: 'physical', poise: 1, from: { ...attacker.tf.pos },
  } as HitInfo);
  return events;
};

describe("the Dreamer's Path in the sim", () => {
  it('a sleep objective is done by falling asleep at that shrine', async () => {
    const v = await world();
    v.prog().quests.q_first_dream = { status: 'active', step: 0, progress: [0] };
    expect(DREAM_QUESTS.q_first_dream.steps[0].objectives).toEqual([{ kind: 'sleep', shrine: 'shrine_first_light' }]);
    const ev = sleepAt(v.w, 'shrine_first_light');
    expect(evs(ev, 'dreamStart')).toHaveLength(1);
    tick1(v.w);
    expect(v.prog().quests.q_first_dream.step).toBe(1);
    v.w.dispose();
  });

  it('the Echo Pit shrine dreams only with the Dream Incense', async () => {
    const v = await world();
    let ev = sleepAt(v.w, ECHO_PIT_SHRINE);
    expect(evs(ev, 'refused').filter((r) => r.action === 'sleep')).toHaveLength(1);
    expect(v.w.view().dreaming).toBe(false);
    v.prog().inventory.itm_dream_incense = 1;
    ev = sleepAt(v.w, ECHO_PIT_SHRINE);
    expect(evs(ev, 'dreamStart')).toEqual([{ type: 'dreamStart', entity: v.p.id, shrine: ECHO_PIT_SHRINE }]);
    v.w.dispose();
  });

  it("a Fadeling's touch takes lucidity, not health, from a dreamer", async () => {
    const v = await world();
    sleepAt(v.w, 'shrine_first_light');
    // Away from the shrine: nothing lands on a player on a shrine's ground.
    stand(v.w, 280, 100);
    tick1(v.w);
    const f = v.w.spawnEnemy('fadeling', { x: 280, y: VILLAGE_Y, z: 102 }, Math.PI);
    const hp = v.p.vitals!.hp;
    const lucid = v.w.view().lucidity;
    hit(v.w, f, 'touch');
    expect(v.p.vitals!.hp).toBe(hp);
    expect(v.p.dream!.lucidity).toBeCloseTo(lucid - 10, 6);
    v.w.dispose();
  });

  it('a Fadeling left to fight a dreamer lands its touches without costing health', async () => {
    const v = await world();
    sleepAt(v.w, 'shrine_first_light');
    stand(v.w, 280, 100);
    tick1(v.w);
    v.w.spawnEnemy('fadeling', { x: 280, y: VILLAGE_Y, z: 103 }, Math.PI);
    const hp = v.p.vitals!.hp;
    const hits: { damage: number }[] = [];
    for (let i = 0; i < 12 * SIM_HZ && hits.length < 2; i++) {
      v.p.dream!.lucidity = 100;
      hits.push(...evs(tick1(v.w), 'hit').filter((h) => h.target === v.p.id));
    }
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.damage === 0)).toBe(true);
    expect(v.p.vitals!.hp).toBe(hp);
    v.w.dispose();
  });

  it('a Sleepwalker Grub left to fight lands its drowsy bite', async () => {
    const v = await world();
    stand(v.w, 280, 100);
    tick1(v.w);
    v.w.spawnEnemy('sleepwalker_grub', { x: 280, y: VILLAGE_Y, z: 103 }, Math.PI);
    let bitten = false;
    for (let i = 0; i < 12 * SIM_HZ && !bitten; i++) bitten = evs(tick1(v.w), 'hit').some((h) => h.target === v.p.id && h.move === 'bite');
    expect(bitten).toBe(true);
    v.w.dispose();
  });

  it("a Sleepwalker Grub's bite takes stamina as well as health", async () => {
    const v = await world();
    stand(v.w, 280, 100);
    tick1(v.w);
    const g = v.w.spawnEnemy('sleepwalker_grub', { x: 280, y: VILLAGE_Y, z: 102 }, Math.PI);
    v.p.vitals!.stamina = v.p.vitals!.staminaMax;
    const hp = v.p.vitals!.hp;
    hit(v.w, g, 'bite');
    expect(v.p.vitals!.hp).toBeLessThan(hp);
    expect(v.p.vitals!.stamina).toBe(v.p.vitals!.staminaMax - 30);
    v.w.dispose();
  });

  it("after the Voice's gift a dream starts at 130 lucidity", async () => {
    const v = await world();
    v.w.world.flags[LUCIDITY_BONUS_FLAG] = 1;
    sleepAt(v.w, 'shrine_first_light');
    expect(v.w.view().lucidity).toBeCloseTo(LUCIDITY_START + LUCIDITY_BONUS - LUCIDITY_DRAIN_PER_S / SIM_HZ, 6);
    v.w.dispose();
  });

  it("Elder Pepe's Act One lines never hide Pest Control: at level 5, Wake Up done, it comes first", async () => {
    const v = await world();
    const p = v.prog();
    const opening = () => DIALOGUE.elder_pepe.entry.find((r) => checkAll(r.if, p, v.w.world))?.node;
    p.level = 5;
    p.quests.q_wake_up = { status: 'complete', step: 5, progress: [] };
    // Not started: his after-Wake-Up line, then the Pest Control offer (turned down, it is offered again).
    expect(opening()).toBe('wake_after');
    v.w.world.flags['dialogue.q_wake_up.after'] = 1;
    expect(opening()).toBe('pest_offer');
    // Under way: his Pest Control busy line.
    p.quests.q_pest_control = { status: 'active', step: 0, progress: [0] };
    expect(opening()).toBe('pest_busy');
    // Done: now Act One. Below level 5 it still waits.
    p.quests.q_pest_control = { status: 'complete', step: 3, progress: [] };
    expect(opening()).toBe('a1_offer');
    p.level = 4;
    expect(opening()).not.toMatch(/^a1_/);
    v.w.dispose();
  });
});
