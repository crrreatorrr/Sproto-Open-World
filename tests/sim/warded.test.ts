import { afterEach, describe, expect, it } from 'vitest';
import { ENEMIES, type Affinity } from '../../src/content/enemies';
import { resolveHit, type HitInfo } from '../../src/sim/combat/hits';
import type { CombatCtx } from '../../src/sim/combat/playerCombat';
import type { SimEvent } from '../../src/sim/events';
import type { SimWorld } from '../../src/sim/SimWorld';
import { applyStatus } from '../../src/sim/combat/statuses';
import { combatWorld } from './combatHelpers';

/** Expansion plan §3 (warded and immune) and §6.3: only magic hurts a warded-physical target. */

const original = ENEMIES.dummy_passive.profile;
afterEach(() => { ENEMIES.dummy_passive.profile = original; });

const ward = (physical: Affinity, arcane: Affinity = 'normal', burn: Affinity = 'normal'): void => {
  ENEMIES.dummy_passive.profile = { damage: { physical, arcane }, status: { ...original.status, burn } };
};

const info = (over: Partial<HitInfo> = {}): HitInfo => ({
  move: 'light1', base: 100, kind: 'physical', poise: 10, hitstun: 0, knockdown: false, pushback: 0, hitstop: 0,
  unblockable: false, heavy: false, crit: false, mana: 0, from: { x: 0, y: 0, z: 1.5 }, projectile: false, ...over,
});

function ctxOf(w: SimWorld): CombatCtx {
  return { now: w.now, entities: w.entities, get: (id) => w.get(id), events: [], motion: new Map(), frozen: new Set() };
}

async function setup() {
  const { w, p } = await combatWorld();
  const d = w.spawnEnemy('dummy_passive', { x: 0, y: 0, z: 1.5 }, Math.PI);
  return { w, p, d, ctx: ctxOf(w) };
}
const hitOf = (events: SimEvent[]) => events.find((e): e is Extract<SimEvent, { type: 'hit' }> => e.type === 'hit')!;

describe('warded and immune affinities', () => {
  it('a staff hit on a warded target does a tenth', async () => {
    const { w, p, d, ctx } = await setup();
    resolveHit(ctx, p, d, info());
    const normal = hitOf(ctx.events).damage;
    ward('warded');
    const ctx2 = ctxOf(w);
    resolveHit(ctx2, p, d, info());
    const ev = hitOf(ctx2.events);
    expect(ev.affinity).toBe('warded');
    expect(ev.damage).toBe(Math.round(normal * 0.1));
    expect(ev.warded).toBe(true);
    w.dispose();
  });

  it('a spell on a warded-physical target does full damage', async () => {
    const { w, p, d, ctx } = await setup();
    resolveHit(ctx, p, d, info({ move: 'blast', kind: 'arcane', projectile: true }));
    const normal = hitOf(ctx.events);
    ward('warded', 'normal');
    const ctx2 = ctxOf(w);
    resolveHit(ctx2, p, d, info({ move: 'blast', kind: 'arcane', projectile: true }));
    const ev = hitOf(ctx2.events);
    expect(ev.damage).toBe(normal.damage);
    expect(ev.affinity).toBe('normal');
    expect(ev.warded).toBeUndefined();
    w.dispose();
  });

  it('an immune target takes nothing and its poise never breaks', async () => {
    const { w, p, d, ctx } = await setup();
    ward('immune', 'normal', 'immune');
    const hp = d.vitals!.hp;
    const poise = d.combat!.poise;
    for (let i = 0; i < 40; i++) resolveHit(ctx, p, d, info({ poise: 1000, fixedDamage: i % 2 ? 50 : undefined }));
    const hits = ctx.events.filter((e) => e.type === 'hit');
    expect(hits.length).toBe(40);
    for (const h of hits) expect(h.type === 'hit' && h.damage).toBe(0);
    expect(d.vitals!.hp).toBe(hp);
    expect(d.combat!.poise).toBe(poise);
    expect(d.combat!.action?.kind === 'stagger').toBe(false);
    expect(hitOf(ctx.events).warded).toBe(true);
    // An immune status never applies.
    applyStatus(ctx, d, 'burn', 1, p.id);
    expect(d.statuses?.burn).toBeUndefined();
    w.dispose();
  });

  it('a gun hit on a warded target emits warded', async () => {
    const { w, p, d, ctx } = await setup();
    ward('warded');
    // Guns are physical projectiles; the HUD reads the flag (Review Focus 5).
    resolveHit(ctx, p, d, info({ move: 'projectile', projectile: true }));
    const ev = hitOf(ctx.events);
    expect(ev.kind).toBe('physical');
    expect(ev.warded).toBe(true);
    w.dispose();
  });
});
