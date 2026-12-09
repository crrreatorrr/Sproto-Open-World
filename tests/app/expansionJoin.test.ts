import { describe, expect, it } from 'vitest';
import { JOIN_GIVE_UP_AFTER, JOIN_RETRY_MS, joinExpansion, type JoinHost } from '../../src/app/expansionJoin';
import type { RegionContent } from '../../src/content/world/sproutvaleContent';

const CONTENT = { npcs: [], shrines: [], chests: [], mounts: [], objects: [], obstacles: [], enemies: [], camps: [], triggers: [], portals: [] } as Required<RegionContent>;
const flush = () => new Promise<void>((r) => setImmediate(r));

/** A host whose load fails `fails` times, then lands; its clock runs only when told. */
function host(fails: number) {
  const log: string[] = [];
  const timers: (() => void)[] = [];
  let tries = 0;
  let alive = true;
  const h: JoinHost = {
    load: () => (++tries <= fails ? Promise.reject(new Error(`offline ${tries}`)) : Promise.resolve(CONTENT)),
    alive: () => alive,
    joined: () => log.push('joined'),
    failed: (_e, n) => log.push(`failed ${n}`),
    gaveUp: () => log.push('gave up'),
    later: (ms, run) => {
      expect(ms).toBe(JOIN_RETRY_MS);
      timers.push(run);
    },
  };
  const tick = async () => {
    await flush();
    timers.splice(0).forEach((run) => run());
    await flush();
  };
  return { h, log, tick, end: () => (alive = false), tries: () => tries };
}

describe('a session waiting for the expansion', () => {
  it('joins on the first try when the chunk loads', async () => {
    const t = host(0);
    joinExpansion(t.h);
    await t.tick();
    expect(t.log).toEqual(['joined']);
  });

  it('stops holding the base game up after a few failures, keeps trying, and still joins', async () => {
    const t = host(JOIN_GIVE_UP_AFTER + 2);
    joinExpansion(t.h);
    for (let i = 0; i < JOIN_GIVE_UP_AFTER + 3; i++) await t.tick();
    expect(t.log).toEqual(['failed 1', 'failed 2', 'failed 3', 'gave up', 'failed 4', 'failed 5', 'joined']);
  });

  it('does nothing more for a session that has ended', async () => {
    const t = host(10);
    joinExpansion(t.h);
    await flush();
    t.end();
    for (let i = 0; i < 5; i++) await t.tick();
    expect(t.log).toEqual(['failed 1']);
    expect(t.tries()).toBe(1);
  });
});
