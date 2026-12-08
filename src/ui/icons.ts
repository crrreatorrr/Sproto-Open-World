import type { Glyph } from '../content/expansionAssets';
import { expansionItem, expansionUi, resolveExpansionAsset } from '../content/expansionAssets';
import { EXPANSION_FILES } from '../assets/manifest';

/**
 * Small inline SVG icons for the HUD (no files to load), drawn in `currentColor` so CSS tints them:
 * the damage kinds (a sword for the staff, a rune for spells), the three statuses, and the four
 * spells. 24 × 24 view box.
 */
const svg = (body: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

const SWORD = svg('<path d="M19 3l2 0 0 2-9.5 9.5-2-2z" fill="currentColor"/><path d="M6 13l5 5M8 16l-4 4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>');
const RUNE = svg('<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 5l5 11H7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>');
const FLAME = svg('<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z" fill="currentColor"/>');
const FLAKE = svg('<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 3 3-3M9 20l3-3 3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>');
const BOLT = svg('<path d="M14 2L4 14h7l-2 8 11-13h-7z" fill="currentColor"/>');
const ORB = svg('<circle cx="12" cy="12" r="5" fill="currentColor"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4M4.2 4.2l2.8 2.8M17 17l2.8 2.8M4.2 19.8L7 17M17 7l2.8-2.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>');
const DART = svg('<path d="M3 12l12-6-3 6 3 6z" fill="currentColor"/><path d="M15 12h7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>');
// The C3 powers.
const line = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const WARD = svg(`<path d="M12 2l8 3v6c0 5-3.4 9-8 11-4.6-2-8-6-8-11V5z" ${line}/><path d="M8.5 14.5l7-7M9 9.5l2.5-2.5" ${line}/>`);
const SNARE = svg('<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 2.6"/><path d="M13.5 5.5L7.5 13h4l-1 5.5 6-7.5h-4z" fill="currentColor"/>');
const SWARM = svg(`<circle cx="12" cy="13" r="3" fill="currentColor"/><path d="M3 4c4 .5 6 2.500 7 5.500M21 4c-4 .5-6 2.500-7 5.500M12 22v-5" ${line}/><path d="M3 8V4h4M21 8V4h-4" ${line}/>`);
const BRAMBLE = svg(`<path d="M4 22V9M10 22V4M16 22V4M21 22V9" ${line}/><path d="M4 13l3-2M10 9l3-2M10 16l3-2M16 11l3-2M16 18l3-2" ${line}/>`);
const VINE = svg(`<path d="M3 21c6 0 4-9 9-9s3-9 9-9" ${line}/><path d="M9 8c0-3 2-5 6-5 0 3-2 5-6 5zM15 16c0 3 2 5 6 5 0-3-2-5-6-5z" fill="currentColor"/>`);
const BLOOM = svg(`<circle cx="12" cy="12" r="2.600" fill="currentColor"/><circle cx="12" cy="5.500" r="3" ${line}/><circle cx="18.200" cy="10" r="3" ${line}/><circle cx="15.800" cy="17.300" r="3" ${line}/><circle cx="8.200" cy="17.300" r="3" ${line}/><circle cx="5.800" cy="10" r="3" ${line}/>`);
const BREATH = svg(`<path d="M2 12l9-5.500v11z" fill="currentColor"/><path d="M14 6c2 2 1 4 3 6-2 2-1 4-3 6M19 5c2 4 2 10 0 14" ${line}/>`);
const SURGE = svg(`<path d="M12 21v-9" ${line}/><path d="M12 12c0-4-3-7-8-7 0 4 3 7 8 7zM12 12c0-4 3-7 8-7 0 4-3 7-8 7z" fill="currentColor"/><path d="M2 21h20M6 17.500H3M21 17.500h-3" ${line}/>`);

export const ICONS = {
  physical: SWORD,
  arcane: RUNE,
  burn: FLAME,
  chill: FLAKE,
  shock: BOLT,
  frozen: FLAKE,
  bolt: DART,
  blast: ORB,
  frostNova: FLAKE,
  chainZap: BOLT,
  mirrorWard: WARD,
  staticSnare: SNARE,
  seekerSwarm: SWARM,
  brambleWall: BRAMBLE,
  vinePull: VINE,
  healingBloom: BLOOM,
  emberBreath: BREATH,
  sproutSurge: SURGE,
} as const;
export type IconId = keyof typeof ICONS;

// --- The Pacha expansion's placeholder glyphs (content/expansionAssets.ts) ------------------------
// One colour each, drawn in `currentColor`; the registry gives every item and interface id its glyph
// and colour. A real icon in EXPANSION_FILES (assets/manifest.ts) takes over with one line.
const fill = 'fill="currentColor"';
const G = (body: string) => svg(body);
export const GLYPHS: Record<Glyph, string> = {
  ring: G(`<circle cx="12" cy="12" r="7.5" ${line} stroke-width="3"/>`),
  feather: G(`<path d="M19 3C10 4 5 10 5 19l2 2c1-7 5-11 12-18z" ${fill}/><path d="M5 19l-2 2" ${line}/>`),
  thread: G(`<path d="M4 18c3-8 5-8 8 0s5 8 8 0M4 8c3-6 5-6 8 0s5 6 8 0" ${line}/>`),
  page: G(`<path d="M6 2h9l4 4v16H6z" ${fill}/><path d="M9 10h7M9 14h7M9 18h4" stroke="#0006" stroke-width="1.6"/>`),
  crystal: G(`<path d="M12 2l6 7-6 13-6-13z" ${fill}/><path d="M6 9h12M12 2v20" stroke="#fff6" stroke-width="1.2"/>`),
  seed: G(`<ellipse cx="12" cy="13" rx="6" ry="8" ${fill}/><path d="M12 9l1 2.5h2.6l-2 1.6.8 2.6-2.4-1.6-2.4 1.6.8-2.6-2-1.6H11z" fill="#fff"/>`),
  incense: G(`<path d="M11 10h2v12h-2z" ${fill}/><path d="M12 8c-2-2 2-3 0-6M15 7c-1.500-1.500 1.500-2 0-4" ${line}/>`),
  bell: G(`<path d="M12 3a6 6 0 0 1 6 6v5l2 3H4l2-3V9a6 6 0 0 1 6-6z" ${fill}/><circle cx="12" cy="20" r="2" ${fill}/>`),
  ingot: G(`<path d="M3 17l3-8h12l3 8z" ${fill}/><path d="M6 9l2-3h8l2 3" ${line}/>`),
  heart: G(`<path d="M12 21C5 15 2 12 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 4-3 7-10 13z" ${fill}/>`),
  stone: G(`<path d="M5 9l5-5h5l5 6-2 9H6z" ${fill}/>`),
  wing: G(`<path d="M3 20C4 9 11 4 21 3c-2 6-5 13-18 17z" ${fill}/><path d="M7 16l8-8" stroke="#0005" stroke-width="1.4"/>`),
  purse: G(`<path d="M5 10h14l-1 11H6z" ${fill}/><path d="M8 10c0-5 8-5 8 0" ${line}/>`),
  key: G(`<circle cx="7" cy="12" r="4.5" ${line} stroke-width="2.6"/><path d="M11 12h10M18 12v4M21 12v3" ${line} stroke-width="2.6"/>`),
  scroll: G(`<path d="M6 4h12v16H6z" ${fill}/><path d="M4 4h4v4H4zM16 16h4v4h-4z" ${fill}/><path d="M9 9h6M9 13h6" stroke="#0006" stroke-width="1.6"/>`),
  fork: G(`<path d="M8 2v9a4 4 0 0 0 8 0V2" ${line} stroke-width="2.6"/><path d="M12 15v7" ${line} stroke-width="2.6"/>`),
  robe: G(`<path d="M9 2h6l5 5-3 2v13H7V9L4 7z" ${fill}/>`),
  map: G(`<path d="M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z" ${fill}/><path d="M9 3v16M15 5v16" stroke="#0005" stroke-width="1.4"/>`),
  shell: G(`<path d="M3 18a9 9 0 0 1 18 0z" ${fill}/><path d="M12 18V9M8 18l-2-7M16 18l2-7" stroke="#0005" stroke-width="1.4"/>`),
  straw: G(`<path d="M8 3l4 9 4-9M6 4l6 8 6-8M12 12v9M9 22l3-10 3 10" ${line}/>`),
  jar: G(`<path d="M8 2h8v3H8zM6 7h12v15H6z" ${fill}/><path d="M9 13h6" stroke="#fff8" stroke-width="2"/>`),
  bolt: BOLT,
  charm: G(`<circle cx="12" cy="15" r="6" ${fill}/><path d="M12 9V3M9 4h6" ${line}/>`),
  flame: FLAME,
  pearl: G(`<circle cx="12" cy="12" r="8" ${fill}/><circle cx="9" cy="9" r="2.200" fill="#fff9"/>`),
  pie: G(`<path d="M2 14h20l-2 6H4z" ${fill}/><path d="M3 14c2-6 16-6 18 0" ${line}/>`),
  book: G(`<path d="M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2z" ${fill}/><path d="M7 17h12" stroke="#fff8" stroke-width="1.6"/>`),
  locket: G(`<path d="M12 2l-5 6M12 2l5 6" ${line}/><path d="M12 8c5 0 7 3 7 7s-3 7-7 7-7-3-7-7 2-7 7-7z" ${fill}/>`),
  boot: G(`<path d="M7 2h7v10l6 4v4H4v-4l3-2z" ${fill}/><path d="M5 22l1 1M9 22l1 1M13 22l1 1M17 22l1 1" ${line}/>`),
  stew: G(`<path d="M3 11h18a9 9 0 0 1-18 0z" ${fill}/><path d="M9 8c-1-2 1-3 0-5M15 8c-1-2 1-3 0-5" ${line}/>`),
  tome: G(`<path d="M4 3h14l2 2v16H6l-2-2z" ${fill}/><circle cx="12" cy="12" r="3.200" fill="none" stroke="#fff" stroke-width="1.6"/>`),
  disc: G(`<circle cx="12" cy="12" r="9" ${fill}/><path d="M12 6l4.500 9h-9z" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>`),
  staff: G(`<path d="M6 22L17 7" ${line} stroke-width="2.6"/><circle cx="18.500" cy="5.500" r="3.500" ${fill}/>`),
  eye: G(`<path d="M2 12c5-7 15-7 20 0-5 7-15 7-20 0z" ${fill}/><circle cx="12" cy="12" r="3" fill="#fff"/>`),
  compass: G(`<circle cx="12" cy="12" r="9.500" ${line}/><path d="M12 4l3 8-3 8-3-8z" ${fill}/>`),
  trophy: G(`<path d="M7 3h10v6a5 5 0 0 1-10 0z" ${fill}/><path d="M7 5H4c0 4 2 5 3 5M17 5h3c0 4-2 5-3 5M12 14v4M8 21h8" ${line}/>`),
  powder: G(`<path d="M3 20c2-7 16-7 18 0z" ${fill}/><circle cx="8" cy="9" r="1.400" ${fill}/><circle cx="14" cy="6" r="1.200" ${fill}/><circle cx="17" cy="10" r="1" ${fill}/>`),
  painting: G(`<path d="M3 4h18v16H3z" ${line}/><path d="M5 18l5-7 4 5 2-2 3 4z" ${fill}/>`),
  tonic: G(`<path d="M10 2h4v5l5 6v9H5v-9l5-6z" ${fill}/>`),
  rune: RUNE,
  flake: FLAKE,
  hood: G(`<path d="M12 2c6 0 9 6 9 12v8h-4v-7a5 5 0 0 0-10 0v7H3v-8C3 8 6 2 12 2z" ${fill}/>`),
};

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/**
 * An expansion item's icon as inline HTML: its real icon when EXPANSION_FILES lists one, else its
 * coloured glyph. Null for an id that is not an expansion item (today's items have no icon).
 */
export function itemIconHtml(id: string, cls = 'item-ico', files: Readonly<Record<string, string>> = EXPANSION_FILES): string | null {
  const a = expansionItem(id) ?? expansionUi(id);
  if (!a) return null;
  const r = resolveExpansionAsset(id, files);
  if (r?.source === 'file') return `<img class="${cls}" src="${import.meta.env.BASE_URL}assets/${r.file}" alt="" aria-hidden="true" loading="lazy">`;
  return `<span class="${cls} glyph" style="color:${hex(a.placeholder.color)}">${GLYPHS[a.placeholder.glyph]}</span>`;
}
