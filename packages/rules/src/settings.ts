export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 5;
export const CARDS_EACH = 4;
/** Nobody can discard their way below this. */
export const MIN_CARDS = 2;

/** What the host may choose in the lobby. Times are in seconds. */
export interface Settings {
  /** Looking at your cards at the start of a round. */
  memorize: number;
  /** How many of their cards everyone sees then. They choose which. */
  seen: number;
  /** To choose them. */
  choose: number;
  /** Packs of 52. */
  decks: number;
  /** 1: two jokers in each pack. */
  jokers: number;
  /** 1: the queen of spades is worth 0. 0: 12, like the others. */
  queen: number;
  /** One turn. */
  turn: number;
  /** How long the next player must leave a new discard alone, so that the others get a chance at it. */
  snap: number;
  /** How long a card is shown to everyone after a wrong quick discard. */
  expose: number;
  /** 1: discarding a drawn 7, 8 or 9 does something. 0: they are cards like any other. */
  powers: number;
  /** To choose what to do with a 7, 8 or 9. */
  power: number;
  /** How long you see a card that a 7 or 8 showed you. */
  peek: number;
  /** Cards drawn after a wrong quick discard. */
  snapPenalty: number;
  /** Points on top of their own for someone who called Pedrito and was wrong. */
  callPenalty: number;
  /** The match ends when someone has more than this. */
  pointLimit: number;
}

export const DEFAULT_SETTINGS: Settings = { memorize: 10, seen: 2, choose: 15, decks: 2, jokers: 0, queen: 1, turn: 30, snap: 3, expose: 3, powers: 1, power: 15, peek: 5, snapPenalty: 1, callPenalty: 10, pointLimit: 100 };

/** Any whole number of steps from `min` to `max`. The lobby draws its controls from this. */
export const SETTINGS_RANGE: Readonly<Record<keyof Settings, { min: number; max: number; step: number }>> = {
  memorize: { min: 3, max: 60, step: 1 },
  seen: { min: 1, max: CARDS_EACH, step: 1 },
  choose: { min: 5, max: 60, step: 5 },
  decks: { min: 1, max: 2, step: 1 },
  jokers: { min: 0, max: 1, step: 1 },
  queen: { min: 0, max: 1, step: 1 },
  turn: { min: 10, max: 120, step: 5 },
  snap: { min: 0, max: 10, step: 1 },
  expose: { min: 1, max: 10, step: 1 },
  powers: { min: 0, max: 1, step: 1 },
  power: { min: 5, max: 60, step: 5 },
  peek: { min: 1, max: 15, step: 1 },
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
