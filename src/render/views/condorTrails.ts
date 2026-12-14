import type { Object3D } from 'three';
import { TICK_HZ } from '../../content/tuning';
import type { Entity } from '../../sim/entity';

/** Bind the exhaust group once per model instance. Portraits always keep it off. */
export function bindCondorTrails(root: Object3D) {
  const jets = root.getObjectByName('Flight____Leg_and_wingtip_jets');
  if (!jets) return;
  jets.visible = false;
  return (e: Readonly<Entity>) => {
    const { pos, prevPos } = e.tf;
    const flight = e.npc?.flight;
    // Only the fast part of a visit reaches 14 m/s. Return flight tops out at 11 m/s.
    const speed = Math.hypot(pos.x - prevPos.x, pos.y - prevPos.y, pos.z - prevPos.z) * TICK_HZ;
    jets.visible = flight?.visitor !== undefined && !flight.talking && speed > 12;
  };
}
