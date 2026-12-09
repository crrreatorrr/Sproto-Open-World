import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXPANSION_CONTENT } from '../../src/content/expansionRegistry';
import { PACHA_REGION } from '../../src/content/packs/pacha';
import { SHRINE_TITLES } from '../../src/content/packs/shrines';
import { PACHA_BOUNDS, PACHA_GLADE_SHRINE, PACHA_MAP_AREAS, PACHA_PLACES, PACHA_ROOT_WALLS } from '../../src/content/packs/pacha/region';
import {
  DREAMGATE_ECHO_PIT, DREAMGATE_GLADE, DREAMGATE_KEY, DREAMGATE_OPEN_FLAG, DREAMGATE_PORTALS, ECHO_PIT_GATE, PACHA_GLADE_GATE,
  isRootdeep, portalOpenFlag, portalUsable, ROOTDEEP_PORTALS,
} from '../../src/content/packs/rootdeep';
import { CAVE_AREAS, PACHA_AREAS } from '../../src/content/world/areas';
import { decodeCellBin, sampleHeight } from '../../src/content/world/codec';
import { CELL_SIZE, cellOf, type CellData, type RegionManifest } from '../../src/content/world/format';
import { regionAt, regionById } from '../../src/content/world/regions';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';
import { KCC } from '../../src/content/tuning';

/**
 * Pacha's region (P1): the Dreamgate joins the Echo Pit and the Glade both ways, every named place
 * of spec §6.2 has a trigger, everything placed is inside Pacha, and the baked ground holds the map's
 * shape: walking from the Glade reaches the Mistwalk and every chasm floor, but no land and not the
 * Heartwood (those are over a bridge), and every bridge meets the ground flush at both ends.
 */

const PUBLIC = path.resolve(__dirname, '../../public');
const SRC = path.resolve(__dirname, '../../world-src/pacha');
const manifest = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'world/pacha/region.json'), 'utf8')) as RegionManifest;
const cells = new Map(manifest.cells.map((c) => [`${c.cx},${c.cz}`, {
  cx: c.cx, cz: c.cz,
  heights: decodeCellBin(fs.readFileSync(path.join(PUBLIC, c.bin)), manifest.heightRange).heights,
  data: JSON.parse(fs.readFileSync(path.join(PUBLIC, c.json), 'utf8')) as CellData,
}]));

function ground(x: number, z: number): number {
  const [cx, cz] = cellOf(x, z);
  const c = cells.get(`${cx},${cz}`);
  if (!c) throw new Error(`no Pacha cell at ${x}, ${z}`);
  return sampleHeight(c.heights, cx, cz, x, z);
}

/** Every baked prop as { key, x, y, z, yaw }. */
const props = [...cells.values()].flatMap((c) => Object.entries(c.data.props).flatMap(([key, packed]) =>
  Array.from({ length: packed.length / 5 }, (_, i) => ({ key, x: packed[i * 5], y: packed[i * 5 + 1], z: packed[i * 5 + 2], yaw: packed[i * 5 + 3] }))));

const inside = (x: number, z: number, margin = 0) =>
  x >= PACHA_BOUNDS.minX + margin && x <= PACHA_BOUNDS.maxX - margin && z >= PACHA_BOUNDS.minZ + margin && z <= PACHA_BOUNDS.maxZ - margin;

const dreamgate = ROOTDEEP_PORTALS[DREAMGATE_ECHO_PIT]!;
const gladeGate = ROOTDEEP_PORTALS[DREAMGATE_GLADE]!;
const placeById = new Map(PACHA_PLACES.map((p) => [p.id, p]));
const C = { x: 5504, z: 420 };

describe("Pacha's region and the Dreamgate", () => {
  it('is registered where its terrain and bake say, past the Rootdeep, off the overworld', () => {
    const r = regionById('pacha');
    const terrain = JSON.parse(fs.readFileSync(path.join(SRC, 'terrain.json'), 'utf8')) as { origin: number[]; size: number[] };
    expect(r.origin).toEqual([80, 0]);
    expect(r.size).toEqual([12, 12]);
    expect(terrain.origin).toEqual([80, 0]);
    expect(terrain.size).toEqual([12, 12]);
    expect(manifest.origin).toEqual([80, 0]);
    expect(manifest.size).toEqual([12, 12]);
    expect(manifest.cells).toHaveLength(144);
    expect(r.overworld).toBe(false);
    expect(PACHA_BOUNDS).toEqual({ minX: 80 * CELL_SIZE, minZ: 0, maxX: 92 * CELL_SIZE, maxZ: 12 * CELL_SIZE });
    expect(regionAt(5200, 100).id).toBe('pacha');
    expect(regionAt(5887, 767).id).toBe('pacha');
    expect(regionAt(4200, 50).id).toBe('rootdeep');
  });

  it('is never the cave', () => {
    expect(isRootdeep(5200)).toBe(false);
    expect(isRootdeep(5120)).toBe(false);
    expect(isRootdeep(5887)).toBe(false);
    expect(isRootdeep(4096)).toBe(true);
    expect(isRootdeep(5119)).toBe(true);
    expect(isRootdeep(4095)).toBe(false);
  });

  it("links the Echo Pit's gate and the Glade's gate both ways", () => {
    // The named exports C1 reuses are the very ends the world spawns.
    expect(Object.keys(DREAMGATE_PORTALS).sort()).toEqual([DREAMGATE_ECHO_PIT, DREAMGATE_GLADE].sort());
    for (const [id, def] of Object.entries(DREAMGATE_PORTALS)) expect(ROOTDEEP_PORTALS[id]).toBe(def);
    expect([dreamgate.key, gladeGate.key]).toEqual([DREAMGATE_KEY, DREAMGATE_KEY]);
    expect([dreamgate.pos[0], dreamgate.pos[2]]).toEqual([...ECHO_PIT_GATE]);
    expect([gladeGate.pos[0], gladeGate.pos[2]]).toEqual([...PACHA_GLADE_GATE]);
    expect(dreamgate.to).toBe(gladeGate.id);
    expect(gladeGate.to).toBe(dreamgate.id);
    expect(dreamgate.key).toBe(gladeGate.key);
    // Each end's arrive point is beside the other end.
    expect(Math.hypot(dreamgate.arrive[0] - dreamgate.pos[0], dreamgate.arrive[1] - dreamgate.pos[2])).toBeLessThan(5);
    expect(regionAt(dreamgate.arrive[0], dreamgate.arrive[1]).id).toBe('rootdeep');
    expect(regionAt(gladeGate.arrive[0], gladeGate.arrive[1]).id).toBe('pacha');
    // The Echo Pit's end is in the Echo Pit; the Glade's end is in the Waking Glade, by its shrine.
    const pit = CAVE_AREAS.find((a) => a.name === 'Echo Pit')!;
    expect(Math.hypot(dreamgate.pos[0] - pit.x, dreamgate.pos[2] - pit.z)).toBeLessThan(18);
    const glade = placeById.get('pacha_waking_glade')!;
    expect(Math.hypot(gladeGate.pos[0] - glade.pos[0], gladeGate.pos[2] - glade.pos[2])).toBeLessThan(glade.radius);
    const shrine = WORLD_CONTENT.shrines.find((s) => s.id === PACHA_GLADE_SHRINE)!;
    expect(shrine).toBeDefined();
    expect(Math.hypot(shrine.pos[0] - gladeGate.pos[0], shrine.pos[2] - gladeGate.pos[2])).toBeLessThan(30);
    // Both ends are spawned.
    const ids = (WORLD_CONTENT.portals ?? []).map((p) => p.id);
    expect(ids).toContain(dreamgate.id);
    expect(ids).toContain(gladeGate.id);
  });

  it("opens the Echo Pit's end with the Dreamgate's flag, and the Glade's end always", () => {
    expect(portalUsable(dreamgate, {})).toBe(false);
    expect(portalUsable(dreamgate, { [DREAMGATE_OPEN_FLAG]: 1 })).toBe(true);
    // Having come through from Pacha's side (the Waystone, say) keeps the way back open.
    expect(portalUsable(dreamgate, { [portalOpenFlag(dreamgate.key)]: 1 })).toBe(true);
    expect(portalUsable(gladeGate, {})).toBe(true);
  });

  it('has a trigger on every named place of the map, the Wardens\' rings and the five hidden groves', () => {
    const triggers = new Set(WORLD_CONTENT.triggers.map((t) => t.id));
    const named = [
      'pacha_waking_glade', 'pacha_wizards_spire', 'pacha_fennel_workshop', 'pacha_spellcourt',
      'pacha_rimepetal_mire', 'pacha_emberbloom_fields', 'pacha_moonlit_library', 'pacha_stormthistle_heights',
      'pacha_heartwood',
      'pacha_ring_embers', 'pacha_ring_frost', 'pacha_ring_storms', 'pacha_ring_bells',
      'pacha_grove_glade', 'pacha_grove_embers', 'pacha_grove_frost', 'pacha_grove_storms', 'pacha_grove_bells',
    ];
    for (const id of named) expect(triggers.has(id), id).toBe(true);
    expect(PACHA_AREAS.map((a) => a.name)).toEqual(expect.arrayContaining([
      'The Waking Glade', 'The Spellcourt', "The Wizard's Spire", 'Rimepetal Mire', 'Emberbloom Fields',
      'Moonlit Library', 'Stormthistle Heights', 'The Heartwood',
    ]));
    // Hidden groves are not labelled on the map.
    expect(PACHA_AREAS.some((a) => /Grove/.test(a.name))).toBe(false);
  });

  it('reaches the base only through the lazy registry: the shrine, its name, the labels and the placements', () => {
    // tests/setup registers the expansion up front, as the game does after Play.
    expect(SHRINE_TITLES[PACHA_GLADE_SHRINE]).toBe('Waking Glade Shrine');
    expect(PACHA_AREAS).toEqual([...PACHA_MAP_AREAS]);
    for (const key of ['shrines', 'obstacles', 'triggers'] as const) {
      for (const p of PACHA_REGION[key] ?? []) expect(EXPANSION_CONTENT[key], `${key} ${p.id}`).toContain(p);
    }
    expect(WORLD_CONTENT.shrines.some((s) => s.id === PACHA_GLADE_SHRINE)).toBe(true);
  });

  it('places everything inside x 5120–5888, z 0–768', () => {
    for (const s of PACHA_REGION.shrines ?? []) expect(inside(s.pos[0], s.pos[2], 26), s.id).toBe(true);
    for (const o of PACHA_REGION.obstacles ?? []) expect(inside(o.pos[0], o.pos[2], 26), o.id).toBe(true);
    for (const t of PACHA_REGION.triggers ?? []) expect(inside(t.pos[0], t.pos[2], t.radius), t.id).toBe(true);
    expect(inside(gladeGate.pos[0], gladeGate.pos[2], 26)).toBe(true);
    expect(props.length).toBeGreaterThan(500);
    for (const p of props) expect(inside(p.x, p.z, 8), `${p.key} at ${p.x}, ${p.z}`).toBe(true);
    const src = JSON.parse(fs.readFileSync(path.join(SRC, 'placements.json'), 'utf8')) as { place: { key: string; at: [number, number] }[]; marks: { id: string; at: [number, number] }[] };
    for (const p of src.place) expect(inside(p.at[0], p.at[1], 8), p.key).toBe(true);
    for (const m of src.marks) expect(inside(m.at[0], m.at[1], 8), m.id).toBe(true);
  });

  it('has the Glade\'s buildings and the Heartwood standing where its places are', () => {
    const near = (key: string, id: string, within: number) => {
      const at = placeById.get(id)!;
      expect(props.some((p) => p.key === key && Math.hypot(p.x - at.pos[0], p.z - at.pos[2]) < within), `${key} at ${id}`).toBe(true);
    };
    near('pacha_wizards_spire', 'pacha_wizards_spire', 2);
    near('pacha_fennel_workshop', 'pacha_fennel_workshop', 2);
    near('pacha_spellbook_stall', 'pacha_wizards_spire', 24);
    near('pacha_spellcourt', 'pacha_spellcourt', 2);
    near('pacha_heartwood_tree', 'pacha_heartwood', 2);
    near('pacha_moon_gate', 'pacha_waking_glade', 80);
    for (const [arena, ring] of [['pacha_arena_ember', 'pacha_ring_embers'], ['pacha_arena_frost', 'pacha_ring_frost'], ['pacha_arena_storm', 'pacha_ring_storms'], ['pacha_arena_ink', 'pacha_ring_bells']]) near(arena, ring, 2);
    for (const g of ['glade', 'embers', 'frost', 'storms', 'bells']) {
      const at = placeById.get(`pacha_grove_${g}`)!;
      const walls = props.filter((p) => /^pacha_(hedge_wall|illusion_hedge)$/.test(p.key) && Math.hypot(p.x - at.pos[0], p.z - at.pos[2]) < 8);
      expect(walls.filter((p) => p.key === 'pacha_illusion_hedge'), g).toHaveLength(1);
      expect(walls.filter((p) => p.key === 'pacha_hedge_wall'), g).toHaveLength(3);
    }
    expect(props.filter((p) => p.key === 'pacha_root_bridge')).toHaveLength(4);
    expect(props.filter((p) => p.key === 'pacha_mist_bridge')).toHaveLength(4);
    expect(PACHA_ROOT_WALLS.map((w) => w.verse).sort()).toEqual(['bells', 'embers', 'frost', 'storms']);
  });

  it('lays every bridge flush with the ground at both ends, over a real chasm', () => {
    for (const b of props.filter((p) => p.key === 'pacha_root_bridge' || p.key === 'pacha_mist_bridge')) {
      const deck = b.y + 0.3;
      const dx = Math.sin(b.yaw), dz = Math.cos(b.yaw);
      for (const end of [-1, 1]) {
        const g = ground(b.x + dx * 14 * end, b.z + dz * 14 * end);
        expect(Math.abs(deck - g), `${b.key} at ${b.x}, ${b.z}, end ${end}`).toBeLessThan(KCC.autostepHeight);
      }
      expect(ground(b.x, b.z), `${b.key} chasm`).toBeLessThan(deck - 12);
    }
  });

  it('stands each root wall on the land end of its stone bridge', () => {
    const bridges = props.filter((p) => p.key === 'pacha_mist_bridge');
    for (const w of PACHA_ROOT_WALLS) {
      const b = bridges.find((p) => Math.hypot(p.x - w.pos[0], p.z - w.pos[2]) < 16)!;
      expect(b, w.id).toBeDefined();
      // Farther from the Heartwood than the bridge's centre, across the deck.
      expect(Math.hypot(w.pos[0] - C.x, w.pos[2] - C.z), w.id).toBeGreaterThan(Math.hypot(b.x - C.x, b.z - C.z) + 8);
      expect(w.shape.kind === 'box' && w.shape.half[0], w.id).toBeGreaterThanOrEqual(10);
    }
  });

  /**
   * Floods the baked heightfield at 1 m from (x, z). Ground is walkable where its slope (the
   * gradient, whichever way you walk across it) is within the character's climb limit. Bridges are
   * props, so this is the terrain alone.
   */
  const { minX, minZ, maxX, maxZ } = PACHA_BOUNDS;
  const W = maxX - minX, D = maxZ - minZ;
  const h = new Float32Array((W + 1) * (D + 1));
  for (let z = 0; z <= D; z++) for (let x = 0; x <= W; x++) h[z * (W + 1) + x] = ground(Math.min(minX + x, maxX - 0.01), Math.min(minZ + z, maxZ - 0.01));
  const step = Math.tan((KCC.maxSlopeDeg * Math.PI) / 180);
  const H = (x: number, z: number) => h[Math.max(0, Math.min(D, z)) * (W + 1) + Math.max(0, Math.min(W, x))];
  const steep = new Uint8Array(h.length);
  for (let z = 0; z <= D; z++) {
    for (let x = 0; x <= W; x++) steep[z * (W + 1) + x] = Math.hypot((H(x + 1, z) - H(x - 1, z)) / 2, (H(x, z + 1) - H(x, z - 1)) / 2) > step ? 1 : 0;
  }
  const index = (x: number, z: number) => (Math.round(z) - minZ) * (W + 1) + Math.round(x) - minX;
  function flood(x0: number, z0: number): (x: number, z: number) => boolean {
    const seen = new Uint8Array(h.length);
    const queue = new Int32Array(h.length);
    let head = 0, tail = 0;
    seen[index(x0, z0)] = 1;
    queue[tail++] = index(x0, z0);
    while (head < tail) {
      const i = queue[head++];
      const x = i % (W + 1), z = (i - x) / (W + 1);
      for (const [nx, nz] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
        if (nx < 0 || nz < 0 || nx > W || nz > D) continue;
        const j = nz * (W + 1) + nx;
        if (seen[j] || steep[j] || Math.abs(h[j] - h[i]) > step) continue;
        seen[j] = 1;
        queue[tail++] = j;
      }
    }
    return (x, z) => seen[index(x, z)] === 1;
  }
  const at = (r: number, deg: number): [number, number] => [C.x + r * Math.cos((deg * Math.PI) / 180), C.z + r * Math.sin((deg * Math.PI) / 180)];

  it('keeps the lands and the Heartwood apart by chasms, and every chasm floor walks back up to the Glade', () => {
    const reached = flood(gladeGate.arrive[0], gladeGate.arrive[1]);
    // The hub: the Glade, the Spellcourt and the Mistwalk in front of every land's bridge.
    for (const id of ['pacha_waking_glade', 'pacha_spellcourt', 'pacha_wizards_spire', 'pacha_fennel_workshop', 'pacha_grove_glade']) {
      const p = placeById.get(id)!;
      expect(reached(p.pos[0], p.pos[2]), id).toBe(true);
    }
    for (const deg of [180, 135, 90, 45, 0]) expect(reached(...at(114, deg)), `Mistwalk at ${deg}°`).toBe(true);
    // Not a land, not the Heartwood.
    for (const id of ['pacha_rimepetal_mire', 'pacha_emberbloom_fields', 'pacha_moonlit_library', 'pacha_stormthistle_heights', 'pacha_heartwood']) {
      const p = placeById.get(id)!;
      expect(reached(p.pos[0], p.pos[2]), id).toBe(false);
    }
    // Every chasm's floor leads back up to the hub: a fall never strands you, nor lands you in a land.
    // Each sample is [name, r, angle, the angle the chasm runs across].
    const floors: [string, number, number, number][] = [
      ...[0, 90, 180, 240].map((d): [string, number, number, number] => [`moat ${d}°`, 95, d, d]),
      ...[205, 150, 112, 67, 30, -20].map((d): [string, number, number, number] => [`ring ${d}°`, 132, d, d]),
      ...[225, 157.5, 90, 22.5, -45].map((d): [string, number, number, number] => [`radial ${d}°`, 250, d, d + 90]),
    ];
    for (const [name, r, deg, across] of floors) {
      const [x, z] = at(r, deg);
      const a = (across * Math.PI) / 180;
      const sides = [-13, 13].map((o) => ground(x + Math.cos(a) * o, z + Math.sin(a) * o));
      expect(ground(x, z), `${name} is a chasm`).toBeLessThan(Math.min(...sides) - 12);
      expect(reached(x, z), name).toBe(true);
    }
  });

  it("walks from each land's bridge to its centre, its Warden's ring and its grove, and from a root bridge to the heart-tree", () => {
    const lands: [string, number, string][] = [['frost', 180, 'pacha_rimepetal_mire'], ['bells', 135, 'pacha_moonlit_library'], ['storms', 45, 'pacha_stormthistle_heights'], ['embers', 0, 'pacha_emberbloom_fields']];
    for (const [verse, deg, land] of lands) {
      // Past the root wall, on the land.
      const reached = flood(...at(152, deg));
      for (const id of [land, `pacha_ring_${verse}`, `pacha_grove_${verse}`]) {
        const p = placeById.get(id)!;
        expect(reached(p.pos[0], p.pos[2]), `${id} from its bridge`).toBe(true);
      }
      expect(reached(gladeGate.arrive[0], gladeGate.arrive[1]), `${land} is apart from the Glade`).toBe(false);
    }
    for (const deg of [180, 135, 45, 0]) {
      const reached = flood(...at(80, deg));
      expect(reached(C.x, C.z - 14), `the heart-tree from the root bridge at ${deg}°`).toBe(true);
    }
  });
});
