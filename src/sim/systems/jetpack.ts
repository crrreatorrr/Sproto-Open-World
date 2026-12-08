import { isJetpack } from '../../content/items';
import { jetpackStats, type JetpackStats } from '../../content/jetpack';
import { DT, JETPACK, MOVE } from '../../content/tuning';
import { BTN, type InputCommand } from '../commands';
import type { Action, Entity } from '../entity';

/**
 * The Jetpack charm, a prototype for trying the mechanics: hold Jump in the air and it thrusts you
 * up on its fuel; the tank refills once you have stood on the ground a moment. A tap of Jump is
 * still a plain jump (the jet waits `JETPACK.holdTicks`). Not in the saddle. Pure.
 *
 * You fight in the air: swings, spells, the guard and gunfire don't cut the jet. Once you have
 * flown this jump, fighting without Jump held hovers (`JETPACK.hoverBurn`), so a pad's right thumb
 * can leave A for the aim stick and the spell buttons.
 */

export type JetBurn = 'thrust' | 'hover';

/** The player wears the Jetpack in the charm slot. */
export const wearsJetpack = (e: Readonly<Entity>): boolean => isJetpack(e.progress?.equipment.charm);

/** The player's Jetpack with the parts they installed. */
export const jetStatsOf = (e: Readonly<Entity>): JetpackStats => jetpackStats(e.progress?.jetParts);

/** Actions the jet burns through: the ones you fight with. */
const fighting = (a: Action | null | undefined): boolean => a?.kind === 'attack' || a?.kind === 'cast' || a?.kind === 'block';

/**
 * Before this tick's move: burn or refill the tank, and say how the jet fires, if it does. `steer`
 * is how much of the stick the player has (1: free); `shooting`: a gun's trigger is held or its
 * zoom is up.
 */
export function jetTick(e: Entity, cmd: Readonly<InputCommand>, steer: number, shooting = false, stats: JetpackStats = jetStatsOf(e)): JetBurn | null {
  const loco = e.loco;
  if (!loco) return null;
  if (!wearsJetpack(e) || e.riding) {
    if (loco.jet) loco.jet.on = loco.jet.hover = false;
    return null;
  }
  const jet = (loco.jet ??= { fuel: 1, on: false, hover: false, held: 0, flown: false, sinceFight: JETPACK.hoverGraceTicks });
  jet.on = jet.hover = false;
  if (loco.grounded) {
    jet.held = 0;
    jet.flown = false;
    if (loco.landedTicks >= JETPACK.refillDelayTicks) jet.fuel = Math.min(1, jet.fuel + JETPACK.refillPerSecond * DT);
    return null;
  }
  const action = e.combat?.action;
  const fightsNow = fighting(action) || (!action && shooting);
  jet.sinceFight = fightsNow ? 0 : jet.sinceFight + 1;
  // Between two swings (or shots) of a chain, it still counts as fighting.
  const fights = fightsNow || (!action && jet.sinceFight <= JETPACK.hoverGraceTicks);
  // A dodge, a stagger, a plunge's dive, a drink: the jet cuts out.
  const able = fights || (!action && steer >= 1);
  const holding = able && (cmd.held & BTN.jump) !== 0;
  jet.held = holding ? jet.held + 1 : 0;
  if (!able || jet.fuel <= 0) return null;
  let burn: JetBurn | null = null;
  if (holding && jet.held > JETPACK.holdTicks) burn = 'thrust';
  else if (fights && jet.flown) burn = 'hover';
  if (!burn) return null;
  jet.fuel = Math.max(0, jet.fuel - (burn === 'hover' ? JETPACK.hoverBurn : 1) * (DT / stats.fuelSeconds));
  jet.on = jet.flown = true;
  jet.hover = burn === 'hover';
  return burn;
}

/** Vertical speed after a tick of thrust: a fall is braked, then it climbs toward `maxRise`. */
export function jetLift(vy: number, stats: Pick<JetpackStats, 'maxRise' | 'thrust'> = JETPACK): number {
  if (vy > stats.maxRise) return Math.max(stats.maxRise, vy - MOVE.gravity * DT);
  return Math.min(stats.maxRise, vy + (vy < 0 ? JETPACK.brake : stats.thrust - MOVE.gravity) * DT);
}

/** Vertical speed after a tick of hover: a climb slows under gravity, a fall is braked, to a stop. */
export function jetHover(vy: number): number {
  return vy > 0 ? Math.max(0, vy - MOVE.gravity * DT) : Math.min(0, vy + JETPACK.brake * DT);
}
