import * as THREE from 'three';
import type { AssetLoader } from '../../assets/AssetLoader';
import { patchVertexColorGlow } from '../../world/Water';
import { disposeTree } from '../modelTools';
import { glowSprite, disposeSprite } from './RpgViews';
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
  private readonly geo: THREE.BufferGeometry;

  constructor(e: Readonly<Entity>) {
    const shape = e.obstacle?.shape;
    const half: [number, number, number] = shape?.kind === 'box' ? shape.half : [0.5, 0.5, 0.5];
    this.height = half[1] * 2 - SINK;
    if (e.obstacle?.id.startsWith('dreamgate_post_')) {
      // Faceted geodes flank the arch at the original solid posts.
      this.geo = new THREE.LatheGeometry([[0, 0], [.56, 0], [.5, .5], [.34, .7], [.39, 3.3], [0, this.height]]
        .map(([x, y]) => new THREE.Vector2(x, y)), 6);
    } else {
      this.geo = new THREE.BoxGeometry(half[0] * 2, half[1] * 2, half[2] * 2);
      this.geo.translate(0, half[1] - SINK, 0);
    }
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

/** The Echo Pit arch belongs to the dream layer, so its lifetime follows
 * the quest object. The original moon blocks still own the solid sides. */
export class DreamgateView implements EntityView {
  readonly root = new THREE.Group();
  readonly height = 3;
  private readonly star = glowSprite(0x79ffff, 2.4, 0.52);
  private disposed = false;

  constructor(assets: AssetLoader) {
    this.star.position.y = 1.8;
    this.root.add(this.star);
    void assets.gltf('assets/models/props/rootdeep_dreamgate.glb', 'later').then(({ scene }) => {
      if (this.disposed) return disposeTree(scene);
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.castShadow = o.receiveShadow = true;
        for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
          // In the cave the roots catch reflected light from the crystals.
          if (material.name !== 'fx_glow') material.emissive.setRGB(.21, .22, .36);
          patchVertexColorGlow(material);
        }
      });
      this.root.add(scene);
    }, (err: unknown) => console.warn('[dreamgate] using moonlight marker', err));
  }

  update(e: Readonly<Entity>, alpha: number): void {
    placeEntity(this.root, e, alpha);
    this.star.visible = !e.interactable?.used;
  }

  dispose(): void {
    this.disposed = true;
    disposeSprite(this.star);
    this.star.removeFromParent();
    disposeTree(this.root);
    this.root.removeFromParent();
  }
}
