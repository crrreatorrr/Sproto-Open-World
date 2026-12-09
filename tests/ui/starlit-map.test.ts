import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leyFlag, seenFlag } from '../../src/content/finding';
import { findingToolItem } from '../../src/content/items';
import { OBJECTS } from '../../src/content/objects';
import type { Progress, WorldState } from '../../src/sim/entity';
import type { Vec3 } from '../../src/sim/math';
import { starlitPins } from '../../src/ui/mapTab';

/** The Starlit Map (expansion plan §6.6): the groves and Ley Stones you have been near, pinned on the Map tab. */

const TEST_OBJECTS = {
  map_ley_a: { id: 'map_ley_a', name: 'Ley Stone', verb: 'Touch', model: 'tome', tag: 'ley' as const },
  map_ley_b: { id: 'map_ley_b', name: 'Ley Stone', verb: 'Touch', model: 'tome', tag: 'ley' as const },
  map_grove: { id: 'map_grove', name: 'Hidden Grove', verb: 'Touch', model: 'tome', tag: 'grove' as const },
  map_plain: { id: 'map_plain', name: 'Lever', verb: 'Pull', model: 'lever' },
};
beforeAll(() => Object.assign(OBJECTS, TEST_OBJECTS));
afterAll(() => {
  for (const id of Object.keys(TEST_OBJECTS)) delete OBJECTS[id];
});

const AT: Record<string, Vec3> = {
  map_ley_a: { x: 100, y: 0, z: 100 },
  map_ley_b: { x: 200, y: 0, z: 300 },
  map_grove: { x: 5400, y: 0, z: 400 },
  map_plain: { x: 50, y: 0, z: 50 },
};

function view(flags: Record<string, number>) {
  const world: WorldState = { flags, openedChests: [], killedUniques: [] };
  return { world, locate: (id: string) => AT[id] ?? null };
}
const progress = (withMap: boolean) => ({ inventory: withMap ? { [findingToolItem('starlitMap')!]: 1 } : {} }) as unknown as Progress;

describe('the Starlit Map', () => {
  it('pins only what you have been near', () => {
    const v = view({ [seenFlag('map_ley_a')]: 1, [seenFlag('map_grove')]: 1, [seenFlag('map_plain')]: 1 });
    const pins = starlitPins(v, progress(true));
    expect(pins.map((p) => [p.key, p.kind, p.x, p.z])).toEqual([
      ['found:map_grove', 'grove', 5400, 400],
      ['found:map_ley_a', 'ley', 100, 100],
    ]);
  });

  it('pins nothing without the map', () => {
    const v = view({ [seenFlag('map_ley_a')]: 1, [seenFlag('map_grove')]: 1 });
    expect(starlitPins(v, progress(false))).toEqual([]);
  });

  it('says whether a Ley Stone has been touched', () => {
    const v = view({ [seenFlag('map_ley_a')]: 1, [seenFlag('map_ley_b')]: 1, [leyFlag('map_ley_b')]: 1 });
    const pins = starlitPins(v, progress(true));
    expect(pins.map((p) => [p.key, p.detail])).toEqual([
      ['found:map_ley_a', 'Not touched yet'],
      ['found:map_ley_b', 'Touched'],
    ]);
  });
});

describe("the shrine menu's Waystone row", () => {
  it('goes to the Glade from anywhere else, and back from Pacha; none without the Waystone', async () => {
    const { waystoneLabel } = await import('../../src/ui/rpgText');
    const p = (withStone: boolean, last?: string) => ({ inventory: withStone ? { [findingToolItem('waystone')!]: 1 } : {}, ...(last ? { lastOverworldShrine: last } : {}) }) as unknown as Progress;
    expect(waystoneLabel(p(false), { x: 230, z: 40 })).toBeNull();
    expect(waystoneLabel(p(true), { x: 230, z: 40 })).toBe('Waystone: to the Waking Glade');
    expect(waystoneLabel(p(true, 'shrine_orchard'), { x: 5300, z: 200 })).toBe('Waystone: back to Orchard Shrine');
  });
});
