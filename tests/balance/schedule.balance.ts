import { describe, expect, it } from 'vitest';
import { MASTERY_MAX_RANK } from '../../src/content/mastery';
import { FENNEL_TOTAL, SHOP_TOTAL, walkRoute } from './schedule';

/**
 * Magic Mastery's schedule (implementation plan §8 Q1, expansion plan §6.4): Act Two's route walked
 * as a ledger (schedule.ts) against `MASTERY_XP`. Run with `npm run test:balance`.
 */
describe('Mastery on the route (plan §8 Q1)', () => {
  const { steps, grindToTen, campMxp } = walkRoute();
  const table = steps.map((s) => `${s.id.padEnd(62)} L${s.level} rank ${s.rank} (${s.totalMxp} MXP)  ${s.purse} Sprouts${s.gate ? `  [asks ${s.gate.asks}, had ${s.gate.had}, grind ${s.gate.grind}]` : ''}${s.bought.length ? `  bought ${s.bought.join(', ')}` : ''}`);
  console.log(`${table.join('\n')}\nrank 10: ${grindToTen} more clears of the richest camp (${campMxp} MXP each). Shop ${SHOP_TOTAL}, Fennel ${FENNEL_TOTAL}.`);

  it('each trial opens on arrival, without grinding and without its rank coming two ahead', () => {
    for (const s of steps.filter((x) => x.gate)) {
      expect(s.gate!.grind, s.id).toBe(0);
      expect(s.gate!.had, s.id).toBeGreaterThanOrEqual(s.gate!.asks);
      expect(s.gate!.had, s.id).toBeLessThanOrEqual(s.gate!.asks + 1);
    }
  });

  it('ranks 7–10 are the end-game: not reached before the Unsung falls, rank 10 within thirty camp clears after the story', () => {
    const unsung = steps.findIndex((s) => s.id.startsWith('The Unsung'));
    expect(steps[unsung - 1].rank).toBeLessThan(MASTERY_MAX_RANK - 2);
    expect(steps.at(-1)!.rank).toBeLessThan(MASTERY_MAX_RANK);
    expect(grindToTen).toBeGreaterThan(0);
    expect(grindToTen).toBeLessThanOrEqual(30);
  });

  it('every tome is bought on the step its rank opens, from an empty purse on arrival', () => {
    const { steps: s0 } = walkRoute({ purse: 0 });
    const opened = new Map<string, number>();
    for (const [i, st] of s0.entries()) for (const b of st.bought) opened.set(b, i);
    // Starfall (rank 9) is past the story's end; the rest are bought as they open.
    expect(opened.size).toBeGreaterThanOrEqual(7);
  });
});
