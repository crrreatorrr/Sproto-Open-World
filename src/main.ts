import './styles.css';
import './ui/shrine.css';
import './ui/hudCompact.css';
import './ui/smallScreen.css';
import { bootFailure } from './app/bootFailure';
import { installEarlyErrors } from './app/earlyErrors';
import { enterDataEpoch } from './save/dataEpoch';

// From the first moment: the feedback window, which loads after play starts, reports these too.
installEarlyErrors();
// Safari on an iPhone zooms on a pinch whatever index.html's viewport says.
document.addEventListener('gesturestart', (e) => e.preventDefault());

/**
 * Title shell: tiny on purpose (plan §3.5 budget). It shows a splash at once, then loads the game
 * (three.js, Rapier and the app) as separate chunks while physics initializes in parallel.
 */
const host = document.getElementById('app')!;
const splash = document.getElementById('splash');

/**
 * Back from the hub's sign-in the address is not yet the one the player left, and App reads it as it
 * loads: the hub visit puts it back first. Every way in from the hub has a fragment, so any other
 * start loads nothing here.
 */
async function readHubAddress(): Promise<void> {
  if (!window.location.hash) return;
  try {
    (await import('./hub/link')).beginPageVisit();
  } catch (err) {
    console.warn('[hub] the address stays as it came', err);
  }
}

async function boot(): Promise<void> {
  // A new data epoch deletes the old saves and settings once, before anything reads them.
  if (enterDataEpoch()) console.info('[save] new data epoch: local data cleared');
  try {
    if (new URLSearchParams(window.location.search).get('pvp') === '1') {
      const { startPvpArena } = await import('./app/PvpArenaMode');
      startPvpArena(host);
      splash?.remove();
      return;
    }
    await readHubAddress();
    const { App, startPhysics } = await import('./app/App');
    const physics = startPhysics();
    const app = new App(host, physics);
    app.start();
    if (import.meta.env.DEV || import.meta.env.VITE_QA === '1') {
      const { installQa } = await import('./debug/qa');
      installQa({
        ready: true,
        state: () => app.qaState(),
        clips: () => app.player?.animator?.clipNames ?? [],
        playClip: (name) => app.player?.animator?.playOnce(name) ?? false,
        teleport: (x, z) => app.qaTeleport(x, z),
        app,
      });
    }
    // The placement editor is for the dev server alone: QA and production builds never carry it.
    if (import.meta.env.DEV) {
      const { installPlacementEditor } = await import('./debug/placementEditor');
      installPlacementEditor(app);
    }
    splash?.remove();
  } catch (err) {
    if (splash) {
      splash.classList.add('failed');
      splash.querySelector('p')!.textContent = bootFailure(err);
    }
    console.error(err);
  }
}

void boot();
