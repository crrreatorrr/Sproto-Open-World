/**
 * The Jetpack's parts and the stats they make (sim/systems/jetpack.ts flies on these). A part is a
 * stacking item: installing one takes it from the bags for good and counts it on
 * `Progress.jetParts`, up to the part's `max`. Pure data.
 */
import { JETPACK } from './tuning';

export type JetStat = 'fuel' | 'speed';

export interface JetPartDef {
  /** Its item id (content/items.ts). */
  id: string;
  stat: JetStat;
  /** How many fit on the Jetpack. */
  max: number;
}

export const JET_PARTS: Record<string, JetPartDef> = {
  /** Each one adds `JETPACK.fuelPerCell` seconds of thrust to the tank. */
  jet_fuel_cell: { id: 'jet_fuel_cell', stat: 'fuel', max: 5 },
  /** Each one adds `JETPACK.speedPerPurifier` to the climb and the flying speed. */
  jet_fuel_purifier: { id: 'jet_fuel_purifier', stat: 'speed', max: 5 },
};

export const isJetPart = (id: string): boolean => Object.hasOwn(JET_PARTS, id);

/** The parts installed, by item id (absent: none). */
export type JetParts = Readonly<Record<string, number>>;

export const installed = (parts: JetParts | undefined, id: string): number => Math.min(JET_PARTS[id]?.max ?? 0, Math.max(0, parts?.[id] ?? 0));

export interface JetpackStats {
  /** Seconds of thrust on a full tank. */
  fuelSeconds: number;
  /** Multiplier on the thrust, the top climb speed and the running speed while the jet burns. */
  speed: number;
  /** Top climb speed, m/s. */
  maxRise: number;
  /** Upward acceleration, m/s². */
  thrust: number;
}

/** What the Jetpack does with these parts on it. */
export function jetpackStats(parts: JetParts | undefined): JetpackStats {
  let fuel = 0;
  let speed = 0;
  for (const def of Object.values(JET_PARTS)) {
    const n = installed(parts, def.id);
    if (def.stat === 'fuel') fuel += n;
    else speed += n;
  }
  const k = 1 + speed * JETPACK.speedPerPurifier;
  return { fuelSeconds: JETPACK.fuelSeconds + fuel * JETPACK.fuelPerCell, speed: k, maxRise: JETPACK.maxRise * k, thrust: JETPACK.thrust * k };
}
