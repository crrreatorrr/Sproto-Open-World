import { BLUE_FOUNTAIN as basin } from './fountain';
import type { ColliderShape, PropKind } from './format';

type Point = [number, number, number];
type Box = Extract<ColliderShape, { kind: 'box' }>;
type LocalShape = ColliderShape;

const box = (pos: Point, half: Point, yaw = 0, tilt = 0): Box => ({ kind: 'box', pos, half, yaw, tilt });
const post = (x: number, z: number, radius: number, bottom: number, top: number): LocalShape =>
  ({ kind: 'cylinder', pos: [x, (bottom + top) / 2, z], radius, height: top - bottom });

/** One smooth piece of deck along +X, tilted about local Z. Its top joins the next piece exactly. */
function span(x0: number, x1: number, y0: number, y1: number, z: number, width: number, depth: number): Box {
  const slope = Math.atan2(y1 - y0, x1 - x0);
  return box([(x0 + x1 + depth * Math.sin(slope)) / 2, (y0 + y1 - depth * Math.cos(slope)) / 2, z],
    [Math.hypot(x1 - x0, y1 - y0) / 2 + 0.004, depth / 2, width / 2], 0, slope);
}

function bridge(halfLength: number, halfWidth: number, deck: (x: number) => number, railHeight: number,
  railWidth: number, arch?: { span: number; spring: number; rise: number }): LocalShape[] {
  const shapes: LocalShape[] = [];
  const cuts = new Set(Array.from({ length: 9 }, (_, i) => halfLength * (i / 4 - 1)));
  if (arch) for (let i = -4; i <= 4; i++) cuts.add(arch.span * i / 4);
  const xs = [...cuts].sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) {
    const a = xs[i - 1], b = xs[i], h0 = deck(a), h1 = deck(b);
    shapes.push(span(a, b, h0, h1, 0, halfWidth * 2, arch ? 0.34 : 0.14));
    for (const side of [-1, 1]) shapes.push(span(a, b, h0 + railHeight, h1 + railHeight,
      side * (halfWidth - railWidth / 2), railWidth, railHeight));
    if (arch) {
      const radius = (arch.span ** 2 + arch.rise ** 2) / (2 * arch.rise);
      const nearCentre = Math.min(Math.abs(a), Math.abs(b));
      const bottom = nearCentre < arch.span
        ? arch.spring + arch.rise - radius + Math.sqrt(radius ** 2 - nearCentre ** 2) : -0.55;
      const top = Math.min(h0, h1) - 0.09;
      if (top > bottom) shapes.push(box([(a + b) / 2, (top + bottom) / 2, 0], [(b - a) / 2, (top - bottom) / 2, halfWidth]));
    }
  }
  return shapes;
}

/** Solid risers below a continuous walking slope, rising toward game -Z in the Blender source. */
function stairs(width: number, run: number, rise: number, treads: number): Box[] {
  const incline = span(-run / 2 - 0.06, run / 2, -0.025, rise, 0, width, 0.18);
  const shapes: Box[] = [box([0, incline.pos[1], -incline.pos[0]], incline.half, Math.PI / 2, incline.tilt)];
  for (let i = 0; i < treads; i++) {
    const h = rise * i / treads;
    if (h > 0.1) shapes.push(box([0, h / 2, run / 2 - (i + 0.5) * run / treads], [width / 2, h / 2, run / treads / 2]));
  }
  return shapes;
}

/** Pacha's root and mist bridges: a 6 m deck 30 m long along z, with rails. */
const pachaBridge = (): LocalShape[] => [
  box([0, 0.15, 0], [3, 0.15, 15]),
  ...[-2.75, 2.75].map((x) => box([x, 0.75, 0], [0.25, 0.45, 15])),
];

const rope = (half: number, width: number, sag: number, y: number) =>
  bridge(half, width / 2, (x) => y - sag * (1 - (x / half) ** 2), 1.06, 0.075);

/** Physical subparts at scale one, in GLB coordinates measured from the mesh pivot. Simple
 * props keep the manifest's primitive. The quarry's lock barrier is owned by the quest system. */
const PROFILES: Record<string, LocalShape[]> = {
  // The Oculus. Leave the space between the three cast forks open under the header.
  wf_oculus_fountain: [
    post(0, 0, 3.8, 0, 0.92), post(0, 0, 3.09, 4.55, 5.84), post(0, 0, 2.65, 5.84, 6.24),
    ...Array.from({ length: 3 }, (_, i) => {
      const a = i * 2 * Math.PI / 3, s = Math.sin(a), c = Math.cos(a);
      return [
        post(1.57 * s, 1.57 * c, 0.54, 0.82, 2.58),
        ...[-1, 1].map(side => box([1.54 * s + side * 0.865 * c, 3.49, 1.54 * c - side * 0.865 * s],
          [1.31, 0.26, 0.36], a, side * Math.atan2(2.22, 1.39))),
      ];
    }).flat(),
  ],
  // Four apron steps lead to the tea veranda and the open bell platform.
  zen_teahouse: [
    box([0, 0.4, 0], [4, 0.4, 3.3]), box([0, 2.43, 0], [3.12, 1.63, 2.46]),
    ...stairs(2.62, 1.36, 0.8, 4).map(s => box([0, s.pos[1], 3.98 + s.pos[2]], s.half, s.yaw, s.tilt)),
    ...[-1, 1].flatMap(side => [
      box([side * 3.66, 1.14, 0], [0.09, 0.34, 3]), box([side * 2.53, 1.14, 3], [1.1, 0.34, 0.09]),
    ]),
    box([0, 1.14, -3], [3.62, 0.34, 0.09]),
  ],
  zen_belfry: [
    box([0, 0.4, 0], [2.56, 0.4, 2.56]), post(0, 0, 0.97, 1.62, 4.3),
    ...stairs(2.62, 1.36, 0.8, 4).map(s => box([0, s.pos[1], 3.21 + s.pos[2]], s.half, s.yaw, s.tilt)),
    ...[-1, 1].flatMap(x => [-1, 1].map(z => post(1.84 * x, 1.84 * z, 0.31, 0.8, 4.3))),
    box([0, 4.54, 0], [2.86, 0.32, 2.86]),
  ],
  // The shallow reflecting pool is walkable. Only the bronze cube is solid overhead.
  zen_fountain: [
    box([0, 0.1, 0], [4.4, 0.1, 4.4]),
    box([0, 3.06, 0], [1.34, 1.34, 1.34]),
  ],
  // The cisterns and upper structures have separate collision profiles.
  sprout_fountain: [
    // Palace Green has two shallow treads outside the raised sitting rim.
    post(0, 0, basin.steps, 0, 0.15), post(0, 0, 5, 0.15, 0.32), post(0, 0, basin.radius, 0.32, basin.rim),
    post(0, 0, basin.capRadius, basin.rim, basin.cap), post(0, 0, 0.78, basin.cap, 6.58),
    ...Array.from({ length: 8 }, (_, i) => {
      const angle = (i + 0.5) * Math.PI / 4;
      return post(2.96 * Math.sin(angle), 2.96 * Math.cos(angle), 0.22, 1.32, 6.58);
    }),
    post(0, 0, 3.0, 6.58, 7.45), post(0, 0, 2.2, 7.45, 8.45),
    post(0, 0, 1.1, 8.45, 10.28), post(0, 0, 0.47, 10.28, 13.01),
  ],
  // Shallow step, pool and progressively narrower stack of leaning books.
  pacha_fountain: [
    post(0, 0, 3.71, 0, 0.14), post(0, 0, 3.34, 0.14, 1.01),
    box([0.04, 1.52, 0.4], [1.12, 0.51, 0.81]),
    box([-1.06, 2.23, 0.28], [1.65, 0.25, 1]),
    box([0.48, 3.3, 0], [1.92, 0.82, 0.99]),
    box([-0.54, 4.82, -0.5], [2.02, 0.72, 0.94]),
    box([0.11, 6.8, -1.09], [1.98, 1.26, 1]),
    post(0.25, -0.62, 0.46, 8.06, 9.61),
  ],
  rootdeep_cap_shop: [
    post(0, 0, 2.28, 0, 2.79), post(0, 0, 2.95, 2.79, 3.34),
    post(0, 0, 1.67, 3.34, 4.39), post(0, 0, 0.74, 4.39, 4.76),
    post(0, 2.27, 1.04, 0, 0.13), post(0, 2.19, 0.85, 0.13, 0.254),
  ],
  rootdeep_living_arch: [
    ...[-1, 1].flatMap(side => [
      post(5.55 * side, 0, 1.21, 0, 1.42), post(4.84 * side, 0, 0.9, 1.42, 3.57),
      post(4.15 * side, 0, 0.86, 3.57, 4.97),
      box([2.49 * side, 5.67, 0], [2.06, 0.79, 0.76], 0, -side * 0.48),
    ]),
    post(0, 0, 0.91, 5.84, 7.29),
  ],
  rootdeep_fountain: [
    // Leave the water ribbons and drifting spores passable.
    post(0, 0, 3.15, 0, 0.95), post(0, 0, 0.93, 0.95, 1.37),
    post(0.17, 0, 0.61, 1.37, 2.88), post(-0.14, 0, 0.48, 2.88, 3.85),
    post(0, 0, 0.29, 3.85, 5.18), post(0, 0, 2.43, 5.18, 5.89),
    post(0, 0, 1.64, 5.89, 6.47), post(0, 0, 0.93, 6.47, 7.39),
  ],
  bellmere_fountain: [
    // Pearl Tide. Local +Z faces the star medallion. The conches are off-axis.
    post(0, 0, 3.49, 0, 0.186), post(0, 0, 3.39, 0.186, 0.815),
    post(0, -0.44, 0.62, 0.79, 1.64), post(-1.17, -0.45, 0.53, 1.43, 2.31),
    post(-2.36, 0.68, 0.29, 0.8, 2.16), post(1.63, 0, 0.32, 0.8, 2.29),
    post(0.2, 0.21, 1.18, 2.03, 2.39), post(0.2, 0.21, 1.76, 2.39, 2.87),
    post(-1.63, -0.34, 0.47, 2.31, 3.7), post(-0.8, -0.34, 0.51, 3.6, 4.36),
    post(2.17, 0.21, 0.32, 2.21, 4.28), post(-0.41, 0.04, 1.04, 4.65, 5.23),
    post(0.96, -0.36, 0.46, 4.37, 5.96), post(-1.71, 0, 0.32, 4.45, 6.19),
    post(-0.24, -0.31, 0.6, 6.08, 7.72), post(0.245, -0.084, 0.294, 7.72, 8.4),
  ],
  // Keep the walking route between the lake gate's two piers open.
  mountains_bellgate: [
    ...[-1, 1].map(s => box([s * 2.55, 2.07, 0], [.79, 2.07, .79])),
    box([0, 4.285, 0], [4.07, .235, .4]), post(0, 0, .63, 2.48, 4.05),
  ],
  // Aurora Lens. A jumpable pool, a narrow stem, then the rounded glass crown.
  mountains_fountain: [
    post(0, 0, 3, 0, 1.055), post(0, 0, 1.01, 1.055, 1.61),
    post(0, 0, .57, 1.61, 2.76), post(0, 0, 1.08, 2.76, 3.4),
    post(0, 0, 1.65, 3.4, 5.73), post(0, 0, 1.32, 5.73, 6.64),
    post(0, 0, .83, 6.64, 7.18), post(0, 0, .39, 7.18, 8.34),
  ],
  sprout_palace: [
    box([0, 2.52, 0], [10.57, 2.52, 4.84]),
    box([0, 4.14, 0.74], [4.16, 4.14, 5.46]),
    ...[-1, 1].flatMap((s) => [
      post(s * 10.48, 4.12, 2.33, 0, 7.3),
      box([s * 6.36, 1.1, 5], [2.25, 1.1, 0.36]),
      post(s * 2.15, 6.5, 0.33, 1, 4.42),
      post(s * 3.35, 7.41, 0.49, 0.82, 2.4),
    ]),
    // Six 18 cm risers under one continuous slope, then the landing.
    ...stairs(7.78, 3, 1.08, 6).map(s => ({ ...s, pos: [s.pos[0], s.pos[1], s.pos[2] + 8.41] as Point })),
    box([0, 0.54, 6.55], [3.59, 0.54, 0.52]),
  ],
  sprout_water_tower: [
    ...[-1, 1].flatMap(x => [-1, 1].map(z => box([x * 3.35, 5, z * 3.35], [0.84, 5, 0.84]))),
    box([5.2, 0.44, 0.25], [0.81, 0.44, 1.55]),
    post(0, 0, 5.05, 9.52, 19.15),
  ],
  sprout_silo: [
    post(0, 0, 4.25, 0, 15),
    box([0.3, 1.48, 4.88], [0.72, 1.48, 0.61]),
    post(-2.12, 4.67, 0.63, 0, 1.1),
  ],
  town_bridge: bridge(8, 3, (x) => 3.5 - 0.3 * (x / 8) ** 2, 0.65, 0.38, { span: 4, spring: 0.2, rise: 2.8 }),
  river_bridge: bridge(11, 2.25, (x) => 4 - 1.75 * (x / 11) ** 2, 0.65, 0.45, { span: 6, spring: 0, rise: 3 }),
  zen_bridge: [
    ...bridge(4.5, 1.18, (x) => 0.12 + 1.68 * Math.cos(Math.PI / 2 * Math.abs(x) / 4.5) ** 1.15, 0.96, 0.12),
    ...[-2.6, 2.6].flatMap((x) => [-0.85, 0.85].map((z) => box([x, 0.2, z], [0.12, 0.8, 0.12]))),
  ],
  wf_rope_bridge: rope(25, 1.8, 3, 0.02),
  mtn_rope_bridge: [...rope(20, 1.74, 2, 0.05), ...[-20.7, 20.7].map((x) => box([x, 0, 0], [0.72, 0.05, 0.82]))],
  town_stairs: stairs(3.95, 6, 3, 18),
  mtn_steps: stairs(2, 3, 1.5, 6),
  wf_stone_steps: stairs(2.5, 4, 2.5, 10),
  zen_temple_steps: stairs(3.3, 3, 1.5, 5),
  zen_torii: [
    ...[-2.35, 2.35].flatMap((x) => [post(x, 0, 0.54, 0, 1.53), post(x * 0.98, 0, 0.40, 1.53, 7.2)]),
    box([0, 5.81, 0], [3.1, 0.26, 0.21]), box([0, 7.36, 0], [4.12, 0.48, 0.38]),
  ],
  river_dock: [box([0, 0.74, 0], [3, 0.07, 1.26]),
    ...[-2.85, 0, 2.85].flatMap((x) => [-1.3, 1.3].map((z) => post(x, z, 0.14, -1.2, x === 0 ? 0.78 : 1.32)))],
  zen_stepping_stones: Array.from({ length: 5 }, (_, i) =>
    post(-2.6 + 1.3 * i, -0.7 * Math.sin(Math.PI * i * 0.3 - 0.4), 0.46, -0.06, 0.18)),
  // Centres and top heights follow the nine columns in the Blender kit. The low variant
  // uses the same GLB with different instance scales and shares the profile.
  wf_basalt_columns: [
    post(0, 0, 0.8, -1, 6), post(1.42, -0.12, 0.75, -1, 3.9), post(0.58, -1.42, 0.70, -1, 3.4),
    post(-0.82, -1.12, 0.72, -1, 5.3), post(-1.46, 0.07, 0.76, -1, 5.3), post(-0.65, 1.43, 0.70, -1, 5.3),
    post(0.78, 1.19, 0.76, -1, 3.9), post(0.4, 2.35, 0.56, -1, 0.9), post(-1.4, 2, 0.51, -1, 0.55),
  ],
  wf_rim_slabs: [box([0, 0.04, 0], [2.85, 0.24, 1.26])],
  wf_cascade_steps: Array.from({ length: 5 }, (_, i) => {
    const top = 2.4 * (i + 1);
    return box([0, (top - 2) / 2, 4 - i * 2], [4.3, (top + 2) / 2, 1.08]);
  }),
  grove_pines: [post(-5, -1, 0.62, 0, 13), post(1, -3, 0.8, 0, 16), post(6, 2, 0.5, 0, 11), post(-1, 3, 0.42, 0, 9)],
  grove_hay: [box([0, 0.55, 0], [0.94, 0.55, 0.54])],
  grove_scarecrow: [post(0, 0, 0.19, 0, 2.4), box([0, 1.59, 0], [1.05, 0.13, 0.15])],
  grove_pumpkin: [post(0, 0, 0.8, -0.04, 0.95)],
  pacha_root_bridge: pachaBridge(),
  pacha_mist_bridge: pachaBridge(),
};

export function propProfile(kind: PropKind): readonly LocalShape[] | undefined {
  const model = kind.path.slice(kind.path.lastIndexOf('/') + 1, -4);
  return PROFILES[model];
}

export function placeProfile(out: ColliderShape[], profile: readonly LocalShape[], x: number, y: number, z: number, yaw: number, scale: number): void {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (const shape of profile) {
    const [px, py, pz] = shape.pos;
    const pos: Point = [x + (c * px + s * pz) * scale, y + py * scale, z + (c * pz - s * px) * scale];
    if (shape.kind === 'cylinder') out.push({ kind: 'cylinder', pos, radius: shape.radius * scale, height: shape.height * scale });
    else out.push({ kind: 'box', pos, half: [shape.half[0] * scale, shape.half[1] * scale, shape.half[2] * scale], yaw: shape.yaw + yaw, tilt: shape.tilt });
  }
}
