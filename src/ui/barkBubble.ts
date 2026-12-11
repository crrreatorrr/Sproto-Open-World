import { DIALOGUE } from '../content/dialogue';
import { BARK_SHOW_S } from '../content/life';
import { NPCS } from '../content/npcs';
import { TICK_HZ } from '../content/tuning';
import type { SimEvent } from '../sim/events';

/**
 * The bark bubble (`ui_bark_bubble`, expansion plan §5.6): the one line a resident says as you
 * pass, over its head for BARK_SHOW_S. The sim keeps barks one at a time; this only remembers the
 * last one and its line.
 */
export class BarkBubbles {
  private shown: { npc: string; text: string; from: number } | null = null;

  /** A sim event: a resident's bark starts its bubble. */
  event(ev: SimEvent, now: number): void {
    if (ev.type !== 'npcBark') return;
    const graph = NPCS[ev.npc]?.dialogue ?? ev.npc;
    // A bark picked by a `<dialogue>_barks` graph (sim/systems/wander.ts) is that graph's node.
    const text = (DIALOGUE[`${graph}_barks`] ?? DIALOGUE[graph])?.nodes[ev.node]?.text;
    if (text) this.shown = { npc: ev.npc, text, from: now };
  }

  /** The bark on screen at this tick, if any. */
  current(now: number): { npc: string; text: string } | null {
    const s = this.shown;
    if (!s || now < s.from || now - s.from >= BARK_SHOW_S * TICK_HZ) return null;
    return { npc: s.npc, text: s.text };
  }
}
