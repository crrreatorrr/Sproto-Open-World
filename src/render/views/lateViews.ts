/**
 * The views code the first second of play doesn't need (the budget's "deferred world views" row,
 * scripts/check-budgets.mjs): the bosses, the Edge Warden, the Drake's flyover, the Drake and
 * quarry quests' objects, the bull, the elite and humanoid enemies' bodies (EnemyBodies.ts), the
 * C3 powers' and the statuses' visuals, and the dialogue portraits. WorldViews loads this chunk once
 * play has started, or when one of these first appears (render/views/lateViewModels.ts says which
 * entities those are).
 */
import * as THREE from 'three';
import type { ReadonlySimView } from '../../sim/view';
import type { AssetLoader } from '../../assets/AssetLoader';
import type { Entity } from '../../sim/entity';
import type { HitFx } from '../fx/HitFx';
import { MountView } from './MountView';
import { GateLockView, makeBossView } from './BossViews';
import { makeBurrowmotherView } from './BurrowmotherView';
import { drakeObjectView, makeDrakeView } from './DrakeViews';
import { EdgeWardenView } from './EdgeWardenView';
import type { EntityView } from './EnemyViews';

export { DrakeFlyover } from './DrakeViews';
export { BruteView, HumanoidEnemyView } from './EnemyBodies';
export { WardenGaze } from './wardenGaze';
export { PowerFx } from '../fx/powers';
export { StatusFx } from '../fx/StatusFx';
export { PortraitStudio } from '../PortraitStudio';

/**
 * Slope alignment for the centaurs and the Akita. Cache the ground normal
 * through turns in place. Only the model tilts, keeping name tags upright.
 */
export class Footing {
  private x = Infinity;
  private z = Infinity;
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly local = new THREE.Vector3();

  align(root: THREE.Object3D, model: THREE.Object3D, view: ReadonlySimView, dt: number): void {
    const { x, y, z } = root.position;
    if (Math.hypot(this.x - x, this.z - z) > 0.15) {
      const hit = view.raycast({ x, y: y + 0.3, z }, { x: 0, y: -1, z: 0 }, 0.6);
      if (!hit || hit.normal.y < 0.95) return;
      this.up.copy(hit.normal).normalize();
      this.x = x;
      this.z = z;
    }
    const up = this.local.copy(this.up).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -root.rotation.y);
    const pitch = Math.atan2(up.z, up.y);
    const roll = -Math.asin(up.x);
    model.rotation.x = THREE.MathUtils.damp(model.rotation.x, pitch, 24, dt);
    model.rotation.z = THREE.MathUtils.damp(model.rotation.z, roll, 24, dt);
    model.position.y = -model.position.z * Math.tan(model.rotation.x);
  }
}

/** A boss, a boss's hazard or shot, or the Edge Warden; null for anything else. */
export function makeLateView(e: Readonly<Entity>, assets: AssetLoader, fx: HitFx | null): EntityView | null {
  if (e.warden) return new EdgeWardenView(assets, fx);
  return makeBurrowmotherView(e, assets, fx) ?? makeDrakeView(e, assets, fx) ?? makeBossView(e, assets, fx);
}

/** The bull. */
export function makeMountView(assets: AssetLoader): EntityView {
  return new MountView(assets);
}

/** An `object` interactable these views draw (the quarry's gate lock, the Drake quests' objects); null for any other. */
export function lateObjectView(model: string): EntityView | null {
  if (model === 'gate_lock') return new GateLockView();
  return drakeObjectView(model);
}
