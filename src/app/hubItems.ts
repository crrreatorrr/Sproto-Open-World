import type * as THREE from 'three';
import type { HubLink } from '../hub/link';
import { HubItems } from '../hub/items';
import type { ItemsApi } from '../hub/itemsSdk';
import type { HubLooks, LooksFrame, WornLooks } from '../render/looks/HubLooks';
import { HubItemsScreen } from '../ui/hubItems';
import type { MenuNav } from '../ui/MenuNav';
import { lazyImport } from './lazyImport';

export interface HubItemsHost {
  ui: HTMLElement;
  nav: MenuNav;
  /** Make an object's shaders without holding up a frame. */
  compile(o: THREE.Object3D): Promise<void>;
  /** The player's title has come, or gone. */
  changed(): void;
  /** App.signIn: every way to the sign-in screen goes through it. */
  signIn(): void;
}

/** The name of the slot, as the hub has it, for each look drawn here. */
const worn = (items: HubItems): WornLooks => ({ trail: items.worn('trail'), pet: items.worn('pet'), outfit: items.worn('outfit') });

/**
 * The account's items from every game: their screen (src/ui/hubItems.ts), and the looks on the player
 * (src/render/looks/). A chunk of its own, fetched once the hub visit has settled, and only when the hub
 * and its SDK have items. Play never waits for it. What is worn is neither in the simulation nor in the
 * save: it is the account's, and the hub keeps it.
 */
export class HubItemsFeature {
  readonly items: HubItems;
  private readonly list: HubItemsScreen;
  private looks: HubLooks | null = null;
  private loading = false;

  constructor(link: HubLink, private readonly host: HubItemsHost, private readonly load: () => Promise<typeof import('../render/looks/HubLooks')> = loadLooks) {
    const api = link.api as ItemsApi & Pick<NonNullable<HubLink['api']>, 'init'>;
    this.items = new HubItems(api, link.bankable ? (link.init ?? {}) : null);
    this.list = new HubItemsScreen(host.ui, host.nav, this.items, { name: () => link.accountLabel, signInLabel: () => link.signInLabel, signIn: () => host.signIn() });
    // The hub can refuse a call because the visit is over a moment before the SDK says so: Sign in comes then.
    link.subscribe(() => this.list.redraw());
    api.onSessionState?.((state) => state.status === 'ended' && this.items.end());
    // It can have been over before this page loaded. The hub then takes no change either.
    if (link.ended) this.items.end();
    let title = '';
    this.items.subscribe(() => {
      if (title === (title = this.items.title)) return;
      host.changed();
    });
    // The visit's own answer has the title's id only, and its name stands beside the player's. An answer
    // without `worn` is one where the hub could not read it: the list says it too.
    const init = link.init as { worn?: unknown } | null;
    if (this.items.worn('title') || (init && !init.worn)) void this.items.load();
  }

  /** The title worn in the plaza ('' for none). */
  get title(): string {
    return this.items.title;
  }

  /** Show the screen over the menu that is up. */
  open(): void {
    this.list.open();
  }

  /** One drawn frame of play: draw what is worn. The code for it comes when there is something to draw. */
  frame(f: LooksFrame): void {
    const look = worn(this.items);
    if (!this.looks) {
      if (this.loading || !(look.trail || look.pet || look.outfit)) return;
      this.loading = true;
      this.load().then(
        ({ HubLooks }) => (this.looks = new HubLooks((o) => this.host.compile(o))),
        (err: unknown) => console.warn('[items] the looks did not load', err),
      );
      return;
    }
    this.looks.frame(look, f);
  }

  /** The session is over: the player's body goes, and all that was drawn on and around it. */
  clear(): void {
    this.looks?.dispose();
  }

  /** What is worn and drawn (QA). */
  qa(): object {
    return { status: this.items.status, worn: worn(this.items), title: this.title, shown: this.looks?.shown ?? null };
  }
}

const loadLooks = () => lazyImport(() => import('../render/looks/HubLooks'), { label: 'your hub items', stem: 'HubLooks', offerReload: false });
