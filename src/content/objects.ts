/**
 * One-use world objects a quest points at (M4): the Watchtower beacon, the mill lever, the Frost
 * Nova tome. Interacting uses the object once (it stays used, saved as the world flag
 * `used:<id>`) and applies its effects. Pure data.
 */
import { DREAM_OBJECTS } from './packs/dreamersPath';
import { BELL_OBJECTS } from './packs/bellmere';
import { WILLOW_OBJECTS } from './packs/willowrun';
import { MAPLE_OBJECTS } from './packs/maple';
import { FROST_OBJECTS } from './packs/frostspine';
import { LIFE_OBJECTS } from './packs/life';
import { PACHA_OBJECTS } from './packs/pacha';
import { C4_OBJECTS } from './packs/c4';
import { C6_OBJECTS } from './packs/c6';
import { QUARRY_GATE_LOCK } from './packs/m5';
import { ROOTDEEP_OBJECTS } from './packs/rootdeep';
import type { Condition, Effect } from './quests';

export interface ObjectDef {
  id: string;
  /** The interact prompt's name ("Light the beacon" reads "[Y] Light Watchtower Beacon"). */
  name: string;
  /** The prompt's verb. */
  verb: string;
  /** View model key: `beacon`, `lever`, `tome`. */
  model: string;
  effects?: Effect[];
  /** It can be used only when these hold; otherwise `refusal` is said and it stays unused. */
  requires?: Condition[];
  refusal?: string;
  /**
   * A reality check (expansion plan §4.1): while dreaming, using it opens this node of its own
   * dialogue graph (`DIALOGUE[id]`) instead, and it is never used up. Awake it is an ordinary object.
   */
  dreamNode?: string;
  /** A dream anchor: used in a dream, it gives back `ANCHOR_LUCIDITY`, once per dream (sim/systems/dream.ts). */
  dreamAnchor?: true;
}

export const OBJECTS: Record<string, ObjectDef> = {
  watchtower_beacon: { id: 'watchtower_beacon', name: 'Watchtower Beacon', verb: 'Light', model: 'beacon', effects: [{ setFlag: 'beacon.lit' }] },
  mill_lever: { id: 'mill_lever', name: 'Mill Lever', verb: 'Pull', model: 'lever', effects: [{ setFlag: 'mill.running' }] },
  frost_tome: { id: 'frost_tome', name: 'Frost Tome', verb: 'Read', model: 'tome', effects: [{ learnSpell: 'frostNova' }] },
  // A too-still cone in the rows. Nobu bristles once he has seen it. The lever mesh is a stand-in.
  still_cone: { id: 'still_cone', name: 'Still Cone', verb: 'Look', model: 'lever' },
  quarry_gate_lock: QUARRY_GATE_LOCK,
};

Object.assign(OBJECTS, C4_OBJECTS);
Object.assign(OBJECTS, DREAM_OBJECTS);
Object.assign(OBJECTS, BELL_OBJECTS);
Object.assign(OBJECTS, WILLOW_OBJECTS);
Object.assign(OBJECTS, MAPLE_OBJECTS);
Object.assign(OBJECTS, FROST_OBJECTS);
Object.assign(OBJECTS, LIFE_OBJECTS);
Object.assign(OBJECTS, PACHA_OBJECTS);
Object.assign(OBJECTS, C6_OBJECTS);
Object.assign(OBJECTS, ROOTDEEP_OBJECTS);

/** The world flag that records an object as used. */
export const usedFlag = (id: string) => `used:${id}`;
