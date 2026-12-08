import * as THREE from 'three';

/** The spine joint the pack rides on, by rig: the Mixamo class bodies, then the Wizard. */
const SPINES = ['mixamorigSpine2', 'mixamorigSpine1', 'Spine02', 'mixamorigSpine'];
/** From that joint to the middle of the pack, in the player's own frame (m): up a little, and behind. */
const BACK = new THREE.Vector3(0, 0.02, -0.24);
/** How fast the flames grow and die (1/s). */
const FLAME_RATE = 18;

/**
 * The Jetpack charm's look, a simple stand-in model for trying the mechanics: two tanks on a back
 * plate with a nozzle under each, and a flame from each nozzle while it thrusts. Built from
 * primitives, so there is no asset to download. It hangs from the player's pivot and follows the
 * spine joint's height and sway; it keeps the body's facing.
 */
export class JetpackModel {
  readonly root = new THREE.Group();
  private readonly flames: THREE.Mesh[] = [];
  private readonly flameMat: THREE.MeshBasicMaterial;
  private readonly glowMat: THREE.MeshBasicMaterial;
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];
  private spine: THREE.Object3D | null | undefined;
  private flame = 0;
  private t = 0;
  private readonly at = new THREE.Vector3();

  constructor() {
    const metal = this.mat(new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 0.7, roughness: 0.35 }));
    const paint = this.mat(new THREE.MeshStandardMaterial({ color: 0xd8432f, metalness: 0.3, roughness: 0.5 }));
    const dark = this.mat(new THREE.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.5, roughness: 0.6 }));
    this.flameMat = this.mat(new THREE.MeshBasicMaterial({ color: 0xffa632, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.glowMat = this.mat(new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));

    const plate = new THREE.Mesh(this.geo(new THREE.BoxGeometry(0.34, 0.42, 0.05)), dark);
    plate.position.z = 0.07;
    this.root.add(plate);
    const tank = this.geo(new THREE.CylinderGeometry(0.085, 0.085, 0.4, 14));
    const cap = this.geo(new THREE.SphereGeometry(0.085, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2));
    const band = this.geo(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 14));
    const nozzle = this.geo(new THREE.CylinderGeometry(0.05, 0.075, 0.1, 12, 1, true));
    // A cone pointing down from the nozzle, its tip at the origin's -1 (scaled per frame).
    const flameGeo = this.geo(new THREE.ConeGeometry(0.06, 1, 10, 1, true).rotateX(Math.PI).translate(0, -0.5, 0));
    const coreGeo = this.geo(new THREE.ConeGeometry(0.03, 0.6, 8, 1, true).rotateX(Math.PI).translate(0, -0.3, 0));
    for (const side of [-1, 1]) {
      const x = side * 0.1;
      const body = new THREE.Mesh(tank, paint);
      body.position.set(x, 0, 0);
      const top = new THREE.Mesh(cap, metal);
      top.position.set(x, 0.2, 0);
      const ring = new THREE.Mesh(band, metal);
      ring.position.set(x, 0.08, 0);
      const noz = new THREE.Mesh(nozzle, dark);
      noz.position.set(x, -0.25, 0);
      const flame = new THREE.Mesh(flameGeo, this.flameMat);
      flame.position.set(x, -0.3, 0);
      const core = new THREE.Mesh(coreGeo, this.glowMat);
      flame.add(core);
      flame.visible = false;
      this.flames.push(flame);
      this.root.add(body, top, ring, noz, flame);
    }
    this.root.visible = false;
  }

  private geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }

  private mat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  /** A new body: find its spine again. */
  forgetBody(): void {
    this.spine = undefined;
  }

  /**
   * Once a frame, after the body's pose: show it or not, sit it on the back, and burn the flames
   * while `thrusting`. `pivot` is the group the pack hangs from; `body` is the animated model.
   */
  update(worn: boolean, thrusting: boolean, pivot: THREE.Object3D, body: THREE.Object3D | undefined, dt: number): void {
    this.root.visible = worn;
    if (!worn) {
      this.flame = 0;
      return;
    }
    if (body) {
      if (this.spine === undefined) {
        this.spine = null;
        for (const name of SPINES) if ((this.spine = body.getObjectByName(name) ?? null)) break;
      }
      if (this.spine) {
        this.spine.getWorldPosition(this.at);
        pivot.worldToLocal(this.at);
        this.root.position.set(this.at.x + BACK.x, this.at.y + BACK.y, this.at.z + BACK.z);
      } else {
        this.root.position.set(0, 1.25, BACK.z);
      }
    }
    this.t += dt;
    this.flame = THREE.MathUtils.damp(this.flame, thrusting ? 1 : 0, FLAME_RATE, dt);
    const on = this.flame > 0.02;
    for (let i = 0; i < this.flames.length; i++) {
      const f = this.flames[i];
      f.visible = on;
      if (!on) continue;
      // A flicker, out of step between the two nozzles.
      const flicker = 0.85 + 0.15 * Math.sin(this.t * 47 + i * 2.1) + 0.08 * Math.sin(this.t * 83 + i);
      const len = 0.55 * this.flame * flicker;
      f.scale.set(0.8 + 0.4 * this.flame, len, 0.8 + 0.4 * this.flame);
    }
    this.flameMat.opacity = 0.75 * this.flame;
    this.glowMat.opacity = 0.95 * this.flame;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
