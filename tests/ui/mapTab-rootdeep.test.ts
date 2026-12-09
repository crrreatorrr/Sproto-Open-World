import { describe, expect, it } from 'vitest';
import { awayText, mapBounds, mapPoint } from '../../src/ui/mapTab';

describe('Rootdeep map', () => {
  it('picks the cave map underground and the valley map on the surface', () => {
    expect(mapBounds(4200).image).toBe('world/rootdeep/map.webp');
    expect(mapBounds(200).image).toBe('world/sproutvale/map.webp');
  });

  it('places a cave point on the cave map', () => {
    const { minX, size } = mapBounds(4352);
    expect(mapPoint(4352, 256, minX, size)).toEqual({ left: 50, top: 50 });
  });
});

describe('away text across grounds', () => {
  it('gives a distance on the same ground and a place name across grounds', () => {
    expect(awayText({ x: 100, z: 100 }, 130, 140)).toBe('50 m away');
    expect(awayText({ x: 4200, z: 50 }, 100, 100)).toBe('Up in Sproutvale');
    expect(awayText({ x: 100, z: 100 }, 4200, 50)).toBe('Down in the Rootdeep');
    expect(awayText({ x: 5200, z: 100 }, 100, 100)).toBe('Beyond the portal');
    expect(awayText({ x: 100, z: 100 }, 5200, 100)).toBe('Beyond the portal');
    expect(awayText({ x: 5200, z: 100 }, 4200, 50)).toBe('Beyond the portal');
    expect(awayText({ x: 5200, z: 100 }, 5300, 100)).toBe('100 m away');
  });
});
