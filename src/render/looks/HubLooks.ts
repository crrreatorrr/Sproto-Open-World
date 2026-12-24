import type * as THREE from 'three';
import type { Entity } from '../../sim/entity';
import { MOVE } from '../../content/tuning';
import { KennelPup } from './KennelPup';
import { SpeedTrail } from './SpeedTrail';
import { WarlockRobe } from './WarlockRobe';

/** What is worn, by the hub's slots (null: nothing). */
export interface WornLooks { trail: string | null; pet: string | null; outfit: string | null }

/** One drawn frame of the local player, after their view and the camera have been placed. */
export interface LooksFrame {
  /** The drawn player (PlayerView.root). */
  body: THREE.Object3D;
  /** The body is drawn: not while the camera is in its eyes. */
  bodyShown: boolean;
  player: Readonly<Entity>;
  /** An enemy is after the player. */
  fighting: boolean;
  camera: Readonly<THREE.Vector3>;
  /** The ground's height (null: not known here). */
  ground: (x: number, z: number) => number | null;
  /** How deep the player's feet are in water (m). */
  water: number;
  dt: number;
}

/**
 * What an account wears here from other games: a trail, a pet and a robe, drawn from simple shapes and
 * a tint (no art file). Drawing only: it reads the player and changes nothing the simulation knows, so a
 * run or a fight goes the same way with and without them. Its code is a chunk of its own, fetched the
 * first time something is worn in play (src/app/hubItems.ts).
 */
export class HubLooks {
  private trail: SpeedTrail | null = null;
  private pup: KennelPup | null = null;
  private robe: WarlockRobe | null = null;
  private readonly compiled = new WeakMap<THREE.Object3D, boolean>();

  constructor(private readonly compile: (o: THREE.Object3D) => Promise<void>) {}

  /** What is drawn now (QA). */
  get shown(): { trail: boolean; pup: boolean; robe: boolean } {
    return { trail: this.trail?.mesh.visible ?? false, pup: this.pup?.root.visible ?? false, robe: this.robe?.shown ?? false };
  }

  frame(worn: Readonly<WornLooks>, f: LooksFrame): void {
    const { riding, loco } = f.player;
    const mounted = !!riding && riding.state !== 'dismounting';
    const at = f.body.position;

    if (worn.trail === 'hpos_speed_trail') {
      this.trail ??= new SpeedTrail();
      this.place(this.trail.mesh, f.body.parent);
      this.trail.update(at, f.bodyShown && !mounted && !!loco?.grounded && loco.speed > MOVE.runSpeed * 0.85, f.dt);
    } else if (this.trail) {
      this.trail.dispose();
      this.trail = null;
    }

    if (worn.pet === 'pet_kennel_pup') {
      this.pup ??= new KennelPup();
      this.place(this.pup.root, f.body.parent);
      this.pup.update({ at, yaw: f.body.rotation.y, grounded: mounted ? !riding.flight : !!loco?.grounded, mounted, fighting: f.fighting, camera: f.camera, ground: f.ground, water: f.water, dt: f.dt });
    } else if (this.pup) {
      this.pup.dispose();
      this.pup = null;
    }

    if (worn.outfit === 'duel_warlock_robe') (this.robe ??= new WarlockRobe(this.compile)).update(f.body);
    else if (this.robe) {
      this.robe.takeOff();
      this.robe = null;
    }
  }

  /** Into the scene the player is in (a room under a fountain is another one), once its shaders are made: no frame waits for them. */
  private place(look: THREE.Object3D, scene: THREE.Object3D | null): void {
    const ready = this.compiled.get(look);
    if (ready === undefined) {
      this.compiled.set(look, false);
      void this.compile(look).catch(() => {}).then(() => this.compiled.set(look, true));
    } else if (ready && scene && look.parent !== scene) scene.add(look);
  }

  /** The session is over, or the player is about to go: nothing of the looks stays behind. */
  dispose(): void {
    this.trail?.dispose();
    this.pup?.dispose();
    this.robe?.takeOff();
    this.trail = this.pup = this.robe = null;
  }
}
