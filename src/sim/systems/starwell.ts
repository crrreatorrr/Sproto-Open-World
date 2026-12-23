import { INVENTORY_CAP } from '../../content/items';
import { TICK_HZ } from '../../content/tuning';
import { EMERALD, STARWELL } from '../../content/world/starwell';
import { BTN, type InputCommand } from '../commands';
import type { Entity } from '../entity';
import { gearLocked } from './loadout';
import { interactTarget, recompute, type RpgCtx } from './rpg';

const ACTION = BTN.light | BTN.melee;

/** A fresh press at the rim starts the hoist or takes the raised stone.
 * Only the inventory persists. The transient clock belongs to the player,
 * so streaming the mesh out and back cannot duplicate or reset a reward. */
export function wellInput(ctx: RpgCtx, e: Entity, cmd: InputCommand): InputCommand {
  const p = e.progress!;
  const pressed = cmd.pressed & (ACTION | BTN.interact);
  let consume = (e.wellHeld ?? 0) & cmd.held;
  if (pressed && !p.inventory[EMERALD] && e.loco?.grounded && !e.riding && !e.settle &&
      e.combat?.action?.kind !== 'dead' && !p.dialogue && !p.shop && !p.atShrine && !p.phone) {
    const { x, y, z } = e.tf.pos;
    const near = Math.abs(y - STARWELL.y) < 1.3 && Math.hypot(x - STARWELL.x, z - STARWELL.z) < STARWELL.reach;
    if (near && (pressed & ACTION || !interactTarget(e, ctx.entities))) {
      consume |= pressed;
      if (e.wellStart === undefined) e.wellStart = ctx.now;
      else if (ctx.now - e.wellStart >= STARWELL.seconds * TICK_HZ) {
        // Keep it in the bucket if the bag cannot take it. No feed or refusal.
        if (Object.values(p.inventory).filter(n => n > 0).length < INVENTORY_CAP) {
          p.inventory[EMERALD] = 1;
          delete e.wellStart;
          if (!gearLocked(e, ctx.now)) {
            const bar = p.weapons ??= [p.equipment.staff, null, null, null];
            const free = bar.indexOf(null);
            p.activeWeaponSlot = free < 0 ? (p.activeWeaponSlot ?? 0) : free;
            bar[p.activeWeaponSlot] = p.equipment.staff = EMERALD;
            recompute(e);
          }
          ctx.events.push({ type: 'emeraldTaken', entity: e.id });
        }
      }
    }
  }
  // Holding the pickup button must never start firing on the next tick.
  if (consume) e.wellHeld = consume;
  else if (e.wellHeld) delete e.wellHeld;
  return consume ? { ...cmd, pressed: cmd.pressed & ~consume, held: cmd.held & ~consume } : cmd;
}
