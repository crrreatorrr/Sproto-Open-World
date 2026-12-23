/**
 * Lightweight Free 1v1 PvP Arena runner (`?pvp=1` or Title Screen "Free 1v1 Arena").
 *
 * Drives the pure deterministic 30 Hz zero-Rapier PvP sim (`src/sim/pvp/sim.ts`, Sim v3 — no
 * Second Wind) with Seat 0 controlled by keyboard/mouse, gamepad or touch and Seat 1 driven by a
 * deterministic sparring bot.
 */
import * as THREE from 'three';
import { createPvpClient, type PvpClient, type PvpTransport } from '../net/pvpClient';
import { ARENA_R, ARENA_SOLIDS, ARENA_WALL_H } from '../sim/pvp/arena';
import { DT, MATCH_TICKS, PVP_SIM_VERSION, PVP_TUNING, STOCK_GUNS } from '../sim/pvp/rules';
import { createMatch, stepMatch, type PartialPvpWish, type PvpShotEvent } from '../sim/pvp/sim';
import { createSparringBot } from './pvpBot';
import { lazyImport } from './lazyImport';
import { touchFirst } from '../input/touch/TouchInput';
import { deviceQuality } from '../render/autoQuality';
import { QUALITY } from '../render/quality';
import { smallScreenCap } from '../render/Renderer';
import { loadSettings } from '../ui/settings';
import type { ArenaTouch } from '../ui/touch/arenaTouch';

/** Online, the server counts as gone after this long without a word from it (it answers pings every 0.5 s). */
const QUIET_SECONDS = 10;

interface WsHandle {
  transport: PvpTransport;
  close: () => void;
  /** Whether the connection ever opened, and whether it has closed. */
  opened: () => boolean;
  closed: () => boolean;
}

function createWsTransport(url: string): WsHandle {
  let opened = false;
  let closed = false;
  let ws: WebSocket;
  try {
    ws = new WebSocket(url);
  } catch {
    // Not an address the browser will connect to.
    return { transport: { send: () => {} }, close: () => {}, opened: () => false, closed: () => true };
  }
  const msgListeners = new Set<(msg: { opCode: number; json: () => unknown }) => void>();
  const closeListeners = new Set<() => void>();
  const queue: string[] = [];
  ws.addEventListener('open', () => {
    opened = true;
    for (const payload of queue.splice(0)) ws.send(payload);
  });
  ws.addEventListener('message', (ev) => {
    try {
      const parsed = JSON.parse(String(ev.data)) as { opCode?: number; data?: unknown };
      if (typeof parsed.opCode !== 'number') return;
      const pkt = { opCode: parsed.opCode, json: () => parsed.data };
      for (const fn of msgListeners) fn(pkt);
    } catch {
      // Ignore malformed packets.
    }
  });
  ws.addEventListener('close', () => {
    closed = true;
    for (const fn of closeListeners) fn();
  });
  return {
    transport: {
      send: (op, data) => {
        // JSON.stringify makes an object of a typed array; the input frame goes as a list of its bytes.
        const raw = JSON.stringify({ opCode: op, data: data instanceof Uint8Array ? Array.from(data) : data });
        if (ws.readyState === WebSocket.OPEN) ws.send(raw);
        else if (ws.readyState === WebSocket.CONNECTING) queue.push(raw);
      },
      onMessage: (fn) => {
        msgListeners.add(fn);
        return () => msgListeners.delete(fn);
      },
      onClose: (fn) => {
        closeListeners.add(fn);
        return () => closeListeners.delete(fn);
      },
    },
    close: () => ws.close(),
    opened: () => opened,
    closed: () => closed,
  };
}

type TapAction = 'fire' | 'jump' | 'dash' | 'reload' | 'slide';
const TAP_KEYS: Record<string, TapAction> = { Space: 'jump', KeyQ: 'dash', KeyR: 'reload', KeyC: 'slide' };
const TAP_BUTTONS: [number, TapAction][] = [[0, 'jump'], [1, 'dash'], [2, 'reload'], [4, 'slide'], [7, 'fire']];

export function startPvpArena(host: HTMLElement): () => void {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const cap = QUALITY[deviceQuality(loadSettings().quality)].pixelRatio;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Math.max(cap, smallScreenCap(window.innerWidth, window.innerHeight))));
  renderer.setSize(window.innerWidth, window.innerHeight);
  host.replaceChildren(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x161d2e);
  scene.fog = new THREE.Fog(0x161d2e, 40, 120);

  const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 200);

  scene.add(new THREE.HemisphereLight(0xcbe2ff, 0x2a2433, 0.9));
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.1);
  sun.position.set(22, 38, 16);
  scene.add(sun);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(ARENA_R, 48),
    new THREE.MeshStandardMaterial({ color: 0x2b3347, roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(ARENA_R, ARENA_R, ARENA_WALL_H, 48, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x3b4661, side: THREE.BackSide, roughness: 0.85 }),
  );
  wall.position.y = ARENA_WALL_H / 2;
  scene.add(wall);

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x5c6b8a, roughness: 0.75 });
  for (const box of ARENA_SOLIDS) {
    const sx = box.max[0] - box.min[0];
    const sy = box.max[1] - box.min[1];
    const sz = box.max[2] - box.min[2];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), pillarMat);
    mesh.position.set((box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2);
    scene.add(mesh);
  }

  const oppMat = new THREE.MeshStandardMaterial({ color: 0xff5a5f, emissive: 0x3a0c10, roughness: 0.5 });
  const oppMesh = new THREE.Mesh(new THREE.CapsuleGeometry(PVP_TUNING.playerRadius, 1.0, 6, 12), oppMat);
  scene.add(oppMesh);

  // HUD overlay
  const hud = document.createElement('div');
  hud.style.cssText = 'position:fixed;inset:0;pointer-events:none;font:600 14px/1.4 system-ui,sans-serif;color:#eef3ff;text-shadow:0 1px 3px #000';
  const topBar = document.createElement('div');
  topBar.className = 'arena-top';
  topBar.style.cssText = 'position:absolute;top:max(14px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);background:rgba(12,16,28,.75);padding:6px 14px;border-radius:8px;white-space:nowrap';
  const botBar = document.createElement('div');
  botBar.className = 'arena-status'; // arenaTouch.css moves both clear of the thumbs.
  botBar.style.cssText = 'position:absolute;bottom:max(18px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);background:rgba(12,16,28,.75);padding:8px 16px;border-radius:8px;white-space:nowrap';
  const cross = document.createElement('div');
  cross.textContent = '+';
  cross.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:20px;opacity:.85';
  const banner = document.createElement('div');
  banner.style.cssText = 'position:absolute;top:36%;left:50%;transform:translate(-50%,-50%);display:none;flex-direction:column;align-items:center;gap:10px;background:rgba(12,16,28,.9);padding:20px 28px;border-radius:12px;pointer-events:auto';
  hud.append(topBar, botBar, cross, banner);
  host.append(hud);

  const params = new URLSearchParams(window.location.search);
  const wsUrl = params.get('ws');
  const accountId = params.get('account') || 'local_player';
  let wsHandle: WsHandle | null = null;
  let onlineClient: PvpClient | null = null;
  let sentReady = false;
  let quiet = 0; // seconds of play since the server last said something
  if (wsUrl) {
    wsHandle = createWsTransport(wsUrl);
    wsHandle.transport.onMessage?.(() => { quiet = 0; });
    onlineClient = createPvpClient({
      accountId,
      transport: wsHandle.transport,
      clock: () => performance.now(),
      predict: true,
    });
  }

  let seed = 7;
  let state = createMatch(seed);
  let bot = createSparringBot();
  let yaw = state.players[0].yaw;
  let pitch = 0;
  let slot = 0;
  let firing = false;
  let zooming = false;
  /** Zoomed by a tap on the screen's button, until the next tap or a sprint. */
  let touchZoom = false;
  let hitFlash = 0;
  const keys = new Set<string>();
  /** Pressed since the last sim tick, so a tap shorter than a tick still counts. */
  const taps = new Set<TapAction>();
  /** The stick and buttons on the screen (ui/touch/arenaTouch.ts): fetched once a finger is in use. */
  let fingers: ArenaTouch | null = null;
  let actions: typeof import('../ui/touch/arenaTouch').ARENA | null = null;
  let left = false;
  let touchLoad: Promise<void> | null = null;
  const startTouch = () => {
    touchLoad ??= lazyImport(() => import('../ui/touch/arenaTouch'), { label: 'the arena controls', stem: 'arenaTouch' }).then((m) => {
      if (left) return;
      actions = m.ARENA;
      fingers = m.createArenaTouch(host, hud);
    }, (err: unknown) => {
      console.warn('[touch] arena controls not loaded', err);
    });
  };
  if (touchFirst()) startTouch();
  window.addEventListener('touchstart', startTouch, { passive: true });
  /** The failure on the banner now, if any. */
  let shownProblem: string | null = null;

  const exitToTitle = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('pvp');
    url.searchParams.delete('ws');
    window.location.assign(url.toString());
  };

  /** Why there is no match to play, or null while there is one (or its result, or a wait for it). */
  const onlineProblem = (): string | null => {
    if (!onlineClient || !wsHandle || onlineClient.phase() === 'done') return null;
    const refused = onlineClient.rejectReason();
    if (refused !== null && onlineClient.phase() === 'joining') {
      return `The server refused the join: ${refused}`;
    }
    if (wsHandle.closed()) {
      const why = refused !== null ? ` (${refused})` : '';
      return wsHandle.opened() ? `The connection was lost${why}` : 'Could not reach the server';
    }
    return quiet > QUIET_SECONDS ? 'The server is not answering' : null;
  };

  const showBanner = (title: string, ...buttons: HTMLElement[]) => {
    document.exitPointerLock?.();
    const h = document.createElement('div');
    h.textContent = title;
    h.style.fontSize = '24px';
    const back = document.createElement('button');
    back.textContent = fingers ? 'Back to Title' : 'Back to Title (Esc / B)';
    back.onclick = exitToTitle;
    if (fingers) for (const b of [...buttons, back]) b.style.cssText = 'font:inherit;font-size:16px;min-height:44px;padding:8px 20px';
    banner.replaceChildren(h, ...buttons, back);
    banner.style.display = 'flex';
  };

  const resetMatch = () => {
    seed += 1;
    state = createMatch(seed);
    bot = createSparringBot();
    yaw = state.players[0].yaw;
    pitch = 0;
    slot = 0;
    touchZoom = false;
    taps.clear();
    banner.style.display = 'none';
  };

  const onKeyDown = (e: KeyboardEvent) => {
    keys.add(e.code);
    if (e.repeat) return; // Held down: only a new press acts.
    const tap = TAP_KEYS[e.code];
    if (tap) taps.add(tap);
    if (e.code === 'Digit1') slot = 0;
    else if (e.code === 'Digit2') slot = 1;
    else if (e.code === 'Digit3') slot = 2;
    else if (e.code === 'Escape') exitToTitle();
    else if (e.code === 'KeyR' && !onlineClient && state.phase === 'done') resetMatch();
  };
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
  const onMouseDown = (e: MouseEvent) => {
    if (fingers?.input.echo()) return; // What a tap leaves behind, not a mouse.
    const isLive = onlineClient ? onlineClient.phase() === 'live' : state.phase === 'live';
    if (document.pointerLockElement !== renderer.domElement && isLive) {
      renderer.domElement.requestPointerLock?.();
    }
    if (e.button === 0) {
      firing = true;
      taps.add('fire');
    }
    if (e.button === 2) zooming = true;
  };
  const onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) firing = false;
    if (e.button === 2) zooming = false;
  };
  const onMouseMove = (e: MouseEvent) => {
    if (document.pointerLockElement !== renderer.domElement) return;
    const sens = zooming ? 0.0014 : 0.0024;
    yaw -= e.movementX * sens;
    pitch = Math.max(-1.35, Math.min(1.35, pitch - e.movementY * sens));
  };
  const onContext = (e: Event) => e.preventDefault();
  const onResize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('contextmenu', onContext);
  window.addEventListener('resize', onResize);

  let acc = 0;
  let last = performance.now();
  let raf = 0;
  /** Pad buttons down on the last frame; null until a pad is seen, whose held buttons are not presses. */
  let padWas: boolean[] | null = null;

  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;

    // Gamepad polling
    const pad = navigator.getGamepads?.().find((g) => g?.connected) ?? null;
    let moveX = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    let moveZ = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    let padFire = false;
    let padZoom = false;
    let padDash = false;
    let padReload = false;
    let padSlide = false;
    if (!pad) padWas = null;
    if (pad) {
      const dead = (v: number) => (Math.abs(v) < 0.16 ? 0 : v);
      moveX = Math.max(-1, Math.min(1, moveX + dead(pad.axes[0] ?? 0)));
      moveZ = Math.max(-1, Math.min(1, moveZ - dead(pad.axes[1] ?? 0)));
      yaw -= dead(pad.axes[2] ?? 0) * dt * (zooming ? 1.5 : 2.6);
      pitch = Math.max(-1.35, Math.min(1.35, pitch - dead(pad.axes[3] ?? 0) * dt * (zooming ? 1.2 : 2.0)));
      padFire = (pad.buttons[7]?.value ?? 0) > 0.35;
      padZoom = (pad.buttons[6]?.value ?? 0) > 0.35;
      padDash = Boolean(pad.buttons[1]?.pressed);
      padReload = Boolean(pad.buttons[2]?.pressed);
      padSlide = Boolean(pad.buttons[4]?.pressed);
      const is = pad.buttons.map((button, i) => (i === 7 ? padFire : button.pressed));
      const was = padWas ?? is;
      const pressed = (i: number) => Boolean(is[i]) && !was[i];
      padWas = is;
      for (const [button, tap] of TAP_BUTTONS) if (pressed(button)) taps.add(tap);
      const done = onlineClient ? onlineClient.phase() === 'done' : state.phase === 'done';
      if (done && !onlineClient && pressed(0)) resetMatch();
      // B is the dash while there is a fight, and leaves at any other time; Start always leaves.
      const fighting = !done && (!onlineClient || (onlineClient.phase() === 'live' && shownProblem === null));
      if (pressed(9) || (pressed(1) && !fighting)) exitToTitle();
    }

    if (fingers && actions) {
      const t = fingers.input;
      fingers.show(banner.style.display === 'none');
      moveX = Math.max(-1, Math.min(1, moveX + t.move.x));
      moveZ = Math.max(-1, Math.min(1, moveZ + t.move.y));
      const look = t.takeLook();
      const sens = touchZoom ? 0.0014 : 0.0024;
      yaw -= look.x * sens;
      pitch = Math.max(-1.35, Math.min(1.35, pitch - look.y * sens));
      for (const tap of ['fire', 'jump', 'dash', 'reload', 'slide'] as const) if (t.wasPressed(actions[tap])) taps.add(tap);
      // A thumb can't hold the zoom and fire: one tap zooms, the next lets go. So does a sprint: the sim
      // drops the zoom then, and takes it up again only once it has been let go of.
      if (t.wasPressed(actions.zoom)) touchZoom = !touchZoom;
      if (t.isDown(actions.sprint)) touchZoom = false;
      for (const [i, gun] of [actions.gun1, actions.gun2, actions.gun3].entries()) if (t.wasPressed(gun)) slot = i;
      fingers.gun(slot);
      if (t.wasPressed(actions.exit)) exitToTitle();
      t.endFrame();
    }
    const held = (name: 'fire' | 'sprint' | 'slide') => !!fingers && !!actions && fingers.input.isDown(actions[name]);

    /** This tick's input. It takes the taps, so each acts on one tick only. */
    const takeWish = (): PartialPvpWish => {
      const wish = {
        yaw,
        pitch,
        moveX,
        moveZ,
        fire: firing || padFire || held('fire') || taps.has('fire'),
        zoom: zooming || touchZoom || padZoom,
        sprint: keys.has('ShiftLeft') || held('sprint'),
        jump: taps.has('jump'), // The press, not the held key: the sim jumps again on every tick it is set.
        dash: keys.has('KeyQ') || padDash || taps.has('dash'),
        reload: keys.has('KeyR') || padReload || taps.has('reload'),
        slide: keys.has('KeyC') || padSlide || held('slide') || taps.has('slide'),
        slot,
      };
      taps.clear();
      return wish;
    };

    if (onlineClient) {
      if (onlineClient.phase() === 'lobby' && !sentReady) {
        sentReady = true;
        onlineClient.ready();
      }
      quiet += dt;
      if (onlineClient.phase() !== 'live') taps.clear();
      if (!wsHandle?.closed()) onlineClient.update(now, takeWish);
      const snap = onlineClient.sample(now);
      const seat = onlineClient.seat() === 1 ? 1 : 0;
      const oppSeat = seat === 0 ? 1 : 0;
      const pred = onlineClient.predictedLocal();
      const p0 = pred ?? snap?.players[seat] ?? state.players[0];
      const p1 = snap?.players[oppSeat] ?? state.players[1];

      const isZoom = pred ? pred.zooming : (zooming || touchZoom || padZoom);
      camera.fov = isZoom ? (p0.slot === 2 ? 32 : 55) : 75;
      camera.updateProjectionMatrix();
      const off = pred ? onlineClient.renderOffset() : { x: 0, y: 0, z: 0 }; // eases out corrections
      camera.position.set(p0.x + off.x, p0.y + off.y + 1.6, p0.z + off.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;

      oppMesh.visible = p1.alive;
      oppMesh.position.set(p1.x, p1.y + 0.9, p1.z);

      const rtt = onlineClient.rttMs();
      const secsLeft = Math.max(0, Math.ceil((MATCH_TICKS - (snap?.tick ?? 0)) * DT));
      const gun = STOCK_GUNS[p0.slot]!;
      const refused = onlineClient.rejectReason(); // with the match still up, it may be one message only
      topBar.textContent = `FREE 1v1 ARENA · ONLINE (${onlineClient.phase().toUpperCase()}) · ${secsLeft}s · RTT ${rtt !== null ? Math.round(rtt) : '--'}ms · OPP HP ${Math.ceil(p1.hp / 1000)}${refused !== null ? ` · Server refused: ${refused}` : ''}`;
      botBar.textContent = `HP ${Math.ceil(p0.hp / 1000)}  SH ${Math.ceil(p0.shield / 1000)}  ·  [${p0.slot + 1}] ${gun.name}${fingers ? '' : ' · 1/2/3 Guns · Esc / Start Exit'}`;

      const problem = onlineProblem();
      if (problem !== shownProblem) {
        shownProblem = problem;
        banner.style.display = 'none';
        if (problem !== null) showBanner(problem);
      }
      if (onlineClient.phase() === 'done' && banner.style.display === 'none') {
        const res = onlineClient.result();
        const title = res?.winner === seat ? 'VICTORY' : res?.winner === oppSeat ? 'DEFEAT' : 'DRAW';
        showBanner(`${title} (${res?.reason ?? res?.outcome ?? 'end'})`);
      }
      renderer.render(scene, camera);
      return;
    }

    acc += dt;
    while (acc >= DT) {
      acc -= DT;
      if (state.phase === 'live') {
        const events: PvpShotEvent[] = [];
        stepMatch(state, [takeWish(), bot(state)], events);
        if (events.some((ev) => ev.shooter === 0 && ev.hits > 0)) hitFlash = 0.14;
      }
    }

    const p0 = state.players[0];
    const p1 = state.players[1];
    camera.fov = p0.zooming ? (p0.slot === 2 ? 32 : 55) : 75;
    camera.updateProjectionMatrix();
    camera.position.set(p0.x, p0.y + (p0.slideT > 0 ? 0.9 : 1.6), p0.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = p0.yaw;
    camera.rotation.x = p0.pitch;

    oppMesh.visible = p1.alive;
    oppMesh.position.set(p1.x, p1.y + 0.9, p1.z);
    hitFlash = Math.max(0, hitFlash - dt);
    oppMat.emissive.setHex(hitFlash > 0 ? 0xffffff : 0x3a0c10);

    const secsLeft = Math.max(0, Math.ceil((MATCH_TICKS - state.tick) * DT));
    const gun = STOCK_GUNS[p0.slot]!;
    topBar.textContent = `FREE 1v1 ARENA (SIM v${PVP_SIM_VERSION})  ·  ${secsLeft}s  ·  BOT HP ${Math.ceil(p1.hp / 1000)} / SH ${Math.ceil(p1.shield / 1000)}`;
    botBar.textContent = `HP ${Math.ceil(p0.hp / 1000)}  SH ${Math.ceil(p0.shield / 1000)}  ·  [${p0.slot + 1}] ${gun.name} ${p0.mag[p0.slot]}/${gun.stats.magSize}${fingers ? '' : '  ·  Click to aim · 1/2/3 Guns · Esc / Start Exit'}`;

    if (state.phase === 'done' && banner.style.display === 'none') {
      const title = state.winner === 0 ? 'VICTORY' : state.winner === 1 ? 'DEFEAT' : 'DRAW';
      const again = document.createElement('button');
      again.textContent = fingers ? 'Rematch' : 'Rematch (R / A)';
      again.onclick = resetMatch;
      showBanner(`${title} (${state.reason ?? state.outcome ?? 'end'})`, again);
    }

    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(raf);
    left = true;
    fingers?.dispose();
    window.removeEventListener('touchstart', startTouch);
    wsHandle?.close();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('contextmenu', onContext);
    window.removeEventListener('resize', onResize);
    renderer.dispose();
  };
}
