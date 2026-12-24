/**
 * The mock hub that comes with SDK 0.17.0, for tests only: one fake server, and pages without a
 * browser that the real SDK runs on. The vendored 0.16.1 has none, so `createMockHub` is undefined
 * there and the tests that need it skip themselves (`describe.skipIf(!createMockHub)`). They start by
 * themselves once 0.17.0 is vendored. Nothing under src/ imports this file, so no build has the mock.
 */
import * as mock from '@metaverse/hub-sdk/mock';
import * as core from '@metaverse/hub-sdk/core';

type Env = NonNullable<Parameters<typeof core.createHubSdk>[0]>;
type Game = 'sproto-open-world';

export interface MockPage {
  env: Env & { session: core.KeyValue; readHash(): string };
  visit: object;
  /** The page's address, from the path on. */
  address(): string;
  /** Where the page has gone (`exit`, `signIn`), or null while it is open. */
  left(): string | null;
  /** The same tab loads again, at `fragment` when given. */
  reload(fragment?: string): MockPage;
}

export interface MockPlayer {
  id: string;
  name: string;
  guest: boolean;
  readonly items: readonly string[];
  save(game: Game, data?: Record<string, unknown>): { data: Record<string, unknown> | null };
}

export interface MockHub {
  player(id?: string): MockPlayer;
  /** Opens the game from the plaza: the fragment its page starts with. */
  enter(game: Game, opts?: { player?: string }): Promise<string>;
  page(game: Game, opts?: { hash?: string; search?: string; device?: string; referrer?: string }): MockPage;
  /** The hub's sign-in screen. `url` is where signIn() went. Returns the fragment it sends back. */
  signIn(url: string, opts?: { player?: string; cancel?: boolean }): Promise<string>;
  plaza(playerId?: string): { rpc(id: string, body?: object): Promise<unknown> };
  fail(rpc: string, how: 'timeout' | 'offline' | 'lost_answer' | 'session_closed' | { error: string }, times?: number): void;
  calls(rpc?: string): readonly { rpc: string; userId: string; body: Record<string, unknown> }[];
  now(): number;
  advance(ms: number): void;
}

interface MockOptions {
  HubSdkError: unknown;
  player?: { id?: string; name?: string; guest?: boolean };
}

export const createMockHub = (mock as unknown as { createMockHub?: (options: MockOptions) => MockHub }).createMockHub;

/** beginHubVisit on a mock page: how the visit began. */
export const beginMockVisit = (page: MockPage): { kind: string } =>
  (core as unknown as { beginHubVisit(game: Game, visit: object): { kind: string } }).beginHubVisit('sproto-open-world', page.visit);
