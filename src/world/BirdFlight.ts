export const BIRD_SPECIES = [
  'frostspine-ptarmigan', 'willowrun-kingfisher', 'veilfalls-heron', 'thornwood-owl', 'bellmere-swift',
] as const;
export type BirdSpecies = typeof BIRD_SPECIES[number];

export interface BirdHabitat {
  species: BirdSpecies;
  x: number;
  z: number;
  /** Semi-major axis of a creature's orbit in metres. */
  radius: number;
  /** Height above the center's terrain sample; water routes use `altitude` instead. */
  height: number;
  altitude?: number;
  /** Orbit orientation, radians. */
  turn: number;
  count: number;
  cave?: never;
}

export const BIRD_HABITATS: readonly BirdHabitat[] = [
  { species: 'frostspine-ptarmigan', x: 375, z: 1936, radius: 9, height: 2.5, turn: -0.55, count: 2 },
  { species: 'frostspine-ptarmigan', x: 361, z: 2248, radius: 8, height: 2.7, turn: 0.25, count: 2 },
  { species: 'frostspine-ptarmigan', x: 450, z: 2251, radius: 6, height: 2.9, turn: 0.3, count: 2 },
  { species: 'willowrun-kingfisher', x: 949, z: 991, radius: 10, height: 2, altitude: 11.45, turn: 0.65, count: 1 },
  { species: 'willowrun-kingfisher', x: 1129, z: 985, radius: 8, height: 2.2, turn: -0.28, count: 1 },
  { species: 'willowrun-kingfisher', x: 212, z: 950, radius: 5.5, height: 2.4, altitude: 33.2, turn: 0.35, count: 1 },
  { species: 'veilfalls-heron', x: 1254, z: 1900, radius: 13, height: 4.6, altitude: 72.4, turn: 0.2, count: 1 },
  { species: 'veilfalls-heron', x: 1409, z: 1596, radius: 10, height: 4.5, altitude: 23.5, turn: -1.2, count: 1 },
  { species: 'veilfalls-heron', x: 1160, z: 2330, radius: 12, height: 4.7, altitude: 91.5, turn: 0.5, count: 1 },
  { species: 'thornwood-owl', x: 202, z: 391, radius: 11, height: 5.7, turn: -0.22, count: 1 },
  { species: 'thornwood-owl', x: 235, z: 341, radius: 10, height: 5.5, turn: 0.55, count: 1 },
  { species: 'thornwood-owl', x: 158, z: 390, radius: 9, height: 5.5, turn: 0.1, count: 1 },
  { species: 'bellmere-swift', x: 761, z: 224, radius: 12, height: 9.2, turn: 0.35, count: 2 },
  { species: 'bellmere-swift', x: 815, z: 320, radius: 11, height: 11.2, turn: 0.9, count: 2 },
  { species: 'bellmere-swift', x: 930, z: 107, radius: 13, height: 14.8, turn: 0.18, count: 2 },
];

interface FlightStyle {
  pace: number; width: number; bob: number; dive: number; bank: number; pitch: number;
  clear: number; flap: number; glide: number;
}
export const BIRD_STYLES: Readonly<Record<BirdSpecies, FlightStyle>> = {
  'frostspine-ptarmigan': { pace: .66, width: .64, bob: .62, dive: .15, bank: .30, pitch: .08, clear: 1.35, flap: 1.06, glide: .78 },
  'willowrun-kingfisher': { pace: .95, width: .44, bob: .34, dive: .95, bank: .48, pitch: .35, clear: .95, flap: 1.23, glide: .56 },
  'veilfalls-heron': { pace: .33, width: .69, bob: .42, dive: .1, bank: .24, pitch: .06, clear: 2.1, flap: .72, glide: .42 },
  'thornwood-owl': { pace: .43, width: .76, bob: .69, dive: .22, bank: .43, pitch: .1, clear: 1.8, flap: .76, glide: .34 },
  'bellmere-swift': { pace: .91, width: .66, bob: 1.16, dive: .77, bank: .60, pitch: .13, clear: 2.6, flap: 1.36, glide: .58 },
};

export interface BirdPose {
  x: number; z: number; dy: number; heading: number; pitch: number; roll: number; flapSpeed: number;
}
const wave = (a: number) => (1 + Math.sin(a)) * .5;

/** Deterministic, allocation-free rendering path. No collisions/decisions depend on its phase. */
export function sampleBirdFlight(
  habitat: BirdHabitat, time: number, phase: number, index: number, out: BirdPose,
): BirdPose {
  const p = BIRD_STYLES[habitat.species];
  const a = time * p.pace * (.92 + index * .07) + phase;
  const tilt = habitat.turn, cs = Math.cos(tilt), sn = Math.sin(tilt);
  const r = habitat.radius * (1 - index * .085);
  const u = r * Math.cos(a);
  const v = r * p.width * Math.sin(a) + r * .06 * Math.sin(a * 2);
  const du = -r * Math.sin(a);
  const dv = r * (p.width * Math.cos(a) + .12 * Math.cos(a * 2));
  out.x = habitat.x + cs * u - sn * v;
  out.z = habitat.z + sn * u + cs * v;
  // Face the slope of the flight path through the dip and recovery.
  const dive = a * 1.25 + phase * .38, rise = a * 1.66 + phase;
  const dip = wave(dive);
  out.dy = p.bob * Math.sin(rise) - p.dive * dip ** 5 + index * .48;
  out.heading = Math.atan2(cs * du - sn * dv, sn * du + cs * dv);
  const slope = p.bob * 1.66 * Math.cos(rise) - p.dive * 3.125 * dip ** 4 * Math.cos(dive);
  out.pitch = Math.max(-p.pitch, Math.min(p.pitch, -Math.atan2(slope, Math.hypot(du, dv))));
  out.roll = p.bank * (.45 + .55 * Math.cos(a * 2 - .1));
  // Flap cycles are slower on the gliding leg; a brisk escape/flutter phase remains visible.
  const flapBlend = Math.min(1, Math.max(0, (wave(a * 1.7 + phase) - p.glide + .15) / .3));
  out.flapSpeed = p.flap * (.28 + .72 * flapBlend * flapBlend * (3 - 2 * flapBlend));
  return out;
}
