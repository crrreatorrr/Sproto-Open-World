import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * No text in the HUD, the menus or the overlays is drawn under 12 px (QA EDGE-11). This reads every
 * font size the game's CSS sets, in .css files and in the style blocks and inline styles of .ts files,
 * and takes the smallest it can come to: `clamp(11px, 1vw, 16px)` is 11. A size that depends on its
 * parent (`0.55em`) has no floor of its own, so it must be `max(12px, 0.55em)`. smoke.mjs measures
 * the same in the page (tests/e2e/hudLayout.mjs).
 */
const MIN = 12;
const SRC = join(__dirname, '../../src');

const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(css|ts)$/.test(f)).map((f) => join(SRC, f));

/** Split at top-level commas. */
function args(s: string): string[] {
  const out = [''];
  let depth = 0;
  for (const c of s) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === ',' && depth === 0) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((a) => a.trim());
}

/** The least a size can come to (px): 0 when nothing holds it up, null when it isn't a size we can shrink (`inherit`). */
function least(size: string): number | null {
  const s = size.trim().toLowerCase();
  if (/^(inherit|initial|unset|revert|medium|large|x-large|xx-large|larger)$/.test(s)) return null;
  const fn = /^(clamp|max|min)\((.*)\)$/.exec(s);
  if (fn) {
    const parts = args(fn[2]).map((a) => least(a) ?? 0);
    return fn[1] === 'clamp' ? parts[0] : fn[1] === 'max' ? Math.max(...parts) : Math.min(...parts);
  }
  const px = /^(\d*\.?\d+)(px|rem|em|%)?$/.exec(s);
  if (!px) return 0;
  const n = Number(px[1]);
  if (px[2] === 'px') return n;
  if (px[2] === 'rem') return n * 16;
  // Of the parent's size, which these tests hold at 12 or more: never smaller only from 1em up.
  return (px[2] === 'em' && n >= 1) || (px[2] === '%' && n >= 100) ? MIN : 0;
}

/** The size in a `font:` shorthand: the first length or function, before any `/line-height`. */
function fontSize(value: string): string {
  const m = /(?:^|\s)((?:clamp|max|min)\((?:[^()]|\([^()]*\))*\)|\d*\.?\d+(?:px|r?em|%|vw|vh))/.exec(value);
  return m?.[1] ?? value;
}

/** Every font size the text sets. */
function sizes(text: string): { rule: string; px: number | null }[] {
  const css = text.replace(/\/\*[\s\S]*?\*\//g, '');
  return [
    ...[...css.matchAll(/(?<![\w-])font-size:\s*([^;}"'`]+)/g)].map((m) => ({ rule: m[0], px: least(m[1]) })),
    ...[...css.matchAll(/(?<![\w-])font:\s*([^;}`"]+)/g)].filter((m) => /\d/.test(m[1])).map((m) => ({ rule: m[0], px: least(fontSize(m[1])) })),
    ...[...css.matchAll(/\.fontSize\s*=\s*['"`]([^'"`]+)/g)].map((m) => ({ rule: m[0], px: least(m[1]) })),
  ];
}

describe('no text under 12 px (EDGE-11)', () => {
  it('reads sizes as they can come out', () => {
    expect(least('clamp(11px, 1.05vw, 16px)')).toBe(11);
    expect(least('max(12px, 0.55em)')).toBe(12);
    expect(least('0.55em')).toBe(0);
    expect(least('min(20px, 2vw)')).toBe(0);
    expect(sizes('a{font:600 clamp(11px,1vw,17px)/1.1 serif} b{font-size:9px} c{font:inherit}').map((s) => s.px)).toEqual([9, 11]);
  });

  it('every font size in the CSS stays at 12 px or more', () => {
    const all = files.flatMap((f) => sizes(readFileSync(f, 'utf8')).map((s) => ({ ...s, file: relative(SRC, f) })));
    // The reader still finds them: the HUD, the menus and the weapon bar's own style block.
    expect(all.length).toBeGreaterThan(120);
    expect(all.some((s) => s.file.endsWith('WeaponBarHud.ts'))).toBe(true);
    expect(all.filter((s) => s.px !== null && s.px < MIN).map((s) => `${s.file}: ${s.rule}`)).toEqual([]);
  });

  it('nothing that holds text is scaled down at rest', () => {
    const down = files.filter((f) => f.endsWith('.css') || /[\\/](ui|app|hub)[\\/]/.test(relative(SRC, f).replace(/^/, '/'))).flatMap((f) => {
      // Keyframes may pass through a small scale on the way in.
      const css = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
      return [...css.matchAll(/(?<![\w-])(?:transform:[^;}]*\bscale\(\s*|scale:\s*|zoom:\s*)(0?\.\d+)/g)].map((m) => `${relative(SRC, f)}: ${m[0]}`);
    });
    expect(down).toEqual([]);
  });
});
