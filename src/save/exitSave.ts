import type { SaveSlot } from './slot';

/**
 * Saving when the page goes away (QA OW-014), as Quit to title does: what was earned since the last
 * autosave is kept.
 *
 * - The tab is hidden (`visibilitychange`): the game pauses (App) and is saved here. The page is
 *   still alive, so an account's save goes to the cloud with a normal push at once, not after the
 *   store's push delay: a background tab the browser discards, an OS shutdown or a crash after this
 *   point loses nothing.
 * - The page is left (`pagehide`): saved again, and an account save not yet in the cloud is sent once
 *   with `keepalive` (SaveSlot.flushOnExit), re-armed when the page comes back from the cache.
 *
 * `save` is App's own exit save, which already refuses while dead, behind the loading veil, after god
 * mode, or off a session. Returns a function that unbinds it all.
 */
type Listen = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;

export interface ExitSaveTargets {
  window: Listen;
  document: Listen & { readonly hidden: boolean };
}

export function bindExitSave(
  save: () => void,
  slot: Pick<SaveSlot, 'flushOnExit' | 'pageShown' | 'pushNow'>,
  on: ExitSaveTargets = { window: globalThis.window, document: globalThis.document },
): () => void {
  const trySave = () => {
    try {
      save();
    } catch (err) {
      console.warn('[save] could not save on the way out', err);
    }
  };
  const onVisibility = () => {
    if (!on.document.hidden) return;
    trySave();
    void slot.pushNow();
  };
  const onPageHide = () => {
    trySave();
    slot.flushOnExit();
  };
  const onPageShow = (e: Event) => {
    if ((e as PageTransitionEvent).persisted) slot.pageShown();
  };
  on.document.addEventListener('visibilitychange', onVisibility);
  on.window.addEventListener('pagehide', onPageHide);
  on.window.addEventListener('pageshow', onPageShow);
  return () => {
    on.document.removeEventListener('visibilitychange', onVisibility);
    on.window.removeEventListener('pagehide', onPageHide);
    on.window.removeEventListener('pageshow', onPageShow);
  };
}
