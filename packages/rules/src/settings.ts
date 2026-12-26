export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const CARDS_EACH = 4;

/** What the host may choose in the lobby. Times are in seconds. */
export interface Settings {
  /** Looking at your cards at the start of a round. */
  memorize: number;
  /** One turn. */
  turn: number;
  /** How long the next player must leave a new discard alone, so that the others get a chance at it. */
  snap: number;
  /** The quick discard after the last turn of a round, when no next player closes it. */
  lastSnap: number;
  /** How long a card is shown to everyone after a wrong quick discard. */
  expose: number;
  /** Cards drawn after a wrong quick discard. */
  snapPenalty: number;
  /** Points on top of their own for someone who called Pedrito and was wrong. */
  callPenalty: number;
  /** The match ends when someone has more than this. */
  pointLimit: number;
}

export const DEFAULT_SETTINGS: Settings = { memorize: 10, turn: 30, snap: 3, lastSnap: 5, expose: 3, snapPenalty: 1, callPenalty: 10, pointLimit: 100 };

/** Any whole number of steps from `min` to `max`. The lobby draws its controls from this. */
export const SETTINGS_RANGE: Readonly<Record<keyof Settings, { min: number; max: number; step: number }>> = {
  memorize: { min: 3, max: 60, step: 1 },
  turn: { min: 10, max: 120, step: 5 },
  snap: { min: 0, max: 10, step: 1 },
  lastSnap: { min: 2, max: 15, step: 1 },
  expose: { min: 1, max: 10, step: 1 },
  snapPenalty: { min: 0, max: 3, step: 1 },
  callPenalty: { min: 0, max: 50, step: 5 },
  pointLimit: { min: 10, max: 300, step: 10 },
};

/** Settings from outside, or null when any is missing or out of range. */
export function readSettings(value: unknown): Settings | null {
  if (typeof value !== 'object' || value === null) return null;
  const out = {} as Settings;
  for (const key of Object.keys(SETTINGS_RANGE) as (keyof Settings)[]) {
    const n = (value as Record<string, unknown>)[key], { min, max, step } = SETTINGS_RANGE[key];
    if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max || (n - min) % step !== 0) return null;
    out[key] = n;
  }
  return out;
}

/** An absent player's turn plays itself after this long. */
export const AWAY_SECONDS = 10;
/** The longest a slow player can hold up the next round. Everyone ready ends it sooner. */
export const REVEAL_SECONDS = 60;
