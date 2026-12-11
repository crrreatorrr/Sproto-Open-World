/**
 * Ambient animals that come with the expansion (spec §5.6, §10.8): render-only data, pure. The
 * life pack names its species and habitats here as plain data; `registerExpansion` copies them into
 * EXPANSION_ANIMALS, and AmbientLife (src/world) picks them up once they are there. The base game's
 * own few habitats stay in AmbientLife.ts, so the wildlife chunk does not carry the pack's.
 */

/** The six primitive shapes of spec §9 (src/world/animalShapes.ts builds them). */
export type AnimalShapeId = 'grazer' | 'smallRunner' | 'groundBird' | 'fish' | 'crawler' | 'flyer';

export interface AnimalSpeciesDef {
  shape: AnimalShapeId;
  /** Body length in metres. */
  size: number;
  body: number;
  accent: number;
}

/** A fixed authoring point a small group ranges about (AmbientLife.ts `AnimalHabitat`). */
export interface AnimalHabitatDef {
  species: string;
  x: number;
  z: number;
  radius: number;
  count: number;
  /** Shown only in the Rootdeep. */
  cave?: boolean;
  /** A fish's water surface height: it swims under it. */
  surface?: number;
  /** A flyer's height above the ground at the point. */
  height?: number;
}

export interface AmbientAnimals {
  species: Record<string, AnimalSpeciesDef>;
  habitats: AnimalHabitatDef[];
}

/** Every pack's animals, once the expansion is registered (empty before). */
export const EXPANSION_ANIMALS: AmbientAnimals = { species: {}, habitats: [] };
