import { describe, expect, it } from 'vitest';
import { ITEMS } from '../../src/content/items';
import { noSkills, xpForLevel, xpToNext } from '../../src/content/progression';
import { padGlyph } from '../../src/input/Gamepad';
import type { Progress } from '../../src/sim/entity';
import {
  GUN_BLOCK_HINT, compassOffset, gearCompare, gunBlockHint, questOrigin, readyText, skillGain, swapCooldown, headingTo, interactLabel, inventoryGroups, levelProgress, objectiveLines, plural, questLog, shopStock, relicHint, trackedQuest, wrapAngle,
} from '../../src/ui/rpgText';

function progress(over: Partial<Progress> = {}): Progress {
  return {
    level: 1, xp: 0, skills: noSkills(), points: 0, sprouts: 0,
    equipment: { staff: 'staff_sproto', robe: 'robe_apprentice', charm: null }, inventory: {}, spells: ['bolt'], attuned: ['bolt'], loadout: ['bolt', null, null, null],
    tonics: { charges: 3, max: 3 }, quests: {}, tracked: null, lastShrine: null, discoveredShrines: [], dialogue: null, shop: null, atShrine: null,
    ...over,
  };
}

describe('XP bar', () => {
  it('fills through the current level and caps at 30', () => {
    expect(levelProgress(1, 0)).toMatchObject({ frac: 0, into: 0, need: 60 });
    expect(levelProgress(1, 30).frac).toBeCloseTo(0.5);
    const l3 = xpForLevel(3);
    expect(levelProgress(3, l3 + xpToNext(3) / 4).frac).toBeCloseTo(0.25, 2);
    expect(levelProgress(10, 99999)).toMatchObject({ capped: false });
    expect(levelProgress(15, 99999)).toMatchObject({ capped: false });
    expect(levelProgress(30, 999999)).toMatchObject({ frac: 1, capped: true });
  });
});

describe('quest tracker text', () => {
  it('counts kills and items, hides lone yes/no objectives', () => {
    expect(objectiveLines([{ kind: 'kill', tag: 'dummy_straw', count: 3 }], [1])).toEqual([{ text: 'Straw Dummies 1/3', done: false }]);
    expect(objectiveLines([{ kind: 'reach', trigger: 'training_yard' }], [0])).toEqual([]);
    expect(objectiveLines([{ kind: 'collect', item: 'sprout_seed', count: 1 }, { kind: 'talk', npc: 'elder_pepe' }], [1, 0])).toEqual([
      { text: 'Sprout Seed 1/1', done: true },
      { text: 'Talk to Elder Pepe', done: false },
    ]);
    // Progress never reads past the goal.
    expect(objectiveLines([{ kind: 'kill', tag: 'grunt', count: 8 }], [9])[0].text).toBe('Sprout Grunts 8/8');
  });

  it('pluralizes plainly', () => {
    expect(plural('Straw Dummy', 3)).toBe('Straw Dummies');
    expect(plural('Grunt', 2)).toBe('Grunts');
    expect(plural('Grunt', 1)).toBe('Grunt');
  });

  it('tracks the tracked quest, else the first active one; the log puts active first', () => {
    const p = progress({ quests: { q_wake_up: { status: 'active', step: 1, progress: [2] } } });
    const t = trackedQuest(p)!;
    expect(t.title).toBe('Wake Up, Sproto');
    expect(t.step).toBe('Break three straw dummies.');
    expect(t.lines[0].text).toBe('Straw Dummies 2/3');
    expect(t.marker).toBe('training_yard');
    expect(trackedQuest(progress({ tracked: 'q_wake_up', quests: { q_wake_up: { status: 'complete', step: 5, progress: [] } } }))).toBeNull();
    const log = questLog(progress({ quests: { q_wake_up: { status: 'complete', step: 5, progress: [] } } }));
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ status: 'complete', step: 'Complete', marker: null });
  });
});

describe('compass', () => {
  it('wraps angles into (-π, π]', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-Math.PI / 2)).toBeCloseTo(-Math.PI / 2);
  });

  it('north is +z; east sits to the right when facing north, as the camera shows it', () => {
    const o = { x: 0, z: 0 };
    expect(headingTo(o, { x: 0, z: 10 })).toBeCloseTo(0);
    // Facing +z (yaw 0) the camera's right is −x, so −x is east.
    expect(headingTo(o, { x: -10, z: 0 })).toBeCloseTo(Math.PI / 2);
    expect(compassOffset(0, Math.PI / 2)).toBeCloseTo(Math.PI / 2);
    // Turning right lowers yaw: a quarter turn right faces east, putting north on the left.
    expect(compassOffset(-Math.PI / 2, 0)).toBeCloseTo(-Math.PI / 2);
    // A marker straight ahead whatever the facing.
    const yaw = 0.7;
    const ahead = { x: Math.sin(yaw) * 5, z: Math.cos(yaw) * 5 };
    expect(compassOffset(yaw, headingTo(o, ahead))).toBeCloseTo(0);
  });
});

describe('prompts, level-up, shop, inventory', () => {
  it('words the interact prompt by kind', () => {
    expect(interactLabel('npc', 'Elder Pepe')).toBe('Talk to Elder Pepe');
    expect(interactLabel('shrine', 'Shrine of First Light')).toBe('Rest at Shrine of First Light');
    expect(interactLabel('chest', 'Old Chest')).toBe('Open Old Chest');
  });

  it('says what a skill rank buys', () => {
    expect(skillGain('defense')).toBe('+1 defense, +10 health');
    expect(skillGain('attack')).toBe('+4% melee damage');
    expect(skillGain('spellPower')).toBe('+4% spell damage');
    expect(skillGain('focus')).toBe('+5 mana, +3% mana regen');
  });

  it('words cooldowns and the swap cooldown the sim will apply', () => {
    expect(readyText(0)).toBe('Ready');
    expect(readyText(61)).toBe('Ready in 2 s');
    expect(swapCooldown('bolt', 0, false)).toBe(180);
    expect(swapCooldown('frostNova', 0, false)).toBe(480);
    expect(swapCooldown('blast', 500, false)).toBe(500);
    expect(swapCooldown('blast', 40, true)).toBe(40);
  });

  it('compares gear against what is worn (green up, red down)', () => {
    expect(gearCompare(ITEMS.staff_moonward, ITEMS.staff_sproto)).toEqual([
      { label: 'Damage', delta: -2, text: '−2' },
      { label: 'Spell power', delta: 0.35, text: '+0.35' },
    ]);
    expect(gearCompare(ITEMS.robe_warden, ITEMS.robe_apprentice).map((d) => d.delta)).toEqual([8, 4]);
    expect(gearCompare(ITEMS.charm_quick_step, undefined)).toEqual([]);
  });

  // QA PLAY-04: the Toy Sniper read "Damage −2" against the Toy MG, from their melee swings.
  it('compares two guns by what they shoot, every pellet and the fire rate, and calls the swing Melee', () => {
    const text = (a: string, b: string) => gearCompare(ITEMS[a], ITEMS[b]).map((d) => `${d.label} ${d.text}`);
    expect(text('gun_sniper', 'gun_mg')).toEqual(['Shot damage +57', 'Shots/s −7.8', 'Melee −2', 'Spell power +0.05']);
    // Nine pellets of 5.
    expect(text('gun_shotgun', 'gun_mg').slice(0, 2)).toEqual(['Shot damage +39', 'Shots/s −7.2']);
    // Against a staff there is no shot to compare: only the swing, by its name.
    expect(text('gun_mg', 'staff_sproto')[0]).toMatch(/^Melee /);
    expect(text('staff_sproto', 'gun_mg')[0]).toMatch(/^Melee /);
  });

  it('takes bought items out of the stock', () => {
    const s = shopStock('merchant_village', { 'bought:merchant_village:staff_nobu': 1 });
    expect(s.find((l) => l.item.id === 'staff_nobu')).toMatchObject({ left: 0, price: 120 });
    expect(s.find((l) => l.item.id === 'charm_quick_step')).toMatchObject({ left: 1, price: 80 });
    expect(shopStock('nobody', {})).toEqual([]);
  });

  it('shows a Weapon Box gun at the box\'s price (OW-002)', () => {
    const s = shopStock('weapon_box_sproutvale', {});
    expect(s.find((l) => l.item.id === 'gun_shotgun')).toMatchObject({ left: 1, price: 120 });
    expect(s.find((l) => l.item.id === 'gun_handgun')).toMatchObject({ left: 1, price: 70 });
  });

  it('groups owned items, counting equipped gear', () => {
    const g = inventoryGroups(progress({ inventory: { charm_iron_root: 1, sprout_seed: 2 } }));
    expect(g.map((x) => x.kind)).toEqual(['staff', 'robe', 'charm', 'quest']);
    expect(g[0].items[0]).toMatchObject({ equipped: true, count: 1 });
    expect(g[3].items[0]).toMatchObject({ count: 2 });
  });

  it('lists Jetpack parts in their own group, and keeps one listed once every one is installed', () => {
    const g = inventoryGroups(progress({ inventory: { charm_jetpack: 1, jet_fuel_cell: 2 }, jetParts: { jet_fuel_cell: 1, jet_fuel_purifier: 5 } }));
    const parts = g.find((x) => x.kind === 'part')!;
    expect(g.map((x) => x.kind)).toEqual(['staff', 'robe', 'charm', 'part']);
    expect(parts.items.map((x) => [x.item.id, x.count])).toEqual([['jet_fuel_cell', 2], ['jet_fuel_purifier', 0]]);
  });
});

// QST-11: a finished quest's row read "Complete" twice, and never said where the quest came from.
describe('a finished quest in the log', () => {
  it('names who gave it and where they are', () => {
    const at: Record<string, { x: number; z: number }> = { elder_pepe: { x: 256, z: 60 }, pip: { x: 758, z: 250 }, echo_of_pip: { x: 5500, z: 140 } };
    const locate = (id: string) => at[id] ?? null;
    expect(questOrigin('q_wake_up', locate)).toBe('Given by Elder Pepe in Sproutvale');
    expect(questOrigin('q_bellmere_pips_purse', locate)).toBe('Given by Pip in Bellmere');
    expect(questOrigin('q_pips_echo', locate)).toBe('Given by the Echo of Pip in Pacha');
    // A giver who can't be located is still named.
    expect(questOrigin('q_relics', () => null)).toBe('Given by Collector Pepe');
  });
});

// QST-10: the parry drill gave a gun class no sign that a gun can't block.
describe('block pressed with a gun in hand', () => {
  it('says a gun cannot block while a quest is waiting on a parry, and not otherwise', () => {
    const drill = progress({ quests: { q_watchtower: { status: 'active', step: 0, progress: [0] } } });
    expect(gunBlockHint(drill)).toBe(GUN_BLOCK_HINT);
    expect(GUN_BLOCK_HINT).toMatch(/staff/);
    expect(gunBlockHint(progress({ quests: { q_watchtower: { status: 'active', step: 1, progress: [0] } } }))).toBeNull();
    expect(gunBlockHint(progress())).toBeNull();
  });
});

describe('where to wear the first relic', () => {
  it('names the button of the device in hand', () => {
    expect(relicHint('kbm', 'xbox')).toBe('Wear it on the Relics tab (I opens the menu).');
    expect(relicHint('gamepad', 'xbox')).toBe(`Wear it on the Relics tab (${padGlyph('back', 'xbox')} opens the menu).`);
    expect(relicHint('gamepad', 'playstation')).not.toBe(relicHint('gamepad', 'xbox'));
    expect(relicHint('touch', 'xbox')).toBe('To wear it, tap Menu, then Relics.');
  });
});
