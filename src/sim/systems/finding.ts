import { GLADE_SHRINE, SEEN_RADIUS, SEER_RADIUS, leyFlag, seenFlag, type FindingTool } from '../../content/finding';
import { ITEMS } from '../../content/items';
import { inPacha } from '../../content/mastery';
import { OBJECTS } from '../../content/objects';
import { flatDist } from '../combat/geometry';
import type { Entity, PlayerId, Progress, WorldState } from '../entity';
import type { SimEvent } from '../events';
import { inCombat } from './loadout';
import { SHRINE_ARRIVE_OFFSET } from './travel';

/**
 * The Grand Wizard's finding tools (expansion plan §6.6), after this tick's moves:
 * - the Seer's Eye, while worn, reveals illusion placements (`hidden: 'illusion'`) within 15 m; a
 *   hidden chest or object is usable only while revealed;
 * - touching a Ley Stone (an object tagged `ley`) sets `ley.<id>`, and the Ley Compass points at the
 *   nearest one not yet touched;
 * - being within 30 m of a grove or a Ley Stone sets `seen.<id>`, which the Starlit Map pins;
 * - the Waystone (a menu intent at a shrine) goes to the Glade shrine and back.
 * Pure.
 */

export interface FindingCtx {
  entities: readonly Entity[];
  events: readonly SimEvent[];
  world: WorldState;
}

/** What one player's tools show this tick. */
export interface Findings {
  /** The illusion placements the Seer's Eye shows now. */
  revealed: Set<string>;
  /** Where the Ley Compass points, or null (no compass, or every stone touched). */
  leyTarget: { x: number; z: number } | null;
}

/** The Seer's Eye is in the charm slot. */
export const wearsSeersEye = (p: Readonly<Progress>): boolean => !!p.equipment.charm && ITEMS[p.equipment.charm]?.tool === 'seersEye';

/** This player can use the tool: carries it, or for the Seer's Eye (a charm) wears it. */
export function hasTool(p: Readonly<Progress>, tool: FindingTool): boolean {
  if (tool === 'seersEye') return wearsSeersEye(p);
  return Object.entries(p.inventory).some(([id, n]) => n > 0 && ITEMS[id]?.tool === tool);
}

/** The id of the illusion placement this entity is, if it is one. */
const hiddenId = (e: Readonly<Entity>): string | null =>
  e.interactable?.hidden ? e.interactable.id : e.obstacle?.hidden ? e.obstacle.id : null;

/** The finding tag of an object entity (a Ley Stone, a grove). */
const tagOf = (e: Readonly<Entity>) => (e.interactable?.kind === 'object' ? OBJECTS[e.interactable.id]?.tag : undefined);

export function findingTick(ctx: FindingCtx): Map<PlayerId, Findings> {
  const { world, entities } = ctx;
  // Touching a Ley Stone (using it) marks it for good.
  for (const ev of ctx.events) {
    if (ev.type === 'interact' && ev.kind === 'object' && OBJECTS[ev.object]?.tag === 'ley') world.flags[leyFlag(ev.object)] = 1;
  }
  const players = entities.filter((e) => e.owner !== undefined && e.progress && e.combat?.action?.kind !== 'dead');
  const out = new Map<PlayerId, Findings>();
  const shown = new Set<string>();
  for (const pl of players) {
    const p = pl.progress!;
    const eye = wearsSeersEye(p);
    const compass = hasTool(p, 'leyCompass');
    const found: Findings = { revealed: new Set(), leyTarget: null };
    let best = Infinity;
    for (const e of entities) {
      const hidden = eye ? hiddenId(e) : null;
      if (hidden && flatDist(pl.tf.pos, e.tf.pos) <= SEER_RADIUS) found.revealed.add(hidden);
      const tag = tagOf(e);
      if (!tag) continue;
      const id = e.interactable!.id;
      const d = flatDist(pl.tf.pos, e.tf.pos);
      if (d <= SEEN_RADIUS && !world.flags[seenFlag(id)]) world.flags[seenFlag(id)] = 1;
      if (compass && tag === 'ley' && !world.flags[leyFlag(id)] && d < best) {
        best = d;
        found.leyTarget = { x: e.tf.pos.x, z: e.tf.pos.z };
      }
    }
    for (const id of found.revealed) shown.add(id);
    out.set(pl.owner!, found);
  }
  // A hidden chest or object is usable while anyone's Eye shows it.
  for (const e of entities) if (e.interactable?.hidden) e.interactable.revealed = shown.has(e.interactable.id);
  return out;
}

// ---------------------------------------------------------------- the Waystone

export interface WaystoneCtx {
  now: number;
  entities: readonly Entity[];
  events: SimEvent[];
}

/** The dream layer (Task D1) owns the dream state: any `dream` on the player means dreaming. */
const dreaming = (e: Readonly<Entity>): boolean => (e as { dream?: unknown }).dream != null;

const shrineStone = (entities: readonly Entity[], id: string) =>
  entities.find((x) => x.interactable?.kind === 'shrine' && x.interactable.id === id);

/** Why this player can't use the Waystone right now, or null if they can. */
export function waystoneRefusal(e: Readonly<Entity>, now: number): string | null {
  const p = e.progress;
  if (!p || e.combat?.action?.kind === 'dead') return "You can't travel now.";
  if (dreaming(e)) return "You can't travel in a dream.";
  if (!hasTool(p, 'waystone')) return "You don't have the Waystone.";
  if (!p.atShrine) return 'Use the Waystone at a shrine.';
  if (inCombat(e, now)) return "You can't travel in combat.";
  return null;
}

/**
 * At a shrine outside Pacha: remember it and go to the Glade shrine. At a shrine in Pacha: go back to
 * the shrine you last left from. Like the Brick Phone, the sim moves the body on the `travel` event.
 */
export function useWaystone(ctx: WaystoneCtx, e: Entity): void {
  const refuse = (reason: string): void => {
    ctx.events.push({ type: 'refused', entity: e.id, action: 'waystone', reason });
  };
  const why = waystoneRefusal(e, ctx.now);
  if (why) return refuse(why);
  const p = e.progress!;
  const here = shrineStone(ctx.entities, p.atShrine!);
  const inGlade = !!here && inPacha(here.tf.pos.x, here.tf.pos.z);
  const to = inGlade ? p.lastOverworldShrine : GLADE_SHRINE;
  const stone = to ? shrineStone(ctx.entities, to) : undefined;
  if (!to || !stone) return refuse(inGlade ? 'The Waystone has nowhere to go back to.' : 'The Waystone finds no way there.');
  if (!inGlade) p.lastOverworldShrine = p.atShrine!;
  p.atShrine = null;
  delete p.phone;
  ctx.events.push({ type: 'travel', entity: e.id, x: stone.tf.pos.x + SHRINE_ARRIVE_OFFSET, z: stone.tf.pos.z + SHRINE_ARRIVE_OFFSET, shrine: to });
}
