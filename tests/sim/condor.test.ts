import { describe, expect, it } from 'vitest';
import { BTN, idleInput } from '../../src/sim/commands';
import { signalCondor } from '../../src/sim/systems/condor';
import { choose, tick1, ui, village } from './m3Helpers';

describe('Sproutvale Condor', () => {
  it('flies over spawn, answers a Soldier shot once, speaks and returns to its patrol', async () => {
    const { w, p, prog } = await village({ cls: 'soldier' });
    try {
      const bird = w.entities.find(e => e.npc?.id === 'condor')!;
      const from = { x: p.tf.pos.x, y: p.tf.pos.y + 1.4, z: p.tf.pos.z };
      const pos = bird.tf.pos;
      const len = Math.hypot(pos.y - from.y, pos.z - from.z);
      const c = idleInput();
      c.held = c.pressed = BTN.light;
      c.aim = { from, dir: { x: 0, y: (pos.y - from.y) / len, z: (pos.z - from.z) / len } };
      tick1(w, c);
      expect(w.gunEvents.some(g => g.fired)).toBe(true);
      expect(bird.npc!.flight!.visitor).toBe(p.id);
      expect(prog().dialogue).toBeNull();
      expect(bird.combat).toBeUndefined();
      for (let i = 0; i < 200 && !prog().dialogue; i++) tick1(w);
      expect(prog().dialogue).toEqual({ npc: 'condor', node: 'hello' });
      expect(Math.hypot(pos.x - from.x, pos.y - from.y, pos.z - from.z)).toBeLessThan(2.6);
      expect(w.view().dialogueChoices(0)).toHaveLength(3);
      tick1(w, choose(1));
      expect(prog().dialogue?.node).toBe('hub');
      tick1(w, ui([{ kind: 'closeMenu' }]));
      expect(bird.npc!.flight!.visitor).toBeUndefined();
      expect(signalCondor(bird, p, from, pos, w.now)).toBe(false);
      for (let i = 0; i < 240; i++) tick1(w);
      expect(prog().dialogue).toBeNull();
      expect(pos.y).toBeGreaterThan(from.y + 4);
      expect(w.locate('condor')).toEqual(pos);
      expect(signalCondor(bird, p, from, pos, w.now)).toBe(true);
    } finally { w.dispose(); }
  });

  it('also answers the Wizard’s starting Arcane Bolt', async () => {
    const { w, p, prog } = await village({ cls: 'wizard' });
    try {
      const bird = w.entities.find(e => e.npc?.flight)!;
      const from = { ...p.tf.pos, y: p.tf.pos.y + 1.4 };
      // Aim for the first turn, allowing for the wind-up and the bolt's travel time.
      const len = Math.hypot(3.8, 6.6, 15.5);
      for (let i = 0; i < 50; i++) {
        const c = idleInput();
        if (i === 0) c.held = c.pressed = BTN.spell1;
        c.aim = { from, dir: { x: 3.8 / len, y: 6.6 / len, z: 15.5 / len } };
        tick1(w, c);
      }
      expect(bird.npc!.flight!.visitor).toBe(p.id);
      for (let i = 0; i < 180 && !prog().dialogue; i++) tick1(w);
      expect(prog().dialogue?.npc).toBe('condor');
      tick1(w, choose(0));
      expect(prog().dialogue?.node).toBe('village');
    } finally { w.dispose(); }
  });

  it('ignores a miss, a short shot, and a caller who leaves before the greeting', async () => {
    const { w, p, prog } = await village();
    try {
      const bird = w.entities.find(e => e.npc?.flight)!;
      const from = p.tf.pos, to = bird.tf.pos;
      expect(signalCondor(bird, p, from, { ...to, x: to.x + 8 }, w.now)).toBe(false);
      expect(signalCondor(bird, p, from, { ...to, z: to.z - 4 }, w.now)).toBe(false);
      expect(signalCondor(bird, p, from, to, w.now)).toBe(true);
      w.teleportPlayer(0, { x: 310, y: 13.5, z: 58 });
      tick1(w);
      expect(bird.npc!.flight!.visitor).toBeUndefined();
      expect(prog().dialogue).toBeNull();
    } finally { w.dispose(); }
  });
});
