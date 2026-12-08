import type { NpcDef } from './npcs';
import { cellOf } from './world/format';
import type { RegionContent } from './world/sproutvaleContent';

/** Life in every region (expansion plan §5.6): how residents walk, bark and travel. */

/** How fast a resident walks its route (m/s). */
export const WALK_SPEED = 1.2;
/** How fast a resident turns, walking or turning to face you (rad/s). */
export const TURN_SPEED = 6;
/** How long a resident stays at each point of its route when the route doesn't say (s). */
export const DEFAULT_PAUSE_S = 3;
/** A bark fires when a player comes this near (m). */
export const BARK_RADIUS = 6;
/** A resident barks again no sooner than this (s). */
export const BARK_COOLDOWN_S = 120;
/** A bark's bubble shows this long (s). One bark is on screen at a time. */
export const BARK_SHOW_S = 4;

/** The world flag that holds which stop a traveller is at: 0 (or none) at home, else 1 + its stop's index. */
export const travelFlag = (npc: string) => `travel.${npc}`;

/**
 * Every way a resident's route or a traveller's journey could break (Review Focus 3): a route
 * point outside the 64 m cell its NPC stands in (the cell it streams with), a walker or traveller
 * placed nowhere, or a stop that is not a trigger. A traveller's route is offsets from where it
 * stands, so it is checked at home and at every stop. Empty when all is well.
 */
export function routeProblems(npcs: Readonly<Record<string, NpcDef>>, content: RegionContent): string[] {
  const out: string[] = [];
  const sameCell = (a: [number, number], b: [number, number]) => {
    const [ax, az] = cellOf(a[0], a[1]);
    const [bx, bz] = cellOf(b[0], b[1]);
    return ax === bx && az === bz;
  };
  /** The route walked from `origin` (offsets) or as world points, against the cell of `at`. */
  const checkRoute = (def: NpcDef, at: [number, number], origin: [number, number], where: string) => {
    for (const [x, z] of def.route?.points ?? []) {
      const p: [number, number] = [origin[0] + x, origin[1] + z];
      if (!sameCell(p, at)) out.push(`${def.id}: route point [${p[0]}, ${p[1]}] leaves cell [${cellOf(at[0], at[1]).join(', ')}] ${where}`);
    }
  };
  for (const def of Object.values(npcs)) {
    if (!def.route && !def.travel) continue;
    const placed = content.npcs.filter((n) => n.npc === def.id);
    if (!placed.length) out.push(`${def.id}: has a route or a journey but is placed nowhere`);
    for (const n of placed) {
      const at: [number, number] = [n.pos[0], n.pos[2]];
      checkRoute(def, at, def.travel ? at : [0, 0], def.travel ? 'at home' : `at ${n.id}`);
    }
    for (const stop of def.travel?.stops ?? []) {
      const t = content.triggers.find((x) => x.id === stop);
      if (!t) {
        out.push(`${def.id}: stop ${stop} is not a trigger`);
        continue;
      }
      const at: [number, number] = [t.pos[0], t.pos[2]];
      checkRoute(def, at, at, `at stop ${stop}`);
    }
  }
  return out;
}
