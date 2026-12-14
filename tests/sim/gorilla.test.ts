import { expect, it } from 'vitest';
import { choose, interact, standBy, tick1, village } from './m3Helpers';

it('places a friendly Gorilla beside the starting path with directions to the village and Hub', async () => {
  const { w, p, prog } = await village();
  try {
    const gorilla = w.entities.find(e => e.npc?.id === 'gorilla')!;
    const pos = gorilla.tf.pos;
    expect(Math.hypot(pos.x - p.tf.pos.x, pos.z - p.tf.pos.z)).toBeLessThan(10);
    expect(Math.abs(pos.x - p.tf.pos.x)).toBeGreaterThan(2);
    expect(gorilla.view.model).toBe('npc_gorilla');
    expect(gorilla.combat).toBeUndefined();
    standBy(w, 'gorilla', 2);
    for (const [i, node] of ['village', 'hub'].entries()) {
      tick1(w, interact());
      expect(prog().dialogue).toEqual({ npc: 'gorilla', node: 'hello' });
      tick1(w, choose(i));
      expect(prog().dialogue?.node).toBe(node);
      tick1(w, choose(0));
      expect(prog().dialogue).toBeNull();
    }
  } finally { w.dispose(); }
});
