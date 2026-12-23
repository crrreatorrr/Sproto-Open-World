import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Entity } from '../../src/sim/entity';
import { HUMANOID_MODELS } from '../../src/render/views/EnemyViews';
import { ELITE_MODELS, LATE_OBJECT_MODELS, LATE_VIEW_MODELS, needsLateView } from '../../src/render/views/lateViewModels';

/** The deferred views (render/views/lateViews.ts) and the lists WorldViews checks before fetching them. */
const VIEWS = path.resolve(__dirname, '../../src/render/views');
const source = (f: string) => fs.readFileSync(path.join(VIEWS, f), 'utf8');
/** The body of `function name(...)` up to the next top-level declaration. */
function body(src: string, name: string): string {
  const start = src.indexOf(`function ${name}(`);
  expect(start, name).toBeGreaterThanOrEqual(0);
  const next = src.slice(start + 1).search(/\n(export |function |class |const |let )/);
  return src.slice(start, next < 0 ? undefined : start + 1 + next);
}
const quoted = (src: string, re: RegExp) => [...src.matchAll(re)].map((m) => m[1]);
const entity = (model: string, extra: Partial<Entity> = {}) => ({ view: { model }, ...extra }) as unknown as Entity;

describe('the deferred views', () => {
  it('every model the deferred makers draw is on the list WorldViews checks first', () => {
    const drawn = [
      ...quoted(body(source('BossViews.ts'), 'makeBossView'), /case '(\w+)'/g),
      ...quoted(body(source('DrakeViews.ts'), 'makeDrakeView'), /model [!=]== '(\w+)'/g),
      ...quoted(body(source('BurrowmotherView.ts'), 'makeBurrowmotherView'), /model [!=]== '(\w+)'/g),
    ];
    expect(drawn.length).toBeGreaterThanOrEqual(10);
    for (const m of drawn) expect(LATE_VIEW_MODELS.has(m), m).toBe(true);
    const objects = [...quoted(body(source('DrakeViews.ts'), 'drakeObjectView'), /model === '(\w+)'/g), ...quoted(body(source('lateViews.ts'), 'lateObjectView'), /model === '(\w+)'/g)];
    expect(objects.length).toBeGreaterThanOrEqual(4);
    for (const m of objects) expect(LATE_OBJECT_MODELS.has(m), m).toBe(true);
    // The elites are BruteView's (the 'brute' / 'gatekeeper' case in WorldViews.make).
    expect(quoted(source('EnemyBodies.ts'), /^ {2}(\w+): \{ contact/gm).sort()).toEqual([...ELITE_MODELS].sort());
  });

  it('needsLateView picks out bosses, the Warden, the bull, enemy bodies and the deferred quest objects', () => {
    for (const m of LATE_VIEW_MODELS) expect(needsLateView(entity(m)), m).toBe(true);
    for (const m of [...ELITE_MODELS, ...HUMANOID_MODELS, 'placeholder', 'dream_stairs']) expect(needsLateView(entity(m)), m).toBe(true);
    expect(needsLateView(entity('warden', { warden: {} as Entity['warden'] }))).toBe(true);
    expect(needsLateView(entity('bull', { mount: {} as Entity['mount'] }))).toBe(true);
    for (const m of LATE_OBJECT_MODELS) {
      expect(needsLateView(entity(m, { interactable: { kind: 'object' } as Entity['interactable'] })), m).toBe(true);
    }
    // What the village draws from the first frame stays on the boot path.
    for (const m of ['dummy', 'bolt', 'blastOrb', 'bullet', 'coin', 'npc_pepe', 'chest', 'tome']) {
      expect(needsLateView(entity(m)), m).toBe(false);
      expect(needsLateView(entity(m, { interactable: { kind: 'object' } as Entity['interactable'] })), m).toBe(false);
    }
  });
});
