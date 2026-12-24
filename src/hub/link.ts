import { createHubSdk, isGameId, type HubSdk, type HubSessionInfo } from '@metaverse/hub-sdk/core';
import { hubVisitStarting } from '@metaverse/hub-sdk/progress';
import type { HubRealtime } from '@metaverse/hub-sdk/realtime';
import { lazyImport } from '../app/lazyImport';
import { HUB_GAME_ID } from './config';
import { ScrapjawPet } from './scrapjawPet';
import { beginVisit, canSignInHere, sessionEndedText, type HubInit, type HubSdkNext, type HubSessionEnd, type HubSessionState, type ProgressSafe } from './sdkNext';
import { pageServerKey } from './serverKey';

/**
 * One hub visit, as in Sproto Shooter (`src/hub/link.js` there). The hub's login is the account:
 * a portal visit arrives as `#t=<ticket>`, `init` redeems it for a game session of that account
 * (and strips it from the address), or picks up the session cached for this tab. With neither the
 * game runs standalone and makes no request.
 *
 * A player can also sign in from the game's own title and pause menu (hub SDK 0.17.0): the page leaves
 * for the hub's sign-in screen and comes back with such a ticket, at the address it left.
 *
 * What a session is used for here: the account's cloud save (src/save/slot.ts), the feedback window
 * (src/hub/feedback.ts), Pet Scrapjaw for the beaten boss (src/hub/scrapjawPet.ts), the other players
 * (src/net/presence) and the way back to the plaza. This game earns no Tickets and grants no Relic.
 */
export type HubStatus = 'connecting' | 'connected' | 'guest' | 'offline' | 'error';

/** The SDK calls this game makes. A test passes a stand-in. */
export type HubApi = Pick<HubSdk, 'init' | 'exit' | 'loadSave' | 'writeSave' | 'getSession' | 'onBeforeExit'> & Partial<Pick<HubSdk, 'reportEvent'>> & HubSdkNext;

/** The sign-in button on the title and in the pause menu. A guest keeps everything by making an account. */
export const SIGN_IN_LABEL = 'Sign in';
export const CREATE_ACCOUNT_LABEL = 'Create account';

/**
 * Errors that mean the session is gone: the chip says so and the save stays in this browser. An SDK
 * that names the end of a session itself (0.17.0 `sessionState`) is asked instead: there only a
 * sign-out stops the cloud save.
 */
const DEAD_SESSION = new Set(['session_closed', 'unauthorized', 'not_game_session', 'session_expired', 'session_superseded']);
/** A lost line to the hub's rooms is looked for this long before it is given up. */
const LINE_GIVES_UP_MS = 60_000;
const LOOPBACK_HOST = /^(localhost|[\w-]+\.localhost|127(?:\.\d{1,3}){3}|\[::1\]|::1)$/i;
const TOKEN_QUERY = /(?:^|[?&])(?:t|token|ticket|access_token|refresh_token|refresh)=/i;

export function errorCode(err: unknown): string {
  if (!err) return '';
  const code = (err as { code?: unknown }).code;
  if (typeof code === 'string' && code) return code;
  return err instanceof Error ? err.message : String(err);
}

/**
 * The hub's rule for an account name (`USERNAME` in the hub's `rpcs.ts`). A guest signs in by device
 * and Nakama names it with ten random letters of both cases, which this rule refuses. About one
 * guest in a thousand gets ten small letters and is still shown by that name.
 */
const ACCOUNT_NAME = /^[a-z0-9_-]{3,20}$/;

/** Nakama puts the username in the JWT `usn` claim. A guest has one too: see `ACCOUNT_NAME`. */
export function usernameFromToken(token: unknown): string {
  if (typeof token !== 'string') return '';
  const part = token.split('.')[1];
  if (!part) return '';
  try {
    const pad = part.length % 4 === 0 ? '' : '='.repeat(4 - (part.length % 4));
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/') + pad)) as { usn?: unknown };
    return typeof json.usn === 'string' ? json.usn.trim() : '';
  } catch {
    return '';
  }
}

/**
 * The build-time hub page (VITE_HUB_URL), as Sproto Shooter checks it. Relative `/hub/` stays on
 * this origin. An absolute URL must be https, or http on loopback (and in dev). A token in the
 * query is refused. Nothing a player types reaches this.
 */
export function trustedHubUrl(configured: string | undefined, opts: { dev?: boolean } = {}): string {
  const raw = String(configured ?? '').trim();
  if (!raw) return '/hub/';
  if (TOKEN_QUERY.test(raw)) throw new Error('hub_url_token');
  if (raw.startsWith('/')) {
    if (raw.startsWith('//')) throw new Error('hub_url');
    const path = raw.split('#')[0].split('?')[0];
    if (path.split('/').includes('..')) throw new Error('hub_url');
    return path.endsWith('/') ? path : `${path}/`;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('hub_url');
  }
  if (url.username || url.password) throw new Error('hub_url');
  if (url.search && TOKEN_QUERY.test(`?${url.search.slice(1)}`)) throw new Error('hub_url_token');
  const loopback = LOOPBACK_HOST.test(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && (loopback || opts.dev))) throw new Error('hub_origin');
  const path = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
  return `${url.origin}${path}`;
}

/** The configured hub page, without a hash or a token query. A bad setting falls back to `/hub/`. */
export function hubPageUrl(): string {
  try {
    return trustedHubUrl(import.meta.env.VITE_HUB_URL, { dev: import.meta.env.DEV });
  } catch (err) {
    console.warn('[hub] VITE_HUB_URL refused, using /hub/', err);
    return '/hub/';
  }
}

/** The hub page plus `#from=sproto-open-world`: the plaza puts the avatar back at this game's ring. */
export function hubExitUrl(page = hubPageUrl()): string {
  return `${page.replace(/\/$/, '')}/#from=${HUB_GAME_ID}`;
}

export const LOCAL_NAKAMA_URL = 'http://127.0.0.1:7350';

/**
 * Nakama's HTTP origin. VITE_NAKAMA_URL when set. A production build without it (or with it empty)
 * uses the page's own origin: Caddy proxies /v2 and /ws on play.<domain>, and the dev hub proxies
 * them for the builds it serves. Only `vite dev` without the variable uses the hub's local compose
 * Nakama, never a production build.
 */
export function nakamaUrlFor(opts: { envUrl?: string; prod?: boolean; origin?: string }): string {
  const configured = opts.envUrl?.trim();
  if (configured) return configured.replace(/\/$/, '');
  if (configured === '' || opts.prod) return opts.origin ?? '';
  return LOCAL_NAKAMA_URL;
}

/** Nakama's HTTP origin for this page. */
export function nakamaUrl(): string {
  return nakamaUrlFor({
    envUrl: import.meta.env.VITE_NAKAMA_URL,
    prod: import.meta.env.PROD,
    origin: typeof location !== 'undefined' ? location.origin : '',
  });
}

export class HubLink {
  status: HubStatus = 'offline';
  /** False only while the ticket is still being redeemed. */
  settled = true;
  /** A live game session of a hub account (a signed-in player or a hub guest): the cloud save is on. */
  bankable = false;
  playerId: string | null = null;
  /** The hub username, or `Guest`. */
  accountLabel = '';
  error: string | null = null;
  code: string | null = null;
  /** `init`'s answer for this session: the account, and the items it had as the page loaded. */
  init: HubInit | null = null;
  /** How this page's session ended (null while it lives, and with SDK 0.16.1, which cannot say). */
  ended: HubSessionEnd | null = null;
  /** This game's own item, for the account's save. */
  readonly pet = new ScrapjawPet(this);
  private guest = false;
  private readonly listeners = new Set<() => void>();

  constructor(
    readonly api: HubApi | null,
    private readonly navigate: (url: string) => void = (url) => window.location.assign(url),
  ) {}

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) {
      try {
        fn();
      } catch (err) {
        console.warn('[hub] listener failed', err);
      }
    }
  }

  markOffline(): void {
    this.status = 'offline';
    this.bankable = false;
    this.playerId = null;
    this.accountLabel = '';
    this.error = null;
    this.code = null;
    this.emit();
  }

  fail(err: unknown): void {
    this.status = 'error';
    this.bankable = false;
    this.code = errorCode(err);
    this.error = err instanceof Error ? err.message : String(err);
    this.emit();
  }

  adopt(session: HubSessionInfo, usn: string, init: HubInit | null = null): void {
    this.init = init;
    this.guest = init?.account?.guest ?? !ACCOUNT_NAME.test(usn);
    const username = this.guest ? '' : usn;
    this.playerId = session.playerId;
    this.bankable = true;
    this.error = null;
    this.code = null;
    this.status = username ? 'connected' : 'guest';
    this.accountLabel = username || 'Guest';
    this.emit();
  }

  /** A cloud save failed. True (and the chip turns to an error) when the session is gone. */
  noteSessionError(err: unknown): boolean {
    if (!DEAD_SESSION.has(errorCode(err))) return false;
    const state = this.api?.sessionState?.();
    if (state && !(state.status === 'ended' && !state.savesContinue)) return false;
    this.fail(err instanceof Error ? err : new Error(errorCode(err)));
    return true;
  }

  /**
   * The SDK's word on this page's session (0.17.0). An ended one stays this page's account: only
   * earning has stopped, and after a sign-out the cloud save too. What is played on then waits in this
   * browser under that account (src/save/slot.ts), never in the browser's own save.
   */
  noteSessionState(state: HubSessionState): void {
    this.ended = state.status === 'ended' ? state : null;
    if (this.bankable && state.status === 'ended' && !state.savesContinue) this.fail(Object.assign(new Error('session_closed'), { code: 'session_closed' }));
    else this.emit();
  }

  /** What the player is told once the session has ended ('' while it lives), as true as the save is now. */
  endedText(safe: ProgressSafe): string {
    return this.ended ? sessionEndedText(this.ended, safe) : '';
  }

  /** This SDK says itself when a session ends (0.17.0): `endedText`, not a refused save, tells the player. */
  get tellsEnd(): boolean {
    return typeof this.api?.sessionState === 'function';
  }

  /** This SDK can sign a player in from the game and bring them back (0.17.0). */
  get signsIn(): boolean {
    return !!this.api && canSignInHere(this.api);
  }

  /**
   * The sign-in button's words, or '' for no button: an account is playing, the visit is still
   * settling, or the SDK has no sign-in that comes back to the game (0.16.1).
   */
  get signInLabel(): string {
    if (!this.settled || !this.signsIn) return '';
    if (!this.bankable || this.ended) return SIGN_IN_LABEL;
    return this.guest ? CREATE_ACCOUNT_LABEL : '';
  }

  /** Leave for the hub's sign-in screen. The hub sends the player back to this address, or to it with `search`. */
  signIn(search?: string): void {
    reloadWhenBack();
    this.api?.signIn?.(HUB_GAME_ID, search === undefined ? undefined : { search });
  }

  /**
   * This hub has the room where players of this game see each other, and this page a live session for it
   * (0.17.0 `supports`). With 0.16.1, an older hub or no visit there is no such thing, and nothing is asked.
   */
  get seesOthers(): boolean {
    const { api } = this;
    return this.bankable && !this.ended && api?.supports?.('openworld.v1') === true && api.getSession?.()?.playerId === this.playerId;
  }

  /** The SDK's sockets, fetched when they are first wanted. The answer opens a line with this page's session, or gives null without one. */
  async realtime(): Promise<() => HubRealtime | null> {
    const { realtimeFromSdk } = await lazyImport(() => import('@metaverse/hub-sdk/realtime'), { label: 'the other players', stem: 'realtime', offerReload: false });
    return () => (this.seesOthers ? realtimeFromSdk(this.api as HubSdk, { serverUrl: nakamaUrl(), reconnect: { giveUpAfterMs: LINE_GIVES_UP_MS } }) : null);
  }

  /**
   * Leave for the plaza. A live session is closed by the SDK, which then navigates to
   * `<hub>/#from=sproto-open-world`. Standalone play still goes there (the SDK's exit only leaves
   * when a session is open).
   */
  exitToHub(): void {
    let delegated = false;
    try {
      if (this.bankable && this.api) {
        this.api.exit('return');
        delegated = true;
      }
    } catch {
      /* still leave */
    }
    this.bankable = false;
    if (!delegated) this.navigate(hubExitUrl());
  }
}

/**
 * The browser's Back can bring this page out of its cache after it left for the sign-in screen, with
 * a visit that may be over by then: it loads again, and finds out whose save it plays.
 */
function reloadWhenBack(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) window.location.reload();
  });
}

/**
 * How long one hub request may take before the SDK gives up on it (hub-sdk 0.12.0
 * `requestTimeoutMs`): a hung hub then rejects `init` with `timeout`, and the title stops waiting.
 */
export const HUB_REQUEST_TIMEOUT_MS = 15_000;
/**
 * The visit's own backstop, should `init` never answer at all (an SDK without timeouts, a request
 * the browser holds): two timed-out requests and a margin. After it the visit has failed for good.
 */
export const HUB_SETTLE_TIMEOUT_MS = 2 * HUB_REQUEST_TIMEOUT_MS + 5_000;

async function settle(link: HubLink, api: HubApi, now: () => number, abandoned: () => boolean): Promise<void> {
  try {
    const init: HubInit | null = await api.init(HUB_GAME_ID);
    // Given up on already: a late answer never signs the page in mid-session.
    if (abandoned()) return;
    const session = api.getSession?.() ?? null;
    if (!session || !session.playerId || session.game !== HUB_GAME_ID) {
      link.markOffline();
      // The login ended before this page loaded: the player is told why the account is not here.
      const state = api.sessionState?.();
      if (state?.status === 'ended') link.noteSessionState(state);
      return;
    }
    if (session.expiresAt && session.expiresAt <= now()) {
      link.fail(new Error('session_expired'));
      return;
    }
    link.adopt(session, usernameFromToken(session.token), init);
    // A session that ended earlier in this tab, and one that ends while the page is open.
    const state = api.sessionState?.();
    if (state) link.noteSessionState(state);
    api.onSessionState?.((next) => link.noteSessionState(next));
  } catch (err) {
    if (abandoned()) return;
    // A ticket that would not redeem, or a hub that did not answer (`timeout`): play on with the
    // browser's own save.
    console.warn('[hub] no hub session', err);
    link.fail(err);
  }
}

/**
 * This page's address as the player left it for the hub's sign-in (hub SDK 0.17.0 `beginHubVisit`).
 * main.ts calls it before the app reads the address; the ticket stays there for `init`.
 */
export function beginPageVisit(): void {
  beginVisit(HUB_GAME_ID, hubPageUrl());
}

function visitStarting(): boolean {
  try {
    return hubVisitStarting(HUB_GAME_ID);
  } catch {
    return false;
  }
}

/** The SDK's options for this page. */
export function hubSdkOptions(): NonNullable<Parameters<typeof createHubSdk>[0]> {
  return { serverUrl: nakamaUrl(), serverKey: pageServerKey(), hubUrl: hubPageUrl(), requestTimeoutMs: HUB_REQUEST_TIMEOUT_MS };
}

function browserApi(): HubApi | null {
  if (!isGameId(HUB_GAME_ID)) return null;
  return createHubSdk(hubSdkOptions());
}

/**
 * Start the hub visit without waiting for it: the link comes back at once (`connecting` when there
 * is a session to settle) and `ready` resolves with it once it is connected, a guest, offline or
 * failed. Never throws; `ready` never rejects.
 */
export function startHub(opts: {
  api?: HubApi | null;
  navigate?: (url: string) => void;
  now?: () => number;
  /** A ticket in the address or a session cached in this tab (hub-sdk `hubVisitStarting`). */
  starting?: boolean;
  /** The backstop for an `init` that never answers (HUB_SETTLE_TIMEOUT_MS). */
  settleTimeoutMs?: number;
} = {}): { link: HubLink; ready: Promise<HubLink> } {
  let api: HubApi | null;
  try {
    api = opts.api === undefined ? browserApi() : opts.api;
  } catch (err) {
    const link = new HubLink(null, opts.navigate);
    link.fail(err);
    return { link, ready: Promise.resolve(link) };
  }
  const link = new HubLink(api, opts.navigate);
  if (!api) return { link, ready: Promise.resolve(link) };
  // Without a ticket or a cached session `init` makes no request and the visit is standalone at
  // once: the title does not wait for it. With one, the title waits to know whose save to show.
  if (opts.starting ?? visitStarting()) {
    link.status = 'connecting';
    link.settled = false;
  }
  let gaveUp = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const backstop = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      gaveUp = true;
      console.warn('[hub] the hub did not answer; playing on this browser');
      link.fail(Object.assign(new Error('timeout'), { code: 'timeout' }));
      resolve();
    }, opts.settleTimeoutMs ?? HUB_SETTLE_TIMEOUT_MS);
  });
  const settled = settle(link, api, opts.now ?? (() => Date.now()), () => gaveUp);
  const ready = Promise.race([settled, backstop]).then(() => {
    clearTimeout(timer);
    link.settled = true;
    return link;
  });
  return { link, ready };
}

let pageHub: { link: HubLink; ready: Promise<HubLink> } | null = null;

/** This page's hub visit, started once. */
export function pageHubVisit(): { link: HubLink; ready: Promise<HubLink> } {
  pageHub ??= startHub();
  return pageHub;
}

/** The SDK for the feedback window: this page's session, or null when there is none to use. */
export async function connectHub(): Promise<HubSdk | null> {
  const link = await pageHubVisit().ready;
  return link.api ? (link.api as HubSdk) : null;
}
