import { ICONS } from '../icons';
import type { ButtonName } from './touchLayout';

/** The touch buttons' icons, drawn as ui/icons.ts draws the HUD's: inline, 24 × 24, in `currentColor`. */
const svg = (body: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const line = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const path = (d: string) => svg(`<path d="${d}" ${line}/>`);

const HEAVY = svg(`<path d="M13 3l8 8-4 4-8-8z" fill="currentColor"/><path d="M12 12l-8 8M3 9c1-3 3-5 6-6" ${line}/>`);
const DODGE = path('M4 17c2-7 7-10 14-9M14 4l4.500 4-4 4.500M4 21h8');
const CHARGE = svg(`<path d="M3 4c0 5 3 7 6 7h6c3 0 6-2 6-7" ${line}/><path d="M8 11h8l-1.500 8a2.600 2.600 0 0 1-5 0z" fill="currentColor"/>`);
const JUMP = path('M12 15V4M7 9l5-5 5 5M5 20h14');
const LAND = path('M12 4v11M7 10l5 5 5-5M5 20h14');
const SHIELD = path('M12 2.500l8 3v6c0 5-3.400 8.500-8 10-4.600-1.500-8-5-8-10v-6zM12 7v9M8.500 11h7');
const LOCK = svg(`<circle cx="12" cy="12" r="6.500" ${line}/><path d="M12 2v5M12 17v5M2 12h5M17 12h5" ${line}/><circle cx="12" cy="12" r="1.600" fill="currentColor"/>`);
const TONIC = svg(`<path d="M9.500 3h5M10.500 3v5L6 15.500A4 4 0 0 0 9.500 21h5a4 4 0 0 0 3.500-5.500L13.500 8V3" ${line}/><path d="M7.500 15h9a3 3 0 0 1-2 4.500h-5a3 3 0 0 1-2-4.500z" fill="currentColor"/>`);
const BULL = svg(`<path d="M2.500 4c0 4 2 5.500 5 5.500M21.500 4c0 4-2 5.500-5 5.500" ${line}/><path d="M7 8h10l-1.500 9.500a3.600 3.600 0 0 1-7 0z" ${line}/><path d="M10.500 17.500h.1M13.500 17.500h.1" ${line}/>`);
const FIRE = svg(`<path d="M3 9h11l2 1.500h5v3h-9.500L10 18H5.500L7 13.500H3z" fill="currentColor"/><path d="M19 4l-1.500 2.500M22 6.500L19.500 8" ${line}/>`);
const ZOOM = path('M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500L21 21M10.500 7.500v6M7.500 10.500h6');
const MELEE = svg(`<path d="M6 11V8.500a1.700 1.700 0 0 1 3.300 0 1.700 1.700 0 0 1 3.300 0 1.700 1.700 0 0 1 3.300 0V10a1.700 1.700 0 0 1 3.100 1v3.500A5.500 5.500 0 0 1 13.500 20h-2A5.500 5.500 0 0 1 6 14.500z" ${line}/><path d="M6 13h6" ${line}/>`);
const RELOAD = path('M19.500 12a7.500 7.500 0 1 1-2.300-5.400M19.500 3v4.500H15');
const SLIDE = svg(`<circle cx="7" cy="6.500" r="2.300" fill="currentColor"/><path d="M8 11l4 4 8 2M8 11l-3 4 5 3M3 21h18" ${line}/>`);
const DASH = path('M9 5l7 7-7 7M15 5l7 7-7 7M2 9h4M2 15h4');
const HOOK = path('M12 2v11M12 13a4.500 4.500 0 1 1-6.500 4M5.500 17l-2.500-1.500M5.500 17l3-1.500M9 5l3-3 3 3');
const GALLOP = path('M5 13l7-7 7 7M5 20l7-7 7 7');
const WHEEL = svg(`<circle cx="12" cy="12" r="2.200" fill="currentColor"/>${[0, 60, 120, 180, 240, 300].map((a) => `<circle cx="12" cy="4.500" r="2" ${line} transform="rotate(${a} 12 12)"/>`).join('')}`);
const MORE = svg('<circle cx="5" cy="12" r="2.200" fill="currentColor"/><circle cx="12" cy="12" r="2.200" fill="currentColor"/><circle cx="19" cy="12" r="2.200" fill="currentColor"/>');
const BOOK = path('M12 6c-2-1.700-5-2-9-2v14c4 0 7 .300 9 2 2-1.700 5-2 9-2V4c-4 0-7 .300-9 2zM12 6v14');
const THROW = svg(`<circle cx="5" cy="17" r="3" fill="currentColor"/><path d="M6 11C8 5 14 4 19 9M20 4v5.500h-5.500" ${line}/>`);
const NEXT = path('M5 5l8 7-8 7M18 5v14');
const TOTEM = path('M8 3h8v6H8zM8 9h8v6H8zM8 15h8v6H8zM5 6h3M16 6h3M10.500 6h.1M13.500 6h.1M10.500 12h3M10.500 18h3');
/** The gun of one hand: the other's place is empty. */
const flip = (icon: string) => icon.replace('<svg ', '<svg style="transform:scaleX(-1)" ');

/** The HUD's own parts have their own faces, so they are not here. */
export const TOUCH_ICONS: Partial<Record<ButtonName, string>> = {
  light: ICONS.physical, heavy: HEAVY, block: SHIELD, dodge: DODGE, charge: CHARGE, jump: JUMP, land: LAND, lock: LOCK, potion: TONIC, callMount: BULL,
  fire: FIRE, fireBoth: FIRE, fireLeft: flip(FIRE), fireRight: FIRE, zoom: ZOOM, melee: MELEE, reload: RELOAD, reloadLeft: flip(RELOAD), reloadRight: RELOAD,
  slide: SLIDE, dash: DASH, grapple: HOOK, gallop: GALLOP, boost: GALLOP, wheel: WHEEL, more: MORE, menu: BOOK, throw: THROW, nextThrow: NEXT, totem: TOTEM,
};
