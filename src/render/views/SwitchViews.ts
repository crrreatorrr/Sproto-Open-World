import * as THREE from 'three';
import type { Entity } from '../../sim/entity';
import { PaintedMaterial, paintedGeometry } from '../painted';
import type { EntityView } from './EnemyViews';
import { placeEntity } from './interp';
import { at, disposeSprite, easeUsed, glowSprite, mesh } from './RpgViews';

/** The beacons and the levers: none stands in the start village, so they come with the deferred views (lateViews.ts). */

/** Shared geometry, made on first use: the lever's base, its iron arm with a painted knob, and the beacon's flame. */
let geo: ReturnType<typeof make> | null = null;
const shared = () => (geo ??= make());
const make = () => ({
  leverBase: new THREE.BoxGeometry(0.7, 0.3, 0.5),
  leverArm: paintedGeometry([
    { geometry: new THREE.CylinderGeometry(0.04, 0.05, 1.0, 8), at: at(0.5), color: 0x5a5a60, roughness: 0.5, metalness: 0.6 },
    { geometry: new THREE.SphereGeometry(0.1, 12, 8), at: at(1), color: 0xc8402e, roughness: 0.6 },
  ]),
  flame: new THREE.OctahedronGeometry(0.28, 1),
});

/**
 * The Watchtower beacon (an `object` interactable, model `beacon`): it sits on the static
 * `frost_beacon` landmark prop (scale 2), so it draws nothing of its own until it is lit; then a
 * flame and a warm glow burn on the prop's lens. The entity settles onto the prop's collider, so its
 * origin is already the top of the prop, about 4 m up.
 */
export class BeaconView implements EntityView {
  readonly root = new THREE.Group();
  readonly height = 0.8;
  private readonly fire = new THREE.Group();
  private readonly flame: THREE.Mesh;
  private readonly flameMat = new THREE.MeshBasicMaterial({ color: 0xffb04a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  private readonly glow = glowSprite(0xffa040, 3.2, 0);
  private readonly core = glowSprite(0xfff0c0, 1.2, 0);
  private lit = 0;
  private t = Math.random() * 10;

  constructor() {
    this.flame = new THREE.Mesh(shared().flame, this.flameMat);
    this.flame.scale.set(1, 1.6, 1);
    this.fire.position.y = 0.4;
    this.fire.add(this.flame, this.glow, this.core);
    this.fire.visible = false;
    this.root.add(this.fire);
  }

  update(e: Readonly<Entity>, alpha: number, dt: number): void {
    placeEntity(this.root, e, alpha);
    this.t += dt;
    this.lit = easeUsed(this.lit, e.interactable?.used ?? false, 2, dt);
    this.fire.visible = this.lit > 0.01;
    if (!this.fire.visible) return;
    const flicker = 0.85 + 0.1 * Math.sin(this.t * 13) + 0.05 * Math.sin(this.t * 29);
    this.flameMat.opacity = 0.75 * this.lit * flicker;
    this.flame.scale.set(flicker, 1.6 * (0.9 + 0.2 * Math.sin(this.t * 9)), flicker);
    this.flame.rotation.y += dt * 2;
    this.glow.material.opacity = 0.55 * this.lit * flicker;
    this.glow.scale.setScalar(3.2 * this.lit * flicker);
    this.core.material.opacity = 0.8 * this.lit;
  }

  dispose(): void {
    this.flameMat.dispose();
    disposeSprite(this.glow);
    disposeSprite(this.core);
    this.root.removeFromParent();
  }
}

/** A lever (an `object` interactable, model `lever`): greybox, thrown from back to front when used. */
export class LeverView implements EntityView {
  readonly root = new THREE.Group();
  readonly height = 1.2;
  private readonly arm = new THREE.Group();
  private readonly mats: THREE.Material[];
  private readonly glint = glowSprite(0xffe08a, 0.6, 0.4);
  private thrown = 0;
  private t = 0;

  constructor() {
    const g = shared();
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.9 });
    const painted = new PaintedMaterial();
    this.mats = [wood, painted];
    this.arm.position.y = 0.3;
    this.arm.add(mesh(g.leverArm, painted));
    this.root.add(mesh(g.leverBase, wood, 0.15), this.arm, this.glint);
  }

  update(e: Readonly<Entity>, alpha: number, dt: number): void {
    placeEntity(this.root, e, alpha);
    this.t += dt;
    this.thrown = easeUsed(this.thrown, e.interactable?.used ?? false, 7, dt);
    // Leans back (away from the player who walks up to its front) until pulled forward.
    this.arm.rotation.x = -0.6 + 1.2 * this.thrown;
    this.glint.visible = this.thrown < 0.95;
    this.glint.position.set(0, 0.3 + Math.cos(this.arm.rotation.x), Math.sin(this.arm.rotation.x));
    this.glint.material.opacity = (1 - this.thrown) * (0.25 + 0.2 * Math.sin(this.t * 3));
  }

  dispose(): void {
    for (const m of this.mats) m.dispose();
    disposeSprite(this.glint);
    this.root.removeFromParent();
  }
}
