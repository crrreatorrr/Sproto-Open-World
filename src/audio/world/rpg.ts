/**
 * The world-owned moments' sounds (docs/audio/SOUND_ARCHITECTURE.md §3.7, §3.13): pickups and
 * currency, chests and the objects quests point at, shrines, quests, shops, gear and spells, gates,
 * portals and fast travel, and the dungeon's doors, switches, geysers and respawns. Pure mapping:
 * each event gives the cues to play, and the plugin plays them. Jump, land and mount are in
 * `locomotion.ts` and `index.ts`.
 */
import { OBJECTS } from '../../content/objects';
import { DREAMGATE_ECHO_PIT, DREAMGATE_GLADE } from '../../content/packs/rootdeep';
import { keepsake } from '../../content/relics';
import type { DungeonEvent } from '../../sim/dungeon/DungeonDirector';
import type { EntityId } from '../../sim/entity';
import type { SimEvent } from '../../sim/events';
import type { ReadonlySimView } from '../../sim/view';
import type { Vec3Like } from '../api';

/** One sound to play: a manifest id, with a gain and a rate, at a world position (spatial defs). */
export interface Cue {
  id: string;
  gain?: number;
  rate?: number;
  pos?: Vec3Like;
}

/** What an event's sound needs to know: the local player, where they stand, and the sim's view. */
export interface RpgContext {
  me: EntityId | null;
  view: ReadonlySimView;
  /** The local player's position (spatial world sounds play there: the thing is within reach). */
  at: Vec3Like | null;
}

/** An NPC's bark is heard within this distance of the player (m). */
const BARK_RANGE = 20;

/** The sound of using a quest object, by its id, else by its model. */
export function objectSound(object: string): string {
  if (/^great_bell/.test(object)) return 'sfx_bell_true';
  const def = OBJECTS[object];
  const model = def?.model ?? '';
  if (def?.tag) return 'sfx_stone_activate';
  if (/illusion/.test(model)) return 'sfx_illusion_wall';
  if (/lever|gate_lock/.test(model)) return 'sfx_lever_pull';
  if (/tome/.test(model)) return 'sfx_tome_open';
  if (/beacon|firewood|woodpile/.test(model)) return 'sfx_beacon_ignite';
  if (/stone|pillar|socket|cairn/.test(model)) return 'sfx_stone_activate';
  if (/cache/.test(model)) return 'sfx_chest_open';
  return 'ui_confirm';
}

const at = (c: RpgContext): { pos?: Vec3Like } => (c.at ? { pos: { x: c.at.x, y: c.at.y, z: c.at.z } } : {});

/** The cues a world-owned SimEvent plays (none for another player's, or for one with no sound). */
export function rpgEventCues(e: SimEvent, c: RpgContext): Cue[] {
  const mine = 'entity' in e && e.entity === c.me;
  switch (e.type) {
    case 'gateOpened': {
      const p = c.view.locate(e.gate);
      return [{ id: 'sfx_gate_open', ...(p ? { pos: { x: p.x, y: p.y, z: p.z } } : at(c)) }];
    }
    case 'npcBark': {
      const p = c.view.locate(e.npc);
      if (!p || !c.at || Math.hypot(p.x - c.at.x, p.z - c.at.z) > BARK_RANGE) return [];
      return [{ id: 'ui_dialogue_blip', gain: 0.35 }];
    }
    default:
      break;
  }
  if (!mine) return [];
  switch (e.type) {
    case 'interact':
      if (e.kind === 'shrine') return [{ id: 'sfx_shrine_activate', ...at(c) }];
      if (e.kind === 'chest') return [{ id: 'sfx_chest_open', ...at(c) }];
      if (e.kind === 'object') return [{ id: objectSound(e.object), ...at(c) }];
      // An NPC's talk and a portal's travel have their own sounds.
      return [];
    case 'portalTravel':
      return [{ id: e.portal === DREAMGATE_ECHO_PIT || e.portal === DREAMGATE_GLADE ? 'sfx_dreamgate' : 'sfx_portal_travel' }];
    case 'travel':
      return [{ id: 'sfx_fast_travel' }];
    case 'phoneOpen':
      return [{ id: 'ui_phone_open' }];
    case 'talk':
      return [{ id: 'ui_dialogue_open' }];
    case 'dialogueEnd':
      return [{ id: 'ui_back', gain: 0.5 }];
    case 'notice':
      return [{ id: 'ui_toast', gain: 0.7 }];
    case 'shrineRest':
      return [{ id: 'sfx_shrine_rest', ...at(c) }];
    case 'questStarted':
      return [{ id: 'ui_quest_update', rate: 0.9 }];
    case 'questStep':
      return [{ id: 'ui_quest_update' }];
    case 'questProgress':
      return [{ id: 'ui_quest_update', gain: 0.6, rate: 1.08 }];
    case 'pickup':
      // An item's pickup is its itemGained's sound (one owner).
      if (e.kind === 'sprouts') return [{ id: 'sfx_pickup_sprouts' }];
      if (e.kind === 'heart') return [{ id: 'sfx_pickup_heart' }];
      return [];
    case 'itemGained': {
      const k = e.keepsake;
      const rare = !!k && (k.first || keepsake(e.item)?.rarity === 'epic');
      return [{ id: rare ? 'sfx_pickup_rare' : 'sfx_pickup_item' }];
    }
    case 'currency':
      // Sprouts off the ground already jingled this tick.
      if (e.amount <= 0 || c.view.events.some((x) => x.type === 'pickup' && x.kind === 'sprouts' && x.entity === c.me)) return [];
      return [{ id: 'sfx_currency_gain' }];
    case 'bought':
      return [{ id: 'ui_shop_buy' }];
    case 'refused':
      return [{ id: 'ui_error' }];
    case 'equip':
      return [{ id: 'sfx_equip_gear' }];
    case 'relicEquipped':
    case 'totemEquipped':
    case 'spellEquipped':
    case 'skillSpent':
      return [{ id: 'ui_spell_equip' }];
    case 'spellAttuned':
      return e.on ? [{ id: 'ui_spell_equip' }] : [{ id: 'ui_back', gain: 0.6 }];
    case 'jetPart':
      return [{ id: 'sfx_pickup_jetpart' }];
    case 'spellLearned':
      return [{ id: 'sfx_spell_learned' }];
    case 'skillPoints':
      return e.amount > 0 ? [{ id: 'sfx_skill_point' }] : [];
    case 'skillsReset':
      return [{ id: 'ui_skills_reset' }];
    case 'perk':
      return [{ id: 'sfx_perk_unlock' }];
    case 'masteryRank':
      return [{ id: 'sfx_mastery_rank' }];
    default:
      return [];
  }
}

/** The cues a world-owned DungeonEvent plays. */
export function dungeonCues(e: DungeonEvent, c: RpgContext): Cue[] {
  switch (e.type) {
    case 'checkpointActivated':
      return [{ id: 'sfx_shrine_activate', pos: { x: e.pos[0], y: e.pos[1], z: e.pos[2] } }];
    case 'doorStateChanged':
      return [{ id: e.sealed ? 'sfx_door_seal' : 'sfx_gate_open', ...at(c) }];
    case 'switchActivated':
      return [{ id: 'sfx_lever_pull', ...at(c) }];
    case 'geyserBoost':
      return [{ id: 'sfx_geyser_boost' }];
    case 'playerRespawn':
      return [{ id: 'sfx_player_respawn' }];
    default:
      return [];
  }
}
