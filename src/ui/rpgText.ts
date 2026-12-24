/**
 * The RPG HUD's and menus' words and numbers, worked out from sim state and content data (plan §5):
 * the XP bar, the quest tracker's lines, the compass bearings, interact prompts, what a skill rank
 * buys, gear comparisons, spell cooldowns and the merchant's remaining stock. Pure (no DOM, no three.js), so tests/ui covers it.
 */
import { DREAM_KEY_SHRINES } from '../content/dream';
import { DUNGEON_LIST, DUNGEON_OF_SHRINE } from '../content/dungeons/catalog';
import type { DungeonShrineDef } from '../content/dungeons/types';
import { ENEMIES } from '../content/enemies';
import { isJetpack, ITEMS, type ItemDef, type ItemKind } from '../content/items';
import { installed, isJetPart, JET_PARTS, jetpackStats } from '../content/jetpack';
import { MERCHANTS, merchantPrice } from '../content/loot';
import { STAFF_TRAITS, staffTrait } from '../content/packs/c2';
import { PACHA_TRAITS } from '../content/pachaTraits';
import { SHRINE_TITLES } from '../content/packs/shrines';
import { NPCS } from '../content/npcs';
import { OBJECTS } from '../content/objects';
import { MASTERY_MAX_RANK, MASTERY_XP, inPacha } from '../content/mastery';
import { LEVEL_CAP, SKILL_EFFECT, xpForLevel, xpToNext, type SkillId } from '../content/progression';
import { SPELL_BASE, SPELLS, SWAP_MIN_COOLDOWN, type SpellId } from '../content/spells';
import { TICK_HZ } from '../content/tuning';
import { REGIONS, regionAt } from '../content/world/regions';
import { zoneAt, zoneReachable } from '../content/world/zones';
import { keepsakeForQuest } from '../content/relics';
import { QUESTS, type Objective, type QuestDef, type QuestOffer, type QuestState } from '../content/quests';
import { KEYS, PAD } from '../input/bindings';
import type { InputDevice, PadStyle } from '../input/Gamepad';
import { promptLabel } from '../input/glyphs';
import type { Progress } from '../sim/entity';

/** Where the player stands on the way to the next level: 0..1 of this level's XP, and the numbers. */
export function levelProgress(level: number, xp: number): { frac: number; into: number; need: number; capped: boolean } {
  if (level >= LEVEL_CAP) return { frac: 1, into: 0, need: 0, capped: true };
  const need = xpToNext(level);
  const into = Math.max(0, xp - xpForLevel(level));
  return { frac: Math.min(1, into / Math.max(1, need)), into, need, capped: false };
}

/**
 * The Skills tab's Magic Mastery badge (expansion plan §6.4), beside the level: the rank, the XP to the
 * next one, and the Magic-only points still to spend. A progress without `mastery` is rank 1.
 */
export function masteryBadge(p: Readonly<Progress>): { rank: number; points: number; text: string } {
  const m = p.mastery ?? { rank: 1, xp: 0, points: 0 };
  const next = m.rank < MASTERY_MAX_RANK ? `${m.xp - MASTERY_XP[m.rank - 1]} / ${MASTERY_XP[m.rank] - MASTERY_XP[m.rank - 1]} XP` : 'highest rank';
  const pts = m.points > 0 ? ` · ${m.points} Magic ${m.points === 1 ? 'point' : 'points'}` : '';
  return { rank: m.rank, points: m.points, text: `Level ${p.level} · Magic Mastery ${m.rank} (${next})${pts}` };
}

/**
 * The shrine menu's Waystone row (expansion plan §6.6), or null without the Waystone: from Pacha it
 * goes back to the shrine you left from, from anywhere else to the Waking Glade.
 */
export function waystoneLabel(p: Readonly<Progress>, shrineAt: { x: number; z: number } | null): string | null {
  if (!Object.entries(p.inventory).some(([id, n]) => n > 0 && ITEMS[id]?.tool === 'waystone')) return null;
  if (shrineAt && inPacha(shrineAt.x, shrineAt.z)) return p.lastOverworldShrine ? `Waystone: back to ${shrineLabel(p.lastOverworldShrine)}` : 'Waystone';
  return 'Waystone: to the Waking Glade';
}

/** "Straw Dummy" → "Straw Dummies", "Grunt" → "Grunts" (English only; strings move to content with localization). */
export function plural(name: string, count: number): string {
  if (count === 1) return name;
  if (/[^aeiou]y$/i.test(name)) return `${name.slice(0, -1)}ies`;
  if (/(s|x|ch|sh)$/i.test(name)) return `${name}es`;
  return `${name}s`;
}

export interface ObjectiveLine {
  text: string;
  done: boolean;
}

/**
 * One line per objective of a step: counted ones ("Straw Dummies 1/3", "Sprout Seed 0/1") always,
 * the yes/no ones (talk, reach, interact) only when the step has several objectives — a lone one
 * is what the step's own text already says.
 */
export function objectiveLines(objectives: readonly Objective[], progress: readonly number[]): ObjectiveLine[] {
  const out: ObjectiveLine[] = [];
  const several = objectives.length > 1;
  objectives.forEach((o, i) => {
    const have = progress[i] ?? 0;
    switch (o.kind) {
      case 'kill': {
        const name = ENEMIES[o.tag]?.name ?? o.tag;
        out.push({ text: `${plural(name, o.count)} ${Math.min(have, o.count)}/${o.count}`, done: have >= o.count });
        return;
      }
      case 'collect': {
        const name = ITEMS[o.item]?.name ?? o.item;
        out.push({ text: `${o.count > 1 ? plural(name, o.count) : name} ${Math.min(have, o.count)}/${o.count}`, done: have >= o.count });
        return;
      }
      case 'talk':
        if (several) out.push({ text: `Talk to ${placeName(o.npc, o.label)}`, done: have >= 1 });
        return;
      case 'reach':
        if (several) out.push({ text: `Reach ${placeName(o.trigger, o.label)}`, done: have >= 1 });
        return;
      case 'interact':
        if (several) out.push({ text: placeName(o.object, o.label), done: have >= 1 });
        return;
      case 'sleep':
        if (several) out.push({ text: `Sleep at ${placeName(o.shrine, o.label)}`, done: have >= 1 });
        return;
    }
  });
  return out;
}

/** `training_yard` → "the training yard": ids without a display name, said plainly. */
export function humanize(id: string): string {
  return `the ${id.replace(/_/g, ' ')}`;
}

const SHRINE_NAMES: Readonly<Record<string, string>> = {
  shrine_first_light: 'Shrine of First Light',
  shrine_rootdeep_lantern: 'Lantern Hall Shrine',
  shrine_rootdeep_crossing: 'Crossing Shrine',
};

const titleCase = (words: string) => words.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

/** "shrine_quarry_gate" → "Quarry Gate Shrine". */
export function shrineLabel(id: string): string {
  return SHRINE_NAMES[id] ?? SHRINE_TITLES[id] ?? `${titleCase(id.replace(/^shrine_/, ''))} Shrine`;
}

/** Shrines by region, in the regions' own order, each under its region's name ("The Maple Terraces"). */
export function shrineGroups<T extends { pos: readonly [number, number, number] }>(shrines: readonly T[]): { title: string; shrines: T[] }[] {
  return REGIONS.map((r) => ({
    title: r.name.replace(/^the /, 'The '),
    shrines: shrines.filter((s) => regionAt(s.pos[0], s.pos[2]).id === r.id),
  })).filter((g) => g.shrines.length > 0);
}

/** The shrines inside the Campaign Dungeons, one group a dungeon ("L01 · Sproto Landing"). Only god mode travels to them. */
export function dungeonShrineGroups(): { title: string; shrines: readonly DungeonShrineDef[] }[] {
  return DUNGEON_LIST.map((d) => ({ title: `${d.id} · ${d.name}`, shrines: d.shrines }));
}

/**
 * A place a quest sends you, by name: the objective's own label, else the NPC's or object's name,
 * else the shrine's, else the id said plainly ("thornwood_clearing" → "Thornwood clearing").
 */
export function placeName(id: string, label?: string): string {
  if (label) return label;
  const named = NPCS[id]?.name ?? OBJECTS[id]?.name;
  if (named) return named;
  if (id.startsWith('shrine_')) return shrineLabel(id);
  const plain = id.replace(/_/g, ' ');
  return plain.charAt(0).toUpperCase() + plain.slice(1);
}

export interface QuestLine {
  id: string;
  title: string;
  kind: QuestDef['kind'];
  status: QuestState['status'];
  /** The current step's text (the last step's on a complete quest), or ''. */
  step: string;
  lines: ObjectiveLine[];
  /** The current step's compass target, if any. */
  marker: string | null;
  /** A keepsake this quest awards. The clue stays with the Relics tab so the tracker stays small. */
  mark: { id: string } | null;
}

/** Where a step with no single place leads next: its first unfinished objective that has a location. */
function nextTarget(objectives: readonly Objective[], progress: readonly number[]): string | null {
  for (const [i, o] of objectives.entries()) {
    if ((progress[i] ?? 0) >= 1) continue;
    if (o.kind === 'interact') return o.object;
    if (o.kind === 'talk') return o.npc;
    if (o.kind === 'reach') return o.trigger;
    if (o.kind === 'sleep') return o.shrine;
  }
  return null;
}

/** A quest as the tracker and the log show it, or null for an unknown id or a quest not yet started. */
export function questLine(id: string, state: QuestState | undefined): QuestLine | null {
  const def = QUESTS[id];
  if (!def || !state || state.status === 'locked' || state.status === 'available') return null;
  const done = state.status === 'complete' || state.step >= def.steps.length;
  const step = def.steps[Math.min(state.step, def.steps.length - 1)];
  const prize = keepsakeForQuest(id);
  return {
    id,
    title: def.title,
    kind: def.kind,
    status: done ? 'complete' : state.status,
    step: done ? 'Complete' : (step?.text ?? ''),
    lines: done || !step ? [] : objectiveLines(step.objectives, state.progress),
    marker: done || !step || step.clue ? null : (step.marker ?? nextTarget(step.objectives, state.progress)),
    mark: prize && !done ? { id: prize.id } : null,
  };
}

export interface QuestStepLine {
  text: string;
  state: 'done' | 'current' | 'todo';
  /** The current step's objective lines; empty on the others. */
  lines: ObjectiveLine[];
}

/** Every step of a started quest, in order, for the map: done, the one you are on, and what comes after. */
export function questSteps(id: string, state: QuestState | undefined): QuestStepLine[] {
  const def = QUESTS[id];
  if (!def || !state || state.status === 'locked' || state.status === 'available') return [];
  const at = state.status === 'complete' ? def.steps.length : state.step;
  return def.steps.map((s, i) => ({
    text: s.text,
    state: i < at ? 'done' : i === at ? 'current' : 'todo',
    lines: i === at ? objectiveLines(s.objectives, state.progress) : [],
  }));
}

export interface QuestPlace {
  /** A content id `locate` knows (NPC, object, shrine, trigger). */
  id: string;
  name: string;
}

/**
 * Where the current step sends you, for the map: every objective still open that has a place (all
 * three relic chests, the miners not yet asked), else the step's marker (the field the Grunts are in).
 * Unlike the compass, a clue step shows its places here too.
 */
export function questPlaces(id: string, state: QuestState | undefined): QuestPlace[] {
  const def = QUESTS[id];
  if (!def || !state || state.status !== 'active') return [];
  const step = def.steps[state.step];
  if (!step) return [];
  const out: QuestPlace[] = [];
  const add = (pid: string, label?: string) => {
    if (!out.some((q) => q.id === pid)) out.push({ id: pid, name: placeName(pid, label) });
  };
  step.objectives.forEach((o, i) => {
    if ((state.progress[i] ?? 0) >= 1) return;
    if (o.kind === 'interact') add(o.object, o.label);
    else if (o.kind === 'talk') add(o.npc, o.label);
    else if (o.kind === 'reach') add(o.trigger, o.label);
    else if (o.kind === 'sleep') add(o.shrine, o.label);
  });
  if (!out.length && step.marker) add(step.marker);
  return out;
}

/** The tracked quest (or, with none tracked, the first active one), as the HUD tracker shows it. */
export function trackedQuest(p: Readonly<Progress>): QuestLine | null {
  const ids = p.tracked ? [p.tracked, ...Object.keys(p.quests)] : Object.keys(p.quests);
  for (const id of ids) {
    const q = questLine(id, p.quests[id]);
    if (q && q.status === 'active') return q;
  }
  return null;
}

/**
 * A finished quest's second line in the log, in place of a second "Complete" (QA QST-11): who gave
 * it, and the region they are in ("Given by Pip in Bellmere").
 */
export function questOrigin(id: string, locate: (id: string) => { x: number; z: number } | null): string {
  const giver = QUESTS[id]?.giver;
  if (!giver) return '';
  const who = (NPCS[giver]?.name ?? humanize(giver)).replace(/^The /, 'the ');
  const at = locate(giver);
  return at ? `Given by ${who} in ${regionAt(at.x, at.z).name}` : `Given by ${who}`;
}

/** The toast for block pressed with a gun in hand while a quest waits on a parry (QA QST-10). */
export const GUN_BLOCK_HINT = "A gun can't block. Take up a staff to block and parry.";

/**
 * `GUN_BLOCK_HINT` when one of the player's quests is waiting on a parry (the Watchtower's drill),
 * else null: with a gun in hand the block button is the gun's melee or the spell modifier, so
 * outside a parry step a toast would only get in the way.
 */
export function gunBlockHint(p: Readonly<Pick<Progress, 'quests'>>): string | null {
  for (const [id, q] of Object.entries(p.quests)) {
    if (q.status !== 'active') continue;
    const step = QUESTS[id]?.steps[q.step];
    if (step?.objectives.some((o, i) => o.kind === 'feat' && o.feat === 'parry' && (q.progress[i] ?? 0) < o.count)) return GUN_BLOCK_HINT;
  }
  return null;
}

/** The tracker's extra line on a dream step while the player is awake (QA QST-04). */
export const SLEEP_TO_DREAM = 'Sleep at a shrine to go back into the dream.';

/**
 * Whether sleeping at this shrine dreams (the sim's `sleepRefusal` decides; this agrees with it): a
 * key shrine while its key is carried, else any overworld shrine outside a Campaign Dungeon.
 */
export function shrineDreams(id: string, at: { x: number; z: number } | null, inventory: Readonly<Record<string, number>>): boolean {
  const key = DREAM_KEY_SHRINES[id];
  if (key) return (inventory[key] ?? 0) > 0;
  return !!at && zoneAt(at.x, at.z) === 'overworld' && !DUNGEON_OF_SHRINE[id];
}

/**
 * The tracker for a player who is awake on a dream step (one marked `dream`: its places exist only
 * in a dream). Woken by a reload or by Lucidity running out, the step's text stays, a line says to
 * sleep at a shrine, and the compass points at one: the key shrine an earlier step slept at (the Echo
 * Pit's dream is the only one that reaches its gate), else the nearest shrine found that dreams. A
 * clue step keeps its dark compass. Anything else is returned as it is.
 */
export function dreamDetour(
  line: QuestLine | null,
  p: Readonly<Pick<Progress, 'quests' | 'inventory' | 'discoveredShrines'>>,
  at: { dreaming: boolean; me: Readonly<{ x: number; z: number }>; locate: (id: string) => { x: number; z: number } | null },
): QuestLine | null {
  if (!line || at.dreaming || line.status !== 'active') return line;
  const def = QUESTS[line.id];
  const state = p.quests[line.id];
  if (!def || state?.status !== 'active') return line;
  const step = def.steps[state.step];
  if (!step?.dream) return line;
  let shrine: string | null = null;
  for (let i = state.step - 1; i >= 0 && !shrine; i--) {
    for (const o of def.steps[i].objectives) if (o.kind === 'sleep' && DREAM_KEY_SHRINES[o.shrine]) shrine = o.shrine;
  }
  if (!shrine) {
    let best = Infinity;
    for (const id of p.discoveredShrines) {
      const pos = at.locate(id);
      if (!pos || !shrineDreams(id, pos, p.inventory)) continue;
      const d = Math.hypot(pos.x - at.me.x, pos.z - at.me.z);
      if (d < best) {
        best = d;
        shrine = id;
      }
    }
  }
  return { ...line, lines: [{ text: SLEEP_TO_DREAM, done: false }, ...line.lines], marker: step.clue ? null : (shrine ?? line.marker) };
}

/** The quest "Find a quest" is leading to, as the tracker shows it until the player takes it. */
export function leadLine(lead: QuestOffer): QuestLine {
  const def = QUESTS[lead.quest];
  return { id: lead.quest, title: def.title, kind: def.kind, status: 'active', step: `Talk to ${NPCS[lead.npc]?.name ?? humanize(lead.npc)} to take this quest.`, lines: [], marker: lead.npc, mark: null };
}

/**
 * The offers whose giver the player can get to now (QA QST-03): none in Pacha before the Dreamgate
 * opens. A giver who can't be located is kept (it is never led to).
 */
export function reachableOffers(offers: readonly QuestOffer[], me: Readonly<{ x: number; z: number }>, locate: (id: string) => { x: number; z: number } | null, flags: Readonly<Record<string, number>>): QuestOffer[] {
  return offers.filter((o) => {
    const at = locate(o.npc);
    return !at || zoneReachable(at, me, flags);
  });
}

/**
 * The nearest quest on offer; asked again, the next nearest after the one being followed. Given the
 * world's flags, it skips givers the player can't get to yet (`reachableOffers`).
 */
export function nextLead(offers: readonly QuestOffer[], me: Readonly<{ x: number; z: number }>, locate: (id: string) => { x: number; z: number } | null, current: QuestOffer | null, flags?: Readonly<Record<string, number>>): QuestOffer | null {
  const away = (o: QuestOffer) => {
    const at = locate(o.npc);
    return at ? Math.hypot(at.x - me.x, at.z - me.z) : Infinity;
  };
  const near = (flags ? reachableOffers(offers, me, locate, flags) : offers).filter((o) => away(o) < Infinity).sort((a, b) => away(a) - away(b) || a.quest.localeCompare(b.quest));
  if (!near.length) return null;
  return near[(near.findIndex((o) => o.quest === current?.quest) + 1) % near.length];
}

/** Every started quest for the log: active first (main before side), then complete. */
export function questLog(p: Readonly<Progress>): QuestLine[] {
  const rank = (q: QuestLine) => (q.status === 'active' ? 0 : 2) + (q.kind === 'main' ? 0 : 1);
  return Object.keys(p.quests)
    .map((id) => questLine(id, p.quests[id]))
    .filter((q): q is QuestLine => q !== null)
    .sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
}

// --- Compass (plan §5: the tracked objective drives a compass-bar marker) ---------------------

/** Wrap an angle into (-π, π]. */
export function wrapAngle(a: number): number {
  const t = Math.PI * 2;
  let r = ((a % t) + t) % t;
  if (r > Math.PI) r -= t;
  return r;
}

/**
 * Compass headings, clockwise from north as the player sees them. North is +z (the training yard
 * is "north of the Elder" at higher z). The camera's yaw faces (sin yaw, cos yaw) and turning right
 * lowers yaw, so 90° clockwise of north — east — is −x on screen. (The plan's §6.1 area chart
 * draws x growing east, which is this world seen in a mirror; the compass follows what the player
 * sees, so turning right always sweeps N → E → S → W.)
 */
export const CARDINALS = [
  { label: 'N', heading: 0 },
  { label: 'NE', heading: Math.PI / 4 },
  { label: 'E', heading: Math.PI / 2 },
  { label: 'SE', heading: (3 * Math.PI) / 4 },
  { label: 'S', heading: Math.PI },
  { label: 'SW', heading: (-3 * Math.PI) / 4 },
  { label: 'W', heading: -Math.PI / 2 },
  { label: 'NW', heading: -Math.PI / 4 },
] as const;

/** The compass heading (clockwise from north) the camera faces. */
export const cameraHeading = (camYaw: number): number => wrapAngle(-camYaw);

/** The compass heading from `from` to `to` (world x/z). */
export const headingTo = (from: { x: number; z: number }, to: { x: number; z: number }): number => wrapAngle(-Math.atan2(to.x - from.x, to.z - from.z));

/** Where a heading sits on the bar: radians right (+) or left (−) of straight ahead, in (-π, π]. */
export const compassOffset = (camYaw: number, heading: number): number => wrapAngle(heading - cameraHeading(camYaw));

// --- Prompts, level-ups, the shop ---------------------------------------------------------------

/** The verb on the interact prompt ("[F] Talk to Elder Pepe"). */
export function interactLabel(kind: 'npc' | 'shrine' | 'chest' | 'object' | 'mount' | 'portal', name: string): string {
  switch (kind) {
    case 'mount':
    case 'object':
    case 'portal':
      // The sim names these with their verb ("Light Watchtower Beacon", "Slip through the hedge", "Dismount").
      return name;
    case 'npc':
      return `Talk to ${name}`;
    case 'shrine':
      return `Rest at ${name}`;
    case 'chest':
      return `Open ${name}`;
  }
}

/** Where to wear the first relic won, by the button that opens the menu on the device in hand. */
export function relicHint(device: InputDevice, style: PadStyle): string {
  if (device === 'touch') return 'To wear it, tap Menu, then Relics.';
  const key = promptLabel(device, style, KEYS.inventory, PAD.questLog);
  return key === '—' ? 'Wear it on the Relics tab.' : `Wear it on the Relics tab (${key} opens the menu).`;
}

/** What the sprint button does next in the saddle. */
export const gallopLabel = (galloping: boolean): string => (galloping ? 'Slow to a trot' : 'Gallop');

const pct = (f: number) => `${Math.round(f * 100)}%`;

/** What one rank of a skill gives (SKILL_EFFECT), for the Skills tab. */
export function skillGain(skill: SkillId): string {
  switch (skill) {
    case 'spellPower':
      return `+${pct(SKILL_EFFECT.spellPower)} spell damage`;
    case 'protection':
      return `+${pct(SKILL_EFFECT.protection)} protection spells (Frost Nova's push)`;
    case 'focus':
      return `+${SKILL_EFFECT.focusMana} mana, +${pct(SKILL_EFFECT.focusRegen)} mana regen`;
    case 'attack':
      return `+${pct(SKILL_EFFECT.attack)} melee damage`;
    case 'defense':
      return `+${SKILL_EFFECT.defense} defense, +${SKILL_EFFECT.defenseHp} health`;
    case 'stamina':
      return `+${SKILL_EFFECT.staminaMax} stamina`;
    case 'marksmanship':
      return `+${pct(SKILL_EFFECT.marksmanship)} gun damage and crit chance`;
    case 'handling':
      return `+${pct(SKILL_EFFECT.handling)} reload and fire rate`;
    case 'logistics':
      return `+${pct(SKILL_EFFECT.logistics)} max ammo capacity`;
  }
}

/** "Ready in 3 s" for a cooldown in ticks (rounded up), or "Ready". */
export function readyText(ticks: number): string {
  return ticks > 0 ? `Ready in ${Math.ceil(ticks / TICK_HZ)} s` : 'Ready';
}

/** The swap rule in one line, for the Powers tab. */
export const SWAP_RULE = `A power you swap in starts on cooldown (at least ${SWAP_MIN_COOLDOWN / TICK_HZ} s). Swaps at a shrine are free.`;

/** The cooldown a power would get if swapped in now (the sim's rule, shown before you pick it). */
export function swapCooldown(spell: SpellId, remaining: number, atShrine: boolean): number {
  return atShrine ? remaining : Math.max(remaining, Math.max(SPELLS[spell].cooldown, SWAP_MIN_COOLDOWN));
}

export interface GearDelta {
  label: string;
  /** Candidate minus equipped. */
  delta: number;
  /** Shown as "+2" or "×1.35". */
  text: string;
}

/** What one pull of a gun's trigger does (every pellet landing), and its pulls per second, as `itemStats` prints them. */
function gunShot(item: ItemDef): { bullet: number; pellets: number; damage: number; rate: number } | null {
  if (!item.gun || !item.staff) return null;
  const g = item.gun.shot;
  const bullet = Math.round(SPELL_BASE * item.staff.spellPower * g.mv);
  return { bullet, pellets: g.pellets, damage: bullet * g.pellets, rate: 60 / g.cooldown };
}

/**
 * A side-by-side compare of a weapon or robe against the one worn: each stat's change (green up, red
 * down). Two guns compare by what they shoot, damage and rate apart: a sniper's shot is not an MG's
 * (QA PLAY-04). A gun's `staff.damage` is only its swing, so it is called Melee.
 */
export function gearCompare(item: ItemDef, worn: ItemDef | undefined): GearDelta[] {
  const sign = (d: number, digits = 0) => `${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d).toFixed(digits)}`;
  if (item.staff) {
    const w = worn?.staff ?? { damage: 0, spellPower: 0 };
    const dd = item.staff.damage - w.damage;
    const ds = Math.round((item.staff.spellPower - w.spellPower) * 100) / 100;
    const shot = gunShot(item), was = worn ? gunShot(worn) : null;
    const guns: GearDelta[] = [];
    if (shot && was) {
      const dr = Math.round((shot.rate - was.rate) * 10) / 10;
      guns.push({ label: 'Shot damage', delta: shot.damage - was.damage, text: sign(shot.damage - was.damage) }, { label: 'Shots/s', delta: dr, text: sign(dr, 1) });
    }
    return [
      ...guns,
      { label: item.gun || worn?.gun ? 'Melee' : 'Damage', delta: dd, text: sign(dd) },
      { label: 'Spell power', delta: ds, text: sign(ds, 2) },
    ];
  }
  if (item.robe) {
    const w = worn?.robe ?? { physical: 0, arcane: 0 };
    const dp = item.robe.physical - w.physical, da = item.robe.arcane - w.arcane;
    return [
      { label: 'Physical', delta: dp, text: sign(dp) },
      { label: 'Arcane', delta: da, text: sign(da) },
    ];
  }
  return [];
}

export interface StockLine {
  item: ItemDef;
  price: number;
  /** How many the merchant still has. */
  left: number;
}

/**
 * The merchant's stock as the shop shows it: MERCHANTS' counts less what the world flags say was
 * bought (`bought:<merchant>:<item>`), and the item's price.
 */
export function shopStock(merchant: string, flags: Readonly<Record<string, number>>): StockLine[] {
  const m = MERCHANTS[merchant];
  if (!m) return [];
  return Object.entries(m.stock)
    .filter(([id]) => !m.after?.[id] || !!flags[m.after[id]])
    .map(([id, count]) => ({ item: ITEMS[id], price: merchantPrice(merchant, id) ?? 0, left: Math.max(0, count - (flags[`bought:${merchant}:${id}`] ?? 0)) }))
    .filter((l) => !!l.item);
}

export const KIND_NAMES: Record<ItemKind, string> = { staff: 'Weapons', robe: 'Robes', charm: 'Charms', part: 'Jetpack parts', consumable: 'Consumables', quest: 'Quest items' };
const KIND_ORDER: readonly ItemKind[] = ['staff', 'robe', 'charm', 'part', 'consumable', 'quest'];

/** Owned items by category (equipped gear counts as owned even if the inventory doesn't list it). */
export function inventoryGroups(p: Readonly<Progress>): { kind: ItemKind; items: { item: ItemDef; count: number; equipped: boolean }[] }[] {
  const counts = new Map<string, number>();
  for (const [id, n] of Object.entries(p.inventory)) if (n > 0) counts.set(id, n);
  for (const id of [p.equipment.staff, p.equipment.robe, p.equipment.charm]) if (id && !counts.has(id)) counts.set(id, 1);
  // A Jetpack part stays listed once every one is installed: its row says how many are on.
  for (const id of Object.keys(p.jetParts ?? {})) if (isJetPart(id) && installed(p.jetParts, id) > 0 && !counts.has(id)) counts.set(id, 0);
  const equipped = new Set([p.equipment.staff, p.equipment.robe, p.equipment.charm]);
  return KIND_ORDER.map((kind) => ({
    kind,
    items: [...counts]
      .map(([id, count]) => ({ item: ITEMS[id], count, equipped: equipped.has(id) }))
      .filter((x) => x.item?.kind === kind)
      .sort((a, b) => a.item.name.localeCompare(b.item.name)),
  })).filter((g) => g.items.length > 0);
}

/** Owns a Jetpack (worn or in the bags). */
export const ownsJetpack = (p: Readonly<Progress>): boolean => isJetpack(p.equipment.charm) || Object.keys(p.inventory).some((id) => p.inventory[id] > 0 && isJetpack(id));

/** The Jetpack's numbers with the parts installed, for the Gear tab. */
export function jetpackText(p: Readonly<Progress>): string {
  const s = jetpackStats(p.jetParts);
  const speed = Math.round((s.speed - 1) * 100);
  return `Fuel ${Number(s.fuelSeconds.toFixed(1))} s · Speed ${speed ? `+${speed}%` : 'base'} · Climb ${Number(s.maxRise.toFixed(1))} m/s`;
}

/** The parts on the Jetpack, for its row: "Fuel Cell 2/5 · Fuel Purifier 0/5". */
export function jetPartsText(p: Readonly<Progress>): string {
  return Object.values(JET_PARTS).map((d) => `${ITEMS[d.id]?.name ?? d.id} ${installed(p.jetParts, d.id)}/${d.max}`).join(' · ');
}

/** A mana cost as the menus show it: Moonward's discount leaves at most one decimal. */
export const costText = (cost: number): string => String(Math.round(cost * 10) / 10);

/** A staff's trait in words for the Gear tab, or null (the Sprout Staff, anything that isn't a staff). */
export function staffTraitText(item: ItemDef): string | null {
  const pacha = item.staff?.trait;
  if (pacha) return `${PACHA_TRAITS[pacha].name}: ${PACHA_TRAITS[pacha].text}`;
  const trait = staffTrait(item.id);
  return trait ? `${STAFF_TRAITS[trait].name}: ${STAFF_TRAITS[trait].text}` : null;
}

/** One line of an item's numbers for the inventory and the shop. */
export function itemStats(item: ItemDef): string {
  if (item.gun) {
    const g = item.gun.shot;
    const shot = gunShot(item)!.bullet;
    const rate = (60 / g.cooldown).toFixed(g.cooldown < 30 ? 0 : 1);
    return `Shot ${g.pellets > 1 ? `${g.pellets}×` : ''}${shot}${g.explodeRadius ? ' (splash)' : ''} · ${rate}/s · Melee ${item.staff!.damage}`;
  }
  if (item.staff) return `Damage ${item.staff.damage} · Spell power ×${item.staff.spellPower.toFixed(2)}`;
  if (item.robe) return `Defense ${item.robe.physical} physical · ${item.robe.arcane} arcane`;
  return '';
}
