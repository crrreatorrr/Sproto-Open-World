import { CELL_SIZE, type ColliderShape } from '../content/world/format';

export type Obstacles = (cx: number, cz: number) => readonly ColliderShape[] | undefined;
interface Walker {
  x: number;
  z: number;
  heading: number;
  radius?: number;
  pitch?: number;
  roll?: number;
  normal?: number;
}

const clamp = (x: number, r: number) => Math.max(-r, Math.min(x, r));

/** Turn along a nearby obstacle before making contact, retaining the
 * component of the desired direction that already leads away from it. */
export function steer(slot: Walker, heading: number): number {
  if (slot.normal === undefined) return heading;
  const angle = heading - slot.normal;
  if (Math.cos(angle) >= 0) return heading;
  return slot.normal + (Math.sin(angle) < 0 ? -1.48 : 1.48);
}

/** Only the animal yields. Never introduce a new obstacle into the simulation.
 * Earlier slots have been posed already, so solve in stable habitat order. */
export function settle(s: Walker, size: number, px: number, pz: number, placed: readonly Walker[],
  ground: (x: number, z: number) => number | null, obstacles?: Obstacles): number | null {
  const radius = s.radius = .53 * size;
  const y = ground(s.x, s.z);
  if (y === null) return null;
  s.normal = undefined;
  let nearest = .12 + radius * .4;
  let moved: boolean;
  function clear(dx: number, dz: number, gap: number) {
    const d2 = dx * dx + dz * dz;
    if (d2 >= (gap + Math.max(0, nearest)) ** 2) return;
    const d = Math.sqrt(d2);
    const nx = d ? dx / d : Math.sin(s.heading), nz = d ? dz / d : Math.cos(s.heading);
    if (d - gap < nearest) {
      nearest = d - gap;
      s.normal = Math.atan2(nx, nz);
    }
    if (gap - d > .00001) {
      s.x += nx * (gap - d);
      s.z += nz * (gap - d);
      moved = true;
    }
  }
  // A correction against a fence can move the animal toward a neighbour.
  // Bound the number of passes even if the player corners a whole herd.
  for (let pass = 0; pass < 3; pass++) {
    moved = false;
    clear(s.x - px, s.z - pz, radius + .44);
    for (const other of placed) {
      if (other.radius) clear(s.x - other.x, s.z - other.z, radius + other.radius);
    }
    if (obstacles) {
      const cx = Math.floor(s.x / CELL_SIZE), cz = Math.floor(s.z / CELL_SIZE);
      for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) {
        const shapes = obstacles(x, z);
        if (!shapes) continue;
        for (const shape of shapes) {
          const dx = s.x - shape.pos[0], dz = s.z - shape.pos[2], dy = shape.pos[1] - y;
          if (shape.kind === 'cylinder') {
            if (dy + shape.height / 2 > .03 && dy - shape.height / 2 < size) clear(dx, dz, radius + shape.radius);
          } else {
            const [a, b, c] = shape.half;
            if (dy + b <= .03 || dy - b >= size || Math.abs(dx) + Math.abs(dz) > 2 * (a + c + radius + .6)) continue;
            const co = Math.cos(shape.yaw), si = Math.sin(shape.yaw);
            const u = co * dx - si * dz, v = si * dx + co * dz;
            // Nearest point on a rotated box, including a spawn inside one.
            let du = u - clamp(u, a), dv = v - clamp(v, c), gap = radius;
            if (!du && !dv) {
              if (a - Math.abs(u) < c - Math.abs(v)) {
                du = u < 0 ? -1 : 1;
                gap += 1 + a - Math.abs(u);
              } else {
                dv = v < 0 ? -1 : 1;
                gap += 1 + c - Math.abs(v);
              }
            }
            clear(co * du + si * dv, co * dv - si * du, gap);
          }
        }
      }
    }
    if (!moved) break;
  }
  // Fit the support plane under the legs. Four samples are sufficient on
  // the one-metre heightfield, and missing neighbours never imply sea level.
  const h = ground(s.x, s.z);
  if (h === null) return null;
  const d = .26 * size, dx = d * Math.sin(s.heading), dz = d * Math.cos(s.heading);
  const slope = (a: number, b: number) => clamp(Math.atan2(
    (ground(s.x + a, s.z + b) ?? h) - (ground(s.x - a, s.z - b) ?? h), d * 2), .37);
  s.pitch = -slope(dx, dz);
  s.roll = slope(dz, -dx);
  return h;
}
