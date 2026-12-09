import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GLADE_SHRINE, SEEN_RADIUS, SEER_RADIUS, leyFlag, seenFlag } from '../../src/content/finding';
import { LUCIDITY_START } from '../../src/content/dream';
import { PACHA_GLADE_SHRINE } from '../../src/content/packs/pacha/region';
import { ITEMS, findingToolItem } from '../../src/content/items';
import { OBJECTS } from '../../src/content/objects';
import { CELL_RES } from '../../src/content/world/format';
import type { RegionContent } from '../../src/content/world/sproutvaleContent';
import type { SimEvent } from '../../src/sim/events';
import type { SimWorld } from '../../src/sim/SimWorld';
import { SHRINE_ARRIVE_OFFSET } from '../../src/sim/systems/travel';
import { evs, interact, stand, standBy, tick1, ui, village, VILLAGE_Y, type Village } from './m3Helpers';

/** The Grand Wizard's finding tools (expansion plan §6.6): Seer's Eye, Ley Compass, Starlit Map, Waystone. */

const Y = VILLAGE_Y;
/** Pacha's Glade, on a flat cell of its own (cells 82, 3). */
const GLADE: [number, number, number] = [5300, Y, 200];

// Two Ley Stones and a grove's heart, as content will tag them.
const TEST_OBJECTS = {
  test_ley_near: { id: 'test_ley_near', name: 'Ley Stone', verb: 'Touch', model: 'tome', tag: 'ley' as const },
  test_ley_far: { id: 'test_ley_far', name: 'Ley Stone', verb: 'Touch', model: 'tome', tag: 'ley' as const },
  test_grove: { id: 'test_grove', name: 'Grove Heart', verb: 'Touch', model: 'tome', tag: 'grove' as const },
  test_ley_dream: { id: 'test_ley_dream', name: 'Ley Stone', verb: 'Touch', model: 'tome', tag: 'ley' as const },
};
beforeAll(() => Object.assign(OBJECTS, TEST_OBJECTS));
afterAll(() => {
  for (const id of Object.keys(TEST_OBJECTS)) delete OBJECTS[id];
});

const CONTENT: RegionContent = {
  npcs: [],
  shrines: [{ id: 'shrine_test', pos: [230, Y, 40], yaw: 0 }, { id: GLADE_SHRINE, pos: GLADE, yaw: 0 }],
  chests: [{ id: 'cache_hidden', pos: [260, Y, 80], yaw: 0, hidden: 'illusion', chest: { id: 'cache_hidden', items: [], sprouts: 50 } }],
  objects: [
    { id: 'test_ley_near', pos: [210, Y, 20], yaw: 0 },
    { id: 'test_ley_far', pos: [310, Y, 120], yaw: 0 },
    { id: 'test_grove', pos: [300, Y, 20], yaw: 0 },
  ],
  obstacles: [{ id: 'illusion_wall', pos: [260, Y, 100], yaw: 0, model: 'gate', hidden: 'illusion', shape: { kind: 'box', half: [3, 2, 0.5], yaw: 0 } }],
  enemies: [],
  triggers: [],
};

async function world(content: RegionContent = CONTENT): Promise<Village> {
  const v = await village({ content });
  v.w.loadCell({ cx: 82, cz: 3, heights: new Float32Array(CELL_RES * CELL_RES).fill(Y), shapes: [] });
  return v;
}

const tool = (t: Parameters<typeof findingToolItem>[0]) => findingToolItem(t)!;
function give(v: Village, t: Parameters<typeof findingToolItem>[0]): string {
  const id = tool(t);
  v.prog().inventory[id] = 1;
  return id;
}
const refusals = (ev: readonly SimEvent[], action: string) => evs(ev, 'refused').filter((r) => r.action === action).map((r) => r.reason);
const waystone = () => ui([{ kind: 'waystone' }]);

/** Open the menu of the shrine `id` stands at. */
function atShrine(w: SimWorld, id: string): void {
  standBy(w, id);
  tick1(w, interact());
  expect(w.playerEntity(0)!.progress!.atShrine).toBe(id);
}

describe('the finding tools are items', () => {
  it("the Waystone goes to Pacha's Glade shrine", () => {
    expect(GLADE_SHRINE).toBe(PACHA_GLADE_SHRINE);
  });

  it('each tool is one item, the Seer\'s Eye a charm', () => {
    expect(ITEMS[tool('seersEye')].kind).toBe('charm');
    for (const t of ['leyCompass', 'starlitMap', 'waystone'] as const) expect(ITEMS[tool(t)].tool).toBe(t);
  });
});

describe("the Seer's Eye", () => {
  it('reveals illusion placements within 15 m only while worn', async () => {
    const v = await world();
    const { w } = v;
    expect(SEER_RADIUS).toBe(15);
    // 10 m from the cache, 30 m from the wall.
    stand(w, 260, 70);
    tick1(w);
    expect([...w.view().revealed]).toEqual([]);
    const eye = give(v, 'seersEye');
    tick1(w);
    // Carried is not worn.
    expect([...w.view().revealed]).toEqual([]);
    tick1(w, ui([{ kind: 'equip', item: eye }]));
    tick1(w);
    expect(v.prog().equipment.charm).toBe(eye);
    expect([...w.view().revealed]).toEqual(['cache_hidden']);
    stand(w, 260, 92);
    tick1(w);
    expect([...w.view().revealed].sort()).toEqual(['cache_hidden', 'illusion_wall']);
    stand(w, 200, 10);
    tick1(w);
    expect([...w.view().revealed]).toEqual([]);
    stand(w, 260, 70);
    tick1(w, ui([{ kind: 'equip', item: eye }]));
    tick1(w);
    expect(v.prog().equipment.charm).toBeNull();
    expect([...w.view().revealed]).toEqual([]);
    w.dispose();
  });

  it("a hidden cache can't be opened until it is revealed", async () => {
    const v = await world();
    const { w } = v;
    standBy(w, 'cache_hidden');
    tick1(w);
    expect(w.view().interactTarget(0)).toBeNull();
    tick1(w, interact());
    expect(w.world.openedChests).not.toContain('cache_hidden');
    const eye = give(v, 'seersEye');
    tick1(w, ui([{ kind: 'equip', item: eye }]));
    tick1(w);
    expect(w.view().interactTarget(0)).toMatchObject({ id: 'cache_hidden', kind: 'chest' });
    tick1(w, interact());
    expect(w.world.openedChests).toContain('cache_hidden');
    w.dispose();
  });

  it('an illusion wall never stands: you walk through it', async () => {
    const { w } = await world();
    const wall = w.entities.find((e) => e.obstacle?.id === 'illusion_wall')!;
    expect(wall.obstacle!.hidden).toBe('illusion');
    for (let i = 0; i < 5; i++) tick1(w);
    expect(w.physics.hasObstacle(wall.id)).toBe(false);
    w.dispose();
  });
});

describe('the Ley Compass', () => {
  it('points at the nearest untouched Ley Stone, and at none once all are touched', async () => {
    const v = await world();
    const { w } = v;
    stand(w, 215, 25);
    tick1(w);
    // No compass, no needle.
    expect(w.view().leyTarget).toBeNull();
    give(v, 'leyCompass');
    tick1(w);
    expect(w.view().leyTarget).toEqual({ x: 210, z: 20 });
    standBy(w, 'test_ley_near');
    const ev = tick1(w, interact());
    expect(evs(ev, 'interact').map((e) => e.object)).toContain('test_ley_near');
    expect(w.world.flags[leyFlag('test_ley_near')]).toBe(1);
    tick1(w);
    expect(w.view().leyTarget).toEqual({ x: 310, z: 120 });
    standBy(w, 'test_ley_far');
    tick1(w, interact());
    tick1(w);
    expect(w.world.flags[leyFlag('test_ley_far')]).toBe(1);
    expect(w.view().leyTarget).toBeNull();
    w.dispose();
  });

  it('ignores a Ley Stone on the other layer, and the Eye a cache there', async () => {
    // A dream-layer stone nearer than the waking one, and the hidden cache moved to the dream.
    const v = await world({
      ...CONTENT,
      chests: CONTENT.chests.map((c) => ({ ...c, layer: 'dream' as const })),
      objects: [...(CONTENT.objects ?? []), { id: 'test_ley_dream', pos: [214, Y, 24], yaw: 0, layer: 'dream' }],
    });
    const { w } = v;
    give(v, 'leyCompass');
    tick1(w, ui([{ kind: 'equip', item: give(v, 'seersEye') }]));
    stand(w, 215, 25);
    tick1(w);
    expect(w.view().leyTarget).toEqual({ x: 210, z: 20 });
    expect(w.world.flags[seenFlag('test_ley_dream')]).toBeUndefined();
    stand(w, 260, 70);
    tick1(w);
    expect([...w.view().revealed]).toEqual([]);
    w.dispose();
  });
});

describe('seen places (for the Starlit Map)', () => {
  it('being within 30 m of a grove or a Ley Stone marks it seen, and nothing else', async () => {
    const { w } = await world();
    expect(SEEN_RADIUS).toBe(30);
    stand(w, 300, 55);
    tick1(w);
    expect(w.world.flags[seenFlag('test_grove')]).toBeUndefined();
    stand(w, 300, 45);
    tick1(w);
    expect(w.world.flags[seenFlag('test_grove')]).toBe(1);
    expect(w.world.flags[seenFlag('test_ley_far')]).toBeUndefined();
    expect(w.world.flags[seenFlag('test_ley_near')]).toBeUndefined();
    expect(w.world.flags[seenFlag('shrine_test')]).toBeUndefined();
    w.dispose();
  });
});

describe('the Waystone', () => {
  it('goes from a shrine to the Glade shrine and back to the last overworld shrine', async () => {
    const v = await world();
    const { w } = v;
    give(v, 'waystone');
    // The Glade's shrine was found on the way into Pacha.
    v.prog().discoveredShrines.push(GLADE_SHRINE);
    atShrine(w, 'shrine_test');
    let ev = tick1(w, waystone());
    expect(refusals(ev, 'waystone')).toEqual([]);
    expect(evs(ev, 'travel')).toEqual([{ type: 'travel', entity: v.p.id, x: GLADE[0] + SHRINE_ARRIVE_OFFSET, z: GLADE[2] + SHRINE_ARRIVE_OFFSET, shrine: GLADE_SHRINE }]);
    expect(v.prog().lastOverworldShrine).toBe('shrine_test');
    expect(v.prog().atShrine).toBeNull();
    for (let i = 0; i < 30; i++) tick1(w);
    expect(Math.hypot(v.p.tf.pos.x - GLADE[0], v.p.tf.pos.z - GLADE[2])).toBeLessThan(3);
    atShrine(w, GLADE_SHRINE);
    ev = tick1(w, waystone());
    expect(evs(ev, 'travel')).toEqual([{ type: 'travel', entity: v.p.id, x: 230 + SHRINE_ARRIVE_OFFSET, z: 40 + SHRINE_ARRIVE_OFFSET, shrine: 'shrine_test' }]);
    expect(v.prog().lastOverworldShrine).toBe('shrine_test');
    w.dispose();
  });

  it('needs the Waystone, a shrine, and the Glade found', async () => {
    const v = await world();
    const { w } = v;
    atShrine(w, 'shrine_test');
    expect(refusals(tick1(w, waystone()), 'waystone')).toEqual(["You don't have the Waystone."]);
    give(v, 'waystone');
    let ev = tick1(w, waystone());
    expect(refusals(ev, 'waystone')).toEqual(["You haven't found the Waking Glade's shrine yet."]);
    expect(evs(ev, 'travel')).toEqual([]);
    v.prog().discoveredShrines.push(GLADE_SHRINE);
    tick1(w, ui([{ kind: 'closeMenu' }]));
    ev = tick1(w, waystone());
    expect(refusals(ev, 'waystone')).toEqual(['Use the Waystone at a shrine.']);
    expect(evs(ev, 'travel')).toEqual([]);
    w.dispose();
  });

  it('a save keeps the way back, and an older or damaged one loads without it', async () => {
    const { migrate } = await import('../../src/save/migrations');
    const v = await world();
    const save = JSON.parse(JSON.stringify(v.w.toSave({ savedAt: '2026-12-08T00:00:00.000Z', build: 'test', region: 'sproutvale' })));
    expect(save.player.lastOverworldShrine).toBeUndefined();
    expect(migrate(save).player.lastOverworldShrine).toBeUndefined();
    expect(migrate({ ...save, player: { ...save.player, lastOverworldShrine: 'shrine_test' } }).player.lastOverworldShrine).toBe('shrine_test');
    expect(migrate({ ...save, player: { ...save.player, lastOverworldShrine: 42 } }).player.lastOverworldShrine).toBeUndefined();
    v.w.dispose();
  });

  it('the Waystone is refused in a dream', async () => {
    const v = await world();
    const { w } = v;
    give(v, 'waystone');
    atShrine(w, 'shrine_test');
    v.p.dream = { lucidity: LUCIDITY_START, shrine: 'shrine_test' };
    const ev = tick1(w, waystone());
    expect(evs(ev, 'refused').filter((r) => r.action === 'waystone')).toEqual([
      { type: 'refused', entity: v.p.id, action: 'waystone', reason: "You can't travel in a dream.", code: 'dreaming' },
    ]);
    expect(evs(ev, 'travel')).toEqual([]);
    expect(v.prog().lastOverworldShrine).toBeUndefined();
    w.dispose();
  });
});

describe('the finding tools cost nothing on an idle tick', () => {
  it('looks only at the tracked sites, and reuses what it shows', async () => {
    const v = await world();
    const { w } = v;
    give(v, 'leyCompass');
    const eye = give(v, 'seersEye');
    tick1(w, ui([{ kind: 'equip', item: eye }]));
    stand(w, 260, 92);
    tick1(w);
    const revealed = w.view().revealed;
    const target = w.view().leyTarget;
    expect([...revealed].sort()).toEqual(['cache_hidden', 'illusion_wall']);
    tick1(w);
    // The same containers, refilled.
    expect(w.view().revealed).toBe(revealed);
    expect(w.view().leyTarget).toBe(target);
    // A rewind rebuilds the entities, and the sites with them.
    const snap = w.snapshot();
    w.restore(snap);
    tick1(w);
    expect([...w.view().revealed].sort()).toEqual(['cache_hidden', 'illusion_wall']);
    w.dispose();
  });
});
