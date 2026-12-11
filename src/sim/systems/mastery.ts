import { ENEMIES } from '../../content/enemies';
import { MANA_PER_RANK, MASTERY_MAX_RANK, MASTERY_XP, PACHA_MASTERY_MULT, inPacha, masteryFlag } from '../../content/mastery';
import { SPELLS } from '../../content/spells';
import type { Entity, EntityId, Progress, WorldState } from '../entity';
import type { SimEvent } from '../events';
import { affixXp } from './affixes';

/**
 * Magic Mastery (expansion plan §6.4). After this tick's deaths: a kill whose killing hit was a spell
 * gives the killer the enemy's XP as mastery XP (×3 for an enemy in Pacha), and each rank reached gives a Magic
 * point (`mastery.points`, spent only on the Magic branch, before `points`), +5 % max mana, and the
 * world flag `mastery.<n>`. A save without `mastery` is rank 1. Pure.
 */
export interface MasteryCtx {
  entities: readonly Entity[];
  events: SimEvent[];
  world: WorldState;
  get(id: EntityId): Entity | undefined;
  /** Re-derive the player's maxima (rpg's `recompute`): passed in, so this module has no cycle. */
  recompute(e: Entity): void;
}

export type Mastery = NonNullable<Progress['mastery']>;

const RANK_ONE: Readonly<Mastery> = Object.freeze({ rank: 1, xp: 0, points: 0 });

/** A player's mastery, rank 1 when the progress has none (a new game, an older save). */
export const masteryOf = (p: Readonly<Progress>): Readonly<Mastery> => p.mastery ?? RANK_ONE;

/** Max mana's multiplier for the player's rank: +5 % a rank above 1. */
export const masteryManaMult = (p: Readonly<Progress>): number => 1 + MANA_PER_RANK * (masteryOf(p).rank - 1);

/** The killing hit is the last hit on `dead` before its death in this tick's events. */
function killingHit(events: readonly SimEvent[], deathAt: number, dead: EntityId): Extract<SimEvent, { type: 'hit' }> | null {
  for (let i = deathAt - 1; i >= 0; i--) {
    const ev = events[i];
    if (ev.type === 'hit' && ev.target === dead) return ev;
  }
  return null;
}

/** A spell landed the kill: the killing hit is the killer's, and its move is a spell. */
export function spellKill(events: readonly SimEvent[], deathAt: number): boolean {
  const ev = events[deathAt];
  if (ev?.type !== 'death' || ev.killer === null) return false;
  const h = killingHit(events, deathAt, ev.entity);
  return !!h && h.attacker === ev.killer && Object.hasOwn(SPELLS, h.move);
}

/** What granting mastery needs: a quest effect gives it with no world scan. */
export type MasteryGrantCtx = Pick<MasteryCtx, 'events' | 'world' | 'recompute'>;

/** Give mastery XP and reach every rank it pays for (rank 10 is the last). */
export function grantMasteryXp(ctx: MasteryGrantCtx, e: Entity, amount: number): void {
  const p = e.progress;
  if (!p || amount <= 0) return;
  const m = (p.mastery ??= { ...RANK_ONE });
  // Rank 10 is the last: past its XP there is nothing more to earn.
  m.xp = Math.min(m.xp + amount, MASTERY_XP[MASTERY_MAX_RANK - 1]);
  let ranked = false;
  while (m.rank < MASTERY_MAX_RANK && m.xp >= MASTERY_XP[m.rank]) {
    m.rank++;
    m.points++;
    ctx.world.flags[masteryFlag(m.rank)] = 1;
    ctx.events.push({ type: 'masteryRank', entity: e.id, rank: m.rank, points: 1 });
    ranked = true;
  }
  if (ranked) ctx.recompute(e);
}

/** Raise mastery to at least `rank` (a quest reward): the XP that rank needs, if the player has less. */
export function grantMasteryRank(ctx: MasteryGrantCtx, e: Entity, rank: number): void {
  const p = e.progress;
  if (!p) return;
  const r = Math.max(1, Math.min(MASTERY_MAX_RANK, Math.floor(rank)));
  grantMasteryXp(ctx, e, MASTERY_XP[r - 1] - masteryOf(p).xp);
}

export function masteryTick(ctx: MasteryCtx): void {
  const n = ctx.events.length;
  for (let i = 0; i < n; i++) {
    const ev = ctx.events[i];
    if (ev.type !== 'death' || ev.killer === null || !spellKill(ctx.events, i)) continue;
    const killer = ctx.get(ev.killer);
    const dead = ctx.get(ev.entity);
    const def = dead?.brain ? ENEMIES[dead.brain.def] : undefined;
    if (!killer?.progress || !dead || !def) continue;
    // Where the kill happened: the enemy's place, wherever the spell came from.
    const mult = inPacha(dead.tf.pos.x, dead.tf.pos.z) ? PACHA_MASTERY_MULT : 1;
    grantMasteryXp(ctx, killer, Math.round(def.xp * affixXp(dead)) * mult);
  }
}

/** Magic ranks bought with mastery points: every point a rank gave that isn't left to spend. */
export const masteryPointsUsed = (p: Readonly<Progress>): number => {
  const m = masteryOf(p);
  return Math.max(0, m.rank - 1 - m.points);
};
