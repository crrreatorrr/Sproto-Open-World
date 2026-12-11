import { describe, expect, it } from 'vitest';
import { routeProblems } from '../../src/content/life';
import { NPCS, type NpcDef } from '../../src/content/npcs';
import type { RegionContent } from '../../src/content/world/sproutvaleContent';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';
import { bakedGround } from './bakedGround';

/**
 * Every resident's route and every traveller's journey in the game (expansion plan §5.6, Review
 * Focus 3), over the baked world: in its NPC's cell, on dry ground, clear of props and camps, and
 * level enough that the walk never runs off a ledge. The rules themselves are tested on a made-up
 * ground in tests/sim/wander.test.ts.
 */

const ground = bakedGround();

describe('every route in the game', () => {
  it('keeps to its cell, on dry, clear, level ground away from camps', () => {
    expect(routeProblems(NPCS, WORLD_CONTENT, ground)).toEqual([]);
  });

  it('the baked ground catches a walk into a prop or the water', () => {
    // Find a prop collider and a stretch of water in the baked world, by a coarse scan.
    let prop: [number, number] | null = null;
    let wet: [number, number] | null = null;
    for (let x = 2; x < 4096 && !(prop && wet); x += 2) {
      for (let z = 2; z < 1024 && !(prop && wet); z += 2) {
        if (ground.heightAt(x, z) === null) continue;
        if (!prop && ground.propEdge(x, z) < 0) prop = [x, z];
        if (!wet && ground.waterEdge(x, z) < -1) wet = [x, z];
      }
    }
    expect(prop && wet).toBeTruthy();
    const probe = (id: string, [x, z]: [number, number]): NpcDef => ({ id, name: id, model: `npc_${id}`, dialogue: id, body: { radius: 0.4, height: 1.8 }, route: { points: [[x, z]] } });
    const defs = { probe_prop: probe('probe_prop', prop!), probe_wet: probe('probe_wet', wet!) };
    const content: RegionContent = {
      npcs: Object.values(defs).map((d) => ({ id: d.id, npc: d.id, pos: [d.route!.points[0][0], 0, d.route!.points[0][1]] as [number, number, number], yaw: 0 })),
      shrines: [], chests: [], enemies: [], triggers: [],
    };
    const problems = routeProblems(defs, content, ground);
    expect(problems.some((s) => s.startsWith('probe_prop:') && s.includes('prop'))).toBe(true);
    expect(problems.some((s) => s.startsWith('probe_wet:') && s.includes('water'))).toBe(true);
  });
});
