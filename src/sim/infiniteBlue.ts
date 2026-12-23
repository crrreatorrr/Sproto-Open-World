import { recompute } from './systems/rpg';
import type { LevelDef } from '../content/sandbox';
import { BLUE_FOUNTAIN } from '../content/world/fountain';
import { BTN, type InputCommand } from './commands';
import type { Entity } from './entity';
import { SimWorld } from './SimWorld';
import type { ReadonlySimView } from './view';

export function onFountain(p: Readonly<Entity> | undefined): boolean {
  if (!p?.loco?.grounded || p.riding || p.settle || p.combat?.action?.kind === 'dead') return false;
  const { x, y, z } = p.tf.pos;
  const f = BLUE_FOUNTAIN;
  const r = Math.hypot(x - f.x, z - f.z);
  return (
    (r <= f.radius && Math.abs(y - f.base - f.rim) < 0.1) ||
    (r <= f.capRadius + 0.06 && Math.abs(y - f.base - f.cap) < 0.1)
  );
}

/** Tick input edges only. Leaving the fountain cancels the sequence, with no time limit. */
export class FountainGate {
  private presses = 0;

  step(view: ReadonlySimView, command: InputCommand | undefined): boolean {
    const p = view.playerEntity(0);
    if (
      !command ||
      view.dreaming ||
      !onFountain(p) ||
      p?.progress?.dialogue ||
      p?.progress?.shop ||
      p?.progress?.atShrine
    ) {
      this.presses = 0;
    } else if ((command.pressed & (BTN.light | BTN.melee)) !== 0 && ++this.presses === 3) {
      this.presses = 0;
      return true;
    }
    return false;
  }
}

/** Walk into the cyan triangular threshold on the far side to return. */
export function atBlueExit(p: Readonly<Entity>): boolean {
  return p.tf.pos.z < -9.48 && Math.abs(p.tf.pos.x) < 1.05 && p.tf.pos.y < 2;
}

function chamberLevel(): LevelDef {
  const level: LevelDef = {
    id: 'infinite-blue',
    indoor: true,
    spawn: { pos: [0, 0.025, 5.2], yaw: Math.PI },
    shapes: [{ kind: 'cylinder', pos: [0, -0.5, 0], radius: 11, height: 0.5 }],
  };
  // Tangent panels keep players, cameras and projectiles inside the hemisphere.
  for (let band = 0; band < 6; band++) {
    const tilt = ((band + 0.5) * Math.PI) / 12;
    const radius = 10.58 * Math.cos(tilt);
    for (let i = 0; i < 40; i++) {
      const yaw = (i * Math.PI) / 20;
      level.shapes.push({
        kind: 'box',
        yaw,
        pitch: -tilt,
        pos: [Math.sin(yaw) * radius, 10.58 * Math.sin(tilt), Math.cos(yaw) * radius],
        half: [1, 1.52, 0.16],
      });
    }
  }
  return level;
}

/** Park the streamed world. No streamed colliders, encounters or NPCs enter this physics scene. */
export function enterBlue(home: SimWorld): SimWorld {
  const source = home.playerEntity(0)!;
  const room = new SimWorld(chamberLevel(), home.seed);
  room.now = home.now;
  room.world = home.world;
  const hero = room.spawnPlayer(0, undefined, undefined, source.progress?.class);
  hero.progress = source.progress;
  hero.vitals = source.vitals;
  recompute(hero);
  return room;
}

export function returnFromBlue(home: SimWorld): void {
  const f = BLUE_FOUNTAIN;
  home.teleportPlayer(0, { x: f.x, y: f.base + 0.05, z: f.z - f.steps - 1.3 });
  const p = home.playerEntity(0)!;
  recompute(p);
  p.tf.yaw = p.tf.prevYaw = Math.PI;
  if (p.combat) {
    p.combat.action = null;
    p.combat.buffer = null;
    delete p.combat.comboFrom;
    delete p.combat.comboUntil;
    p.combat.lock = null;
  }
}
