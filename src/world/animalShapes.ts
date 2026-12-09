import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The six animal shapes of spec §9, built from primitives: grazer (cows, sheep, goats, deer),
 * small runner (rabbits, cats, otters), ground bird (hens, pigeons, ducks), fish, crawler (frogs,
 * snails) and flyer (bats, eagles; flown through `BirdFlight`). Render only.
 */
export const ANIMAL_SHAPES = ['grazer', 'smallRunner', 'groundBird', 'fish', 'crawler', 'flyer'] as const;
export type AnimalShape = typeof ANIMAL_SHAPES[number];

export type AnimalKind = 'hen' | 'pigeon' | 'koi' | 'bat';
export interface AnimalSpecies {
  shape: AnimalShape;
  /** Body length in metres: the shape is built one metre long and scaled to this. */
  size: number;
  body: number;
  accent: number;
}
export const ANIMAL_SPECIES: Readonly<Record<AnimalKind, AnimalSpecies>> = {
  hen: { shape: 'groundBird', size: 0.4, body: 0xb7742f, accent: 0xd8402a },
  pigeon: { shape: 'groundBird', size: 0.32, body: 0x8f979e, accent: 0x6a4f7a },
  koi: { shape: 'fish', size: 0.45, body: 0xf08a24, accent: 0xf7f2e8 },
  bat: { shape: 'flyer', size: 0.3, body: 0x3a3340, accent: 0x241f29 },
};

type Part = { geo: THREE.BufferGeometry; color: number };
const at = (geo: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0): THREE.BufferGeometry => {
  geo.scale(sx, sy, sz);
  if (rx) geo.rotateX(rx);
  if (rz) geo.rotateZ(rz);
  return geo.translate(x, y, z);
};
const ball = (r = 0.5) => new THREE.SphereGeometry(r, 8, 6);

function merge(parts: Part[]): THREE.BufferGeometry {
  const geos = parts.map(({ geo, color }) => {
    const c = new THREE.Color(color), n = geo.getAttribute('position').count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return geo;
  });
  const out = mergeGeometries(geos)!;
  for (const g of geos) g.dispose();
  return out;
}

/** One shape, one metre long along +z, standing on y = 0 (a fish and a flyer are centred on y = 0). */
export function animalGeometry(shape: AnimalShape, body: number, accent: number): THREE.BufferGeometry {
  switch (shape) {
    case 'grazer': return merge([
      { geo: at(new THREE.BoxGeometry(0.4, 0.4, 0.8), 0, 0.55, 0), color: body },
      { geo: at(new THREE.BoxGeometry(0.22, 0.24, 0.3), 0, 0.78, 0.5), color: accent },
      ...[[-0.14, 0.3], [0.14, 0.3], [-0.14, -0.3], [0.14, -0.3]].map(([x, z]): Part => ({ geo: at(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 5), x, 0.2, z), color: accent })),
    ]);
    case 'smallRunner': return merge([
      { geo: at(ball(), 0, 0.3, 0, 0.5, 0.5, 0.9), color: body },
      { geo: at(ball(), 0, 0.42, 0.42, 0.34, 0.34, 0.34), color: body },
      { geo: at(new THREE.BoxGeometry(0.04, 0.2, 0.06), -0.07, 0.65, 0.4), color: accent },
      { geo: at(new THREE.BoxGeometry(0.04, 0.2, 0.06), 0.07, 0.65, 0.4), color: accent },
    ]);
    case 'groundBird': return merge([
      { geo: at(ball(), 0, 0.42, 0, 0.7, 0.7, 0.9), color: body },
      { geo: at(ball(), 0, 0.72, 0.36, 0.28, 0.3, 0.28), color: body },
      { geo: at(new THREE.ConeGeometry(0.05, 0.14, 5), 0, 0.72, 0.56, 1, 1, 1, Math.PI / 2), color: accent },
      { geo: at(new THREE.BoxGeometry(0.06, 0.3, 0.3), 0, 0.5, -0.5, 1, 1, 1, -0.6), color: accent },
      { geo: at(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 4), -0.07, 0.11, 0.02), color: accent },
      { geo: at(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 4), 0.07, 0.11, 0.02), color: accent },
    ]);
    case 'fish': return merge([
      { geo: at(ball(), 0, 0, 0, 0.26, 0.32, 0.85), color: body },
      { geo: at(new THREE.ConeGeometry(0.16, 0.3, 4), 0, 0, -0.55, 1, 0.3, 1, -Math.PI / 2), color: accent },
      { geo: at(ball(0.2), 0, 0.12, 0.05, 0.1, 0.7, 1.1), color: accent },
    ]);
    case 'crawler': return merge([
      { geo: at(ball(), 0, 0.2, 0, 0.6, 0.4, 0.9), color: body },
      { geo: at(ball(0.2), 0.0, 0.42, -0.05, 1, 1, 1), color: accent },
    ]);
    case 'flyer': return merge([
      { geo: at(ball(), 0, 0, 0, 0.3, 0.3, 0.7), color: body },
      { geo: at(new THREE.BoxGeometry(0.7, 0.02, 0.28), -0.45, 0.05, -0.02, 1, 1, 1, 0, 0.35), color: accent },
      { geo: at(new THREE.BoxGeometry(0.7, 0.02, 0.28), 0.45, 0.05, -0.02, 1, 1, 1, 0, -0.35), color: accent },
    ]);
  }
}
