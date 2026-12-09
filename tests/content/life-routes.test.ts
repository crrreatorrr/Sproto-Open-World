import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { routeProblems, type RouteGround } from '../../src/content/life';
import { NPCS, type NpcDef } from '../../src/content/npcs';
import { decodeCellBin, sampleHeight } from '../../src/content/world/codec';
import type { CellData, RegionManifest, WaterBody } from '../../src/content/world/format';
import type { RegionContent } from '../../src/content/world/sproutvaleContent';
import { REGIONS } from '../../src/content/world/regions';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';

/**
 * Every resident's route and every traveller's journey in the game (expansion plan §5.6, Review
 * Focus 3), over the baked world: in its NPC's cell, on dry ground, clear of props and camps, and
 * level enough that the walk never runs off a ledge. The rules themselves are tested on a made-up
 * ground in tests/sim/wander.test.ts.
 */

const PUBLIC = path.resolve(__dirname, '../../public');

/** The baked cells' heights, prop colliders (bucketed by cell) and water, as `routeProblems` reads them. */
function bakedGround(): RouteGround {
  const heights = new Map<string, Float32Array>();
  const props = new Map<string, { x: number; z: number; r: number }[]>();
  const water: WaterBody[] = [];
  for (const r of REGIONS) {
    const m = JSON.parse(fs.readFileSync(path.join(PUBLIC, r.manifest), 'utf8')) as RegionManifest;
    water.push(...(m.water ?? []));
    for (const c of m.cells) {
      heights.set(`${c.cx},${c.cz}`, decodeCellBin(fs.readFileSync(path.join(PUBLIC, c.bin)), m.heightRange).heights);
      const data = JSON.parse(fs.readFileSync(path.join(PUBLIC, c.json), 'utf8')) as CellData;
      const list: { x: number; z: number; r: number }[] = [];
      for (const [key, packed] of Object.entries(data.props)) {
        const col = m.props[key]?.collider;
        if (!col || col.kind === 'none') continue;
        for (let i = 0; i + 5 <= packed.length; i += 5) {
          const s = packed[i + 4];
          list.push({ x: packed[i], z: packed[i + 2], r: col.kind === 'cylinder' ? col.radius * s : Math.hypot(col.half[0], col.half[2]) * s });
        }
      }
      props.set(`${c.cx},${c.cz}`, list);
    }
  }
  const segDist = (px: number, pz: number, a: readonly number[], b: readonly number[]) => {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
  };
  return {
    heightAt(x, z) {
      const cx = Math.floor(x / 64), cz = Math.floor(z / 64);
      const h = heights.get(`${cx},${cz}`);
      return h ? sampleHeight(h, cx, cz, x, z) : null;
    },
    waterEdge(x, z) {
      let best = Infinity;
      for (const w of water) {
        if (w.kind === 'pool') best = Math.min(best, Math.hypot(x - w.center[0], z - w.center[1]) - w.radius);
        else for (let i = 0; i + 1 < w.points.length; i++) best = Math.min(best, segDist(x, z, w.points[i], w.points[i + 1]) - w.halfWidth);
      }
      return best;
    },
    propEdge(x, z) {
      // A prop's collider reaches at most a few metres past its cell: the 3 × 3 around is enough.
      const cx = Math.floor(x / 64), cz = Math.floor(z / 64);
      let best = Infinity;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        for (const p of props.get(`${cx + dx},${cz + dz}`) ?? []) best = Math.min(best, Math.hypot(x - p.x, z - p.z) - p.r);
      }
      return best;
    },
  };
}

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
