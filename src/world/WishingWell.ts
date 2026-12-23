import * as THREE from 'three';
import { polishEmerald } from './emerald';
import { TICK_HZ } from '../content/tuning';
import { BTN, type InputCommand } from '../sim/commands';
import type { ReadonlySimView } from '../sim/view';
import { END, WellRig, wellPose, FLOOR, ROPE_Z } from './WellRig';

const DURATION = END * TICK_HZ;
const USE = BTN.interact | BTN.light | BTN.melee;

// A soft self-lit fringe. It stays depth tested against the well and doesn't
// require bloom, a dynamic light or any changes to the water material.
function glow() {
  const n = 96;
  const data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const r = Math.hypot((i % n + 0.5) / n - 0.5, (Math.floor(i / n) + 0.5) / n - 0.5) * 2;
    data.set([255, 255, 255, 255 * Math.max(0, 1 - r) ** 2.4], i * 4);
  }
  const map = new THREE.DataTexture(data, n, n);
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return new THREE.Sprite(new THREE.SpriteMaterial({
    map, color: 0x26ff87, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
}

/** Cosmetic, per streamed well. No dialogue target, reward, save or actor state. */
export class WishingWell {
  readonly root = new THREE.Group();
  private readonly halo = glow();
  // Tied whipping at regular intervals makes the rope travel readable
  // while the whole bucket is out of sight. Only draw the exposed length.
  private readonly wraps = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.017, 8),
    new THREE.MeshStandardMaterial({ color: 0xb5793a, roughness: 0.89 }), 8,
  );
  private readonly wrapMatrix = new THREE.Matrix4();
  private readonly rig: WellRig;
  private readonly local = new THREE.Vector3();
  private ticks = DURATION;
  private swallowed = 0;
  private replay = false;
  private placed = false;

  constructor(painted: THREE.BufferGeometry, private readonly gem: THREE.Group) {
    this.rig = new WellRig(painted);
    polishEmerald(gem);
    this.root.name = 'Wishing well';
    this.wraps.frustumCulled = false;
    this.root.add(this.gem, this.halo, this.wraps);
    this.root.visible = false;
  }

  /** The detailed model has exactly one placement, supplied by the streamed cell. */
  place(matrix?: THREE.Matrix4): void {
    this.placed = !!matrix;
    if (matrix) matrix.decompose(this.root.position, this.root.quaternion, this.root.scale);
    if (!matrix) this.reset();
  }

  reset(): void {
    this.swallowed = 0;
    if (this.ticks < DURATION) this.rig.pose(wellPose(0));
    this.root.visible = this.replay = false;
    this.ticks = DURATION;
  }

  tick(view: ReadonlySimView, cmd?: InputCommand): void {
    if (cmd) {
      const pressed = cmd.pressed & USE;
      this.swallowed &= cmd.held;
      if (pressed && this.placed) {
        const p = view.playerEntity(0);
        if (p?.loco?.grounded && !p.settle && !p.riding && p.combat?.action?.kind !== 'dead' &&
            !p.progress?.dialogue && !p.progress?.atShrine && !p.progress?.shop) {
          this.local.copy(p.tf.pos).sub(this.root.position);
          const near = Math.abs(this.local.y) < 1.3 && Math.hypot(this.local.x, this.local.z) < 1.5 * this.root.scale.x + 1.75;
          if (near && (!(pressed & BTN.interact) || !view.interactTarget(0))) {
            this.swallowed |= pressed;
            if (this.ticks >= DURATION) {
              this.ticks = 0;
              this.replay = this.root.visible;
            }
          }
        }
      }
      // Consume a held firing button through release even when walking away.
      cmd.held &= ~this.swallowed;
      cmd.pressed &= ~this.swallowed;
    }
    if (this.ticks < DURATION) {
      this.pose(++this.ticks / TICK_HZ);
    }
  }

  pose(t: number): void {
    const pose = wellPose(t);
    this.rig.pose(pose);
    const { drop, spin } = pose;
    const reveal = this.replay ? 1 : pose.reveal;
    this.wraps.count = 0;
    for (let i = 1; i <= 16; i++) {
      const y = 1.69 - drop + i * 0.44;
      if (y > 2.025) break;
      if (y < 0.866) continue;
      for (const dy of [-0.012, 0.012]) {
        this.wraps.setMatrixAt(this.wraps.count++, this.wrapMatrix.makeTranslation(0, y + dy, ROPE_Z));
      }
    }
    this.wraps.instanceMatrix.needsUpdate = true;
    this.root.visible = this.wraps.count > 0 || reveal > 0;
    this.gem.visible = this.halo.visible = reveal > 0;
    if (!reveal) return;
    // The point rests on the insert. The rim covers the lower half and the
    // upper point fits between the two arms of the handle throughout the spin.
    const h = 0.415 * reveal;
    this.gem.position.set(0, FLOOR + h / 2 - drop, ROPE_Z);
    this.gem.rotation.y = spin;
    this.gem.scale.setScalar(h);
    this.halo.position.copy(this.gem.position);
    this.halo.position.y += 0.10;
    this.halo.scale.set(2.45 * h, 2.6 * h, 1);
    this.halo.material.opacity = 0.84 * reveal;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.wraps.geometry.dispose();
    this.wraps.material.dispose();
    this.wraps.dispose();
    this.halo.material.map?.dispose();
    this.halo.material.dispose();
    this.gem.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        for (const m of [obj.material].flat()) {
          m.map?.dispose();
          if (m.emissiveMap !== m.map) m.emissiveMap?.dispose();
          m.dispose();
        }
      }
    });
  }
}
