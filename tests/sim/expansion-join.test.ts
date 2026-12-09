import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DIALOGUE } from '../../src/content/dialogue';
import { usedFlag } from '../../src/content/objects';
import { CAMP_AFFIX_POOLS, CAMP_GENERATION_FLAG } from '../../src/content/packs/c4';
import type { RegionContent } from '../../src/content/world/sproutvaleContent';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';
import { migrate } from '../../src/save/migrations';
import type { SaveFile } from '../../src/save/schema';
import type { Entity } from '../../src/sim/entity';
import type { SimWorld } from '../../src/sim/SimWorld';
import { interact, stand, standBy, tick1, ui, village } from './m3Helpers';

/**
 * The expansion packs load after Play (src/app/expansion.ts) and join a world already running
 * (SimWorld.addContent). A world that gets its content late must hold what one that had it from the
 * start holds, and nothing the player does before it joins may meet the world without it.
 */

const KEYS = ['npcs', 'shrines', 'chests', 'mounts', 'objects', 'obstacles', 'enemies', 'camps', 'triggers', 'portals'] as const;
type Content = Required<RegionContent>;

/** WORLD_CONTENT in two: the late half stands in for the packs (they are empty until their workstreams fill them). */
function split(): { early: Content; late: Content } {
  const early = {} as Content, late = {} as Content;
  for (const key of KEYS) {
    const all = WORLD_CONTENT[key] as unknown[];
    (early as Record<string, unknown[]>)[key] = all.filter((_, i) => i % 2 === 0);
    (late as Record<string, unknown[]>)[key] = all.filter((_, i) => i % 2 === 1);
  }
  return { early, late };
}

/** Every spawned thing but the player, as comparable lines (entity ids differ with arrival order, nothing else may). */
function census(w: SimWorld): string[] {
  const line = (e: Entity): string => JSON.stringify({
    kind: e.kind, npc: e.npc?.id, interactable: e.interactable && { id: e.interactable.id, kind: e.interactable.kind, used: e.interactable.used },
    def: e.brain?.def, camp: e.brain?.camp, unique: e.brain?.unique, wave: e.brain?.wave, affix: e.brain?.affix ?? null,
    hp: e.vitals?.hpMax, body: e.body, scale: e.view.scale, model: e.view.model, obstacle: e.obstacle?.id, mount: !!e.mount,
    pos: [e.tf.pos.x, e.tf.pos.y, e.tf.pos.z].map((n) => Math.round(n * 1000) / 1000),
  });
  return w.entities.filter((e) => e.owner === undefined).map(line).sort();
}

const v7 = (): { world: Record<string, unknown> } & Record<string, unknown> => JSON.parse(fs.readFileSync(path.join(__dirname, '../save/fixtures/save-v7.json'), 'utf8'));

describe('the expansion joins a running world', () => {
  const worlds: SimWorld[] = [];
  afterEach(() => {
    for (const w of worlds.splice(0)) w.dispose();
  });

  it('a world given content late holds the same as one that had it from the start', async () => {
    const { late } = split();
    // The save both worlds load: a camp generation that rolls affixes, a late unique already killed,
    // a late chest opened and a late object used.
    const lateUnique = late.camps.flatMap((c) => c.members.map((m) => m.unique)).find(Boolean);
    expect(lateUnique, 'a unique among the late camps').toBeDefined();
    expect(late.camps.some((c) => CAMP_AFFIX_POOLS[c.id]?.length), 'an affixed camp among the late ones').toBe(true);
    const raw = v7();
    raw.world.killedUniques = [lateUnique];
    raw.world.openedChests = [late.chests[0].id];
    raw.world.flags = { [CAMP_GENERATION_FLAG]: 3, ...(late.objects[0] ? { [usedFlag(late.objects[0].id)]: 1 } : {}) };
    const save: SaveFile = migrate(raw);

    const whole = (await village({ populate: false })).w;
    worlds.push(whole);
    whole.populateWorld(WORLD_CONTENT);
    whole.applySave(save);

    const parted = (await village({ populate: false })).w;
    worlds.push(parted);
    const { early: e2, late: l2 } = split();
    parted.populateWorld(e2);
    parted.applySave(save);
    parted.addContent(l2);

    expect(census(parted)).toEqual(census(whole));
    // The camps' affix rolls, camp by camp.
    const rolls = (w: SimWorld) => Object.fromEntries(
      [...new Set(w.entities.map((e) => e.brain?.camp).filter((c): c is string => !!c))].sort()
        .map((camp) => [camp, w.entities.filter((e) => e.brain?.camp === camp).map((e) => e.brain!.affix ?? null).sort()]),
    );
    expect(rolls(parted)).toEqual(rolls(whole));
    expect(Object.values(rolls(whole)).flat().some((a) => a !== null), 'some camp rolled an affix').toBe(true);
    expect(whole.entities.some((e) => e.brain?.unique === lateUnique)).toBe(false);
    // Triggers and places: every late trigger, NPC and object can be found where it stands.
    for (const t of late.triggers) expect(parted.locate(t.id), t.id).toEqual(whole.locate(t.id));
    for (const n of late.npcs) expect(parted.locate(n.id), n.id).toEqual(whole.locate(n.id));
    for (const o of late.objects) expect(parted.locate(o.id), o.id).toEqual(whole.locate(o.id));
    // The camps' later waves.
    const waves = (w: SimWorld) => JSON.stringify([...(w as unknown as { pendingWaves: unknown[] }).pendingWaves].map((x) => JSON.stringify(x)).sort());
    expect(waves(parted)).toBe(waves(whole));
  });

  it('a talk asked for before the expansion joins resolves against the graph it brings', async () => {
    const { w } = await village();
    worlds.push(w);
    const graph = DIALOGUE.elder_pepe;
    const entry = graph.entry;
    w.contentPending = true;
    try {
      standBy(w, 'elder_pepe');
      tick1(w, interact());
      const p = w.playerEntity(0)!.progress!;
      expect(p.dialogue, 'the talk waits for the expansion').toBeNull();
      tick1(w);
      expect(p.dialogue).toBeNull();
      // The expansion arrives: it puts a rule of its own first in a base villager's graph, as a pack may.
      graph.nodes.pack_hello = { speaker: 'Elder Pepe', text: 'The packs are in.' };
      graph.entry = [{ node: 'pack_hello' }, ...entry];
      w.addContent({});
      expect(w.contentPending).toBe(false);
      tick1(w);
      expect(w.playerEntity(0)!.progress!.dialogue).toEqual({ npc: 'elder_pepe', node: 'pack_hello' });
    } finally {
      graph.entry = entry;
      delete graph.nodes.pack_hello;
    }
  });


  it('the real path: WORLD_CONTENT grows when the packs register, and the late join adds each placement once', async () => {
    // A fresh module graph: the base game before the packs load, its WORLD_CONTENT the very list the
    // world was populated from. A probe stands in for a pack's region.
    vi.resetModules();
    try {
      const fresh = await import('./m3Helpers');
      const { WORLD_CONTENT: world } = await import('../../src/content/world/worldContent');
      const { isExpansionRegistered } = await import('../../src/content/expansionState');
      expect(isExpansionRegistered()).toBe(false);
      const { DREAM_REGION } = await import('../../src/content/packs/dreamersPath');
      DREAM_REGION.triggers = [{ id: 'probe_reach', pos: [230, 13.5, 30], radius: 3 }];
      DREAM_REGION.npcs = [{ id: 'probe_villager', npc: 'elder_pepe', pos: [236, 13.5, 30], yaw: 0 }];

      const running = (await fresh.village({ populate: false })).w;
      worlds.push(running);
      running.populateWorld(world);
      const before = world.triggers.length;
      const { registerExpansion, EXPANSION_CONTENT } = await import('../../src/content/expansionRegistry');
      registerExpansion();
      // Every pack's triggers join, the probe among them (the packs add their own, Pacha's named places too).
      expect(EXPANSION_CONTENT.triggers.some((t) => t.id === 'probe_reach')).toBe(true);
      expect(world.triggers.length, 'WORLD_CONTENT itself grew').toBe(before + EXPANSION_CONTENT.triggers.length);
      running.addContent(EXPANSION_CONTENT);

      const from = (await fresh.village({ populate: false })).w;
      worlds.push(from);
      from.populateWorld(world);

      const list = (w: SimWorld) => (w as unknown as { triggerList: { id: string }[] }).triggerList.map((t) => t.id);
      expect(list(running).filter((id) => id === 'probe_reach')).toHaveLength(1);
      expect(list(running).sort()).toEqual(list(from).sort());
      expect(running.entities.filter((e) => e.npc?.id === 'probe_villager')).toHaveLength(1);
      expect(census(running)).toEqual(census(from));
    } finally {
      vi.resetModules();
    }
  });

  it('a press at nothing is not held, and does not fire later at whatever is near', async () => {
    const { w } = await village();
    worlds.push(w);
    w.contentPending = true;
    stand(w, 300, 120);
    expect(w.view().interactTarget(0)).toBeNull();
    tick1(w, interact());
    standBy(w, 'elder_pepe');
    w.addContent({});
    tick1(w);
    tick1(w);
    expect(w.playerEntity(0)!.progress!.dialogue).toBeNull();
  });

  it('a held press is dropped when the player has turned to something else, or walked away', async () => {
    for (const away of [(w: SimWorld) => standBy(w, 'shrine_first_light'), (w: SimWorld) => stand(w, 300, 120)]) {
      const { w } = await village();
      worlds.push(w);
      w.contentPending = true;
      standBy(w, 'elder_pepe');
      tick1(w, interact());
      away(w);
      w.addContent({});
      tick1(w);
      const p = w.playerEntity(0)!.progress!;
      expect(p.dialogue).toBeNull();
      expect(p.atShrine).toBeNull();
    }
  });

  it('when the app stops waiting (the chunk keeps failing), a held press goes on against the base game', async () => {
    const { w } = await village();
    worlds.push(w);
    w.contentPending = true;
    standBy(w, 'elder_pepe');
    tick1(w, interact());
    expect(w.playerEntity(0)!.progress!.dialogue).toBeNull();
    w.releaseContentHold();
    expect(w.contentPending).toBe(false);
    tick1(w);
    expect(w.playerEntity(0)!.progress!.dialogue?.npc).toBe('elder_pepe');
    // And later presses are not held.
    tick1(w, ui([{ kind: 'closeMenu' }]));
    tick1(w);
    tick1(w, interact());
    expect(w.playerEntity(0)!.progress!.dialogue?.npc).toBe('elder_pepe');
  });
});
