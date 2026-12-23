import * as THREE from 'three';
import type { CellData } from '../content/world/format';
import { CELL_SIZE, cellOf } from '../content/world/format';
import type { ViewQuality } from './rings';

export type GroveCells = (cx: number, cz: number) => CellData | null;
interface Ink { name: string; color: THREE.Color; radius: number; height: number; cave: boolean }
const kinds: readonly Ink[] = [
  { name: 'thornwood_sunset_parasols', color: new THREE.Color(0xffbd69), radius: 2.15, height: 2.62, cave: false },
  { name: 'thornwood_split_trumpets', color: new THREE.Color(0xff939c), radius: 1.9, height: 2.18, cave: false },
  { name: 'rootdeep_fountain', color: new THREE.Color(0x9c7cff), radius: 2.52, height: 2.95, cave: true },
  { name: 'rootdeep_chandelier_fungus', color: new THREE.Color(0xbca3ff), radius: 1.95, height: 2.53, cave: true },
  { name: 'rootdeep_bubble_gills', color: new THREE.Color(0x63f2d9), radius: 1.55, height: 2.0, cave: true },
];
const MAX_SPORES = 96;
const capacity = { low: 36, medium: 64, high: MAX_SPORES };
const each = { low: 13, medium: 20, high: 26 };
const reach = { low: 24, medium: 31, high: 38 };
const golden = 2.39996323;
const fract = (x: number) => x - Math.floor(x);
const saturate = (x: number) => Math.min(1, Math.max(0, x));
const TAU = Math.PI * 2;
interface Site { x: number; y: number; z: number; scale: number; type: Ink; seed: number; d: number }

const vertex = `
  attribute vec3 sporeColor;
  attribute float opacityWeight;
  varying vec3 tint;
  varying float opacity;
  #include <fog_pars_vertex>
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(32. / max(-mvPosition.z, 1.), 1.65, 6.);
    tint = sporeColor;
    opacity = opacityWeight;
    #include <fog_vertex>
  }`;
const fragment = `
  varying vec3 tint;
  varying float opacity;
  #include <fog_pars_fragment>
  void main() {
    float r = length(gl_PointCoord - .5) * 2.;
    float feather = 1. - smoothstep(.18, 1., r);
    gl_FragColor = vec4(tint, feather * opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

/** Visual-only effects derived from actual streamed prop placement tuples, not extra entities. */
export class GroveAtmosphere {
  readonly root = new THREE.Group();
  private readonly pos = new Float32Array(MAX_SPORES * 3);
  private readonly color = new Float32Array(MAX_SPORES * 3);
  private readonly alpha = new Float32Array(MAX_SPORES);
  private readonly mesh: THREE.Points;
  private readonly lamp = new THREE.PointLight(0xffffff, 0, 8.5, 2);
  private readonly sites: Site[] = [];
  private count = 0;
  private scanAt = 0;
  private lastCell = '';
  private lastCave: boolean | null = null;
  private lastQuality: ViewQuality | null = null;
  private lastX = Infinity;
  private lastZ = Infinity;
  private clock = 0;
  private lampX = Infinity;
  private lampZ = Infinity;

  constructor(private readonly cells: GroveCells) {
    this.root.name = 'Mushroom grove atmosphere';
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('sporeColor', new THREE.BufferAttribute(this.color, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('opacityWeight', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment,
      uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      transparent: true, fog: true, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false,
    });
    this.mesh = new THREE.Points(geo, mat);
    this.mesh.name = 'Drifting mushroom spores';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.lamp.name = 'Rootdeep fungus glow';
    this.lamp.visible = false;
    this.root.add(this.mesh, this.lamp);
  }

  update(x: number, z: number, cave: boolean, quality: ViewQuality, hidden: boolean, now: number): void {
    this.root.visible = !hidden;
    if (hidden) {
      this.count = 0;
      this.scanAt = this.clock = 0;
      this.lamp.intensity = 0;
      this.lamp.visible = false;
      this.mesh.visible = false;
      return;
    }
    const dt = this.clock > 0 ? Math.max(0, Math.min(.09, now - this.clock)) : 0;
    this.clock = now;
    const [cx, cz] = cellOf(x, z);
    const key = cx + ',' + cz;
    if (now >= this.scanAt || key !== this.lastCell || cave !== this.lastCave || quality !== this.lastQuality ||
        (x - this.lastX) ** 2 + (z - this.lastZ) ** 2 > 8 ** 2) {
      this.scanAt = now + .32;
      this.lastCell = key;
      this.lastCave = cave;
      this.lastQuality = quality;
      this.lastX = x;
      this.lastZ = z;
      this.scan(cx, cz, x, z, cave, reach[quality]);
    }

    const limit = capacity[quality], nPer = each[quality];
    let count = 0;
    let nearest: Site | undefined;
    let best = Infinity;
    for (const site of this.sites) {
      const d = Math.hypot(x - site.x, z - site.z);
      if (d < best) { nearest = site; best = d; }
      const near = saturate((reach[quality] - d) / 9);
      if (near === 0) continue;
      for (let i = 0; i < nPer && count < limit; i++, count++) {
        const seed = fract(site.seed + .61803398875 * i);
        const t = fract(now * (.14 + seed * .075) + seed);
        const a = i * golden + t * (1.15 + seed) + site.seed * TAU;
        const r = site.type.radius * site.scale * (.38 + seed * .8);
        const at = count * 3, rgb = site.type.color;
        this.pos[at] = site.x + Math.cos(a) * r;
        this.pos[at + 1] = site.y + site.scale * (site.type.height - .72 + 1.38 * t + .26 * Math.sin(a));
        this.pos[at + 2] = site.z + Math.sin(a) * r * .83;
        this.color[at] = rgb.r; this.color[at + 1] = rgb.g; this.color[at + 2] = rgb.b;
        this.alpha[count] = (cave ? .73 : .66) * Math.sin(t * Math.PI) ** 1.6 * near * (.55 + .45 * seed);
      }
      if (count === limit) break;
    }
    this.count = count;
    this.mesh.visible = count > 0;
    this.mesh.geometry.setDrawRange(0, count);
    if (count) for (const key of ['position', 'sporeColor', 'opacityWeight']) this.mesh.geometry.getAttribute(key).needsUpdate = true;
    this.light(cave, nearest, best, now, dt);
  }

  private scan(cx: number, cz: number, x: number, z: number, cave: boolean, radius: number): void {
    this.sites.length = 0;
    const ring = Math.ceil(radius / CELL_SIZE);
    for (let dz = -ring; dz <= ring; dz++) for (let dx = -ring; dx <= ring; dx++) {
      const props = this.cells(cx + dx, cz + dz)?.props;
      if (!props) continue;
      for (const type of kinds) {
        if (type.cave !== cave) continue;
        const p = props[type.name];
        if (!p) continue;
        for (let i = 0; i + 4 < p.length; i += 5) {
          const px = p[i], pz = p[i + 2], d = Math.hypot(px - x, pz - z);
          if (d < radius + 4) this.sites.push({ x: px, y: p[i + 1], z: pz, scale: p[i + 4], type, seed: fract(px * .341 + pz * .507), d });
        }
      }
    }
    this.sites.sort((a, b) => a.d - b.d);
  }

  private light(cave: boolean, found: Site | undefined, d: number, now: number, dt: number): void {
    // Keep the one non-shadow lamp's shader count stable while underground. Its falloff is local.
    this.lamp.visible = cave;
    if (!cave) { this.lamp.intensity = 0; this.lampX = this.lampZ = Infinity; return; }
    let target = 0;
    if (found && d < 16) {
      const switched = found.x !== this.lampX || found.z !== this.lampZ;
      if (!switched || this.lamp.intensity < .22) {
        if (switched) {
          this.lampX = found.x; this.lampZ = found.z;
          this.lamp.position.set(found.x, found.y + found.scale * found.type.height, found.z);
          this.lamp.color.copy(found.type.color);
        }
        const pulse = found.type.name === 'rootdeep_fountain'
          ? 29 + 17 * Math.sin(now * Math.PI / 2 - 1.1)
          : 19 * (.93 + .07 * Math.sin(now * 1.18 + found.seed * TAU));
        target = pulse * saturate((16 - d) / 5);
      }
    }
    this.lamp.intensity += (target - this.lamp.intensity) * (1 - Math.exp(-dt * 7));
  }

  stats(): { spores: number; glow: number } { return { spores: this.count, glow: this.lamp.visible ? this.lamp.intensity : 0 }; }

  dispose(): void {
    this.root.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.root.clear();
  }
}
