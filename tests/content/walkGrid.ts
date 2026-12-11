import type { WaterBody } from '../../src/content/world/format';
import type { bakedGround } from './bakedGround';

/**
 * Where a player can walk on the baked world, for reachability tests (tests/content/pacha-secrets.test.ts):
 * a 1 m grid over a rectangle, flooded from some start points. A step to a neighbour is walkable when
 * the ground rises or falls no more than `MAX_STEP` over the metre (the controller climbs 50°; this
 * keeps to 45°), the spot is dry and clear of every baked prop's collider by `CLEAR`. Obstacles
 * (root walls, illusion walls) and the dream layer's stairs are not counted: tests add what they
 * need. Only tests use this.
 */

const MAX_STEP = 1;
const CLEAR = 0.4;

export interface Rect { minX: number; minZ: number; maxX: number; maxZ: number }

export interface WalkGrid {
  rect: Rect;
  /** Is this spot walkable and reached from a start? */
  reached(x: number, z: number): boolean;
  /** Is this spot open ground (dry, prop-clear, baked), reached or not? */
  open(x: number, z: number): boolean;
}

type Ground = ReturnType<typeof bakedGround>;

function rasterWater(blocked: Uint8Array, rect: Rect, w: number, h: number, water: readonly WaterBody[]): void {
  const mark = (x0: number, z0: number, x1: number, z1: number, inside: (x: number, z: number) => boolean) => {
    const ix0 = Math.max(0, Math.floor(x0 - rect.minX)), ix1 = Math.min(w - 1, Math.ceil(x1 - rect.minX));
    const iz0 = Math.max(0, Math.floor(z0 - rect.minZ)), iz1 = Math.min(h - 1, Math.ceil(z1 - rect.minZ));
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      if (inside(rect.minX + ix, rect.minZ + iz)) blocked[iz * w + ix] = 1;
    }
  };
  for (const b of water) {
    if (b.kind === 'pool') {
      const [cx, cz] = b.center;
      mark(cx - b.radius, cz - b.radius, cx + b.radius, cz + b.radius, (x, z) => Math.hypot(x - cx, z - cz) < b.radius);
      continue;
    }
    for (let i = 0; i + 1 < b.points.length; i++) {
      const a = b.points[i], c = b.points[i + 1], r = b.halfWidth;
      const dx = c[0] - a[0], dz = c[1] - a[1], len2 = dx * dx + dz * dz || 1;
      mark(Math.min(a[0], c[0]) - r, Math.min(a[1], c[1]) - r, Math.max(a[0], c[0]) + r, Math.max(a[1], c[1]) + r, (x, z) => {
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / len2));
        return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < r;
      });
    }
  }
}

/** Flood the walkable ground of `rect` from `starts` (world [x, z]). */
export function walkGrid(ground: Ground, rect: Rect, starts: readonly (readonly [number, number])[]): WalkGrid {
  const w = Math.round(rect.maxX - rect.minX) + 1, h = Math.round(rect.maxZ - rect.minZ) + 1;
  const height = new Float32Array(w * h);
  const blocked = new Uint8Array(w * h);
  for (let iz = 0; iz < h; iz++) for (let ix = 0; ix < w; ix++) {
    const y = ground.heightAt(rect.minX + ix, rect.minZ + iz);
    if (y === null) blocked[iz * w + ix] = 1;
    else height[iz * w + ix] = y;
  }
  rasterWater(blocked, rect, w, h, ground.water);
  for (const list of ground.props.values()) {
    for (const p of list) {
      const r = p.r + CLEAR;
      const ix0 = Math.max(0, Math.floor(p.x - r - rect.minX)), ix1 = Math.min(w - 1, Math.ceil(p.x + r - rect.minX));
      const iz0 = Math.max(0, Math.floor(p.z - r - rect.minZ)), iz1 = Math.min(h - 1, Math.ceil(p.z + r - rect.minZ));
      for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
        const dx = rect.minX + ix - p.x, dz = rect.minZ + iz - p.z;
        if (!p.box) {
          if (Math.hypot(dx, dz) < r) blocked[iz * w + ix] = 1;
          continue;
        }
        // The box in its own frame (three.js's yaw about +y), grown by CLEAR.
        const c = Math.cos(p.box[2]), s = Math.sin(p.box[2]);
        if (Math.abs(dx * c - dz * s) < p.box[0] + CLEAR && Math.abs(dx * s + dz * c) < p.box[1] + CLEAR) blocked[iz * w + ix] = 1;
      }
    }
  }
  const seen = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;
  const idx = (x: number, z: number) => {
    const ix = Math.round(x - rect.minX), iz = Math.round(z - rect.minZ);
    return ix < 0 || iz < 0 || ix >= w || iz >= h ? -1 : iz * w + ix;
  };
  for (const [x, z] of starts) {
    // A shrine stands on its own collider: start from the nearest open spot within 4 m.
    let best = -1, bestD = Infinity;
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      const i = idx(x + dx, z + dz);
      if (i >= 0 && !blocked[i] && Math.hypot(dx, dz) < bestD) { best = i; bestD = Math.hypot(dx, dz); }
    }
    if (best >= 0 && !seen[best]) { seen[best] = 1; queue[tail++] = best; }
  }
  while (head < tail) {
    const i = queue[head++];
    const ix = i % w, iz = (i - ix) / w;
    for (let k = 0; k < 4; k++) {
      const nx = ix + (k === 0 ? 1 : k === 1 ? -1 : 0), nz = iz + (k === 2 ? 1 : k === 3 ? -1 : 0);
      if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
      const j = nz * w + nx;
      if (seen[j] || blocked[j] || Math.abs(height[j] - height[i]) > MAX_STEP) continue;
      seen[j] = 1;
      queue[tail++] = j;
    }
  }
  return {
    rect,
    reached: (x, z) => { const i = idx(x, z); return i >= 0 && seen[i] === 1; },
    open: (x, z) => { const i = idx(x, z); return i >= 0 && blocked[i] === 0; },
  };
}
