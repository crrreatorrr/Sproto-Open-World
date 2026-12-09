import { DREAM_NPCS } from './packs/dreamersPath';
import { BELL_NPCS } from './packs/bellmere';
import { WILLOW_NPCS } from './packs/willowrun';
import { MAPLE_NPCS } from './packs/maple';
import { FROST_NPCS } from './packs/frostspine';
import { LIFE_NPCS } from './packs/life';
import { PACHA_NPCS } from './packs/pacha';
import { C4_NPCS } from './packs/c4';
import { C5_NPCS } from './packs/c5';
import { WEAPON_BOX_SHOPS } from './packs/overworldMix';

/** NPCs (plan §6): who they are, how they look, what they say. */
export interface NpcDef {
  id: string;
  name: string;
  /** View model key (`src/assets/manifest.ts`). */
  model: string;
  dialogue: string;
  merchant?: string;
  body: { radius: number; height: number };
  /**
   * A loop it walks (expansion plan §5.6), at `WALK_SPEED`, pausing `pause` seconds at each point
   * facing its task. World [x, z], all inside the cell it stands in; a traveller's are offsets from
   * the stop it is at.
   */
  route?: { points: [number, number][]; pause?: number; task?: 'sweep' | 'hoe' | 'fish' | 'carry' | 'sit' | 'paint' | 'play' };
  /** A node of its dialogue: the one line it says when you pass. */
  bark?: string;
  /** Trigger ids: a traveller goes to the next one each time a player rests at a shrine. */
  travel?: { stops: string[] };
}

const BODY = { radius: 0.4, height: 1.8 };

export const NPCS: Record<string, NpcDef> = {
  elder_pepe: { id: 'elder_pepe', name: 'Elder Pepe', model: 'npc_elder', dialogue: 'elder_pepe', body: BODY },
  merchant_village: { id: 'merchant_village', name: 'Trader Pepe', model: 'npc_trader', dialogue: 'merchant_village', merchant: 'merchant_village', body: BODY },
  captain_agent: { id: 'captain_agent', name: 'Captain Agent', model: 'npc_captain', dialogue: 'captain_agent', body: BODY },
  farmer_broccoli: { id: 'farmer_broccoli', name: 'Farmer Broccoli', model: 'npc_farmer', dialogue: 'farmer_broccoli', body: BODY },
  miller_pepe: { id: 'miller_pepe', name: 'Miller Pepe', model: 'npc_miller', dialogue: 'miller_pepe', body: BODY },
  collector_pepe: { id: 'collector_pepe', name: 'Collector Pepe', model: 'npc_collector', dialogue: 'collector_pepe', body: BODY },
  // A talking mechanical pet. The mesh is a pale villager until a hound model exists. Not a quest giver.
  nobu: { id: 'nobu', name: 'Nobu', model: 'npc_nobu', dialogue: 'nobu', body: { radius: 0.32, height: 1.15 } },
  nobu_pass: { id: 'nobu_pass', name: 'Nobu', model: 'npc_nobu', dialogue: 'nobu_pass', body: { radius: 0.32, height: 1.15 } },
};

Object.assign(NPCS, C4_NPCS);
Object.assign(NPCS, DREAM_NPCS);
Object.assign(NPCS, BELL_NPCS);
Object.assign(NPCS, WILLOW_NPCS);
Object.assign(NPCS, MAPLE_NPCS);
Object.assign(NPCS, FROST_NPCS);
Object.assign(NPCS, LIFE_NPCS);
Object.assign(NPCS, PACHA_NPCS);
Object.assign(NPCS, C5_NPCS);
for (const b of WEAPON_BOX_SHOPS) {
  NPCS[b.id] = { id: b.id, name: b.name, model: 'npc_trader', dialogue: b.id, merchant: b.id, body: BODY };
}
