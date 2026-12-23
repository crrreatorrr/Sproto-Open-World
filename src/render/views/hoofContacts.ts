import { MathUtils, Object3D, Quaternion, Vector3 } from 'three';
import type { ReadonlySimView } from '../../sim/view';

const down = { x: 0, y: -1, z: 0 };
const up = Object3D.DEFAULT_UP;
// Blender exports the sole at the hoof bone origin, local Z up.
const flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

class Hoof {
  readonly planted = new Vector3();
  readonly bearing = new Quaternion();
  readonly raw = new Vector3();
  readonly rotation = new Quaternion();
  readonly bend = new Vector3();
  raised = false;
  swing = 0;
  settling = 0;
  ready = false;

  constructor(readonly foot: Object3D, readonly joint: Object3D) {}
}

/** The hoof and knee are sibling controls under the hips. Keep the sole fixed
 * in world space during support, including crossfades and changes of heading. */
export class HoofContacts {
  private readonly legs: Hoof[] = [];
  private readonly target = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly inverse = new Quaternion();
  private readonly normal = new Vector3();
  private readonly slope = new Quaternion();
  private readonly facing = new Quaternion();

  constructor(model: Object3D) {
    for (const name of ['LeftHind', 'LeftFore', 'RightHind', 'RightFore']) {
      const foot = model.getObjectByName('mixamorig' + name);
      const joint = model.getObjectByName('mixamorig' + name + (name.endsWith('Hind') ? 'Hock' : 'Knee'));
      if (foot && joint) this.legs.push(new Hoof(foot, joint));
    }
  }

  // Three may skip writing a channel whose sampled value did not change.
  restore(): void {
    for (const leg of this.legs) {
      if (!leg.ready) continue;
      leg.foot.position.copy(leg.raw);
      leg.foot.quaternion.copy(leg.rotation);
      leg.joint.position.copy(leg.bend);
    }
  }

  apply(root: Object3D, view: ReadonlySimView | undefined, dt: number, idle: boolean): void {
    const hips = this.legs[0]?.foot.parent;
    if (!hips) return;
    const { target, rotation, normal, facing, inverse } = this;
    hips.getWorldQuaternion(inverse).invert();
    let airborne = 0;
    for (const leg of this.legs) if (leg.raised) airborne++;
    let pickingUp = airborne > 0 || this.legs.some(leg => leg.settling > 0);
    for (const leg of this.legs) {
      const { foot, joint, planted, bearing } = leg;
      leg.raw.copy(foot.position);
      leg.rotation.copy(foot.quaternion);
      leg.bend.copy(joint.position);
      foot.getWorldPosition(target);
      foot.getWorldQuaternion(rotation);
      let height = Math.max(0, target.y - root.position.y);
      const gap = Math.hypot(target.x - planted.x, target.z - planted.z);
      // Gather the feet one at a time after a short last stride. Never pull
      // all four grounded feet to the idle pose during the fade.
      if (!idle) leg.settling = 0;
      if (idle && leg.ready && !pickingUp && gap > 0.065 && height < 0.01) {
        leg.settling = dt;
        pickingUp = true;
      }
      const gathering = leg.settling > 0;
      if (gathering) {
        const t = Math.min(1, leg.settling / 0.32);
        height = 0.065 * Math.sin(Math.PI * t) ** 2;
        leg.settling = t === 1 ? 0 : leg.settling + dt;
      }
      // A turn and a walk can have different swing pairs during the fade.
      // The next hoof waits until another has taken the weight.
      const raised = leg.raised ? height > 0.009 || leg.swing < 0.19 : height > 0.012 && airborne < 2;
      if (raised) leg.swing += dt;
      if (raised !== leg.raised) airborne += raised ? 1 : -1;
      const landing = !leg.ready || gap > 1.2 || (!raised && leg.raised);
      const release = MathUtils.smootherstep(leg.swing, 0, gathering ? 0.23 : 0.2);
      if (raised && leg.ready) target.lerp(planted, 1 - release);
      if (landing || raised) {
        // Only swinging hooves sample the slope. Cache the full transform
        // at touchdown, so neither the heel nor the toe can rotate in place.
        target.y = root.position.y + 0.3;
        const hit = view?.raycast(target, down, 0.65);
        const ground = hit && hit.normal.y > 0.9 ? hit : null;
        target.y = ground?.point.y ?? root.position.y;
        normal.set(0, -1, 0).applyQuaternion(rotation);
        facing.setFromAxisAngle(up, Math.atan2(normal.x, normal.z));
        normal.copy(ground?.normal ?? up).normalize();
        facing.premultiply(this.slope.setFromUnitVectors(up, normal)).multiply(flat);
        if (landing) {
          planted.copy(target);
          bearing.copy(facing);
          leg.ready = true;
        }
      }
      leg.raised = raised;
      if (raised) {
        target.y += Math.max(0.011, height, 0.045 * Math.sin(Math.PI * release));
        rotation.slerp(facing, 1 - MathUtils.smoothstep(height, 0.012, 0.085));
      } else {
        leg.swing = 0;
        target.copy(planted);
        rotation.copy(bearing);
      }
      hips.worldToLocal(target);
      foot.position.copy(target);
      foot.quaternion.multiplyQuaternions(inverse, rotation);
      joint.position.addScaledVector(target.sub(leg.raw), 0.5);
    }
  }
}
