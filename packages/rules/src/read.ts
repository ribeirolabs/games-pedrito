import type { Action, Slots } from './game.ts';
import { CARDS_EACH } from './settings.ts';

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

/** One place, or two different ones. */
function readSlots(value: unknown): Slots | null {
  if (!Array.isArray(value) || !value.every(isCount)) return null;
  const [a, b] = value as number[];
  if (value.length === 1) return [a!];
  return value.length === 2 && a !== b ? [a!, b!] : null;
}

/** An action from outside, already parsed from JSON. null when it is not one. Only known fields come through. */
export function readAction(value: unknown): Action | null {
  if (typeof value !== 'object' || value === null) return null;
  const { type, turn, slot, slots, discard, round, target, other } = value as Record<string, unknown>;
  switch (type) {
    case 'draw':
    case 'discard':
    case 'pedrito':
    case 'skip':
      return isCount(turn) ? { type, turn } : null;
    case 'swap':
      return isCount(turn) && isCount(slot) ? { type, turn, slot } : null;
    case 'take':
      return isCount(turn) && isCount(discard) && isCount(slot) ? { type, turn, discard, slot } : null;
    case 'peek':
      return isCount(turn) && isCount(target) && isCount(slot) ? { type, turn, target, slot } : null;
    case 'trade':
      return isCount(turn) && isCount(slot) && isCount(target) && isCount(other) ? { type, turn, slot, target, other } : null;
    case 'snap':
    case 'pair': {
      const read = readSlots(slots);
      if (type === 'snap') return isCount(discard) && read ? { type, discard, slots: read } : null;
      return isCount(round) && read?.length === 2 ? { type, round, slots: read } : null;
    }
    case 'look':
      return isCount(round) && Array.isArray(slots) && slots.length <= CARDS_EACH && slots.every(isCount) ? { type, round, slots: [...slots] } : null;
    case 'next':
      return isCount(round) ? { type, round } : null;
    default:
      return null;
  }
}
