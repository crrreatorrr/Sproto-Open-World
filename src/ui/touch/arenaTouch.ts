import { TouchInput, type Action } from '../../input/touch/TouchInput';
import { TouchSurface } from '../../input/touch/TouchSurface';
import './arenaTouch.css';

/** What a finger can do in the 1v1 arena. That mode reads its own keys, so these stand for themselves. */
export const ARENA = {
  fire: ['fire'], zoom: ['zoom'], jump: ['jump'], dash: ['dash'], slide: ['slide'], reload: ['reload'],
  sprint: ['sprint'], gun1: ['gun1'], gun2: ['gun2'], gun3: ['gun3'], exit: ['exit'],
} as const satisfies Record<string, Action>;

/** Each button, its label, and whether dragging on it aims. The CSS places it by its name. */
const BUTTONS: [name: keyof typeof ARENA, label: string, aims?: boolean][] = [
  ['fire', 'Fire', true], ['zoom', 'Zoom'], ['jump', 'Jump', true], ['dash', 'Dash'], ['slide', 'Slide'], ['reload', 'Reload'],
  ['gun1', '1'], ['gun2', '2'], ['gun3', '3'], ['exit', 'Exit'],
];

export interface ArenaTouch {
  input: TouchInput;
  /** Hidden (and let go of) while the result is up: its buttons are what to tap then. */
  show: (on: boolean) => void;
  /** Light the gun in hand (0 to 2). */
  gun: (slot: number) => void;
  dispose: () => void;
}

/** The arena's stick and buttons (app/PvpArenaMode.ts), under its own HUD. */
export function createArenaTouch(host: HTMLElement, before: HTMLElement): ArenaTouch {
  const input = new TouchInput();
  const root = document.createElement('div');
  root.className = 'arena-touch';
  const base = document.createElement('div');
  base.className = 'arena-stick';
  const knob = document.createElement('i');
  base.append(knob);
  root.append(base);
  for (const [name, label, aims] of BUTTONS) {
    const b = document.createElement('div');
    b.className = `arena-btn ${name}`;
    b.dataset.touch = name;
    if (aims) b.dataset.touchLook = '';
    b.textContent = label;
    root.append(b);
  }
  host.insertBefore(root, before);
  new TouchSurface(root, input, {
    action: (name) => ARENA[name as keyof typeof ARENA] ?? null,
    inStickZone: (x, y) => x < window.innerWidth * 0.42 && y > window.innerHeight * 0.2,
    sprint: () => ARENA.sprint,
    onStick: (s) => {
      base.classList.toggle('held', !!s);
      base.classList.toggle('sprint', !!s?.sprint);
      base.style.transform = s ? `translate(${s.x}px, ${s.y}px)` : '';
      knob.style.transform = s ? `translate(${s.dx}px, ${s.dy}px)` : '';
    },
  });
  const touched = () => input.touched();
  const blur = () => input.clear();
  const types = ['touchstart', 'touchend', 'touchcancel'] as const;
  for (const t of types) window.addEventListener(t, touched, { capture: true, passive: true });
  window.addEventListener('blur', blur);
  let shown = true;
  let gun = -1;
  return {
    input,
    show: (on) => {
      if (on === shown) return;
      shown = on;
      root.hidden = !on;
      input.clear();
    },
    gun: (slot) => {
      if (slot === gun) return;
      gun = slot;
      for (let i = 0; i < 3; i++) root.querySelector(`.gun${i + 1}`)!.classList.toggle('on', i === slot);
    },
    dispose: () => {
      for (const t of types) window.removeEventListener(t, touched, true);
      window.removeEventListener('blur', blur);
      root.remove();
    },
  };
}
