import { describe, expect, it } from 'vitest';
import { createSparringBot } from '../../src/app/pvpBot';
import { DT, MATCH_TICKS } from '../../src/sim/pvp/rules';
import { createMatch, stepMatch, yawTo, type PartialPvpWish, type PvpMatchState } from '../../src/sim/pvp/sim';

/**
 * QA OW-003: the Free 1v1 Arena bot aimed exactly at the player every tick, so a player died in about
 * 3 s whatever they did. It now aims like a person: late and with a limited turn speed.
 */

type Policy = (s: PvpMatchState) => PartialPvpWish;
const SEEDS = [7, 8, 9, 10, 11];

/** Play one match to the end: seat 0 by `me`, seat 1 by a fresh bot. */
function play(seed: number, me: Policy) {
  const st = createMatch(seed);
  const bot = createSparringBot();
  while (st.phase === 'live' && st.tick < MATCH_TICKS + 10) stepMatch(st, [me(st), bot(st)], []);
  return { winner: st.winner, seconds: st.tick * DT, botHp: st.players[1].hp };
}

const idle: Policy = (s) => ({ yaw: s.players[0].yaw, pitch: 0 });
/** Strafes and hops, never aims or shoots. */
const strafer: Policy = (s) => ({ yaw: s.players[0].yaw, pitch: 0, moveX: Math.sin(s.tick * 0.11) >= 0 ? 1 : -1, sprint: true, jump: s.tick % 20 === 0 });

/** A decent player: aims at where the bot was 4 ticks ago, with a wobble, and holds fire while on it. */
function decent(): Policy {
  const seen: { x: number; y: number; z: number }[] = [];
  return (s) => {
    const me = s.players[0], bot = s.players[1];
    seen.push({ x: bot.x, y: bot.y, z: bot.z });
    const at = seen[Math.max(0, seen.length - 5)];
    const wobble = Math.sin(s.tick * 0.37) * 0.02;
    const dist = Math.hypot(at.x - me.x, at.z - me.z) || 1;
    return {
      yaw: yawTo(me, at) + wobble,
      pitch: Math.atan2(at.y + 1.1 - (me.y + 1.6), dist),
      moveX: Math.sin(s.tick * 0.09) >= 0 ? 1 : -1,
      fire: true,
      reload: me.mag[me.slot] === 0,
      slot: dist > 26 ? 2 : dist < 10 ? 1 : 0,
    };
  };
}

describe('the sparring bot (OW-003)', () => {
  it('a player who keeps moving lives well past 15 s', () => {
    for (const seed of SEEDS) expect(play(seed, strafer).seconds, `seed ${seed}`).toBeGreaterThan(15);
  });

  it('still beats a player who stands still', () => {
    for (const seed of SEEDS) expect(play(seed, idle).winner, `seed ${seed}`).toBe(1);
  });

  it('can be beaten by a decent player', () => {
    const wins = SEEDS.filter((seed) => play(seed, decent()).winner === 0).length;
    expect(wins).toBeGreaterThan(0);
  });

  it('plays the same match from the same seed', () => {
    expect(play(9, strafer)).toEqual(play(9, strafer));
  });
});
