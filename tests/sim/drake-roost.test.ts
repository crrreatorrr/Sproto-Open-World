import { describe, expect, it } from 'vitest';
import { DRAKE_WAKE_FLAG } from '../../src/content/packs/c6';
import { OVERWORLD_MIX_CAMPS } from '../../src/content/packs/overworldMix';
import { TOTEM_HOLD_TICKS } from '../../src/content/relics';
import type { Entity } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import type { SimWorld } from '../../src/sim/SimWorld';
import { equipTotem, grantKeepsake, holdTotem } from '../../src/sim/systems/relics';
import { countFor } from '../../src/sim/systems/rpg';
import { bossWorld, startFight, tickAlive } from './bossHelpers';
import { standAt } from './m4Helpers';

/** The Orchard's Drake waits for the bait; the one at the Veilfalls roost is its own (QA BOSS-Q03, docs' D-3). */

const ROOST = OVERWORLD_MIX_CAMPS.flatMap((c) => c.members).find((m) => m.def === 'skyfire_drake')!;

/** The Orchard's Drake put under `unique`, no bait set, and the player walked up to it. */
async function approach(unique?: string): Promise<{ w: SimWorld; p: Entity; boss: Entity }> {
  const f = await bossWorld('skyfire_drake');
  f.w.world.flags[DRAKE_WAKE_FLAG] = 0;
  if (unique) f.boss.brain!.unique = unique;
  for (let i = 0; i < 30; i++) tickAlive(f.w, f.p);
  expect(f.boss.boss!.state).toBe('idle');
  const home = f.boss.brain!.home;
  standAt(f.w, home.x + 8, home.z);
  for (let i = 0; i < 30; i++) tickAlive(f.w, f.p);
  return f;
}

describe('waking a Drake', () => {
  it('the Orchard one sleeps on without its bait', async () => {
    const { w, boss } = await approach();
    expect(boss.boss!.state).toBe('idle');
    w.dispose();
  });

  it('the Veilfalls one wakes when someone comes near, bait or not', async () => {
    expect(ROOST.unique).toBe('world_boss_drake_veilfalls');
    const { w, boss } = await approach(ROOST.unique);
    expect(boss.boss!.state).toBe('intro');
    w.dispose();
  });
});

describe('the Skylure Post', () => {
  function plant(w: SimWorld, p: Entity): void {
    const c = { now: w.now, entities: w.entities, events: [] };
    grantKeepsake(c, p, 'totem_skylure_post');
    p.progress!.relics!.totem = null;
    equipTotem(c, p, 'totem_skylure_post');
    p.progress!.relics!.totem = 'totem_skylure_post';
    p.combat!.action = null;
    if (p.relicRun) p.relicRun.totemReadyAt = 0;
    for (let i = 0; i < TOTEM_HOLD_TICKS; i++) holdTotem(c, p, true, false);
    expect(p.placedTotem?.id).toBe('totem_skylure_post');
  }

  it('pulls a fighting Drake low, and is not spent on one still asleep', async () => {
    const { w, p, boss } = await approach();
    plant(w, p);
    expect(p.placedTotem!.lured).toBe(false);
    expect(boss.boss!.skylurePhase).toBeUndefined();
    w.world.flags[DRAKE_WAKE_FLAG] = 1;
    startFight(w, p, boss);
    plant(w, p);
    expect(p.placedTotem!.lured).toBe(true);
    expect(boss.brain!.lowUntil).toBeGreaterThan(w.now);
    w.dispose();
  });
});

describe('the Orchard quest', () => {
  it('is about the Orchard\'s Drake: bringing down the Veilfalls one leaves it open', async () => {
    const kill = { kind: 'kill', tag: 'skyfire_drake', count: 1 } as const;
    const { w, p, boss } = await approach();
    const death = [{ type: 'death', entity: boss.id, killer: p.id } as SimEvent];
    expect(countFor(kill, death, p, w.entities)).toBe(1);
    boss.brain!.unique = 'skyfire_drake';
    expect(countFor(kill, death, p, w.entities)).toBe(1);
    boss.brain!.unique = ROOST.unique;
    expect(countFor(kill, death, p, w.entities)).toBe(0);
    w.dispose();
  });
});
