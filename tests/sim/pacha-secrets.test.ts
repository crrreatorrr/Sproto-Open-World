import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leyFlag } from '../../src/content/finding';
import { findingToolItem } from '../../src/content/items';
import { OBJECTS } from '../../src/content/objects';
import {
  DREAMERS_CROOK, dreamCacheId, ECHO_CHARM, LEY_STONE_IDS, LIBRARY_PAGE, PAGE_CACHES, STARWEAVE_CHARMS, STARWEAVE_ROBE,
} from '../../src/content/packs/pacha/secrets';
import type { RegionContent } from '../../src/content/world/sproutvaleContent';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';
import { choose, interact, standBy, tick1, ui, village, VILLAGE_Y, type Village } from './m3Helpers';

/** One chest's placement, as `RegionContent` lists them. */
type ChestPlacement = RegionContent['chests'][number];

/**
 * Pacha's hidden-place quests, each played to its end by commands (P5b): "Ley Lines", "Lost Pages",
 * "Dream Secrets" and "Pip's Echo". Their real characters, stones, caches and bell, set out on the
 * flat village plateau (the content test, tests/content/pacha-secrets.test.ts, checks where they
 * really stand). The Dream Caches lose their layer here: dreaming has its own tests.
 */

const Y = VILLAGE_Y;
const REGIONS6 = ['sproutvale', 'bellmere', 'maple', 'willowrun', 'frostspine', 'veilfalls'] as const;
const realChest = (id: string): ChestPlacement => {
  const c = WORLD_CONTENT.chests.find((x) => x.id === id);
  if (!c) throw new Error(`no chest ${id}`);
  return c;
};

// P5a's first Ley Stone, for when its pack is not in yet: the same kind of object.
const OWN_LEY = !OBJECTS.ley_sproutvale_1;
beforeAll(() => {
  if (OWN_LEY) OBJECTS.ley_sproutvale_1 = { id: 'ley_sproutvale_1', name: 'Ley Stone', verb: 'Touch', model: 'prop_ley_stone', tag: 'ley' };
});
afterAll(() => {
  if (OWN_LEY) delete OBJECTS.ley_sproutvale_1;
});

/** Everything in rows 10 m apart across the plateau (x 200–310, z 10–110). */
function content(): RegionContent {
  const row = (z: number, ids: readonly string[]) => ids.map((id, i) => ({ id, pos: [200 + i * 10, Y, z] as [number, number, number], yaw: 0 }));
  const chests = (z: number, ids: readonly string[]): ChestPlacement[] => row(z, ids).map((p) => {
    const { layer: _layer, ...rest } = realChest(p.id);
    return { ...rest, pos: p.pos, yaw: 0 };
  });
  return {
    npcs: row(100, ['grand_wizard', 'fennel', 'granny_nod', 'pip', 'echo_of_pip']).map((p) => ({ ...p, npc: p.id })),
    shrines: [],
    chests: [...chests(40, PAGE_CACHES), ...chests(60, REGIONS6.map((r) => dreamCacheId(r)))],
    objects: [...row(15, LEY_STONE_IDS), ...row(80, ['pip_echo_bell'])],
    enemies: [],
    triggers: [],
  };
}

async function world(): Promise<Village> {
  return village({ content: content() });
}

/** Talk to `npc` to the end, taking the choice with this text when it is offered. Returns the nodes heard. */
function talk(v: Village, npc: string, take?: string): string[] {
  standBy(v.w, npc);
  tick1(v.w, interact());
  const heard: string[] = [];
  for (let i = 0; i < 16 && v.prog().dialogue; i++) {
    heard.push(v.prog().dialogue!.node);
    const open = v.w.view().dialogueChoices(0);
    const pick = open.find((c) => c.text === take) ?? open[open.length - 1];
    tick1(v.w, choose(pick?.index ?? 0));
  }
  expect(v.prog().dialogue, `${npc} still talking`).toBeNull();
  return heard;
}

/** Walk up to a stone, a cache or the bell and use it. */
function use(v: Village, id: string): void {
  standBy(v.w, id);
  tick1(v.w);
  expect(v.w.view().interactTarget(0)?.id, id).toBe(id);
  tick1(v.w, interact());
}

function wearEye(v: Village): void {
  const eye = findingToolItem('seersEye')!;
  v.prog().inventory[eye] = 1;
  tick1(v.w, ui([{ kind: 'equip', item: eye }]));
  tick1(v.w);
}

const status = (v: Village, q: string) => v.prog().quests[q]?.status;
const done = (v: Village, q: string) => { v.prog().quests[q] = { status: 'complete', step: 0, progress: [] }; };

describe("Pacha's hidden places, played by commands", () => {
  it('Ley Lines: the Grand Wizard offers it to a compass holder, twelve stones finish it, the robe pays it', async () => {
    const v = await world();
    expect(talk(v, 'grand_wizard')).not.toContain('ley_info');
    v.prog().inventory[findingToolItem('leyCompass')!] = 1;
    expect(talk(v, 'grand_wizard', 'I will find them.')).toEqual(['ley_info']);
    expect(status(v, 'q_ley_lines')).toBe('active');
    const xp = v.prog().mastery?.xp ?? 0;
    for (const id of LEY_STONE_IDS) use(v, id);
    for (const id of LEY_STONE_IDS) expect(v.w.world.flags[leyFlag(id)], id).toBeTruthy();
    expect(status(v, 'q_ley_lines')).toBe('complete');
    expect(v.prog().inventory[STARWEAVE_ROBE]).toBe(1);
    expect(v.prog().mastery?.xp ?? 0).toBeGreaterThan(xp);
    expect(talk(v, 'grand_wizard')).toEqual(['ley_done']);
    expect(talk(v, 'grand_wizard')).not.toContain('ley_done');
    v.w.dispose();
  });

  it("Lost Pages: Fennel offers it after the Wizard's Gifts, six hidden caches hold the pages, the Crook pays it", async () => {
    const v = await world();
    expect(talk(v, 'fennel')).toEqual(['hello']);
    done(v, 'q_wizards_gifts');
    expect(talk(v, 'fennel', 'The Eye will find them.')).toEqual(['lp_offer', 'lp_brief']);
    expect(status(v, 'q_lost_pages')).toBe('active');
    // Hidden: nothing to open until the Seer's Eye shows it.
    standBy(v.w, PAGE_CACHES[0]);
    tick1(v.w);
    expect(v.w.view().interactTarget(0)).toBeNull();
    wearEye(v);
    const sprouts = v.prog().sprouts;
    for (const id of PAGE_CACHES) use(v, id);
    expect(v.prog().inventory[LIBRARY_PAGE]).toBe(6);
    expect(v.prog().sprouts).toBeGreaterThan(sprouts);
    expect(talk(v, 'fennel')).toEqual(['lp_done']);
    expect(status(v, 'q_lost_pages')).toBe('complete');
    expect(v.prog().inventory[LIBRARY_PAGE] ?? 0).toBe(0);
    expect(v.prog().inventory[DREAMERS_CROOK]).toBe(1);
    expect(talk(v, 'fennel', 'Only a chat.')).toEqual(['after']);
    v.w.dispose();
  });

  it('Dream Secrets: Granny Nod offers it after the Deep Door, a Starweave charm for every two Dream Caches', async () => {
    const v = await world();
    done(v, 'q_deep_door');
    expect(talk(v, 'granny_nod', 'I will find them.')).toEqual(['ds_offer', 'ds_brief']);
    expect(status(v, 'q_dream_secrets')).toBe('active');
    expect(talk(v, 'granny_nod')).toEqual(['ds_busy']);
    const charms = () => STARWEAVE_CHARMS.filter((c) => (v.prog().inventory[c] ?? 0) > 0);
    REGIONS6.forEach((r, i) => {
      use(v, dreamCacheId(r));
      expect(charms().length, r).toBe(Math.floor((i + 1) / 2));
    });
    expect(status(v, 'q_dream_secrets')).toBe('complete');
    expect(talk(v, 'granny_nod')).toEqual(['ds_after']);
    expect(talk(v, 'granny_nod')).not.toContain('ds_after');
    v.w.dispose();
  });

  it("Pip's Echo: the echo asks for Pip, Pip sends you to the bell, the bell rings for the echo", async () => {
    const v = await world();
    // The bell waits for the quest.
    standBy(v.w, 'pip_echo_bell');
    tick1(v.w, interact());
    expect(v.w.world.flags['used:pip_echo_bell']).toBeFalsy();
    // The Echo is idle until the Deep Door is behind you (QA QST-03: it is Pacha's, past the Dreamgate).
    expect(talk(v, 'echo_of_pip')).toEqual(['idle']);
    done(v, 'q_deep_door');
    expect(talk(v, 'echo_of_pip', 'I will find him.')).toEqual(['pe_offer', 'pe_brief']);
    expect(talk(v, 'echo_of_pip')).toEqual(['pe_busy']);
    expect(talk(v, 'pip')).toContain('pe_pip');
    expect(v.prog().quests.q_pips_echo.step).toBe(1);
    expect(talk(v, 'pip')).toContain('pe_pip_busy');
    use(v, 'pip_echo_bell');
    expect(v.prog().quests.q_pips_echo.step).toBe(2);
    expect(talk(v, 'echo_of_pip')).toEqual(['pe_done']);
    expect(status(v, 'q_pips_echo')).toBe('complete');
    expect(v.prog().inventory[ECHO_CHARM]).toBe(1);
    expect(talk(v, 'echo_of_pip')).toEqual(['after']);
    v.w.dispose();
  });
});
