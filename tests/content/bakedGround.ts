import fs from 'node:fs';
import path from 'node:path';
import type { RouteGround } from '../../src/content/life';
import { decodeCellBin, sampleHeight } from '../../src/content/world/codec';
import type { CellData, RegionManifest, WaterBody } from '../../src/content/world/format';
import { REGIONS } from '../../src/content/world/regions';

/**
 * The baked world as the life tests read it (tests/content/life-routes.test.ts, life.test.ts):
 * every region's heights, prop colliders and water, from public/world.
 */
const PUBLIC = path.resolve(__dirname, '../../public');

/** A prop's collider: a circle of radius `r`, and for a box its half-sizes and yaw (radians) too. */
export interface BakedProp { x: number; z: number; r: number; box?: readonly [hx: number, hz: number, yaw: number] }

/** The baked cells' heights, prop colliders (bucketed by cell) and water, as `routeProblems` reads them. */
export function bakedGround(): RouteGround & { water: readonly WaterBody[]; props: ReadonlyMap<string, readonly BakedProp[]> } {
  const heights = new Map<string, Float32Array>();
  const props = new Map<string, BakedProp[]>();
  const water: WaterBody[] = [];
  for (const r of REGIONS) {
    const m = JSON.parse(fs.readFileSync(path.join(PUBLIC, r.manifest), 'utf8')) as RegionManifest;
    water.push(...(m.water ?? []));
    for (const c of m.cells) {
      heights.set(`${c.cx},${c.cz}`, decodeCellBin(fs.readFileSync(path.join(PUBLIC, c.bin)), m.heightRange).heights);
      const data = JSON.parse(fs.readFileSync(path.join(PUBLIC, c.json), 'utf8')) as CellData;
      const list: BakedProp[] = [];
      for (const [key, packed] of Object.entries(data.props)) {
        const col = m.props[key]?.collider;
        if (!col || col.kind === 'none') continue;
        for (let i = 0; i + 5 <= packed.length; i += 5) {
          const s = packed[i + 4];
          if (col.kind === 'cylinder') list.push({ x: packed[i], z: packed[i + 2], r: col.radius * s });
          else list.push({ x: packed[i], z: packed[i + 2], r: Math.hypot(col.half[0], col.half[2]) * s, box: [col.half[0] * s, col.half[2] * s, packed[i + 3]] });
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
    water,
    props,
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
