/**
 * The Free 1v1 Arena's offline sparring bot (seat 1). Deterministic: it reads only the match state,
 * so a seed plays the same match every time.
 *
 * It aims like a person (QA OW-003): at where the player was `reactTicks` ago, turning no faster
 * than `turnRate`, and it only pulls the trigger once its sights are near that point. A player who
 * keeps moving makes it miss; one who stands still does not.
 */
import { DT } from '../sim/pvp/rules';
import { yawTo, type PartialPvpWish, type PvpMatchState } from '../sim/pvp/sim';

export interface BotSkill {
  /** Ticks between the player moving and the bot aiming there. */
  reactTicks: number;
  /** Fastest the bot's aim turns (rad/s), yaw and pitch each. */
  turnRate: number;
  /** It fires only with its aim this close (rad) to where it means to aim. */
  fireCone: number;
}

/**
 * Tuned against tests/app/pvpBot.test.ts's players (seeds 7-11): one who stands still dies in about
 * 3 s, one who strafes lives 40-90 s, one who aims 4 ticks late wins in about 18 s, one who aims
 * 10 ticks late loses on time. At 4 ticks it never hits a moving player; at 2 it kills a strafer
 * in 5-12 s.
 */
export const SPARRING_BOT: BotSkill = { reactTicks: 3, turnRate: 3, fireCone: 0.08 };

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const toward = (from: number, to: number, step: number) => from + Math.max(-step, Math.min(step, to - from));

/** A new bot for one match (it remembers where the player was, and where it is aiming). */
export function createSparringBot(skill: BotSkill = SPARRING_BOT): (state: PvpMatchState) => PartialPvpWish {
  const seen: { x: number; y: number; z: number }[] = [];
  let yaw = NaN;
  let pitch = 0;
  return (state) => {
    const me = state.players[1];
    const opp = state.players[0];
    seen.push({ x: opp.x, y: opp.y, z: opp.z });
    if (seen.length > skill.reactTicks + 1) seen.shift();
    const at = seen[0];
    const dist = Math.hypot(at.x - me.x, at.z - me.z) || 1;
    const wantYaw = yawTo(me, at);
    const wantPitch = Math.atan2(at.y + 1.1 - (me.y + 1.6), dist);
    if (Number.isNaN(yaw)) yaw = me.yaw;
    const step = skill.turnRate * DT;
    yaw = wrap(yaw + toward(0, wrap(wantYaw - yaw), step));
    pitch = toward(pitch, wantPitch, step);
    const onTarget = Math.abs(wrap(wantYaw - yaw)) < skill.fireCone && Math.abs(wantPitch - pitch) < skill.fireCone;

    const strafe = Math.sin(state.tick * 0.05) >= 0 ? 1 : -1;
    const advance = dist > 18 ? 1 : dist < 9 ? -0.6 : 0;
    return {
      yaw,
      pitch,
      moveX: strafe * 0.75,
      moveZ: advance,
      fire: onTarget && dist < 34 && state.tick % 6 < 3,
      dash: dist < 14 && state.tick % 90 === 0,
      jump: state.tick % 75 === 0,
      reload: me.mag[me.slot] === 0,
      slot: dist > 26 ? 2 : dist < 10 ? 1 : 0,
    };
  };
}
