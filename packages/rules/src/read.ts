import type { Action } from './game.ts';

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

/** An action from outside, already parsed from JSON. null when it is not one. Only known fields come through. */
export function readAction(value: unknown): Action | null {
  if (typeof value !== 'object' || value === null) return null;
  const { type, turn, slot, discard, round } = value as Record<string, unknown>;
  switch (type) {
    case 'draw':
    case 'discard':
    case 'pedrito':
      return isCount(turn) ? { type, turn } : null;
    case 'swap':
      return isCount(turn) && isCount(slot) ? { type, turn, slot } : null;
    case 'take':
      return isCount(turn) && isCount(discard) && isCount(slot) ? { type, turn, discard, slot } : null;
    case 'snap':
      return isCount(discard) && isCount(slot) ? { type, discard, slot } : null;
    case 'next':
      return isCount(round) ? { type, round } : null;
    default:
      return null;
  }
}
