import type { SaveFile } from '../save/schema';
import type { HubLink } from './link';
import { loadGoals, type EarnedItem, type GoalCalls } from './sdkNext';

/** This game's own item on the hub: Scrapjaw is beaten. It follows the player in other games and has no use here. */
export const SCRAPJAW_PET = 'pet_scrapjaw';
/** The world flag of the beaten Scrapjaw (src/content/packs/m5.ts). */
const BEATEN = 'boss.scrapjaw.dead';
/**
 * How long an item the hub has not confirmed is left alone before the next save asks for it again:
 * longer each time, and then the last one. A hub whose rule is off never confirms it.
 */
const ASK_AGAIN_MS = [1, 5, 15, 60].map((minutes) => minutes * 60_000);

export const NOT_CONFIRMED = 'You beat Scrapjaw. Your hub item is not confirmed yet: your win is saved, and we will ask again.';
/** The hub gave the item, but its catalog did not load. */
const NO_NAME = 'You earned a new hub item. You find it in the plaza.';

/**
 * Asks the hub for Pet Scrapjaw (SDK 0.17.0, `openworld.boss_defeated`) for an account whose save has
 * the beaten boss. It goes by the account's save alone, never by the world in play: it does not matter
 * whether the win is new, old, or from another device, and a god-mode session, which saves nothing,
 * never gets here. Neither do play on this browser's own save and the arena.
 *
 * The hub gives the item once, whatever is sent. This class decides what the player is told: "earned"
 * only when the hub's answer or the hub's inventory has the item. An empty answer proves nothing (it
 * may be lost, or the SDK's outbox got there first), so the inventory decides then.
 */
export class ScrapjawPet {
  /** How the player is told (App: a toast in play, a line on the title). */
  say: (text: string) => void = () => {};
  private state: 'none' | 'asking' | 'waiting' | 'done' = 'none';
  private askedAt = 0;
  private asks = 0;
  /** The account's save had him alive on this page, so a win is news, and so is "not confirmed yet" (once). */
  private news = false;
  private toldWaiting = false;

  constructor(
    private readonly link: Pick<HubLink, 'api' | 'init'>,
    private readonly goals: () => Promise<GoalCalls | null> = loadGoals,
    private readonly now: () => number = () => performance.now(),
  ) {}

  /** The account's save, as just loaded or just written. Never rejects, and asks once at a time. */
  async check(save: SaveFile | null): Promise<void> {
    if (!save) return;
    if (!save.world.flags[BEATEN]) {
      this.news = true;
      return;
    }
    const { api, init } = this.link;
    if (!api || !init || this.state === 'done' || this.state === 'asking') return;
    if (this.state === 'waiting' && this.now() - this.askedAt < ASK_AGAIN_MS[Math.min(this.asks, ASK_AGAIN_MS.length) - 1]) return;
    // The hub gave it while this page loaded: it is in `items`, and the player has not heard of it.
    const arrived = !!init.newItems?.includes(SCRAPJAW_PET);
    // Every account has items from the start. An empty list means that the hub could not read them.
    const before = (init.items ?? []).filter((id) => !(arrived && id === SCRAPJAW_PET));
    if (before.includes(SCRAPJAW_PET)) {
      this.state = 'done';
      return;
    }
    this.state = 'asking';
    this.askedAt = this.now();
    this.asks++;
    let has = false;
    try {
      const goals = await this.goals();
      if (!goals) {
        // This SDK has no goals: there is nothing to wait for.
        this.state = 'done';
        return;
      }
      const granted = arrived || (await goals.reportGoal(api, init, 'openworld.boss_defeated')).includes(SCRAPJAW_PET);
      const found = granted ? 'yes' : await this.look();
      if (granted || (found === 'yes' && before.length)) {
        let text = NO_NAME;
        const show = (item: EarnedItem) => {
          text = item.text;
        };
        // It takes what `items` has for old.
        await goals.announceEarned(api, { ...init, items: before }, show, [SCRAPJAW_PET]);
        this.say(text);
      }
      has = found !== 'no';
    } catch (err) {
      console.warn('[hub] Pet Scrapjaw is not confirmed yet', err);
    }
    this.state = has ? 'done' : 'waiting';
    if (has || !this.news || this.toldWaiting) return;
    this.toldWaiting = true;
    this.say(NOT_CONFIRMED);
  }

  /** Whether the hub's inventory has it: one call. A hub without items at all has nothing to wait for either. */
  private async look(): Promise<'yes' | 'no' | 'no items'> {
    try {
      const inventory = await this.link.api?.getInventory?.();
      return inventory?.items.some((item) => item.id === SCRAPJAW_PET) ? 'yes' : 'no';
    } catch (err) {
      return (err as { code?: unknown } | null)?.code === 'unsupported' ? 'no items' : 'no';
    }
  }
}
