import { MathUtils, Quaternion, Vector3, type Object3D } from 'three';
import type { Entity } from '../../sim/entity';
import { lerpAngle } from './interp';

/** Add a small look toward a visitor on top of the animated neck pose.
 * In the exported Blender rig local -Y looks forward and local Z points up. */
export class WardenGaze {
  static fromModel(model: Object3D): WardenGaze | null {
    const head = model.getObjectByName('mixamorigHead');
    return head ? new WardenGaze(head, head.getObjectByName('mixamorigPony')) : null;
  }

  private readonly rest = new Quaternion();
  private readonly hairRest = new Quaternion();
  private readonly direction = new Vector3();
  private readonly position = new Vector3();
  private yaw = 0;
  private pitch = 0;
  private applied = false;

  constructor(private readonly head: Object3D, private readonly pony?: Object3D) {}

  /** Restore before the mixer runs. It can skip writing unchanged keyframes. */
  restore(): void {
    if (!this.applied) return;
    this.head.quaternion.copy(this.rest);
    this.pony?.quaternion.copy(this.hairRest);
    this.applied = false;
  }

  look(root: Object3D, visitor: Entity['tf']['pos'], height: number, dt: number, busy: boolean): void {
    const range = root.position.distanceTo(visitor);
    let yaw = 0, pitch = 0;
    if (!busy && range < 5) {
      const p = this.head.getWorldPosition(this.position);
      const dx = visitor.x - p.x, dz = visitor.z - p.z;
      const bearing = lerpAngle(root.rotation.y, Math.atan2(dx, dz), 1) - root.rotation.y;
      // Lose interest gradually at the edge of sight, especially behind the shoulders.
      const interest = (1 - MathUtils.smoothstep(range, 3.5, 5))
        * (1 - MathUtils.smoothstep(Math.abs(bearing), 1.8, 2.85));
      const forward = this.direction.set(0, -1, 0).transformDirection(this.head.matrixWorld);
      const facing = lerpAngle(root.rotation.y, Math.atan2(forward.x, forward.z), 1) - root.rotation.y;
      yaw = interest * (MathUtils.clamp(bearing, -1, 1) - facing);
      const down = Math.atan2(p.y + 0.14 - visitor.y - height * 0.9, Math.hypot(dx, dz));
      pitch = interest * MathUtils.clamp(down, -0.18, 0.24);
    }
    const speed = busy ? 18 : range < 5 ? 6 : 4;
    this.yaw = MathUtils.damp(this.yaw, yaw, speed, dt);
    this.pitch = MathUtils.damp(this.pitch, pitch, speed, dt);
    if (Math.abs(this.yaw) + Math.abs(this.pitch) < 0.001) return;
    this.rest.copy(this.head.quaternion);
    this.head.rotateZ(this.yaw).rotateX(this.pitch);
    // Let the loose ponytail hang down the back instead of swinging into the quiver.
    if (this.pony) {
      this.hairRest.copy(this.pony.quaternion);
      this.pony.rotateZ(-0.7 * this.yaw);
    }
    this.applied = true;
  }
}
