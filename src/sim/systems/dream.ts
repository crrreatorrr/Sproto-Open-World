import { ANCHOR_LUCIDITY, DREAM_KEY_SHRINES, DREAMCATCHER, LUCIDITY_DRAIN_PER_S, maxLucidity } from '../../content/dream';
import { DUNGEON_OF_SHRINE } from '../../content/dungeons/catalog';
import { OBJECTS } from '../../content/objects';
import { DT } from '../../content/tuning';
import { zoneAt } from '../../content/world/zones';
import type { UiAction } from '../commands';
import type { Entity } from '../entity';
import type { SimEvent } from '../events';
import type { Vec3 } from '../math';
import { rest, type RpgCtx } from './rpg';
import { SHRINE_ARRIVE_OFFSET } from './travel';

/**
 * The dream layer (expansion plan §4.1). With the Dreamcatcher, Sleep at an overworld shrine and you
 * dream there: `Entity.dream` holds the lucidity and the shrine. Lucidity drains every second; a dream
 * anchor gives some back. At 0, or at a shrine's Wake, or on a blow that would have killed you, you
 * wake at the shrine you slept at. Placements carry a layer (`dream` or `waking`): out of it they are
 * `offLayer`, with no collider, no interact and no view. The dream is never saved, so a save made in
 * one loads awake at its shrine (SimWorld.applySave). Pure.
 */

/** What the dream asks of the world. */
export interface DreamHost {
  events: SimEvent[];
  /** Where a content id (a shrine) stands. */
  place(id: string): Vec3 | null;
  /** Move a player's body, as a respawn does. */
  teleport(e: Entity, pos: Vec3): void;
}

/** Someone is dreaming: the world shows its dream layer. (Single player for now: co-op shares one layer.) */
export const isDreaming = (entities: readonly Entity[]): boolean => entities.some((e) => e.kind === 'player' && !!e.dream);

const refuse = (events: SimEvent[], e: Entity, action: string, reason: string, dreaming = false): void => {
  events.push({ type: 'refused', entity: e.id, action, reason, ...(dreaming ? { code: 'dreaming' as const } : {}) });
};

/**
 * A player's menu intents, before the RPG layer sees them: Sleep and Wake are handled here, and in a
 * dream a rest or fast travel is refused (reason code `dreaming`). Returns the intents left over.
 */
/** Shared by every tick with no menu intents, so that tick allocates nothing. Never mutated. */
const NO_ACTIONS: UiAction[] = [];

export function dreamActions(ctx: RpgCtx, e: Entity, ui: readonly UiAction[], host: DreamHost): UiAction[] {
  if (!ui.length) return NO_ACTIONS;
  if (!e.progress) return [...ui];
  const left: UiAction[] = [];
  for (const a of ui) {
    if (a.kind === 'sleep') sleep(ctx, e, host);
    else if (a.kind === 'wake') {
      if (!e.dream) refuse(ctx.events, e, 'wake', 'You are awake.');
      else if (!e.progress.atShrine) refuse(ctx.events, e, 'wake', 'Wake at a shrine.');
      else wakeUp(e, 'wake', host);
    } else if (e.dream && a.kind === 'rest') refuse(ctx.events, e, 'rest', "You can't rest in a dream. Wake first.", true);
    else if (e.dream && a.kind === 'fastTravel') refuse(ctx.events, e, 'fastTravel', "You can't travel in a dream.", true);
    else left.push(a);
  }
  return left;
}

/**
 * Refuse a portal or other level transition while dreaming (Review Focus 4), with code `dreaming`.
 * True if refused. Act One's Dreamgate is opened in the dream (a dream-only object, the Dreamer's Path
 * pack) and stepped through awake, so it needs no exemption here.
 */
export function refuseDreamTravel(events: SimEvent[], e: Entity, action: string): boolean {
  if (!e.dream) return false;
  refuse(events, e, action, "You can't travel in a dream.", true);
  return true;
}

/** Why this player can't sleep at the shrine they stand at, or null if they can. */
export function sleepRefusal(e: Readonly<Entity>, place: (id: string) => Vec3 | null): string | null {
  const p = e.progress;
  if (!p) return 'You cannot sleep.';
  if (e.dream) return 'You are already dreaming.';
  if (e.combat?.action?.kind === 'dead') return "You can't sleep now.";
  if ((p.inventory[DREAMCATCHER] ?? 0) <= 0) return 'You need a Dreamcatcher to dream.';
  const at = p.atShrine ? place(p.atShrine) : null;
  if (!p.atShrine || !at) return 'Sleep at a shrine.';
  // A key shrine dreams while you carry its key (the Echo Pit's, with the Dream Incense).
  const key = DREAM_KEY_SHRINES[p.atShrine];
  if (key) return (p.inventory[key] ?? 0) > 0 ? null : 'Nothing dreams here. Not without something to burn.';
  // Dreams are the overworld's: not the Rootdeep, not Pacha, not a Campaign Dungeon.
  if (zoneAt(at.x, at.z) !== 'overworld' || DUNGEON_OF_SHRINE[p.atShrine]) return 'Nothing dreams here.';
  return null;
}

function sleep(ctx: RpgCtx, e: Entity, host: DreamHost): void {
  const why = sleepRefusal(e, host.place);
  if (why) return refuse(ctx.events, e, 'sleep', why);
  const shrine = e.progress!.atShrine!;
  // Sleeping is resting there: health and tonics back, and the shrine is where you wake (and respawn).
  rest(ctx, e, shrine);
  e.progress!.atShrine = null;
  e.dream = { lucidity: maxLucidity(ctx.world.flags), shrine };
  ctx.events.push({ type: 'dreamStart', entity: e.id, shrine });
}

/** End a dream: back at its shrine, menus closed, the anchors whole again for the next one. */
function wakeUp(e: Entity, reason: 'lucidity' | 'wake' | 'hurt', host: DreamHost): void {
  const d = e.dream;
  if (!d) return;
  delete e.dream;
  const p = e.progress;
  if (p) {
    p.atShrine = null;
    delete p.phone;
    if (p.dialogue) {
      host.events.push({ type: 'dialogueEnd', entity: e.id, npc: p.dialogue.npc });
      p.dialogue = null;
    }
  }
  if (reason === 'hurt' && e.vitals) {
    e.vitals.hp = e.vitals.hpMax;
    delete e.statuses;
  }
  const at = host.place(d.shrine);
  if (at) host.teleport(e, { x: at.x + SHRINE_ARRIVE_OFFSET, y: at.y + 0.05, z: at.z + SHRINE_ARRIVE_OFFSET });
  host.events.push({ type: 'dreamEnd', entity: e.id, reason, shrine: d.shrine });
}

/**
 * Once a tick, after vitals: lucidity drains, and a dreamer wakes at 0 or after a blow that would
 * have killed them (`dream.hurt`, set by `kill`). Then every layered placement follows the layer.
 */
export function stepDream(entities: readonly Entity[], _now: number, host: DreamHost): void {
  for (const e of entities) {
    const d = e.dream;
    if (!d || e.kind !== 'player') continue;
    if (d.hurt) {
      wakeUp(e, 'hurt', host);
      continue;
    }
    d.lucidity = Math.max(0, d.lucidity - LUCIDITY_DRAIN_PER_S * DT);
    if (d.lucidity <= 1e-9) {
      d.lucidity = 0;
      wakeUp(e, 'lucidity', host);
    }
  }
  const dreaming = isDreaming(entities);
  for (const e of entities) {
    if (!e.layer) continue;
    syncLayer(e, dreaming);
  }
  // Anchors are spent per dream: awake, they are whole again.
  if (!dreaming) {
    for (const e of entities) {
      const ia = e.interactable;
      if (ia?.kind === 'object' && ia.used && OBJECTS[ia.id]?.dreamAnchor) ia.used = false;
    }
  }
}

/** Put one placement in or out of the layer showing now. Out of it, an enemy is held offstage too. */
export function syncLayer(e: Entity, dreaming: boolean): void {
  const off = (e.layer === 'dream') !== dreaming;
  if (off) e.offLayer = true;
  else delete e.offLayer;
  if (!e.brain) return;
  // Hold only an enemy no one else holds, and release only the holds made here.
  if (off && !e.brain.held) {
    e.brain.held = true;
    e.layerHold = true;
  } else if (!off && e.layerHold) {
    delete e.brain.held;
    delete e.layerHold;
  }
}

/** A dream anchor, used in a dream: lucidity back, up to the most a dream holds. Spent until you wake. */
export function holdAnchor(events: SimEvent[], e: Entity, anchor: Entity, flags: Readonly<Record<string, number>> = {}): void {
  const d = e.dream;
  const ia = anchor.interactable;
  if (!d || !ia) return;
  ia.used = true;
  d.lucidity = Math.min(maxLucidity(flags), d.lucidity + ANCHOR_LUCIDITY);
  events.push({ type: 'interact', entity: e.id, object: ia.id, kind: 'object' });
}
