import { Group } from 'three';
import { expect, it } from 'vitest';
import { bindCondorTrails } from '../../src/render/views/condorTrails';
import { signalCondor } from '../../src/sim/systems/condor';
import { tick1, ui, village } from '../sim/m3Helpers';

it('lights the Condor only during the rapid dive, never in patrol, conversation or return', async () => {
  const { w, p, prog } = await village();
  try {
    const bird = w.entities.find(e => e.npc?.flight)!;
    const root = new Group(), jets = new Group();
    jets.name = 'Flight____Leg_and_wingtip_jets';
    root.add(jets);
    const update = bindCondorTrails(root)!;
    expect(jets.visible).toBe(false);
    const step = () => {
      tick1(w);
      update(bird);
      return jets.visible;
    };
    for (let i = 0; i < 30; i++) expect(step()).toBe(false);
    expect(signalCondor(bird, p, p.tf.pos, bird.tf.pos, w.now)).toBe(true);
    expect(step()).toBe(true);
    for (let i = 0; i < 200 && !prog().dialogue; i++) step();
    expect(prog().dialogue?.npc).toBe('condor');
    expect(jets.visible).toBe(false);
    tick1(w, ui([{ kind: 'closeMenu' }]));
    for (let i = 0; i < 200; i++) expect(step()).toBe(false);
  } finally { w.dispose(); }
});
