import { describe, expect, it } from 'vitest';
import { isRootdeep } from '../../src/content/packs/rootdeep';
import { zoneAt } from '../../src/content/world/zones';

describe('zones', () => {
  it('zoneAt maps the three zones', () => {
    expect(zoneAt(100, 100)).toBe('overworld');
    expect(zoneAt(4200, 50)).toBe('rootdeep');
    expect(zoneAt(5200, 100)).toBe('pacha');
    expect(zoneAt(5887, 767)).toBe('pacha');
  });

  it('isRootdeep is false in Pacha', () => {
    expect(isRootdeep(5200)).toBe(false);
    for (let x = 0; x <= 6000; x += 16) expect(isRootdeep(x)).toBe(zoneAt(x, 0) === 'rootdeep');
  });
});
