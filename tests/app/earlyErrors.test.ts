import { afterEach, describe, expect, it, vi } from 'vitest';

/** The boot error buffer (app/earlyErrors.ts) the feedback window reads once it has loaded. */
class FakeWindow extends EventTarget {}
class FakeErrorEvent extends Event {
  readonly error: unknown;
  readonly message: string;
  readonly filename = '';
  readonly lineno = 0;
  constructor(type: string, init: { error?: unknown; message?: string }) {
    super(type);
    this.error = init.error;
    this.message = init.message ?? '';
  }
}
const win = new FakeWindow();
vi.stubGlobal('window', win);
vi.stubGlobal('ErrorEvent', FakeErrorEvent);
const { earlyErrors, installEarlyErrors, noteFailure, promptFeedback, resetEarlyErrors } = await import('../../src/app/earlyErrors');
installEarlyErrors();

const rejection = (reason: unknown) => Object.assign(new Event('unhandledrejection'), { reason });

describe('early errors', () => {
  afterEach(() => resetEarlyErrors());

  it('keeps the page errors and rejections from boot on, the newest few', () => {
    win.dispatchEvent(new FakeErrorEvent('error', { error: new Error('boom'), message: 'boom' }));
    win.dispatchEvent(rejection(new Error('no ground')));
    noteFailure(new Error('The game could not start'));
    expect(earlyErrors().map((e) => e.message)).toEqual(['boom', 'no ground', 'The game could not start']);
    for (let i = 0; i < 30; i++) noteFailure(`e${i}`);
    expect(earlyErrors()).toHaveLength(10);
    expect(earlyErrors().at(-1)?.message).toBe('e29');
  });

  it('hands the newest one to the feedback window once, without keeping it twice', () => {
    const seen: unknown[] = [];
    // The feedback window's own listener, installed late.
    const onError = (e: Event) => seen.push((e as FakeErrorEvent).error);
    win.addEventListener('error', onError);
    noteFailure(new Error('physics'));
    promptFeedback();
    promptFeedback();
    win.removeEventListener('error', onError);
    expect(seen).toHaveLength(1);
    expect((seen[0] as Error).message).toBe('physics');
    expect(earlyErrors()).toHaveLength(1);
  });

  it('a failure after the window is installed gets its own prompt', () => {
    const seen: string[] = [];
    const onError = (e: Event) => seen.push(((e as FakeErrorEvent).error as Error).message);
    win.addEventListener('error', onError);
    noteFailure(new Error('physics'));
    promptFeedback();
    // Later, the same millisecond or not: the ground times out.
    noteFailure(new Error('ground'));
    promptFeedback();
    win.removeEventListener('error', onError);
    expect(seen).toEqual(['physics', 'ground']);
  });

  it('nothing to hand over when nothing failed', () => {
    const onError = vi.fn();
    win.addEventListener('error', onError);
    promptFeedback();
    win.removeEventListener('error', onError);
    expect(onError).not.toHaveBeenCalled();
  });
});
