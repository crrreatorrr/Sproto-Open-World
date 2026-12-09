import { ENEMIES } from './enemies';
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
 * The baked world under a route, for `routeProblems` (the content test reads the baked cells; the
 * sim never does). Distances are to the edge: negative inside the water or the prop's collider.
 */
export interface RouteGround {
  /** Ground height, or null where there is no baked cell. */
  heightAt(x: number, z: number): number | null;
  waterEdge(x: number, z: number): number;
  propEdge(x: number, z: number): number;
}

/** Route checks: sample every leg this often (m). */
const ROUTE_SAMPLE = 0.5;
/** Room kept from water and from a prop's collider, past the NPC's own radius (m). */
const ROUTE_WATER_CLEAR = 0.5;
const ROUTE_PROP_CLEAR = 0.2;
/** Room kept past a hostile's sight range (m). */
const ROUTE_CAMP_CLEAR = 4;
/**
 * Most the ground along a leg may rise or fall from where the leg starts (m). A walker steps down
 * only by a small nudge each tick, with no fall, so a leg over a ledge would sink it slowly.
 */
const ROUTE_LEDGE = 0.5;

/**
 * Every way a resident's route or a traveller's journey could break (Review Focus 3): a route
 * point outside the 64 m cell its NPC stands in (the cell it streams with), a walker or traveller
 * placed nowhere, a stop that is not a trigger, or a leg (from where it stands to the first point,
 * then round the loop) that passes within a hostile's sight range + ROUTE_CAMP_CLEAR. With the
 * baked `ground`, also a leg that runs into water or a prop, off the baked cells, or over ground
 * that rises or falls more than ROUTE_LEDGE. A traveller's route is offsets from where it stands,
 * so it is checked at home and at every stop. Empty when all is well.
 */
export function routeProblems(npcs: Readonly<Record<string, NpcDef>>, content: RegionContent, ground?: RouteGround): string[] {
  const out: string[] = [];
  const sameCell = (a: [number, number], b: [number, number]) => {
    const [ax, az] = cellOf(a[0], a[1]);
    const [bx, bz] = cellOf(b[0], b[1]);
    return ax === bx && az === bz;
  };
  const hostiles = [
    ...(content.camps ?? []).flatMap((c) => c.members.map((m) => ({ id: `camp ${c.id}`, x: c.pos[0] + m.at[0], z: c.pos[2] + m.at[1], sight: ENEMIES[m.def]?.aggroRange ?? 0 }))),
    ...content.enemies.map((e) => ({ id: `enemy ${e.def}`, x: e.pos[0], z: e.pos[2], sight: ENEMIES[e.def]?.aggroRange ?? 0 })),
  ];
  const fmt = (p: readonly number[]) => `[${p.map((v) => Math.round(v * 10) / 10).join(', ')}]`;
  /** One leg, sampled: the first spot that breaks each rule. */
  const checkLeg = (def: NpcDef, a: [number, number], b: [number, number], where: string) => {
    const leg = `${def.id}: leg ${fmt(a)} → ${fmt(b)} ${where}`;
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / ROUTE_SAMPLE));
    const found = new Set<string>();
    const h0 = ground?.heightAt(a[0], a[1]) ?? null;
    for (let i = 0; i <= n; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n;
      const say = (rule: string, text: string) => {
        if (found.has(rule)) return;
        found.add(rule);
        out.push(`${leg} ${text}`);
      };
      for (const h of hostiles) if (Math.hypot(x - h.x, z - h.z) < h.sight + ROUTE_CAMP_CLEAR) say(h.id, `comes within ${h.sight + ROUTE_CAMP_CLEAR} m of ${h.id} at ${fmt([x, z])}`);
      if (!ground) continue;
      const h = ground.heightAt(x, z);
      if (h === null || h0 === null) say('ground', `has no baked ground at ${fmt([x, z])}`);
      else if (Math.abs(h - h0) > ROUTE_LEDGE) say('height', `changes height by ${Math.round((h - h0) * 100) / 100} m at ${fmt([x, z])}`);
      if (ground.waterEdge(x, z) < def.body.radius + ROUTE_WATER_CLEAR) say('water', `runs into water at ${fmt([x, z])}`);
      if (ground.propEdge(x, z) < def.body.radius + ROUTE_PROP_CLEAR) say('prop', `runs into a prop at ${fmt([x, z])}`);
    }
  };
  /** The route walked from `origin` (offsets) or as world points, against the cell of `at`. */
  const checkRoute = (def: NpcDef, at: [number, number], origin: [number, number], where: string) => {
    const pts = (def.route?.points ?? []).map(([x, z]): [number, number] => [origin[0] + x, origin[1] + z]);
    for (const p of pts) {
      if (!sameCell(p, at)) out.push(`${def.id}: route point [${p[0]}, ${p[1]}] leaves cell [${cellOf(at[0], at[1]).join(', ')}] ${where}`);
    }
    if (!pts.length) return;
    checkLeg(def, at, pts[0], where);
    if (pts.length > 1) for (let i = 0; i < pts.length; i++) checkLeg(def, pts[i], pts[(i + 1) % pts.length], where);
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
