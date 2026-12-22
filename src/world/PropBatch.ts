import * as THREE from 'three';
import { GeometryBatch } from './GeometryBatch';
import { fadeMaterial, type PropFadeShared } from './propFade';

/** Texels per instance in the data texture: its fade distances, then when it arrived. */
const ROW = 2;
/** A batch's first buffers: most looks hold a model or two. It doubles them when one needs more. */
const START = { vertices: 4_096, indices: 12_288 };

/**
 * Props of many kinds that share one look (the kits' vertex-coloured materials), in one draw call.
 * The instancer (world/PropInstancer.ts) puts the kinds there are only a few of in here: instancing
 * saves nothing on those, and there are dozens of them in a town.
 *
 * The shadow pass draws only the instances marked as casting.
 */
export class PropBatch {
  readonly mesh: GeometryBatch;
  private readonly casts: boolean[] = [];
  private readonly shown: boolean[] = [];
  private casters = 0;
  private readonly data: { value: THREE.DataTexture };
  private readonly at = new THREE.Matrix4();
  private geometries = 0;

  constructor(readonly key: string, base: THREE.Material, shared: PropFadeShared) {
    const instances = 32;
    this.data = { value: dataTexture(instances) };
    this.mesh = new GeometryBatch(fadeMaterial(base, shared, this.data), instances, START.vertices, START.indices);
    this.mesh.name = `batch:${base.name || base.type}`;
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
    this.mesh.onBeforeShadow = (...args) => {
      this.showOnly(true);
      THREE.BatchedMesh.prototype.onBeforeShadow.apply(this.mesh, args);
    };
    this.mesh.onAfterShadow = () => this.showOnly(false);
  }

  /** Nothing is in it any more: whoever holds it can dispose it. */
  get empty(): boolean {
    return this.geometries === 0;
  }

  addGeometry(g: THREE.BufferGeometry): number {
    this.geometries++;
    return this.mesh.put(g);
  }

  /** Take a geometry out, once its instances are released. */
  removeGeometry(id: number): void {
    this.mesh.deleteGeometry(id);
    this.geometries--;
  }

  addInstance(geometry: number): number {
    if (this.mesh.instanceCount >= this.mesh.maxInstanceCount) {
      const n = this.mesh.maxInstanceCount * 2;
      this.mesh.setInstanceCount(n);
      const old = this.data.value;
      this.data.value = dataTexture(n);
      (this.data.value.image.data as Float32Array).set(old.image.data as Float32Array);
      old.dispose();
    }
    const i = this.mesh.addInstance(geometry);
    this.shown[i] = this.casts[i] = false;
    this.mesh.setVisibleAt(i, false);
    return i;
  }

  /** Show an instance: its matrix (at `m` in `matrices`), its fade distances (at `f` in `fades`) and when it arrived. */
  show(i: number, matrices: Float32Array, m: number, fades: Float32Array, f: number, born: number, casts: boolean): void {
    this.mesh.setMatrixAt(i, this.at.fromArray(matrices, m));
    const row = this.data.value.image.data as Float32Array, o = i * ROW * 4;
    for (let k = 0; k < 4; k++) row[o + k] = fades[f + k];
    row[o + 4] = born;
    this.data.value.needsUpdate = true;
    this.shown[i] = true;
    this.mesh.setVisibleAt(i, true);
    this.setCasts(i, casts);
  }

  hide(i: number): void {
    if (!this.shown[i]) return;
    this.shown[i] = false;
    this.mesh.setVisibleAt(i, false);
    this.setCasts(i, false);
  }

  /** Give an instance back. */
  release(i: number): void {
    this.hide(i);
    this.mesh.deleteInstance(i);
  }

  private setCasts(i: number, on: boolean): void {
    if (this.casts[i] === on) return;
    this.casts[i] = on;
    this.casters += on ? 1 : -1;
    this.mesh.castShadow = this.casters > 0;
  }

  /** For the shadow pass: only what casts. After it: everything shown again. */
  private showOnly(casting: boolean): void {
    for (let i = 0; i < this.shown.length; i++) if (this.shown[i] && !this.casts[i]) this.mesh.setVisibleAt(i, !casting);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
    this.data.value.dispose();
  }
}

function dataTexture(instances: number): THREE.DataTexture {
  return new THREE.DataTexture(new Float32Array(instances * ROW * 4), ROW, instances, THREE.RGBAFormat, THREE.FloatType);
}
