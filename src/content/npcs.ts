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
   * A loop it walks (expansion plan §5.6), at `speed` m/s (default `WALK_SPEED`), pausing `pause` seconds at each point
   * facing its task. World [x, z], all inside the cell it stands in; a traveller's are offsets from
   * the stop it is at.
   */
  route?: {
    points: [number, number][];
    pause?: number;
    speed?: number;
    /** Stop and face a visitor within enter metres, resuming beyond leave metres. */
    greet?: { enter: number; leave: number };
    task?: 'sweep' | 'hoe' | 'fish' | 'carry' | 'sit' | 'paint' | 'play';
  };
  /** A node of its dialogue: the one line it says when you pass. */
  bark?: string;
  /** Trigger ids: a traveller goes to the next one each time a player rests at a shrine. */
  travel?: { stops: string[] };
}

const BODY = { radius: 0.4, height: 1.8 };
// Enclose the Akita's long stance as he turns to greet a visitor. Together
// with the player's capsule this leaves room for his muzzle and their robe.
const NOBU_BODY = { radius: 0.56, height: 1.15 };
const NOBU_WALK = { speed: 0.72, greet: { enter: 4.5, leave: 6 } };

export const NPCS: Record<string, NpcDef> = {
  gorilla: { id: 'gorilla', name: 'Gorilla', model: 'npc_gorilla', dialogue: 'gorilla', body: { radius: 0.78, height: 1.65 } },
  condor: { id: 'condor', name: 'Condor', model: 'npc_condor', dialogue: 'condor', body: { radius: 0.5, height: 1 } },
  elder_pepe: { id: 'elder_pepe', name: 'Elder Pepe', model: 'npc_elder', dialogue: 'elder_pepe', body: BODY },
  merchant_village: { id: 'merchant_village', name: 'Trader Pepe', model: 'npc_trader', dialogue: 'merchant_village', merchant: 'merchant_village', body: BODY },
  captain_agent: { id: 'captain_agent', name: 'Captain Agent', model: 'npc_captain', dialogue: 'captain_agent', body: BODY },
  farmer_broccoli: { id: 'farmer_broccoli', name: 'Farmer Broccoli', model: 'npc_farmer', dialogue: 'farmer_broccoli', body: BODY },
  miller_pepe: { id: 'miller_pepe', name: 'Miller Pepe', model: 'npc_miller', dialogue: 'miller_pepe', body: BODY },
  collector_pepe: { id: 'collector_pepe', name: 'Collector Pepe', model: 'npc_collector', dialogue: 'collector_pepe', body: BODY },
  nobu: {
    id: 'nobu', name: 'Nobu', model: 'npc_nobu', dialogue: 'nobu', body: NOBU_BODY,
    route: {
      ...NOBU_WALK, pause: 1.8,
      points: [[186.5, 366.2], [187.75, 368.1], [184.5, 370.1], [180.35, 369.1], [181, 366.8], [184, 368]],
    },
  },
  nobu_pass: {
    id: 'nobu_pass', name: 'Nobu', model: 'npc_nobu', dialogue: 'nobu_pass', body: NOBU_BODY,
    route: {
      ...NOBU_WALK, pause: 2.2,
      points: [[257.1, 484.35], [259.5, 486.5], [259.2, 490.1], [257, 491.65], [256, 488]],
    },
  },
};

Object.assign(NPCS, C4_NPCS);
Object.assign(NPCS, C5_NPCS);
for (const b of WEAPON_BOX_SHOPS) {
  NPCS[b.id] = { id: b.id, name: b.name, model: 'npc_trader', dialogue: b.id, merchant: b.id, body: BODY };
}
