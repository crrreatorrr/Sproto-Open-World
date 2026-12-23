import { MathUtils, Quaternion, Vector3, type Object3D } from 'three';
import { PLAYER_BODY, TICK_HZ } from '../../content/tuning';
import type { Animator } from '../anim/Animator';
import type { Entity } from '../../sim/entity';
import type { ReadonlySimView } from '../../sim/view';
import { HoofContacts } from './hoofContacts';
import { lerpAngle } from './interp';

/** Add a small look toward a visitor on top of the animated neck pose.
 * In the exported Blender rig local -Y looks forward and local Z points up. */
export class WardenGaze {
  static fromModel(model: Object3D): WardenGaze | null {
    const head = model.getObjectByName('mixamorigHead');
    return head ? new WardenGaze(head, head.getObjectByName('mixamorigPony'), new HoofContacts(model)) : null;
  }

  private readonly rest = new Quaternion();
  private readonly hairRest = new Quaternion();
  private readonly direction = new Vector3();
  private readonly position = new Vector3();
  private requested = false;
  private readonly last = new Vector3();
  private facing?: number;
  private walking = 0;
  private yaw = 0;
  private pitch = 0;
  private applied = false;

  constructor(private readonly head: Object3D, private readonly pony?: Object3D, private readonly feet?: HoofContacts) {}

  /** Restore before the mixer runs. It can skip writing unchanged keyframes. */
  restore(): void {
    if (!this.applied) return;
    this.head.quaternion.copy(this.rest);
    this.pony?.quaternion.copy(this.hairRest);
    this.applied = false;
  }

  update(root: Object3D, anim: Animator, e: Readonly<Entity>, me: Readonly<Entity>, dt: number, idleRate: number, view?: ReadonlySimView): void {
    this.restore();
    this.feet?.restore();
    const talk = me.progress?.dialogue;
    if (talk && talk.npc === e.npc?.id) this.requested = talk.node === 'drill';
    if (!talk && this.requested && e.tf.yaw === e.npc?.walk?.face) {
      this.requested = false;
      anim.playOnce('attack');
    }

    // Follow the interpolated body, including frames that span several sim ticks.
    const first = this.facing === undefined;
    const from = first ? e.tf.prevPos : this.last;
    const angle = this.facing ?? e.tf.prevYaw;
    const distance = Math.hypot(root.position.x - from.x, root.position.z - from.z);
    const turn = lerpAngle(angle, root.rotation.y, 1) - angle;
    const hz = first ? TICK_HZ : 1 / Math.max(dt, 0.001);
    if (!anim.overridden) {
      if (distance > 1e-5) {
        // Short gathering steps start ahead of the body as it accelerates.
        this.walking += dt;
        const rate = this.walking < 0.55 ? 1.08 : MathUtils.clamp(distance * hz / 1.08, 0.75, 1.15);
        anim.loop('walk', rate, 0.18);
      } else {
        this.walking = 0;
        if (Math.abs(turn) > 1e-5) anim.loop(turn > 0 ? 'turnLeft' : 'turnRight', MathUtils.clamp(Math.abs(turn) * hz / 0.81, 0.65, 1.35), 0.2);
        else anim.loop('idle', idleRate, 0.24);
      }
    }
    this.last.copy(root.position);
    this.facing = root.rotation.y;
    anim.update(dt);
    this.feet?.apply(root, view, dt, anim.currentClip === 'idle');
    this.look(root, me.tf.pos, me.body?.height ?? PLAYER_BODY.height, dt, anim.overridden);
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
