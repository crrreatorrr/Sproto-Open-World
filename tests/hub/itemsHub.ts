import type { HubSessionState } from '@metaverse/hub-sdk/core';
import type { EquipInput, EquipResponse, Inventory, ItemDef, ItemUse, WornRow } from '@metaverse/hub-sdk/inventory';
import type { HubApi } from '../../src/hub/link';

/**
 * A pretend hub with items: the SDK's calls for them, answered by the rules of the hub's contract for one
 * account, with answers that come late, wrong or not at all. items-sdk.test.ts uses the hub's own mock.
 */

const GAME = 'sproto-open-world';
const look = (slot: string | null, text: string): ItemUse => ({ slot, kind: 'look', text });
const def = (row: Pick<ItemDef, 'id' | 'name' | 'sort' | 'sourceGame'> & Partial<ItemDef>): ItemDef => ({ type: 'wearable', howTo: '', art: {}, uses: {}, maxQty: 1, accountBound: true, mature: false, signedInOnly: false, status: 'live', ...row });

/** The rows that matter here as the hub has them, and made-up ones for the cases it has none of today. */
export const CATALOG: readonly ItemDef[] = [
  def({ id: 'fighter_duelist_title', name: 'Duelist', sort: 260, sourceGame: 'sproto-fighter', howTo: 'Win an online duel in Sproto Fighter.', uses: { hub: look('title', 'Shown with your name.') } }),
  def({ id: 'pet_scrapjaw', name: 'Scrapjaw', sort: 240, sourceGame: GAME, howTo: 'Beat Scrapjaw in Sproto Open World.', uses: { hub: look('pet', 'Follows you.'), hpos10i: look('pet', 'Follows you.') } }),
  def({ id: 'duel_warlock_robe', name: 'Warlock Robe', sort: 230, sourceGame: 'sproto', howTo: 'Clear the Boss Gauntlet in Sproto Duel.', uses: { hub: look('outfit', 'Wear the robe.'), [GAME]: look('outfit', 'Wear the robe.') } }),
  def({ id: 'pet_kennel_pup', name: 'Kennel Pup', sort: 220, sourceGame: 'nobu', howTo: 'Free every dog in NOBU: Saviour Dog.', uses: { hub: look('pet', 'Follows you.'), [GAME]: look('pet', 'Follows you.') } }),
  def({ id: 'hpos_speed_trail', name: 'Speed Trail', sort: 210, sourceGame: 'hpos10i', howTo: 'Collect all 8 emeralds in HPOS10I.', uses: { hub: look('trail', 'A trail.'), [GAME]: look('trail', 'A speed trail when you run.') } }),
  // Nothing to do here: not on the screen.
  def({ id: 'racer_racing_stripes', name: 'Racing Stripes', sort: 250, sourceGame: 'sproto-racer', uses: { hpos10i: look('feet', 'Striped shoes.') } }),
  // 18+, not out yet, and gone.
  def({ id: 'test_mature_pet', name: 'Grown-up Pet', sort: 241, sourceGame: 'nobu', mature: true, uses: { [GAME]: look('pet', 'Follows you.') } }),
  def({ id: 'test_mature_title', name: 'Grown-up', sort: 261, sourceGame: 'nobu', mature: true, uses: { hub: look('title', 'A title.') } }),
  def({ id: 'test_soon', name: 'Soon', sort: 270, sourceGame: 'nobu', status: 'unreleased', uses: { [GAME]: look('trail', 'A new trail.') } }),
  def({ id: 'test_gone', name: 'Gone', sort: 271, sourceGame: 'nobu', status: 'retired', uses: { [GAME]: look('trail', 'An old trail.') } }),
];

/**
 * `lost`: the change is stored and only its answer does not arrive. `empty` has no catalog, and `nothing`
 * has one but not a single thing owned, not even what everyone has.
 */
export type Trouble = 'offline' | 'lost' | 'empty' | 'nothing' | { code: string };

export class ItemsHub implements Pick<HubApi, 'supports' | 'getInventory' | 'equipItem' | 'onSessionState'> {
  readonly owned = new Set<string>();
  /** What was chosen for this game (null: empty on purpose), and what is worn in the plaza. */
  row: Record<string, string | null> = {};
  plaza: Record<string, string> = {};
  matureOk = false;
  session = true;
  features = ['items.v1'];
  /** The next calls go wrong like this, one each. */
  readonly trouble: { getInventory: Trouble[]; equipItem: Trouble[] } = { getInventory: [], equipItem: [] };
  /** While set, every answer waits for it. */
  gate: Promise<void> | null = null;
  readonly calls: string[] = [];
  private listener: ((state: HubSessionState) => void) | null = null;

  constructor(...owned: string[]) {
    for (const id of owned) this.owned.add(id);
  }

  shown(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const slot of ['trail', 'pet', 'outfit', 'title']) {
      const id = slot in this.row ? this.row[slot] : this.plaza[slot];
      if (id && this.owned.has(id)) out[slot] = id;
    }
    return out;
  }

  /** `init`'s answer, as far as it is about items. */
  init(): { worn: Record<string, string> } {
    return { worn: this.shown() };
  }

  supports = (feature: string): boolean => this.session && this.features.includes(feature);
  getInventory = (): Promise<Inventory> => this.answer('getInventory', () => this.inventory());
  equipItem = (input: EquipInput): Promise<EquipResponse> => this.answer('equipItem', () => this.equip(input));
  onSessionState = (listener: (state: HubSessionState) => void): (() => void) => {
    this.listener = listener;
    return () => (this.listener = null);
  };

  /** The hub closes the visit; `silent`: the SDK has not told anybody yet. */
  close(silent = false): void {
    this.session = false;
    if (!silent) this.listener?.({ status: 'ended', reason: 'expired', savesContinue: true });
  }

  private async answer<T>(call: 'getInventory' | 'equipItem', work: () => T): Promise<T> {
    this.calls.push(call);
    if (this.gate) await this.gate;
    const trouble = this.trouble[call].shift();
    if (trouble === 'offline') throw new TypeError('no network');
    if (typeof trouble === 'object') throw Object.assign(new Error(trouble.code), { code: trouble.code });
    if (!this.session) throw Object.assign(new Error('session_closed'), { code: 'session_closed' });
    const result = work();
    if (trouble === 'lost') throw Object.assign(new Error('timeout'), { code: 'timeout' });
    if (trouble === 'nothing') return { ...result, items: [], shown: {} };
    return trouble === 'empty' ? { ...result, defs: new Map(), items: [] } : result;
  }

  private inventory(): Inventory {
    return {
      catalogVersion: '1', defs: new Map(CATALOG.map((d) => [d.id, d])), targetNames: { hub: 'the plaza', hpos10i: 'HPOS10I', [GAME]: 'Sproto Open World' },
      matureOk: this.matureOk, items: ['pet_starter', ...this.owned].map((id) => ({ id, qty: 1, acquiredAt: null, from: 'starter' })), shown: this.shown(),
      worn: { hub: this.stored('hub', this.plaza), game: this.stored(GAME, this.row) },
    };
  }

  private stored(target: WornRow['target'], slots: Record<string, string | null>): WornRow {
    return { target, slots: { ...slots }, seq: 1, updatedAt: 1 };
  }

  private equip({ target, slot, itemId }: EquipInput): EquipResponse {
    const answer = () => ({ v: 1 as const, ...this.stored(GAME, this.row) });
    const refuse = (reason: EquipResponse['reason']): EquipResponse => ({ ok: false, ...answer(), reason });
    if (target !== GAME) return refuse('bad_slot');
    if (itemId !== null && CATALOG.find((d) => d.id === itemId)?.uses[GAME]?.slot !== slot) return refuse('bad_slot');
    if (itemId !== null && !this.owned.has(itemId)) return refuse('not_owned');
    this.row = { ...this.row, [slot]: itemId };
    return { ok: true, ...answer() };
  }
}

/** Let the answers that are ready arrive. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}
