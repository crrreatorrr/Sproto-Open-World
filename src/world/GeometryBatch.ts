import * as THREE from 'three';

/**
 * Many different static geometries of one material in one draw call: three's `BatchedMesh`
 * (WEBGL_multi_draw), with buffers that grow when they are full. Each instance is culled by view on
 * its own, so nothing behind the camera is drawn. Where multi-draw is missing three draws them one
 * by one, looking the same.
 *
 * What goes in must carry the same attributes, in the same number formats (`layoutKey`).
 */
export class GeometryBatch extends THREE.BatchedMesh {
  private vertices: number;
  private indices: number;
  private disposed = false;

  constructor(material: THREE.Material, instances: number, vertices: number, indices: number) {
    super(instances, vertices, indices, material);
    this.vertices = vertices;
    this.indices = indices;
    // The parts are culled one by one; bounds round all of them would only go stale.
    this.frustumCulled = false;
    this.matrixAutoUpdate = false;
  }

  /** Add a geometry, making room first if there is none: close the gaps deleted ones left, then grow. */
  put(g: THREE.BufferGeometry): number {
    const v = g.getAttribute('position').count, i = g.getIndex()?.count ?? 0;
    if (v > this.unusedVertexCount || i > this.unusedIndexCount) this.optimize();
    const usedV = this.vertices - this.unusedVertexCount, usedI = this.indices - this.unusedIndexCount;
    if (usedV + v > this.vertices || usedI + i > this.indices) {
      while (usedV + v > this.vertices) this.vertices *= 2;
      while (usedI + i > this.indices) this.indices *= 2;
      this.setGeometrySize(this.vertices, this.indices);
    }
    return this.addGeometry(g);
  }

  /** Safe to call twice, like every other dispose: three's own throws the second time. */
  override dispose(): this {
    if (!this.disposed) super.dispose();
    this.disposed = true;
    return this;
  }
}

/** Which attributes a geometry has and how they are stored: only equal ones share a batch. */
export function layoutKey(g: THREE.BufferGeometry): string {
  const one = ([name, a]: [string, THREE.BufferAttribute | THREE.InterleavedBufferAttribute]) => `${name}:${a.itemSize}${a.array.constructor.name}${a.normalized ? 'n' : ''}`;
  return [...Object.entries(g.attributes).map((e) => one(e as [string, THREE.BufferAttribute])).sort(), g.index ? 'indexed' : 'plain'].join(',');
}

/** The settings that decide how an opaque, untextured standard material looks. */
const LOOK = ['color', 'emissive', 'emissiveIntensity', 'roughness', 'metalness', 'side', 'shadowSide', 'flatShading', 'vertexColors', 'opacity', 'alphaTest', 'depthTest', 'depthWrite', 'fog', 'toneMapped', 'visible', 'polygonOffset', 'envMapIntensity', 'dithering', 'wireframe', 'blending', 'premultipliedAlpha', 'alphaHash', 'alphaToCoverage'] as const;

/**
 * Two materials with the same key look the same on the same geometry: every model file brings its own
 * copy of its kit's material. A texture can only batch when it is the very same shared map
 * across the batch. See-through parts are sorted individually.
 */
export function lookKey(m: THREE.Material, atlas?: THREE.Texture): string | null {
  if (m.type !== 'MeshStandardMaterial' || m.transparent) return null;
  const map = (m as THREE.MeshStandardMaterial).map;
  for (const v of Object.values(m)) if (v instanceof THREE.Texture && (v !== atlas || v !== map)) return null;
  const s = m as unknown as Record<string, unknown>;
  const parts = LOOK.map((k) => {
    const v = s[k];
    return v instanceof THREE.Color ? v.getHexString() + v.toArray().join('/') : String(v);
  });
  // What the shader was taught (Water.ts's glow and water) goes by its program key.
  const taught = m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey ? m.customProgramCacheKey() : m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ? null : '';
  return taught === null ? null : `${parts.join('|')}|${taught}|${map?.uuid ?? ''}`;
}
