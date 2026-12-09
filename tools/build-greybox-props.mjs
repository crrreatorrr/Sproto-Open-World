#!/usr/bin/env node
/**
 * Greybox props: placeholder buildings and plants made of boxes, prisms and rings, for places whose
 * art does not exist yet (Pacha, spec §10.7). Each one is written as
 *
 *   public/assets/models/props/<name>.glb        flat-shaded primitives, one material per colour, meshopt-compressed
 *   public/assets/models/props/<name>-lod1.glb   the same shapes with fewer sides
 *
 * and listed in art/source/greybox/GREYBOX_PROPS.json, which scripts/check-assets.mjs reads: the
 * listed files are this repo's own, and landmarks take the landmark triangle cap. Replacing one with
 * real art later is a new GLB under the same name. Sizes are metres, y up, the pivot on the ground,
 * a building's front toward +z. Deterministic: the same table gives the same bytes.
 *
 *   node tools/build-greybox-props.mjs
 */
import { Document, Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'public/assets/models/props');
const LIST = path.join(ROOT, 'art/source/greybox/GREYBOX_PROPS.json');

// ------------------------------------------------------------------ colours (sRGB hex)

const C = {
  moonstone: 0xd9d5f2, violetStone: 0x6b5b8e, deepViolet: 0x3b3166, roofBlue: 0x343078, window: 0xffd98a,
  bark: 0x5b3e2b, wood: 0x7a5638, root: 0x6e4a30, rootDark: 0x4a3222, leaf: 0x4b3d6e, moss: 0x4f7a5c,
  rune: 0xb58cff, target: 0xd8503c, white: 0xefe9e0, ember: 0xe8502c, ash: 0x3b3230, warm: 0x8a4a34,
  ice: 0xbfe7ff, frost: 0xeaf7ff, thistle: 0x8b5ad2, spark: 0xfff27a, libraryStone: 0x8d8ba3,
  shelf: 0x5c4431, tomeRed: 0xb3443a, tomeBlue: 0x3f63b3, tomeGreen: 0x3f8f5a, tomeGold: 0xd8b04a,
  hedge: 0x3f6b4b, petal: 0xff8ad8, cap: 0x9ad2ff, stem: 0xe8e1d1, spore: 0xd6ffef, ironGrey: 0x5f5f6b,
};

/** Emissive colours: these glow in the dusk. */
const GLOW = new Set([C.window, C.rune, C.ember, C.spark, C.petal, C.cap, C.spore, C.moonstone, C.ice]);

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (hex) => [lin(((hex >> 16) & 255) / 255), lin(((hex >> 8) & 255) / 255), lin((hex & 255) / 255)];

// ------------------------------------------------------------------ primitives

/**
 * A part is { kind, color, ... }. `at` is the centre of its base (x, y, z), `yaw` turns it about y
 * (radians, toward +x), and `tilt` leans it about its own x before the yaw.
 *   box:  size [w, h, d]
 *   prism: radius, height, top (radius at the top; 0 is a cone), sides
 *   ring: inner, outer, height, sides (a flat annulus)
 */
const box = (color, size, at = [0, 0, 0], yaw = 0, tilt = 0) => ({ kind: 'box', color, size, at, yaw, tilt });
const prism = (color, radius, height, at = [0, 0, 0], top = radius, sides = 12, tilt = 0) => ({ kind: 'prism', color, radius, height, at, top, sides, tilt });
const ring = (color, inner, outer, height, at = [0, 0, 0], sides = 24) => ({ kind: 'ring', color, inner, outer, height, at, sides });

/** Triangles of one part as a flat list of [x, y, z] corners, three per face, counter-clockwise seen from outside. */
function triangles(part, lod) {
  const tris = [];
  const quad = (a, b, c, d) => tris.push(a, b, c, a, c, d);
  if (part.kind === 'box') {
    const [w, h, d] = part.size.map((v) => v / 2);
    const p = (x, y, z) => [x * w, y * h + h, z * d];
    const v = [p(-1, -1, -1), p(1, -1, -1), p(1, 1, -1), p(-1, 1, -1), p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)];
    quad(v[4], v[5], v[6], v[7]);
    quad(v[1], v[0], v[3], v[2]);
    quad(v[5], v[1], v[2], v[6]);
    quad(v[0], v[4], v[7], v[3]);
    quad(v[7], v[6], v[2], v[3]);
    quad(v[0], v[1], v[5], v[4]);
  } else if (part.kind === 'prism') {
    const n = lod ? Math.max(4, Math.ceil(part.sides / 2)) : part.sides;
    const ang = (i) => (i / n) * Math.PI * 2;
    const bot = (i) => [Math.sin(ang(i)) * part.radius, 0, Math.cos(ang(i)) * part.radius];
    const top = (i) => [Math.sin(ang(i)) * part.top, part.height, Math.cos(ang(i)) * part.top];
    const cb = [0, 0, 0], ct = [0, part.height, 0];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (part.top > 0) quad(bot(i), bot(j), top(j), top(i));
      else tris.push(bot(i), bot(j), ct);
      tris.push(cb, bot(j), bot(i));
      if (part.top > 0) tris.push(ct, top(i), top(j));
    }
  } else {
    const n = lod ? Math.max(6, Math.ceil(part.sides / 2)) : part.sides;
    const ang = (i) => (i / n) * Math.PI * 2;
    const at = (r, y, i) => [Math.sin(ang(i)) * r, y, Math.cos(ang(i)) * r];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      quad(at(part.outer, part.height, i), at(part.outer, part.height, j), at(part.inner, part.height, j), at(part.inner, part.height, i));
      quad(at(part.outer, 0, i), at(part.outer, 0, j), at(part.outer, part.height, j), at(part.outer, part.height, i));
      quad(at(part.inner, part.height, j), at(part.inner, 0, j), at(part.inner, 0, i), at(part.inner, part.height, i));
    }
  }
  // Lean, turn, then move into place.
  const t = part.tilt ?? 0, ct = Math.cos(t), st = Math.sin(t);
  const yaw = part.yaw ?? 0, cy = Math.cos(yaw), sy = Math.sin(yaw);
  const [ax, ay, az] = part.at;
  return tris.map(([x, y, z]) => {
    const y1 = y * ct - z * st, z1 = y * st + z * ct;
    return [x * cy + z1 * sy + ax, y1 + ay, z1 * cy - x * sy + az];
  });
}

const r5 = (v) => Math.round(v * 1e5) / 1e5 + 0;

async function writeGlb(io, file, parts, lod) {
  const doc = new Document().setLogger(new Logger(Logger.Verbosity.ERROR));
  const buffer = doc.createBuffer();
  const mesh = doc.createMesh('greybox');
  const colours = [...new Set(parts.map((p) => p.color))];
  for (const color of colours) {
    const pos = [], nrm = [];
    for (const part of parts.filter((p) => p.color === color)) {
      const tris = triangles(part, lod);
      for (let i = 0; i < tris.length; i += 3) {
        const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]];
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len; ny /= len; nz /= len;
        for (const v of [a, b, c]) {
          pos.push(r5(v[0]), r5(v[1]), r5(v[2]));
          nrm.push(r5(nx), r5(ny), r5(nz));
        }
      }
    }
    const mat = doc.createMaterial(`c_${color.toString(16).padStart(6, '0')}`)
      .setBaseColorFactor([...rgb(color), 1])
      .setRoughnessFactor(0.9)
      .setMetallicFactor(0);
    if (GLOW.has(color)) mat.setEmissiveFactor(rgb(color).map((v) => v * 0.6));
    const prim = doc.createPrimitive()
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buffer))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(nrm)).setBuffer(buffer))
      .setMaterial(mat);
    mesh.addPrimitive(prim);
  }
  doc.createScene('greybox').addChild(doc.createNode('greybox').setMesh(mesh));
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  fs.writeFileSync(file, await io.writeBinary(doc));
}

// ------------------------------------------------------------------ the kit

/** Steps winding up a tower of radius r from y0 to y1. */
function spiral(color, r, y0, y1, turns, steps) {
  return Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * turns * Math.PI * 2;
    return box(color, [2.2, 0.35, 1.2], [Math.sin(a) * (r + 1), y0 + ((y1 - y0) * i) / steps, Math.cos(a) * (r + 1)], a + Math.PI / 2);
  });
}

/** `n` copies of make(i, angle) around a circle. */
const around = (n, make) => Array.from({ length: n }, (_, i) => make(i, (i / n) * Math.PI * 2));

/** A flower: a stem and a glowing head. */
const flower = (head, h, x = 0, z = 0) => [prism(C.stem, 0.06, h, [x, 0, z], 0.05, 5), prism(head, 0.32, 0.25, [x, h, z], 0.12, 6)];

const KIT = {
  // The Grand Wizard's tower (bld_wizards_spire): 12 m wide, 40 m tall, a spiral stair outside.
  pacha_wizards_spire: {
    landmark: true,
    parts: [
      prism(C.violetStone, 6.6, 1.2, [0, 0, 0], 6.6, 12),
      prism(C.violetStone, 6, 30, [0, 0, 0], 5.2, 12),
      ring(C.moonstone, 4.8, 6.2, 0.6, [0, 12, 0], 12), ring(C.moonstone, 4.6, 5.8, 0.6, [0, 22, 0], 12),
      prism(C.deepViolet, 6.4, 1, [0, 29.5, 0], 6.4, 12),
      prism(C.roofBlue, 7.2, 10, [0, 30.5, 0], 0, 12),
      prism(C.window, 0.5, 0.6, [0, 40.4, 0], 0.5, 6),
      box(C.rootDark, [2.4, 3.4, 0.4], [0, 1.2, 5.9]),
      ...around(6, (i, a) => box(C.window, [1, 1.6, 0.3], [Math.sin(a) * 5.6, 8 + i * 3.6, Math.cos(a) * 5.6], a)),
      ...spiral(C.wood, 5.6, 1.2, 29, 2, 40),
    ],
  },
  // The spell shop at the Spire's foot (bld_spellbook_stall): shelves of floating tomes.
  pacha_spellbook_stall: {
    parts: [
      box(C.wood, [6, 0.4, 4]),
      box(C.shelf, [5.6, 2.6, 0.6], [0, 0.4, -1.6]),
      box(C.wood, [5, 1, 0.8], [0, 0.4, 1.4]),
      ...[-2.8, 2.8].flatMap((x) => [-1.8, 1.8].map((z) => box(C.wood, [0.25, 3, 0.25], [x, 0.4, z]))),
      box(C.roofBlue, [6.6, 0.3, 4.6], [0, 3.4, 0]),
      ...[C.tomeRed, C.tomeBlue, C.tomeGreen, C.tomeGold, C.tomeBlue, C.tomeRed].map((c, i) =>
        box(c, [0.5, 0.65, 0.3], [-2 + i * 0.8, 1.8 + (i % 2) * 0.5, 0], i * 0.4)),
    ],
  },
  // Wandwright Fennel's workshop (bld_fennel_workshop): a hollow tree, staffs drying on racks.
  pacha_fennel_workshop: {
    parts: [
      prism(C.bark, 5, 9, [0, 0, 0], 4, 10),
      prism(C.leaf, 8, 6, [0, 8.5, 0], 2.5, 10),
      box(C.rootDark, [2, 3, 0.6], [0, 0, 4.7]),
      box(C.window, [0.8, 0.8, 0.3], [2.4, 4.5, 4.1], 0.5),
      ...around(5, (i, a) => box(C.root, [1, 1, 4], [Math.sin(a) * 5.2, 0, Math.cos(a) * 5.2], a)),
      box(C.wood, [0.2, 2.2, 0.2], [6.2, 0, 2]), box(C.wood, [0.2, 2.2, 0.2], [6.2, 0, -2]), box(C.wood, [0.2, 0.2, 4.2], [6.2, 2.1, 0]),
      ...around(5, (i) => box(C.wood, [0.12, 1.6, 0.12], [6.35, 0.5, -1.6 + i * 0.8])),
    ],
  },
  // The arch over the Dreamgate's Pacha end.
  pacha_moon_gate: {
    parts: [
      box(C.moonstone, [1.2, 6.4, 1.2], [-3.2, 0, 0]), box(C.moonstone, [1.2, 6.4, 1.2], [3.2, 0, 0]),
      box(C.violetStone, [8, 1, 1.4], [0, 6.4, 0]),
      prism(C.moonstone, 1.1, 0.3, [0, 8.3, 0], 1.1, 12, Math.PI / 2),
    ],
  },
  // The practice grounds (bld_spellcourt): rune circles on the ground.
  pacha_spellcourt: {
    parts: [
      ring(C.rune, 16, 17.5, 0.12, [0, 0, 0], 32), ring(C.rune, 8, 8.8, 0.12, [0, 0, 0], 24), ring(C.rune, 2, 3, 0.14, [0, 0, 0], 12),
      ...around(8, (i, a) => box(C.violetStone, [0.9, 1.4, 0.5], [Math.sin(a) * 18.5, 0, Math.cos(a) * 18.5], a)),
    ],
  },
  pacha_target_post: {
    parts: [prism(C.wood, 0.22, 2, [0, 0, 0], 0.2, 6), box(C.target, [1.2, 1.2, 0.15], [0, 1.6, 0.25]), box(C.white, [0.5, 0.5, 0.17], [0, 1.95, 0.26])],
  },
  // A living-root bridge to the Heartwood (bld_root_bridges): 30 m along z, 6 m wide, rails of root.
  pacha_root_bridge: {
    parts: [
      box(C.root, [6, 0.3, 30]),
      box(C.rootDark, [0.5, 0.9, 30], [-2.75, 0.3, 0]), box(C.rootDark, [0.5, 0.9, 30], [2.75, 0.3, 0]),
      ...around(6, (i) => box(C.rootDark, [6.6, 0.8, 0.8], [0, -0.7, -12.5 + i * 5])),
    ],
  },
  // A stone bridge across a mist chasm, into a land. Its root wall stands on the far end.
  pacha_mist_bridge: {
    parts: [
      box(C.libraryStone, [6, 0.3, 30]),
      box(C.violetStone, [0.5, 0.9, 30], [-2.75, 0.3, 0]), box(C.violetStone, [0.5, 0.9, 30], [2.75, 0.3, 0]),
      ...around(4, (i) => box(C.violetStone, [6.4, 1, 0.8], [0, -1, -11 + i * 7.3])),
    ],
  },
  // The heart-tree (bld_heartwood_tree): 60 m, its inside the final arena (later).
  pacha_heartwood_tree: {
    landmark: true,
    parts: [
      prism(C.bark, 12, 40, [0, 0, 0], 9, 14),
      prism(C.bark, 9, 20, [0, 40, 0], 5, 14),
      prism(C.leaf, 30, 12, [0, 40, 0], 14, 14),
      prism(C.leaf, 22, 10, [0, 50, 0], 0, 14),
      box(C.rootDark, [5, 8, 1], [0, 0, 11.5]),
      ...around(8, (i, a) => box(C.root, [3, 3, 14], [Math.sin(a) * 15, 0, Math.cos(a) * 15], a)),
      ...around(10, (i, a) => prism(C.spore, 0.5, 0.5, [Math.sin(a) * 26, 44 + (i % 3) * 3, Math.cos(a) * 26], 0.25, 6)),
    ],
  },
  // The four walls of roots (bld_root_walls) are sim obstacles (they open), drawn by the obstacle
  // view; this is only their look on the horizon and the map, so it stays out of the kit.

  // The fire land (bld_emberbloom_set): glowing red flowers, cracked warm ground, ember vents.
  pacha_ember_flowers: { parts: [...flower(C.ember, 0.9), ...flower(C.ember, 0.7, 0.6, 0.3), ...flower(C.ember, 1.1, -0.4, 0.5)] },
  pacha_ember_vent: { parts: [prism(C.ash, 1.6, 0.6, [0, 0, 0], 1.1, 8), prism(C.ember, 0.7, 0.62, [0, 0, 0], 0.6, 8), box(C.warm, [4, 0.08, 0.3], [0, 0, 0], 0.6)] },
  // The frost land (bld_rimepetal_set): a low mire with ice-petal flowers and frozen pools.
  pacha_ice_petals: { parts: [...flower(C.frost, 0.6), ...flower(C.ice, 0.5, 0.4, -0.3), ...flower(C.frost, 0.7, -0.5, -0.2)] },
  pacha_frozen_pool: { parts: [prism(C.ice, 6, 0.12, [0, 0, 0], 6, 16), ring(C.frost, 6, 6.6, 0.2, [0, 0, 0], 16)] },
  // The storm land (bld_stormthistle_set): giant thistle spires that crackle.
  pacha_thistle_spire: {
    parts: [prism(C.moss, 0.6, 9, [0, 0, 0], 0.35, 7), prism(C.thistle, 1.6, 2.4, [0, 9, 0], 0.4, 8), prism(C.spark, 0.3, 0.6, [0, 11.4, 0], 0, 6),
      ...around(4, (i, a) => prism(C.moss, 0.15, 2, [Math.sin(a) * 0.5, 4 + i, Math.cos(a) * 0.5], 0, 4, 0.8))],
  },
  pacha_storm_rock: { parts: [prism(C.ironGrey, 4, 6, [0, 0, 0], 2.4, 7), prism(C.ironGrey, 2.2, 3, [2.5, 0, 1.5], 1, 6)] },
  // The roofless library (bld_moonlit_library): crumbling shelves, books floating in the air.
  pacha_library_wall: { parts: [box(C.libraryStone, [12, 7, 1.2]), box(C.libraryStone, [3, 2.2, 1.2], [-4.5, 7, 0]), box(C.libraryStone, [2, 1.2, 1.2], [3.5, 7, 0])] },
  pacha_library_shelf: {
    parts: [box(C.shelf, [4, 4, 1]), ...[0.9, 2, 3.1].flatMap((y, row) => [C.tomeRed, C.tomeBlue, C.tomeGreen, C.tomeGold].map((c, i) =>
      box(c, [0.6, 0.8, 0.5], [-1.4 + i * 0.95, y, 0.5], row * 0.2)))],
  },
  pacha_floating_tomes: {
    parts: [C.tomeRed, C.tomeBlue, C.tomeGold, C.tomeGreen, C.tomeBlue].map((c, i) =>
      box(c, [0.7, 0.9, 0.25], [Math.sin(i * 1.3) * 1.5, (i % 3) * 0.8, Math.cos(i * 1.3) * 1.5], i * 0.9, 0.3 * (i % 2 ? 1 : -1))),
  },
  // Each Warden's ring (bld_warden_arenas), styled to its land.
  ...Object.fromEntries([['ember', C.ember, C.ash], ['frost', C.ice, C.frost], ['storm', C.spark, C.ironGrey], ['ink', C.rune, C.libraryStone]].map(([id, glow, stone]) => [
    `pacha_arena_${id}`,
    { parts: [ring(glow, 13.4, 14, 0.1, [0, 0, 0], 32), ...around(12, (i, a) => box(stone, [1.4, 1.2 + (i % 3) * 0.5, 1], [Math.sin(a) * 15, 0, Math.cos(a) * 15], a))] },
  ])),
  // Grove hedges (bld_hidden_groves, bld_illusion_wall): the illusion is the same hedge with no collider.
  pacha_hedge_wall: { parts: [box(C.hedge, [12, 3.2, 1.6])] },
  pacha_illusion_hedge: { parts: [box(C.hedge, [12, 3.2, 1.6]), ...around(5, (i) => prism(C.spore, 0.12, 0.12, [-4 + i * 2, 1 + (i % 2), 0.85], 0.06, 4))] },
  // Pacha's plants (prop_pacha_flora): glowing flowers, mushrooms and floating spores.
  pacha_glow_flowers: { parts: [...flower(C.petal, 0.6), ...flower(C.petal, 0.45, 0.35, 0.2), ...flower(C.rune, 0.55, -0.3, 0.3)] },
  pacha_glow_mushrooms: {
    parts: [prism(C.stem, 0.18, 0.7), prism(C.cap, 0.7, 0.3, [0, 0.7, 0], 0.15, 8), prism(C.stem, 0.12, 0.45, [0.6, 0, 0.3]), prism(C.cap, 0.45, 0.2, [0.6, 0.45, 0.3], 0.1, 8)],
  },
  pacha_spores: { parts: around(6, (i, a) => prism(C.spore, 0.12, 0.12, [Math.sin(a) * (0.6 + (i % 2)), 1.2 + (i % 3) * 0.7, Math.cos(a) * (0.6 + (i % 2))], 0.06, 4)) },
};

// ------------------------------------------------------------------ write

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.dirname(LIST), { recursive: true });
const list = {};
for (const name of Object.keys(KIT).sort()) {
  const { parts, landmark = false } = KIT[name];
  await writeGlb(io, path.join(OUT, `${name}.glb`), parts, false);
  await writeGlb(io, path.join(OUT, `${name}-lod1.glb`), parts, true);
  list[name] = { landmark };
}
fs.writeFileSync(LIST, `${JSON.stringify({ _doc: 'Written by tools/build-greybox-props.mjs. Greybox placeholder props this repo builds itself; scripts/check-assets.mjs reads it.', props: list }, null, 2)}\n`);
console.log(`greybox: ${Object.keys(list).length} props`);
