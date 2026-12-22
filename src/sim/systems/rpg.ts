import { STAFF_TO_GUN, canWield, classOf, classSpell, classSpells, type ClassId } from '../../content/classes';
import { PLAYER_STATS } from '../../content/combat';
import { DIALOGUE, type DialogueNode } from '../../content/dialogue';
import { inspectLine, noticeFlag } from '../../content/story';
import { ENEMIES } from '../../content/enemies';
import { HEART_HEAL, INVENTORY_CAP, isJetpack, ITEMS, STARTING_GEAR, TONIC, type Slot } from '../../content/items';
import { installed, isJetPart, JET_PARTS } from '../../content/jetpack';
import { emptyRelics, isKeepsake } from '../../content/relics';
import { DROPS, MERCHANTS, merchantPrice } from '../../content/loot';
import { MOUNT } from '../../content/mounts';
import { NPCS } from '../../content/npcs';
import { OBJECTS, usedFlag } from '../../content/objects';
import { LENS_PREVIEW_FLAG, LENS_PREVIEW_TICKS, SEAL_HOOK } from '../../content/packs/encounterTune';
import { DUNGEON_PORTAL_BY_PORTAL_ID } from '../../content/packs/overworldMix';
import { SHRINE_TITLES } from '../../content/packs/shrines';
import { ROOTDEEP_PORTALS, portalOpenFlag } from '../../content/packs/rootdeep';
import { GROWTH, LEVEL_CAP, SKILL_EFFECT, SKILL_POINTS_PER_LEVEL, noSkills, xpForLevel } from '../../content/progression';
import { QUESTS, type Condition, type Effect, type Objective, type QuestOffer } from '../../content/quests';
import { ATTUNE_SLOTS, SPELLS, defaultLoadout, type SpellId } from '../../content/spells';
import { BTN, type UiAction } from '../commands';
import { angleTo, flatDist } from '../combat/geometry';
import { defaultAbilities, defaultAmmo, type Entity, type InteractKind, type Progress, type WorldState } from '../entity';
import type { SimEvent } from '../events';
import type { Vec3 } from '../math';
import { affixXp } from './affixes';
import { useWaystone } from './finding';
import { grantMasteryRank, grantMasteryXp, masteryManaMult, spellKill } from './mastery';
import { PERK } from '../combat/classPerks';
import { computeClassModifiers } from './classSkills';
import { holdAnchor, refuseDreamTravel } from './dream';
import { setGod } from './god';
import { fastTravel, godWarp, openPhone } from './travel';
import { attuneSpell, equipSpell, gearLocked, grantSkillPoints, learnIntoLoadout, respecSkills, spendSkill } from './loadout';
import { clearRelic, equipRelic, equipTotem, grantKeepsake, holdTotem, onShrineRest, grantFlagKeepsakes } from './relics';
import { next as rngNext, range as rngRange, type RngState } from '../rng';
import { startDismount, startMount } from './riding';

/**
 * The RPG layer (plan §5): progression and derived stats, inventory and gear, loot and pickups,
 * the merchant, shrines, chests, NPC dialogue (the sim owns the cursor), triggers and the quest
 * runtime. Everything changes only through commands and this tick's events. Pure.
 */

/** What a chest gives when opened (content/loot.ts ChestDef, as SimWorld keeps it). */
export interface ChestContents {
  items: { item: string; count: number }[];
  sprouts?: number;
  masteryXp?: number;
}

export interface RpgCtx {
  now: number;
  entities: readonly Entity[];
  events: SimEvent[];
  world: WorldState;
  rng: RngState;
  /** Spawns a pickup entity (SimWorld owns ids). */
  spawnPickup(pos: Vec3, pickup: NonNullable<Entity['pickup']>): void;
  /** A dungeon's room is sealed on a fight: its shrine gives no rest until it is won or lost. */
  noRest?: boolean;
}

// ---------------------------------------------------------------- progress and derived stats

/**
 * A new save's progress. A class (content/classes.ts) picks the starting weapon and bags, and swaps the
 * spells it learns: the Soldier's gun takes the Arcane Bolt's place, and Pepe knows both.
 */
export function newProgress(spells: SpellId[], cls: ClassId = 'wizard'): Progress {
  const def = classOf(cls);
  const known = classSpells(def.id, spells);
  const inventory: Record<string, number> = { [def.startWeapon]: 1, [STARTING_GEAR.robe]: 1 };
  for (const item of def.startItems) inventory[item] = 1;
  const p: Progress = {
    level: 1, xp: 0, skills: noSkills(), points: 0, sprouts: 0,
    equipment: { staff: def.startWeapon, robe: STARTING_GEAR.robe, charm: STARTING_GEAR.charm },
    weapons: [def.startWeapon, null, null, null],
    activeWeaponSlot: 0,
    guns: [],
    ammo: defaultAmmo(),
    abilities: defaultAbilities(),
    dungeonProgress: {},
    inventory,
    spells: known, attuned: known.slice(0, ATTUNE_SLOTS), loadout: defaultLoadout(known), tonics: { charges: TONIC.charges, max: TONIC.charges },
    quests: {}, tracked: null, lastShrine: null, discoveredShrines: [], dialogue: null, shop: null, atShrine: null,
    relics: emptyRelics(),
  };
  // The Wizard's save stays exactly as it was before classes (no field), so its replays don't move.
  if (def.id !== 'wizard') p.class = def.id;
  return p;
}

/** The class a progress was made for. */
export const classOfProgress = (p: Progress | undefined): ClassId => p?.class ?? 'wizard';

/** A full set of ammo reserves: Logistics makes them bigger. */
export function fullAmmo(p: Progress): NonNullable<Progress['ammo']> {
  const k = computeClassModifiers(p.class, p.skills).ammoCapacityMult;
  const a = defaultAmmo();
  for (const t of Object.keys(a) as (keyof typeof a)[]) a[t] = Math.round(a[t] * k);
  return a;
}

export const charmOf = (p: Progress) => (p.equipment.charm ? ITEMS[p.equipment.charm]?.charm : undefined);
export const staffOf = (p: Progress) => ITEMS[p.equipment.staff]?.staff ?? ITEMS[classOf(p.class).startWeapon]?.staff ?? ITEMS[STARTING_GEAR.staff].staff!;
/** The gun in the weapon slot, if it is one. */

/** Re-derive max HP/stamina/mana, defense and tonic charges from level, skills and gear. */
export function recompute(e: Entity): void {
  const p = e.progress;
  const v = e.vitals;
  const c = e.combat;
  if (!p || !v || !c) return;
  const above = p.level - 1;
  const sk = p.skills;
  const mods = computeClassModifiers(p.class, sk);
  const baseHp = PLAYER_STATS.hp + GROWTH.hpPerLevel * above + SKILL_EFFECT.defenseHp * sk.defense;
  const hpMax = Math.round(baseHp * mods.maxHpMult);
  const stMax = PLAYER_STATS.stamina + GROWTH.staminaPerLevel * above + SKILL_EFFECT.staminaMax * sk.stamina;
  const mpMax = Math.round((PLAYER_STATS.mana + GROWTH.manaPerLevel * above + SKILL_EFFECT.focusMana * sk.focus) * masteryManaMult(p));
  // Growing a maximum grows the current value with it (a level-up feels like one). The dead stay at 0.
  if (c.action?.kind !== 'dead') v.hp = Math.min(hpMax, v.hp + Math.max(0, hpMax - v.hpMax));
  v.stamina = Math.min(stMax, v.stamina + Math.max(0, stMax - v.staminaMax));
  v.mana = Math.min(mpMax, v.mana + Math.max(0, mpMax - v.manaMax));
  v.hpMax = hpMax;
  v.staminaMax = stMax;
  v.manaMax = mpMax;
  const robe = ITEMS[p.equipment.robe]?.robe ?? { physical: 0, arcane: 0 };
  const charm = charmOf(p);
  const vit = sk.defense * SKILL_EFFECT.defense;
  const k = charm?.defense ?? 1;
  c.defense = { physical: Math.round((robe.physical + vit) * k), arcane: Math.round((robe.arcane + vit) * k) };
  c.level = p.level;
  const max = TONIC.charges + (charm?.tonicCharges ?? 0) + (p.inventory.tonic_upgrade ? 1 : 0);
  resizeTonics(p.tonics, max);
}

/**
 * A charge comes and goes with the maximum. One taken from an empty flask is owed and paid back first
 * when the maximum grows: otherwise taking a Second Wind off and on again would refill it for free.
 */
function resizeTonics(t: Progress['tonics'], max: number): void {
  const grew = max - t.max;
  const taken = Math.min(t.charges, Math.max(0, -grew));
  const paid = Math.min(t.owed ?? 0, Math.max(0, grew));
  const owed = (t.owed ?? 0) - paid + Math.max(0, -grew) - taken;
  t.charges += Math.max(0, grew) - paid - taken;
  t.max = max;
  if (owed > 0) t.owed = owed;
  else delete t.owed;
}

/** Rest or respawn: a full flask, nothing owed. */
export function refillTonics(t: Progress['tonics']): void {
  t.charges = t.max;
  delete t.owed;
}

export function grantXp(ctx: RpgCtx, e: Entity, amount: number): void {
  const p = e.progress;
  if (!p || amount <= 0) return;
  p.xp += amount;
  ctx.events.push({ type: 'xp', entity: e.id, amount, total: p.xp });
  while (p.level < LEVEL_CAP && p.xp >= xpForLevel(p.level + 1)) {
    p.level++;
    p.points += SKILL_POINTS_PER_LEVEL;
    ctx.events.push({ type: 'levelUp', entity: e.id, level: p.level, points: SKILL_POINTS_PER_LEVEL });
  }
  recompute(e);
}

export function giveItem(ctx: RpgCtx, e: Entity, given: string, count = 1): boolean {
  if (isKeepsake(given)) return grantKeepsake(ctx, e, given);
  const p = e.progress!;
  // A gun class is handed the gun beside an epic staff instead of the staff (content/classes.ts).
  const item = classOf(p.class).weapon === 'gun' ? (STAFF_TO_GUN[given] ?? given) : given;
  const def = ITEMS[item];
  if (!def) return false;
  const kinds = Object.keys(p.inventory).filter((k) => p.inventory[k] > 0).length;
  if (!p.inventory[item] && kinds >= INVENTORY_CAP) {
    ctx.events.push({ type: 'refused', entity: e.id, action: 'give', reason: 'Your bags are full.' });
    return false;
  }
  p.inventory[item] = (p.inventory[item] ?? 0) + count;
  ctx.events.push({ type: 'itemGained', entity: e.id, item, count });
  if (item === 'tonic_upgrade') recompute(e);
  return true;
}

function addSprouts(ctx: RpgCtx, e: Entity, amount: number): void {
  const p = e.progress!;
  p.sprouts += amount;
  ctx.events.push({ type: 'currency', entity: e.id, amount, total: p.sprouts });
}

// ---------------------------------------------------------------- conditions and effects

export function checkCondition(c: Condition, p: Progress, world: WorldState): boolean {
  if ('not' in c) return !checkCondition(c.not, p, world);
  if ('quest' in c) {
    const q = p.quests[c.quest];
    const status = q?.status ?? (QUESTS[c.quest]?.prereq?.every((x) => checkCondition(x, p, world)) === false ? 'locked' : 'available');
    if (status !== c.status) return false;
    return c.step === undefined || q?.step === c.step;
  }
  if ('flag' in c) return c.value === undefined ? (world.flags[c.flag] ?? 0) !== 0 : world.flags[c.flag] === c.value;
  if ('level' in c) return p.level >= c.level;
  if ('questDone' in c) return p.quests[c.questDone]?.status === 'complete';
  if ('classWeapon' in c) return classOf(p.class).weapon === c.classWeapon;
  // Keepsakes live on relics.owned, not in the bag. A bonus line that asks hasItem still sees one.
  const bag = p.inventory[c.hasItem] ?? 0;
  const kept = p.relics?.owned.includes(c.hasItem) ? 1 : 0;
  return Math.max(bag, kept) >= (c.count ?? 1);
}

export const checkAll = (cs: readonly Condition[] | undefined, p: Progress, world: WorldState) => !cs || cs.every((c) => checkCondition(c, p, world));

export function applyEffects(ctx: RpgCtx, e: Entity, effects: readonly Effect[] | undefined): void {
  const p = e.progress!;
  for (const fx of effects ?? []) {
    if ('give' in fx) giveItem(ctx, e, fx.give, fx.count ?? 1);
    else if ('xp' in fx) grantXp(ctx, e, fx.xp);
    else if ('learnSpell' in fx) {
      // The class decides what is learned (today every class learns the spell it is taught).
      const spell = classSpell(p.class, fx.learnSpell);
      if (spell && !p.spells.includes(spell)) {
        p.spells.push(spell);
        learnIntoLoadout(p, spell);
        ctx.events.push({ type: 'spellLearned', entity: e.id, spell });
      }
    } else if ('setFlag' in fx) ctx.world.flags[fx.setFlag] = fx.value ?? 1;
    else if ('startQuest' in fx) startQuest(ctx, e, fx.startQuest);
    else if ('currency' in fx) addSprouts(ctx, e, fx.currency);
    else if ('openShop' in fx) p.shop = fx.openShop;
    else if ('spawnUnique' in fx) ctx.world.flags[`unique:${fx.spawnUnique}`] = 1;
    else if ('openGate' in fx) {
      ctx.world.flags[`gate:${fx.openGate}`] = 1;
      ctx.events.push({ type: 'gateOpened', gate: fx.openGate });
    }
    else if ('skillPoints' in fx) grantSkillPoints(ctx, e, fx.skillPoints);
    else if ('masteryXp' in fx) grantMasteryXp({ events: ctx.events, world: ctx.world, recompute }, e, fx.masteryXp);
    else if ('masteryRank' in fx) grantMasteryRank({ events: ctx.events, world: ctx.world, recompute }, e, fx.masteryRank);
  }
}

// ---------------------------------------------------------------- quests

export function startQuest(ctx: RpgCtx, e: Entity, id: string): void {
  const p = e.progress!;
  const def = QUESTS[id];
  if (!def || p.quests[id]?.status === 'active' || p.quests[id]?.status === 'complete') return;
  p.quests[id] = { status: 'active', step: 0, progress: def.steps[0].objectives.map(() => 0) };
  // The quest you just took is the one you want to see.
  p.tracked = id;
  ctx.events.push({ type: 'questStarted', entity: e.id, quest: id });
}

/** Does talking to this NPC now lead to them handing over this quest? */
function offeredBy(npc: string, quest: string, p: Progress, world: WorldState): boolean {
  const graph = DIALOGUE[NPCS[npc]?.dialogue ?? npc];
  const first = graph?.entry.find((r) => checkAll(r.if, p, world))?.node;
  const starts = (fx: readonly Effect[] | undefined) => !!fx?.some((x) => 'startQuest' in x && x.startQuest === quest);
  const open = first ? [first] : [];
  const seen = new Set<string>();
  while (open.length) {
    const id = open.pop()!;
    const node = graph.nodes[id];
    if (seen.has(id) || !node) continue;
    seen.add(id);
    if (starts(node.do)) return true;
    if (node.next) open.push(node.next);
    for (const c of node.choices ?? []) {
      if (!checkAll(c.if, p, world)) continue;
      if (starts(c.do)) return true;
      if (c.next) open.push(c.next);
    }
  }
  return false;
}

/** Every quest not yet taken or finished that its giver would offer right now. */
export function questOffers(p: Progress, world: WorldState): QuestOffer[] {
  return Object.values(QUESTS).flatMap((q) => {
    const status = p.quests[q.id]?.status;
    if (status === 'active' || status === 'complete' || !checkAll(q.prereq, p, world)) return [];
    return offeredBy(q.giver, q.id, p, world) ? [{ quest: q.id, npc: q.giver }] : [];
  });
}

const target = (o: Objective) => (o.kind === 'kill' || o.kind === 'collect' || o.kind === 'feat' ? o.count : 1);

/** Match this tick's events against every active quest's current step; complete steps and quests. */
export function questTick(ctx: RpgCtx, e: Entity): void {
  const p = e.progress!;
  for (const [id, q] of Object.entries(p.quests)) {
    if (q.status !== 'active') continue;
    const def = QUESTS[id];
    // A completed step can complete the next on the same tick only through fresh events, so loop
    // while steps keep finishing (a collect step already satisfied by the inventory).
    for (let guard = 0; guard < def.steps.length && q.status === 'active'; guard++) {
      const step = def.steps[q.step];
      let changed = false;
      step.objectives.forEach((o, i) => {
        const before = q.progress[i];
        q.progress[i] = Math.min(target(o), before + countFor(o, ctx.events, e, ctx.entities));
        if (o.kind === 'collect') q.progress[i] = Math.min(target(o), p.inventory[o.item] ?? 0);
        // What the world already remembers counts, so doing things out of order never soft-locks a
        // quest: a chest opened or an object used before the quest, a unique killed before it.
        if (o.kind === 'interact' && ((ctx.world.flags[usedFlag(o.object)] ?? 0) !== 0 || ctx.world.openedChests.includes(o.object))) q.progress[i] = 1;
        if (o.kind === 'kill' && ctx.world.killedUniques.includes(o.tag)) q.progress[i] = o.count;
        if (q.progress[i] !== before) changed = true;
      });
      if (changed) ctx.events.push({ type: 'questProgress', entity: e.id, quest: id, step: q.step, progress: [...q.progress] });
      if (!step.objectives.every((o, i) => q.progress[i] >= target(o))) break;
      // Step done.
      for (const o of step.objectives) if (o.kind === 'collect' && o.consume) p.inventory[o.item] = Math.max(0, (p.inventory[o.item] ?? 0) - o.count);
      applyEffects(ctx, e, step.onComplete);
      q.step++;
      if (q.step >= def.steps.length) {
        q.status = 'complete';
        q.progress = [];
        if (p.tracked === id) p.tracked = Object.entries(p.quests).find(([k, s]) => k !== id && s.status === 'active')?.[0] ?? null;
        ctx.events.push({ type: 'questComplete', entity: e.id, quest: id });
        applyEffects(ctx, e, def.rewards);
      } else {
        q.progress = def.steps[q.step].objectives.map(() => 0);
        ctx.events.push({ type: 'questStep', entity: e.id, quest: id, step: q.step });
      }
    }
  }
  grantFlagKeepsakes(ctx, e, ctx.world.flags);
}

const foeIs = (entities: readonly Entity[], id: number, tag: string) => {
  const foe = entities.find((x) => x.id === id);
  const def = foe?.brain ? ENEMIES[foe.brain.def] : undefined;
  return !!def && (def.id === tag || !!def.tags?.includes(tag));
};

export function countFor(o: Objective, events: readonly SimEvent[], e: Entity, entities: readonly Entity[]): number {
  let n = 0;
  for (const ev of events) {
    switch (o.kind) {
      case 'kill':
        if (ev.type === 'death' && ev.killer === e.id) {
          const dead = entities.find((x) => x.id === ev.entity);
          const def = dead?.brain ? ENEMIES[dead.brain.def] : undefined;
          // A boss placed again elsewhere under its own name is not the one its quest is about (docs' D-3).
          const another = !!def?.boss && dead!.brain!.unique !== undefined && dead!.brain!.unique !== def.id;
          if (def && ((def.id === o.tag && !another) || def.tags?.includes(o.tag))) n++;
        }
        break;
      case 'feat':
        if (o.feat === 'heavyHit' && ev.type === 'hit' && ev.attacker === e.id && ev.heavy) n++;
        else if (o.feat === 'perfectDodge' && ev.type === 'dodgePerfect' && ev.entity === e.id && (!o.against || foeIs(entities, ev.attacker, o.against))) n++;
        else if (o.feat === 'parry' && ev.type === 'parry' && ev.target === e.id) n++;
        else if (o.feat === 'reflectKill' && ev.type === 'hit' && ev.reflected && ev.attacker === e.id && (!o.against || foeIs(entities, ev.target, o.against)) && (!o.sourceMove || ev.sourceMove === o.sourceMove)) {
          const fatal = events.some((d) => d.type === 'death' && d.entity === ev.target && d.killer === e.id);
          if (!o.fatal || fatal) n++;
        }
        break;
      case 'talk':
        if (ev.type === 'talk' && ev.entity === e.id && ev.npc === o.npc && (!o.node || ev.node === o.node)) n++;
        break;
      case 'reach':
        if (ev.type === 'trigger' && ev.entity === e.id && ev.trigger === o.trigger) n++;
        break;
      case 'interact':
        if (ev.type === 'interact' && ev.entity === e.id && ev.object === o.object) n++;
        break;
      case 'sleep':
        if (ev.type === 'dreamStart' && ev.entity === e.id && ev.shrine === o.shrine) n++;
        break;
      case 'collect':
        break;
    }
  }
  return n;
}

// ---------------------------------------------------------------- interaction, dialogue, menus

const REACH = { npc: 2.6, shrine: 3, chest: 2.4, object: 2.4, portal: 2.4, mount: MOUNT.reach } as const;
const FRONT = (80 * Math.PI) / 180;

/** The nearest NPC, shrine or unopened chest within reach and roughly in front of the player. */
export function interactTarget(player: Entity, entities: readonly Entity[]): { e: Entity; id: string; kind: 'npc' | 'mount' | InteractKind; name: string } | null {
  // Getting on or off, or flying: nothing to talk to, and no getting down in mid-air.
  if (player.riding && (player.riding.state !== 'riding' || player.riding.flight)) return null;
  let best: { e: Entity; id: string; kind: 'npc' | 'mount' | InteractKind; name: string } | null = null;
  let bestD = Infinity;
  for (const e of entities) {
    if (e.offLayer) continue;
    let kind: 'npc' | 'mount' | InteractKind;
    let id: string;
    let name: string;
    if (e.npc) {
      kind = 'npc';
      id = e.npc.id;
      name = NPCS[id]?.name ?? id;
    } else if (e.mount) {
      if (e.mount.rider !== null || player.riding) continue;
      kind = 'mount';
      id = MOUNT.id;
      name = `Ride ${MOUNT.name}`;
    } else if (e.interactable && !(e.interactable.kind !== 'shrine' && e.interactable.used)) {
      // Behind an illusion: only while the Seer's Eye shows it (systems/finding.ts).
      if (e.interactable.hidden && !e.interactable.revealed) continue;
      // A rider must never travel: teleport only cancels a mount in progress, and the bull follows.
      if (e.interactable.kind === 'portal' && player.riding) continue;
      kind = e.interactable.kind;
      id = e.interactable.id;
      name = kind === 'shrine' ? shrineName(id)
        : kind === 'portal' ? (ROOTDEEP_PORTALS[id]?.verb ?? (DUNGEON_PORTAL_BY_PORTAL_ID[id] ? `Enter ${DUNGEON_PORTAL_BY_PORTAL_ID[id].name}` : 'Enter'))
          : kind === 'object' ? `${OBJECTS[id]?.verb ?? 'Use'} ${OBJECTS[id]?.name ?? id}`
            : 'Old chest';
    } else continue;
    const d = flatDist(player.tf.pos, e.tf.pos);
    // An object can stand on top of its prop (the beacon, about 4 m above the ground around it).
    if (d > REACH[kind] || Math.abs(player.tf.pos.y - e.tf.pos.y) > (kind === 'object' ? 6 : 2.5)) continue;
    if (d > 0.8 && angleTo(player.tf.pos, player.tf.yaw, e.tf.pos) > FRONT) continue;
    if (d < bestD && !(best?.kind === 'portal' && kind === 'mount')) {
      bestD = d;
      best = { e, id, kind, name };
    } else if (kind === 'portal' && best?.kind === 'mount') {
      // An open mouth you are already standing in beats the bull, even when the bull is nearer.
      // Mounts spawn first, so a tie used to keep "Ride Pepe Bull".
      bestD = d;
      best = { e, id, kind, name };
    }
  }
  // In the saddle with nothing else in reach, the same button gets you down.
  if (!best && player.riding) {
    const bull = entities.find((x) => x.id === player.riding!.mount);
    if (bull) return { e: bull, id: MOUNT.id, kind: 'mount', name: 'Dismount' };
  }
  return best;
}

export const shrineName = (id: string) =>
  ({
    shrine_first_light: 'Shrine of First Light', shrine_watchtower: 'Watchtower Shrine', shrine_quarry_gate: 'Quarry Gate Shrine',
    shrine_rootdeep_lantern: 'Lantern Hall Shrine', shrine_rootdeep_crossing: 'Crossing Shrine',
  })[id] ?? SHRINE_TITLES[id] ?? DUNGEON_PORTAL_BY_PORTAL_ID[id]?.fastTravel.label ?? 'Shrine';

/** The available choices on a node (conditions checked), with their index into node.choices. */
export function availableChoices(node: DialogueNode, p: Progress, world: WorldState): { index: number; text: string }[] {
  return (node.choices ?? []).flatMap((c, index) => (checkAll(c.if, p, world) ? [{ index, text: c.text }] : []));
}

function enterNode(ctx: RpgCtx, e: Entity, npc: string, nodeId: string | undefined): void {
  const p = e.progress!;
  const graph = DIALOGUE[NPCS[npc]?.dialogue ?? npc];
  const node = nodeId ? graph?.nodes[nodeId] : undefined;
  if (!graph || !node) {
    p.dialogue = null;
    ctx.events.push({ type: 'dialogueEnd', entity: e.id, npc });
    return;
  }
  p.dialogue = { npc, node: nodeId! };
  ctx.events.push({ type: 'talk', entity: e.id, npc, node: nodeId! });
  applyEffects(ctx, e, node.do);
}

export function startTalk(ctx: RpgCtx, e: Entity, npc: string): void {
  const p = e.progress!;
  const graph = DIALOGUE[NPCS[npc]?.dialogue ?? npc];
  if (!graph) return;
  const entry = graph.entry.find((r) => checkAll(r.if, p, ctx.world));
  ctx.events.push({ type: 'interact', entity: e.id, object: npc, kind: 'npc' });
  enterNode(ctx, e, npc, entry?.node);
}

function choose(ctx: RpgCtx, e: Entity, choice: number): void {
  const p = e.progress!;
  if (!p.dialogue) return;
  const { npc, node: nodeId } = p.dialogue;
  const node = DIALOGUE[NPCS[npc]?.dialogue ?? npc]?.nodes[nodeId];
  if (!node) {
    p.dialogue = null;
    return;
  }
  if (node.choices?.length) {
    const c = node.choices[choice];
    // A forbidden or missing choice is refused (a client can't pick what its conditions hide).
    if (!c || !checkAll(c.if, p, ctx.world)) {
      ctx.events.push({ type: 'refused', entity: e.id, action: 'dialogueChoose', reason: 'That choice is not available.' });
      return;
    }
    applyEffects(ctx, e, c.do);
    enterNode(ctx, e, npc, c.next);
  } else enterNode(ctx, e, npc, node.next);
}

/** A one-line note the first time a shrine, chest, or object is touched. It does not open a menu. */
function sayNotice(ctx: RpgCtx, e: Entity, id: string): void {
  const flag = noticeFlag(id);
  if (ctx.world.flags[flag]) return;
  const text = inspectLine(id, ctx.world.flags);
  if (!text) return;
  ctx.world.flags[flag] = 1;
  ctx.events.push({ type: 'notice', entity: e.id, text });
}

function openChest(ctx: RpgCtx, e: Entity, chest: Entity, contents: ChestContents | undefined): void {
  const ia = chest.interactable!;
  // A chest's contents are fixed and given once: with no room for them, it stays shut.
  const p = e.progress!;
  const held = Object.keys(p.inventory).filter((k) => p.inventory[k] > 0);
  const newKinds = new Set((contents?.items ?? []).map((i) => i.item).filter((i) => !(p.inventory[i] > 0)));
  if (held.length + newKinds.size > INVENTORY_CAP) {
    ctx.events.push({ type: 'refused', entity: e.id, action: 'interact', reason: 'Your bags are full.' });
    return;
  }
  ia.used = true;
  ia.openedAt = ctx.now;
  if (!ctx.world.openedChests.includes(ia.id)) ctx.world.openedChests.push(ia.id);
  ctx.events.push({ type: 'interact', entity: e.id, object: ia.id, kind: 'chest' });
  sayNotice(ctx, e, ia.id);
  for (const it of contents?.items ?? []) giveItem(ctx, e, it.item, it.count);
  if (contents?.sprouts) addSprouts(ctx, e, contents.sprouts);
  if (contents?.masteryXp) grantMasteryXp({ events: ctx.events, world: ctx.world, recompute }, e, contents.masteryXp);
  const relics = ['relic_mill', 'relic_rootarch', 'relic_beanstalk'];
  if (relics.includes(ia.id) && relics.every((id) => ctx.world.openedChests.includes(id))) {
    ctx.events.push({ type: 'cue', cue: 'beanstalkReveal', hook: 'relic_beanstalk', pos: { ...chest.tf.pos } });
  }
}

/** Step through a cave mouth or dungeon portal: remember discovery, and emit portalTravel. */
function usePortal(ctx: RpgCtx, e: Entity, portal: Entity): void {
  const ia = portal.interactable;
  if (!ia) return;
  if (refuseDreamTravel(ctx.events, e, 'portal')) return;
  const dp = DUNGEON_PORTAL_BY_PORTAL_ID[ia.id];
  if (dp) {
    ctx.world.flags[dp.fastTravel.discoverFlag] = 1;
    if (e.progress && !e.progress.discoveredShrines.includes(dp.id)) e.progress.discoveredShrines.push(dp.id);
    ctx.events.push({ type: 'interact', entity: e.id, object: ia.id, kind: 'portal' });
    ctx.events.push({ type: 'portalTravel', entity: e.id, portal: dp.id, to: `dungeon:${dp.dungeonId}` });
    return;
  }
  const def = ROOTDEEP_PORTALS[ia.id];
  if (!def) return;
  ctx.world.flags[portalOpenFlag(def.key)] = 1;
  ctx.events.push({ type: 'interact', entity: e.id, object: ia.id, kind: 'portal' });
  ctx.events.push({ type: 'portalTravel', entity: e.id, portal: def.id, to: def.to });
}

/** Use a one-use world object (M4): it stays used (a world flag) and applies its effects. */
function useObject(ctx: RpgCtx, e: Entity, obj: Entity): void {
  const ia = obj.interactable!;
  const def = OBJECTS[ia.id];
  if (def && !checkAll(def.requires, e.progress!, ctx.world)) {
    ctx.events.push({ type: 'refused', entity: e.id, action: 'interact', reason: def.refusal ?? "You can't use that yet." });
    return;
  }
  // In a dream a reality check answers with its dream line, and an anchor steadies you (systems/dream.ts).
  if (e.dream && def?.dreamAnchor) return holdAnchor(ctx.events, e, obj, ctx.world.flags);
  if (e.dream && def?.dreamNode) {
    ctx.events.push({ type: 'interact', entity: e.id, object: ia.id, kind: 'object' });
    return enterNode(ctx, e, ia.id, def.dreamNode);
  }
  ia.used = true;
  ctx.world.flags[usedFlag(ia.id)] = 1;
  ctx.events.push({ type: 'interact', entity: e.id, object: ia.id, kind: 'object' });
  sayNotice(ctx, e, ia.id);
  applyEffects(ctx, e, OBJECTS[ia.id]?.effects);
  if (ia.id === 'mill_lever') {
    ctx.world.flags[SEAL_HOOK] = 1;
    ctx.events.push({ type: 'cue', cue: 'sealDrop', hook: 'tinubu_seal', pos: { ...obj.tf.pos } });
  } else if (ia.id === 'mill_lens') {
    ctx.world.flags[LENS_PREVIEW_FLAG] = ctx.now + LENS_PREVIEW_TICKS;
  } else if (ia.id === 'drake_bait_post') {
    ctx.events.push({ type: 'cue', cue: 'distantRoar', pos: { ...obj.tf.pos } });
  }
}

/**
 * Interact presses, potion presses and menu intents for one player. `chests` maps a chest id to
 * its contents. Returns true while the player is in a menu or talking (their gameplay input is
 * ignored this tick).
 */
export function playerRpg(ctx: RpgCtx, e: Entity, pressed: number, ui: readonly UiAction[], chests: ReadonlyMap<string, ChestContents>, held = 0): boolean {
  const p = e.progress!;
  const dead = e.combat?.action?.kind === 'dead';
  for (const a of ui) {
    switch (a.kind) {
      case 'dialogueChoose':
        // The dead don't talk or trade: the menu closes with the respawn.
        if (!dead) choose(ctx, e, a.choice);
        break;
      case 'buy':
        if (dead) ctx.events.push({ type: 'refused', entity: e.id, action: 'buy', reason: "You can't buy that now." });
        else buy(ctx, e, a.merchant, a.item);
        break;
      case 'equip':
        equip(ctx, e, a.item);
        break;
      case 'selectWeaponSlot': {
        if (!Number.isFinite(a.slot)) break;
        const slot = Math.max(0, Math.min(3, Math.floor(a.slot)));
        const bar = p.weapons ?? [p.equipment.staff, null, null, null];
        p.weapons = bar;
        p.activeWeaponSlot = slot;
        const chosen = bar[slot];
        if (chosen && ITEMS[chosen]?.kind === 'staff' && (p.inventory[chosen] ?? 0) > 0) {
          p.equipment.staff = chosen;
          recompute(e);
        }
        break;
      }
      case 'equipWeaponSlot': {
        if (gearLocked(e, ctx.now)) {
          ctx.events.push({ type: 'refused', entity: e.id, action: 'equip', reason: "You can't change gear in combat." });
          break;
        }
        if (!Number.isFinite(a.slot)) break;
        const slot = Math.max(0, Math.min(3, Math.floor(a.slot)));
        const bar = p.weapons ? [...p.weapons] : [p.equipment.staff, null, null, null];
        if (a.weaponId === null) {
          bar[slot] = null;
        } else if (ITEMS[a.weaponId]?.kind === 'staff' && (p.inventory[a.weaponId] ?? 0) > 0) {
          bar[slot] = a.weaponId;
        }
        p.weapons = bar;
        if (slot === (p.activeWeaponSlot ?? 0) && bar[slot]) {
          p.equipment.staff = bar[slot]!;
          recompute(e);
        }
        break;
      }
      case 'equipSpell':
        equipSpell(ctx, e, a.slot, a.spell);
        break;
      case 'attuneSpell':
        attuneSpell(ctx, e, a.spell, a.on);
        break;
      case 'spendSkill':
        spendSkill(ctx, e, a.skill);
        break;
      case 'respecSkills':
        respecSkills(ctx, e);
        break;
      case 'rest':
        // A shrine's rest doesn't raise the dead: the respawn does.
        if (dead) ctx.events.push({ type: 'refused', entity: e.id, action: 'rest', reason: "You can't rest now." });
        else if (ctx.noRest) ctx.events.push({ type: 'refused', entity: e.id, action: 'rest', reason: "You can't rest in the middle of a fight." });
        else if (p.atShrine) rest(ctx, e, p.atShrine);
        break;
      case 'godMode':
        setGod(ctx.events, e, a.on);
        break;
      case 'fastTravel':
        fastTravel(ctx, e, a.shrine);
        break;
      case 'godWarp':
        godWarp(ctx, e, a.x, a.z);
        break;
      case 'waystone':
        useWaystone(ctx, e);
        break;
      case 'closeMenu':
        p.shop = null;
        p.atShrine = null;
        delete p.phone;
        if (p.dialogue) {
          ctx.events.push({ type: 'dialogueEnd', entity: e.id, npc: p.dialogue.npc });
          p.dialogue = null;
        }
        break;
      case 'track':
        if (p.quests[a.quest]?.status === 'active') p.tracked = a.quest;
        break;
      case 'equipRelic':
        equipRelic(ctx, e, a.item, a.socket);
        break;
      case 'clearRelic':
        clearRelic(ctx, e, a.socket);
        break;
      case 'equipTotem':
        equipTotem(ctx, e, a.item);
        break;
      case 'installPart':
        installPart(ctx, e, a.item);
        break;
    }
  }
  const busy = !!(p.dialogue || p.shop || p.atShrine || p.phone);
  if (dead || busy) return busy;

  if (pressed & BTN.interact) {
    const t = interactTarget(e, ctx.entities);
    if (t?.kind === 'npc') startTalk(ctx, e, t.id);
    else if (t?.kind === 'chest') openChest(ctx, e, t.e, chests.get(t.id));
    else if (t?.kind === 'object') useObject(ctx, e, t.e);
    else if (t?.kind === 'portal') usePortal(ctx, e, t.e);
    else if (t?.kind === 'mount') (e.riding ? startDismount : startMount)(ctx.events, e, t.e);
    else if (t?.kind === 'shrine') {
      if (!p.discoveredShrines.includes(t.id)) p.discoveredShrines.push(t.id);
      p.atShrine = t.id;
      ctx.events.push({ type: 'interact', entity: e.id, object: t.id, kind: 'shrine' });
      sayNotice(ctx, e, t.id);
      if (t.id === 'shrine_first_light') ctx.world.flags['wake.shrine.noticed'] = 1;
    }
  }
  // The Brick Phone in hand: Light attack opens it instead of swinging (the tick goes idle below).
  if ((pressed & BTN.light) && !p.dialogue && !p.shop && !p.atShrine) openPhone(ctx, e);
  holdTotem(ctx, e, (held & BTN.interact) !== 0, !!(p.dialogue || p.shop || p.atShrine || p.phone) || !!interactTarget(e, ctx.entities));
  if ((pressed & BTN.potion) && !e.combat?.action && !p.phone) drinkTonic(ctx, e);
  return !!(p.dialogue || p.shop || p.atShrine || p.phone);
}

function drinkTonic(ctx: RpgCtx, e: Entity): void {
  const p = e.progress!;
  if (p.tonics.charges <= 0) {
    ctx.events.push({ type: 'refused', entity: e.id, action: 'potion', reason: 'No tonics left. Rest at a shrine.' });
    return;
  }
  p.tonics.charges--;
  e.combat!.action = { kind: 'drink', t: 0, healPerTick: (e.vitals!.hpMax * TONIC.heal) / TONIC.healTicks };
  ctx.events.push({ type: 'drink', entity: e.id, charges: p.tonics.charges });
}

/** Rest: full health, mana and tonics, this shrine becomes the respawn point. */
export function rest(ctx: RpgCtx, e: Entity, shrine: string): void {
  const p = e.progress!;
  const v = e.vitals!;
  v.hp = v.hpMax;
  v.mana = v.manaMax;
  v.stamina = v.staminaMax;
  refillTonics(p.tonics);
  p.ammo = fullAmmo(p);
  p.lastShrine = shrine;
  if (!p.discoveredShrines.includes(shrine)) p.discoveredShrines.push(shrine);
  delete e.statuses;
  onShrineRest(e, ctx.now);
  ctx.events.push({ type: 'shrineRest', entity: e.id, shrine });
  // Resting at a shrine also counts as interacting with it (the test quest's last step).
  ctx.events.push({ type: 'interact', entity: e.id, object: shrine, kind: 'shrine' });
}

/** One Jetpack part from the bags onto the Jetpack you own, out of combat, up to the part's max. */
function installPart(ctx: RpgCtx, e: Entity, item: string): void {
  const p = e.progress!;
  const refuse = (reason: string): void => {
    ctx.events.push({ type: 'refused', entity: e.id, action: 'installPart', reason });
  };
  const def = isJetPart(item) ? JET_PARTS[item] : undefined;
  if (!def || !(p.inventory[item] > 0)) return refuse("You don't have that.");
  if (!Object.keys(p.inventory).some((id) => p.inventory[id] > 0 && isJetpack(id))) return refuse('You need a Jetpack to put it on.');
  const n = installed(p.jetParts, item);
  if (n >= def.max) return refuse(`The Jetpack has no room for another ${ITEMS[item].name}.`);
  if (gearLocked(e, ctx.now)) return refuse("You can't change gear in combat.");
  p.inventory[item]--;
  if (p.inventory[item] <= 0) delete p.inventory[item];
  p.jetParts = { ...p.jetParts, [item]: n + 1 };
  ctx.events.push({ type: 'jetPart', entity: e.id, item, count: n + 1 });
}

function equip(ctx: RpgCtx, e: Entity, item: string): void {
  const p = e.progress!;
  const def = ITEMS[item];
  if (!def || !(p.inventory[item] > 0) || (def.kind !== 'staff' && def.kind !== 'robe' && def.kind !== 'charm')) {
    ctx.events.push({ type: 'refused', entity: e.id, action: 'equip', reason: "You don't have that." });
    return;
  }
  if (def.kind === 'staff' && !canWield(p.class, def)) {
    const reason = classOf(p.class).weapon === 'gun' ? 'You fight with a gun, not a staff.' : "A wizard doesn't use guns.";
    ctx.events.push({ type: 'refused', entity: e.id, action: 'equip', reason });
    return;
  }
  // Gear changes only out of combat, or at a shrine (expansion plan §1.1).
  if (gearLocked(e, ctx.now)) {
    ctx.events.push({ type: 'refused', entity: e.id, action: 'equip', reason: "You can't change gear in combat." });
    return;
  }
  const slot = def.kind as Slot;
  // Toggling a charm off: equipping the one already worn removes it.
  if (slot === 'charm' && p.equipment.charm === item) p.equipment.charm = null;
  else p.equipment[slot] = item as never;
  if (slot === 'staff') {
    const active = p.activeWeaponSlot ?? 0;
    const bar = p.weapons ?? [item, null, null, null];
    bar[active] = item;
    p.weapons = bar;
    p.activeWeaponSlot = active;
  }
  recompute(e);
  ctx.events.push({ type: 'equip', entity: e.id, item, slot });
}

function buy(ctx: RpgCtx, e: Entity, merchant: string, item: string): void {
  const p = e.progress!;
  const m = MERCHANTS[merchant];
  const refuse = (reason: string): void => {
    ctx.events.push({ type: 'refused', entity: e.id, action: 'buy', reason });
  };
  if (!m || p.shop !== merchant) return refuse('That shop is not open.');
  const stock = m.stock[item] ?? 0;
  const key = `bought:${merchant}:${item}`;
  const sold = ctx.world.flags[key] ?? 0;
  if (sold >= stock) return refuse('Sold out.');
  const flag = m.after?.[item];
  if (flag && !ctx.world.flags[flag]) return refuse('Not for sale yet.');
  const price = merchantPrice(merchant, item);
  if (price === undefined) return refuse('Not for sale.');
  const level = m.minLevel?.[item] ?? 0;
  if (p.level < level) return refuse(`Reach level ${level} first.`);
  if (p.sprouts < price) return refuse('Not enough Sprouts.');
  const teaches = ITEMS[item]?.teaches;
  if (teaches && p.spells.includes(teaches)) return refuse('You already know that spell.');
  if (teaches) applyEffects(ctx, e, [{ learnSpell: teaches }]);
  else if (!giveItem(ctx, e, item, 1)) return;
  p.sprouts -= price;
  ctx.world.flags[key] = sold + 1;
  ctx.events.push({ type: 'bought', entity: e.id, merchant, item, price });
}

// ---------------------------------------------------------------- loot, pickups, triggers

const PICKUP_LIFE = 60 * 60;
const PICKUP_RADIUS = 1.3;

/** Freestyle Finisher: a kill with a different weapon type than the hit before pays a little of everything. */
function finisherBurst(ctx: RpgCtx, killer: Entity, dead: Entity): void {
  const run = killer.combat?.perk;
  if (!run?.finished?.includes(dead.id)) return;
  run.finished = run.finished.filter((id) => id !== dead.id);
  if (run.finished.length === 0) delete run.finished;
  const p = killer.progress!, v = killer.vitals!, burst = PERK.finisher;
  addSprouts(ctx, killer, burst.sprouts);
  v.stamina = Math.min(v.staminaMax, v.stamina + burst.stamina);
  const full = fullAmmo(p);
  const ammo = (p.ammo ??= defaultAmmo());
  for (const t of Object.keys(full) as (keyof typeof full)[]) ammo[t] = Math.max(ammo[t], Math.min(full[t], ammo[t] + Math.ceil(full[t] * burst.ammo)));
}

/** Drops for a kill (rng stream `loot`), XP to the killer. */
export function onKill(ctx: RpgCtx, killer: Entity, dead: Entity): void {
  const def = dead.brain ? ENEMIES[dead.brain.def] : undefined;
  if (!def || !killer.progress) return;
  finisherBurst(ctx, killer, dead);
  grantXp(ctx, killer, Math.round(def.xp * affixXp(dead)));
  const table = DROPS[def.id];
  if (!table) return;
  const at = (k: number) => ({ x: dead.tf.pos.x + Math.cos(k * 2.1) * 0.6, y: dead.tf.pos.y + 0.3, z: dead.tf.pos.z + Math.sin(k * 2.1) * 0.6 });
  ctx.spawnPickup(at(0), { kind: 'sprouts', amount: rngRange(ctx.rng, table.sprouts[0], table.sprouts[1]), life: PICKUP_LIFE });
  if (rngNext(ctx.rng) < table.heartChance) ctx.spawnPickup(at(1), { kind: 'heart', amount: 1, life: PICKUP_LIFE });
  let k = 2;
  // A carrier's pumpkin leaves with them. Knocking it off earlier already cleared `carry`.
  if (dead.brain?.carry) {
    ctx.spawnPickup(at(k++), { kind: 'item', item: dead.brain.carry, amount: 1, life: PICKUP_LIFE });
    dead.brain.carry = undefined;
  }
  // A spell kill is one rule everywhere (ENM-07): the killing hit is the killer's, and a spell (as Mastery counts it).
  const deathAt = ctx.events.findIndex((ev) => ev.type === 'death' && ev.entity === dead.id);
  const bySpell = deathAt >= 0 && spellKill(ctx.events, deathAt);
  for (const it of table.items ?? []) {
    // Gear is found once: a piece you own doesn't drop again. The roll still happens, so the loot stream stays in step.
    const owned = !ITEMS[it.item]?.stacks && (killer.progress.inventory[it.item] ?? 0) > 0;
    const allowed = !it.when || (it.when === 'spell' && bySpell) || (it.when === 'stagger' && !!dead.brain?.wasStaggered);
    // Collected once per place: a camp's `dropOnce` item drops while its key is untaken and none lies waiting. Same roll either way.
    const dropKey = it.dropOnce && dead.brain?.camp ? `${dead.brain.camp}:${it.item}` : undefined;
    const spent = !!dropKey && dropTaken(ctx, killer.progress, dropKey);
    if (rngNext(ctx.rng) < (allowed ? it.chance : it.otherwise ?? 0) && !owned && !spent) {
      ctx.spawnPickup(at(k++), { kind: 'item', item: it.item, amount: 1, life: PICKUP_LIFE, ...(dropKey ? { dropKey } : {}) });
    }
  }
}

/**
 * A `dropOnce` key is spent once the player has taken its drop, or while that drop lies on the ground
 * (one that fades untaken is owed again).
 */
function dropTaken(ctx: RpgCtx, p: Progress, key: string): boolean {
  return (p.dropsTaken ?? []).includes(key) || ctx.entities.some((e) => e.pickup?.dropKey === key);
}

/** Walk over a pickup to take it; old ones fade. Returns the ids to remove. */
export function pickups(ctx: RpgCtx): number[] {
  const gone: number[] = [];
  const players = ctx.entities.filter((e) => e.progress && e.combat?.action?.kind !== 'dead');
  for (const e of ctx.entities) {
    const pk = e.pickup;
    if (!pk) continue;
    const who = players.find((p) => flatDist(p.tf.pos, e.tf.pos) <= PICKUP_RADIUS && Math.abs(p.tf.pos.y - e.tf.pos.y) < 2);
    if (who) {
      if (pk.kind === 'sprouts') addSprouts(ctx, who, pk.amount);
      else if (pk.kind === 'heart') who.vitals!.hp = Math.min(who.vitals!.hpMax, who.vitals!.hp + who.vitals!.hpMax * HEART_HEAL);
      else if (pk.item && !giveItem(ctx, who, pk.item, pk.amount)) continue;
      if (pk.dropKey && !who.progress!.dropsTaken?.includes(pk.dropKey)) (who.progress!.dropsTaken ??= []).push(pk.dropKey);
      ctx.events.push({ type: 'pickup', entity: who.id, kind: pk.kind, item: pk.item, amount: pk.amount });
      gone.push(e.id);
    } else if (--pk.life <= 0) gone.push(e.id);
  }
  return gone;
}

/** An active quest's current step still asks the player to reach this volume. */
function awaitsTrigger(p: Progress, trigger: string): boolean {
  return Object.entries(p.quests).some(([id, q]) =>
    q.status === 'active' && QUESTS[id].steps[q.step].objectives.some((o, i) => o.kind === 'reach' && o.trigger === trigger && q.progress[i] < 1));
}

/**
 * Trigger volumes: an event when a player enters (not every tick while inside), or while they stand
 * in one a quest step has just come to ask for: walking out and back in is no objective.
 */
export function triggers(ctx: RpgCtx, list: readonly { id: string; pos: [number, number, number]; radius: number; halfHeight?: number }[], inside: Set<string>): void {
  for (const e of ctx.entities) {
    if (!e.progress) continue;
    for (const t of list) {
      const key = `${e.id}:${t.id}`;
      // A vertical cylinder: height only counts when the trigger says so (M4 volumes sit on terrain).
      const inNow = Math.hypot(e.tf.pos.x - t.pos[0], e.tf.pos.z - t.pos[2]) <= t.radius && (t.halfHeight === undefined || Math.abs(e.tf.pos.y - t.pos[1]) < t.halfHeight);
      if (inNow && (!inside.has(key) || awaitsTrigger(e.progress, t.id))) {
        inside.add(key);
        ctx.events.push({ type: 'trigger', entity: e.id, trigger: t.id });
      } else if (!inNow) inside.delete(key);
    }
  }
}

/** Spells the player may cast (learned ones only). */
export const knowsSpell = (e: Entity, spell: SpellId) => !e.progress || e.progress.spells.includes(spell);

export const ALL_SPELLS = Object.keys(SPELLS) as SpellId[];
