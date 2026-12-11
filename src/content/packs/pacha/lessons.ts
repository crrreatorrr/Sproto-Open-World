/**
 * "The Ropes of Magic" (expansion plan §6.5, §6.10): the Grand Wizard's five lessons at the
 * Spellcourt. Each is a Sigil Construct, a practice dummy `immune` to every hit and status except
 * its lesson's answer (EnemyDef.sigil, sim/combat/sigils.ts). Broken, it drops its sigil.
 *
 * - Light: only Arcane Bolt (aim and mana).
 * - Embers: only fire, and its Burn ticking.
 * - Frost: freeze it, then shatter it with a heavy blow.
 * - Storms: only Chain Zap; the quest puts three side by side (chains).
 * - Weaving: only a spell cast straight after a melee hit (a woven cast).
 *
 * The quest that spawns them (`spawnUnique`) and asks for each sigil (`collect`) comes with Pacha's
 * quests (P5). Pure data; only `import type` from the registries. Ids are the placeholder assets'
 * (`itm_sigil_<lesson>`, content/expansionAssets.ts).
 */
import type { EnemyDef, SigilLesson } from '../../enemies';
import type { ItemDef } from '../../items';
import type { DropTable } from '../../loot';
import type { SpellElement } from '../../spells';

type Status = 'burn' | 'chill' | 'shock';

/** Each lesson: its name, the construct's colour, its health, and the statuses its answer needs. */
const LESSONS: readonly { lesson: SigilLesson; name: string; color: number; hp: number; statuses: Partial<Record<Status, 'normal' | 'weak'>> }[] = [
  { lesson: 'light', name: 'Light', color: 0x7ff4ff, hp: 60, statuses: {} },
  { lesson: 'embers', name: 'Embers', color: 0xff8a2a, hp: 60, statuses: { burn: 'normal' } },
  // Chill-weak: one Frost Nova (2 stacks, +1 for the weakness) freezes it.
  { lesson: 'frost', name: 'Frost', color: 0xbfe8ff, hp: 40, statuses: { chill: 'weak' } },
  { lesson: 'storms', name: 'Storms', color: 0xfff27a, hp: 40, statuses: { shock: 'normal' } },
  { lesson: 'weaving', name: 'Weaving', color: 0xc070ff, hp: 50, statuses: {} },
];

/** The Sigil Construct of a lesson. */
export const sigilConstruct = (lesson: SigilLesson): string => `sigil_construct_${lesson}`;
/** The sigil it drops. */
export const sigilItem = (lesson: SigilLesson): string => `itm_sigil_${lesson}`;

export const PACHA_LESSON_ENEMIES: Record<string, EnemyDef> = Object.fromEntries(LESSONS.map((l): [string, EnemyDef] => {
  const id = sigilConstruct(l.lesson);
  return [id, {
    id, name: `Sigil Construct of ${l.name}`, model: 'placeholder', placeholder: { shape: 'crystal', color: l.color, glow: l.color },
    sigil: l.lesson, dummy: 'passive', breakable: true, hp: l.hp, poise: 40, elite: false, xp: 10,
    body: { radius: 0.5, height: 1.9 }, defense: { physical: 0, arcane: 0 },
    profile: {
      damage: { physical: 'immune', arcane: 'immune' },
      status: { burn: l.statuses.burn ?? 'immune', chill: l.statuses.chill ?? 'immune', shock: l.statuses.shock ?? 'immune' },
    },
    level: 10, moveSpeed: 0, turnRate: Math.PI / 2, staggerTicks: 50, aggroRange: 14, leashRange: 999, respawnTicks: 600, moves: [],
  }];
}));

/** Constructs are neutral: no element to read off the chart. */
export const PACHA_LESSON_ELEMENTS: Record<string, SpellElement | null> = Object.fromEntries(LESSONS.map((l) => [sigilConstruct(l.lesson), null]));

export const PACHA_LESSON_DROPS: Record<string, DropTable> = Object.fromEntries(LESSONS.map((l): [string, DropTable] => [
  sigilConstruct(l.lesson), { sprouts: [0, 0], heartChance: 0, items: [{ item: sigilItem(l.lesson), chance: 1 }] },
]));

export const PACHA_LESSON_ITEMS: Record<string, ItemDef> = Object.fromEntries(LESSONS.map((l): [string, ItemDef] => {
  const id = sigilItem(l.lesson);
  return [id, { id, name: `Sigil of ${l.name}`, kind: 'quest', rarity: 'rare', blurb: `The Grand Wizard's lesson of ${l.name.toLowerCase()}, learned.` }];
}));
