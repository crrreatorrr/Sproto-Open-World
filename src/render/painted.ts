import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** One part of a painted mesh: its shape, where it sits, and the surface it would have as a material of its own. */
export interface PaintedPart {
  geometry: THREE.BufferGeometry;
  at?: THREE.Matrix4;
  color: number;
  roughness: number;
  metalness?: number;
  /** Its glow's colour, and which of the material's `glow` levels drives it. */
  emissive?: number;
  glow?: 0 | 1;
}

/**
 * Several plain coloured parts as one mesh, so an object built from boxes costs one draw a pass, not
 * one per box. Each vertex carries its part's colour, roughness, metalness and glow, so it looks
 * exactly as it did with a material per part.
 */
export function paintedGeometry(parts: readonly PaintedPart[]): THREE.BufferGeometry {
  const c = new THREE.Color();
  const pieces = parts.map((p) => {
    const g = p.geometry.clone();
    if (p.at) g.applyMatrix4(p.at);
    const n = g.getAttribute('position').count;
    const color = new Float32Array(n * 3), surface = new Float32Array(n * 2), glow = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      c.set(p.color).toArray(color, i * 3);
      surface[i * 2] = p.roughness;
      surface[i * 2 + 1] = p.metalness ?? 0;
      c.set(p.emissive ?? 0).toArray(glow, i * 4);
      glow[i * 4 + 3] = p.glow ?? 0;
    }
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    g.setAttribute('aSurface', new THREE.BufferAttribute(surface, 2));
    g.setAttribute('aGlow', new THREE.BufferAttribute(glow, 4));
    return g;
  });
  const out = mergeGeometries(pieces)!;
  for (const g of pieces) g.dispose();
  return out;
}

/** The material a painted mesh is drawn with. `glow` holds the brightness of its two glow levels. */
export class PaintedMaterial extends THREE.MeshStandardMaterial {
  readonly glow = new THREE.Vector2();

  constructor() {
    super({ vertexColors: true });
    this.name = 'painted';
  }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    shader.uniforms.uGlow = { value: this.glow };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aSurface;\nattribute vec4 aGlow;\nuniform vec2 uGlow;\nvarying vec2 vSurface;\nvarying vec3 vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = aSurface;\nvGlow = aGlow.rgb * (aGlow.w > 0.5 ? uGlow.y : uGlow.x);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSurface;\nvarying vec3 vGlow;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurface.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vGlow;');
  }

  override customProgramCacheKey(): string {
    return 'painted-v1';
  }
}

let probe: THREE.Mesh | null = null;
/** A painted mesh to compile the program with before the first one shows. Kept for the session, and the program with it. */
export function paintedProbe(): THREE.Mesh {
  if (!probe) {
    probe = new THREE.Mesh(paintedGeometry([{ geometry: new THREE.PlaneGeometry(1, 1), color: 0xffffff, roughness: 1 }]), new PaintedMaterial());
    probe.receiveShadow = true;
  }
  return probe;
}
