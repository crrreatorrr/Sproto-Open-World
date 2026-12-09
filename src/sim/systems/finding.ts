import { GLADE_SHRINE, SEEN_RADIUS, SEER_RADIUS, leyFlag, seenFlag, type FindingTag, type FindingTool } from '../../content/finding';
import { ITEMS } from '../../content/items';
import { inPacha } from '../../content/mastery';
import { OBJECTS } from '../../content/objects';
import { flatDist } from '../combat/geometry';
import type { Entity, EntityId, PlayerId, Progress, WorldState } from '../entity';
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

/** Each tool's item, looked up once (content/items.ts). */
const TOOL_ITEM: Readonly<Record<FindingTool, string>> = (() => {
  const of = (t: FindingTool) => Object.values(ITEMS).find((d) => d.tool === t)?.id ?? '';
  return { seersEye: of('seersEye'), leyCompass: of('leyCompass'), starlitMap: of('starlitMap'), waystone: of('waystone') };
})();

/** The Seer's Eye is in the charm slot. */
export const wearsSeersEye = (p: Readonly<Progress>): boolean => !!p.equipment.charm && p.equipment.charm === TOOL_ITEM.seersEye;

/** This player can use the tool: carries it, or for the Seer's Eye (a charm) wears it. */
export function hasTool(p: Readonly<Progress>, tool: FindingTool): boolean {
  if (tool === 'seersEye') return wearsSeersEye(p);
  return (p.inventory[TOOL_ITEM[tool]] ?? 0) > 0;
}

/** A place the tools find: a Ley Stone or grove (`tag`), or an illusion placement (`hidden`). Its flag names are made once. */
interface Site {
  e: Entity;
  id: string;
  tag?: FindingTag;
  hidden: boolean;
  seen: string;
  ley: string;
}

function siteOf(e: Entity): Site | null {
  const ia = e.interactable;
  const tag = ia?.kind === 'object' ? OBJECTS[ia.id]?.tag : undefined;
  const id = ia?.hidden || tag ? ia!.id : e.obstacle?.hidden ? e.obstacle.id : null;
  if (id === null) return null;
  return { e, id, ...(tag ? { tag } : {}), hidden: !!(ia?.hidden || e.obstacle?.hidden), seen: seenFlag(id), ley: leyFlag(id) };
}

/**
 * The finding tools' state in a world. SimWorld tells it about every entity added and removed, so a
 * tick looks only at the Ley Stones, groves and illusion placements, and reuses its containers: an
 * idle tick allocates nothing. What it shows is derived each tick and never saved.
 */
export class Finder {
  private readonly sites: Site[] = [];
  /** The players, tracked like the sites. */
  private readonly players: Entity[] = [];
  private readonly found = new Map<PlayerId, Findings>();
  private readonly points = new Map<PlayerId, { x: number; z: number }>();
  /** Every illusion some player's Eye shows this tick. */
  private readonly shown = new Set<string>();

  track(e: Entity): void {
    if (e.owner !== undefined) this.players.push(e);
    const s = siteOf(e);
    if (s) this.sites.push(s);
  }

  untrack(id: EntityId): void {
    const i = this.sites.findIndex((s) => s.e.id === id);
    if (i >= 0) this.sites.splice(i, 1);
    const j = this.players.findIndex((e) => e.id === id);
    if (j >= 0) this.players.splice(j, 1);
  }

  /** A restore rebuilds every entity: forget them all (they are tracked again as they are added). */
  clear(): void {
    this.sites.length = 0;
    this.players.length = 0;
    for (const f of this.found.values()) {
      f.revealed.clear();
      f.leyTarget = null;
    }
  }

  /** What this player's tools show, from the last tick. */
  of(player: PlayerId): Readonly<Findings> | undefined {
    return this.found.get(player);
  }

  tick(ctx: FindingCtx): void {
    const { world, events } = ctx;
    const players = this.players;
    // Touching a Ley Stone (using it) marks it for good.
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === 'interact' && ev.kind === 'object' && OBJECTS[ev.object]?.tag === 'ley') world.flags[leyFlag(ev.object)] = 1;
    }
    this.shown.clear();
    for (let k = 0; k < players.length; k++) {
      const pl = players[k];
      if (pl.owner === undefined || !pl.progress) continue;
      let found = this.found.get(pl.owner);
      if (!found) this.found.set(pl.owner, (found = { revealed: new Set(), leyTarget: null }));
      found.revealed.clear();
      found.leyTarget = null;
      if (pl.combat?.action?.kind === 'dead' || this.sites.length === 0) continue;
      const eye = wearsSeersEye(pl.progress);
      const compass = hasTool(pl.progress, 'leyCompass');
      let best = Infinity;
      let bestSite: Site | null = null;
      for (let i = 0; i < this.sites.length; i++) {
        const s = this.sites[i];
        // A site on the other layer (dream or waking) is not there for the tools.
        if (s.e.offLayer) continue;
        const d = flatDist(pl.tf.pos, s.e.tf.pos);
        if (s.hidden && eye && d <= SEER_RADIUS) {
          found.revealed.add(s.id);
          this.shown.add(s.id);
        }
        if (!s.tag) continue;
        if (d <= SEEN_RADIUS && !world.flags[s.seen]) world.flags[s.seen] = 1;
        if (compass && s.tag === 'ley' && !world.flags[s.ley] && d < best) {
          best = d;
          bestSite = s;
        }
      }
      if (bestSite) {
        let pt = this.points.get(pl.owner);
        if (!pt) this.points.set(pl.owner, (pt = { x: 0, z: 0 }));
        pt.x = bestSite.e.tf.pos.x;
        pt.z = bestSite.e.tf.pos.z;
        found.leyTarget = pt;
      }
    }
    // A hidden chest or object is usable while anyone's Eye shows it.
    for (let i = 0; i < this.sites.length; i++) {
      const ia = this.sites[i].e.interactable;
      if (ia?.hidden) ia.revealed = this.shown.has(ia.id);
    }
  }
}

// ---------------------------------------------------------------- the Waystone

export interface WaystoneCtx {
  now: number;
  entities: readonly Entity[];
  events: SimEvent[];
}

/** The Waystone's refusal while dreaming; its `refused` event carries `code: 'dreaming'`. */
const DREAM_REFUSAL = "You can't travel in a dream.";

const shrineStone = (entities: readonly Entity[], id: string) =>
  entities.find((x) => x.interactable?.kind === 'shrine' && x.interactable.id === id);

/** Why this player can't use the Waystone right now, or null if they can. */
export function waystoneRefusal(e: Readonly<Entity>, now: number): string | null {
  const p = e.progress;
  if (!p || e.combat?.action?.kind === 'dead') return "You can't travel now.";
  if (e.dream) return DREAM_REFUSAL;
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
    ctx.events.push({ type: 'refused', entity: e.id, action: 'waystone', reason, ...(reason === DREAM_REFUSAL ? { code: 'dreaming' as const } : {}) });
  };
  const why = waystoneRefusal(e, ctx.now);
  if (why) return refuse(why);
  const p = e.progress!;
  const here = shrineStone(ctx.entities, p.atShrine!);
  const inGlade = !!here && inPacha(here.tf.pos.x, here.tf.pos.z);
  const to = inGlade ? p.lastOverworldShrine : GLADE_SHRINE;
  const stone = to ? shrineStone(ctx.entities, to) : undefined;
  if (!inGlade && !p.discoveredShrines.includes(GLADE_SHRINE)) return refuse("You haven't found the Waking Glade's shrine yet.");
  if (!to || !stone) return refuse(inGlade ? 'The Waystone has nowhere to go back to.' : 'The Waystone finds no way there.');
  if (!inGlade) p.lastOverworldShrine = p.atShrine!;
  p.atShrine = null;
  delete p.phone;
  ctx.events.push({ type: 'travel', entity: e.id, x: stone.tf.pos.x + SHRINE_ARRIVE_OFFSET, z: stone.tf.pos.z + SHRINE_ARRIVE_OFFSET, shrine: to });
}
