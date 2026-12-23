import * as THREE from 'three';
import type { ReadonlySimView } from '../../sim/view';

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
