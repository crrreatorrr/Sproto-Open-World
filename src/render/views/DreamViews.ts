import * as THREE from 'three';
import type { Entity } from '../../sim/entity';
import type { EntityView } from './EnemyViews';
import { placeEntity } from './interp';

/** How far an obstacle's collider sinks into the ground (sim/physics `addObstacle`'s SINK). */
const SINK = 1;

/** Moonlight stone: pale violet, lit from within, so the dream's dim light still shows it. */
let stairMaterial: THREE.MeshStandardMaterial | null = null;
const moonStone = () => (stairMaterial ??= new THREE.MeshStandardMaterial({ color: 0xd9ccff, emissive: 0x6a52c8, emissiveIntensity: 0.55, roughness: 0.6 }));

/**
 * A dream-only step (`bld_dream_stairs`, expansion plan §10.2): a greybox block the size of its
 * collider, in moonlight stone. WorldViews draws it only while its layer shows.
 */
export class DreamStairsView implements EntityView {
  readonly root = new THREE.Group();
  readonly height: number;
  private readonly geo: THREE.BoxGeometry;

  constructor(e: Readonly<Entity>) {
    const shape = e.obstacle?.shape;
    const half: [number, number, number] = shape?.kind === 'box' ? shape.half : [0.5, 0.5, 0.5];
    this.height = half[1] * 2 - SINK;
    this.geo = new THREE.BoxGeometry(half[0] * 2, half[1] * 2, half[2] * 2);
    this.geo.translate(0, half[1] - SINK, 0);
    const mesh = new THREE.Mesh(this.geo, moonStone());
    mesh.castShadow = mesh.receiveShadow = true;
    if (shape?.kind === 'box') mesh.rotation.y = shape.yaw - (e.tf.yaw ?? 0);
    this.root.add(mesh);
  }

  update(e: Readonly<Entity>, alpha: number): void {
    placeEntity(this.root, e, alpha);
  }

  dispose(): void {
    this.geo.dispose();
    this.root.removeFromParent();
  }
}
