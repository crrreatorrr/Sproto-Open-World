import { describe, expect, it } from 'vitest';
import { DUNGEON_IDS } from '../../src/content/dungeons/catalog';
import { ITEMS } from '../../src/content/items';
import { PACHA_STAFF_ITEMS } from '../../src/content/packs/pacha/staffs';
import { NPCS } from '../../src/content/npcs';
import { EXPANSION_PACKS } from '../../src/content/packs/expansion';
import { PACHA_SPELL_IDS } from '../../src/content/packs/pacha/spells';
import { QUESTS } from '../../src/content/quests';
import { SPELLS } from '../../src/content/spells';
import { SPROUTVALE_CONTENT as C } from '../../src/content/world/sproutvaleContent';
import { accountSaveCloudBody } from '../../src/save/accountSave';
import { migrate } from '../../src/save/migrations';
import { signalCondor } from '../../src/sim/systems/condor';
import { BTN } from '../../src/sim/commands';
import { STARWELL } from '../../src/content/world/starwell';
import { TICK_HZ } from '../../src/content/tuning';
import { choose, ui } from './m3Helpers';
import type { SimWorld } from '../../src/sim/SimWorld';
import { bakedWorld, buy, die, hunt, playQuest, prog, reload, rest, standAt, statusOf, talk, tick, use } from './quests-helpers';

/** The order a player meets them in: every quest in the game, from a fresh save. */
const ORDER = [
  'q_wake_up', 'q_pest_control', 'q_pumpkins', 'q_watchtower', 'q_mill', 'q_relics', 'q_collectors_map', 'q_rootdeep', 'q_rivet_volley', 'q_lens_flare', 'q_iron_gallery',
  'q_pumpkin_strength', 'q_thornwood', 'q_hollow_giant', 'q_scrapjaw', 'q_elders_garden', 'q_weavers_thorns', 'q_tremors', 'q_deep_seam',
  'q_smoke_hills', 'q_bait', 'q_skyfire',
];
/** The side jobs nobody gates, taken before the Elder has said a word. */
const SIDE_JOBS_FIRST = ['q_mill', 'q_relics', 'q_pumpkins', ...ORDER.filter((q) => !['q_mill', 'q_relics', 'q_pumpkins'].includes(q))];

async function playAll(opts: { order?: string[]; first?: (w: SimWorld) => void; onStep?: (w: SimWorld) => Promise<SimWorld> } = {}): Promise<SimWorld> {
  let w = await bakedWorld();
  opts.first?.(w);
  for (const id of opts.order ?? ORDER) {
    // A quest that follows on from another has started by itself.
    if (!statusOf(w, id)) talk(w, QUESTS[id].giver, id);
    expect(statusOf(w, id), `${id} was offered`).toBeDefined();
    w = await playQuest(w, id, opts.onStep);
    tick(w);
  }
  return w;
}

const expectAllDone = (w: SimWorld) => {
  for (const id of ORDER) expect(statusOf(w, id), id).toBe('complete');
};

describe('every quest, start to finish, on the baked world', () => {
  it('the list above is every quest there is, besides the expansion packs (each pack plays its own)', () => {
    const packQuests = new Set(EXPANSION_PACKS.flatMap((p) => Object.keys(p.quests)));
    expect([...ORDER].sort()).toEqual(Object.keys(QUESTS).filter((id) => !packQuests.has(id)).sort());
  });

  it('a fresh save finishes all of them and ends up with every reward', async () => {
    const w = await playAll();
    expectAllDone(w);
    const p = prog(w);
    for (const spell of ['bolt', 'blast', 'chainZap', 'mirrorWard', 'staticSnare', 'vinePull', 'healingBloom', 'brambleWall', 'emberBreath', 'sproutSurge']) expect(p.spells, spell).toContain(spell);
    for (const item of ['staff_gourd', 'staff_moonward', 'staff_shooter', 'staff_fighter', 'staff_fighters_might', 'robe_warden', 'robe_moleskin', 'charm_scholars_knot', 'charm_ember_heart', 'charm_seam_lamp', 'charm_drake_scale', 'charm_skyfire_heart']) {
      expect(p.inventory[item], item).toBe(1);
    }
    // The finished game is a save the game will load.
    const done = w.toSave({ savedAt: '2026-12-08T00:00:00.000Z', build: '0.0.1+0123abc', region: 'sproutvale' });
    expect(() => migrate(JSON.parse(JSON.stringify(done)))).not.toThrow();
    // Its size (QA OW-023): a few KB, well inside the hub's 16,384-byte cloud save. Topped up past
    // anything play reaches (every shrine found, every item owned, every dungeon cleared, every power),
    // its cloud body stays under 12 KB.
    const max = structuredClone(done);
    const shrines = w.view().entities.filter((e) => e.interactable?.kind === 'shrine').map((e) => e.interactable!.id);
    max.player.discoveredShrines = [...new Set([...max.player.discoveredShrines, ...shrines])];
    for (const id of Object.keys(ITEMS)) max.player.inventory[id] ??= 1;
    max.player.dungeonProgress = Object.fromEntries(DUNGEON_IDS.map((id) => [id, { cleared: true, bestTimeTicks: 123_456 }]));
    max.player.abilities = { slide: true, dash: true, doubleJump: true, grapple: true };
    max.player.sprouts = 999_999_999;
    max.player.xp = 999_999_999;
    const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;
    const body = (save: typeof done) => bytes(accountSaveCloudBody({ seq: 2 ** 40, save }));
    expect(shrines.length, 'shrines in the world').toBeGreaterThan(10);
    expect(body(done), 'the finished game').toBeLessThan(8 * 1024);
    expect(body(migrate(JSON.parse(JSON.stringify(max)))), 'topped up').toBeLessThan(12 * 1024);
    w.dispose();
  }, 300_000);

  it('saving and reloading after everything you do changes nothing', async () => {
    // A new seed each time: the loot rolls restart with a world, and this run reloads after every kill.
    let seed = 1;
    const w = await playAll({ onStep: (x) => reload(x, ++seed) });
    expectAllDone(w);
    expect(seed, 'reloads').toBeGreaterThan(50);
    w.dispose();
  }, 600_000);

  it('falling after everything you do changes nothing', async () => {
    const w = await playAll({
      onStep: async (x) => {
        die(x);
        return x;
      },
    });
    expectAllDone(w);
    w.dispose();
  }, 600_000);

  it('the side jobs can come before the main chain', async () => {
    const w = await playAll({ order: SIDE_JOBS_FIRST });
    expectAllDone(w);
    w.dispose();
  }, 300_000);

  it('everything done early still counts: chests, objects and uniques before any quest asks for them', async () => {
    const w = await playAll({
      first: (x) => {
        hunt(x, 'gatekeeper');
        hunt(x, 'big_coin');
        for (const c of C.chests) use(x, c.id);
        for (const o of ['watchtower_beacon', 'mill_lever', 'mill_lens', 'frost_tome']) use(x, o);
        for (const s of C.shrines) rest(x, s.id);
      },
    });
    expectAllDone(w);
    w.dispose();
  }, 300_000);

  it('every power and staff the plan promises can be had (Alien Ray waits for area 2)', async () => {
    const w = await playAll();
    use(w, 'frost_tome');
    use(w, 'chest_thornwood');
    prog(w).sprouts += 1000;
    buy(w, 'tome_seeker_swarm');
    buy(w, 'staff_nobu');
    buy(w, 'staff_brick_phone');
    // Visit the well and collect its staff with the same input used to start the hoist.
    standAt(w, 243.6, 88.15);
    for (let i = 0; i < 30; i++) tick(w);
    tick(w, ui([], BTN.light));
    for (let i = 0; i < STARWELL.seconds * TICK_HZ; i++) tick(w);
    expect(tick(w, ui([], BTN.light))).toContainEqual({ type: 'emeraldTaken', entity: w.playerEntity(0)!.id });
    const p = prog(w);
    // Pacha's spells are sold only in the Grand Wizard's Spellbook (tests/sim/pacha-spells.test.ts).
    const pacha = new Set<string>(PACHA_SPELL_IDS);
    expect([...p.spells].sort()).toEqual(Object.keys(SPELLS).filter((id) => !pacha.has(id)).sort());
    // Alien Ray is held for area 2. Rootcleaver is paid by the vault chest, opened while playing The Rootdeep above.
    // Guns are the gun classes' (a Wizard is never given one): tests/sim/classes.test.ts covers those.
    // Pacha's staffs (P3) are placed by P5 (chests, boss drops, quest rewards): P5 drops this exclusion.
    const staffs = Object.values(ITEMS).filter((i) => i.kind === 'staff' && !i.gun && i.id !== 'staff_alien_ray' && !Object.hasOwn(PACHA_STAFF_ITEMS, i.id));
    for (const s of staffs) expect(p.inventory[s.id], s.id).toBeGreaterThan(0);
    w.dispose();
  }, 300_000);

  it('every villager still has something to say when it is all over', async () => {
    const w = await playAll();
    // Someone met only in a dream (Act One's Voice) is not there to talk to awake.
    const dreamOnly = new Set(EXPANSION_PACKS.flatMap((p) => p.region.npcs ?? []).filter((n) => n.layer === 'dream').map((n) => n.npc));
    for (const npc of Object.keys(NPCS)) {
      if (dreamOnly.has(npc)) continue;
      // An airborne visitor answers a signal, even after the last quest.
      if (npc === 'condor') {
        standAt(w, 256, 58);
        const p = w.playerEntity(0)!;
        const bird = w.entities.find(e => e.npc?.id === npc)!;
        expect(signalCondor(bird, p, p.tf.pos, bird.tf.pos, w.now)).toBe(true);
        for (let i = 0; i < 240 && !prog(w).dialogue; i++) tick(w);
        expect(prog(w).dialogue?.npc).toBe(npc);
        tick(w, choose(2));
        expect(prog(w).dialogue).toBeNull();
        continue;
      }
      const loc = w.locate(npc);
      if (loc && ((loc.x >= 0 && loc.x < 512 && loc.z >= 0 && loc.z < 512) || loc.x >= 4096)) talk(w, npc);
    }
    w.dispose();
  }, 300_000);
});
