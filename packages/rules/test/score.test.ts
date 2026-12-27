import { describe, expect, test } from 'vitest';
import { DECK, DEFAULT_SETTINGS, matches, pointsOf, readAction, readSettings, scoreRound, SETTINGS_RANGE, winnersOf, type Card } from '../src/index.ts';

const round = (hands: string[], caller: number) =>
  scoreRound({ hands: hands.map((h) => h.split(' ').filter(Boolean) as Card[]), caller, callPenalty: 10 });
const points = (...args: Parameters<typeof round>) => round(...args).players.map((p) => p?.points);

test('the deck has 54 different cards', () => {
  expect(new Set(DECK).size).toBe(54);
  expect(DECK.reduce((sum, c) => sum + pointsOf(c), 0)).toBe(4 * (55 + 11 + 12) + 2 * 13);
});

test.each([['As', 1], ['2h', 2], ['9c', 9], ['Td', 10], ['Js', 11], ['Qh', 12], ['Ks', 13], ['Kc', 13], ['Kh', 0], ['Kd', 0], ['X1', 0], ['X2', 0]] as const)('%s is worth %i', (card, value) => {
  expect(pointsOf(card)).toBe(value);
});

test('the quick discard goes by rank, not by points', () => {
  expect(matches('Kh', 'Ks')).toBe(true);
  expect(matches('X1', 'X2')).toBe(true);
  expect(matches('X1', 'Kh')).toBe(false);
  expect(matches('7h', '7s')).toBe(true);
  expect(matches('7h', '8h')).toBe(false);
});

describe('a round', () => {
  test('a caller with the least scores 0, the others their own', () => expect(points(['As 2s', '5h', 'Ks'], 0)).toEqual([0, 5, 13]));
  test('level is right too', () => expect(points(['5s', '5h'], 0)).toEqual([0, 5]));
  test('a wrong caller scores their own plus the penalty', () => expect(points(['6s', '5h', 'X1'], 0)).toEqual([16, 5, 0]));
});

test('the lowest total wins, together when level', () => {
  expect(winnersOf([101, 40, 60])).toEqual([1]);
  expect(winnersOf([40, 101, 40])).toEqual([0, 2]);
});

test('settings from outside', () => {
  expect(readSettings(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
  expect(readSettings({ ...DEFAULT_SETTINGS, cheat: 1 })).toEqual(DEFAULT_SETTINGS);
  for (const [key, { min, max, step }] of Object.entries(SETTINGS_RANGE)) {
    expect(readSettings({ ...DEFAULT_SETTINGS, [key]: min })).not.toBeNull();
    expect(readSettings({ ...DEFAULT_SETTINGS, [key]: max })).not.toBeNull();
    for (const bad of [min - step, max + step, min + 0.5, '5', null, undefined, NaN]) expect(readSettings({ ...DEFAULT_SETTINGS, [key]: bad })).toBeNull();
  }
  for (const bad of [null, undefined, 3, 'x', []]) expect(readSettings(bad)).toBeNull();
});

test('actions from outside', () => {
  expect(readAction({ type: 'swap', turn: 1, slot: 2, extra: 'x' })).toEqual({ type: 'swap', turn: 1, slot: 2 });
  expect(readAction({ type: 'snap', discard: 1, slots: [3] })).toEqual({ type: 'snap', discard: 1, slots: [3] });
  expect(readAction({ type: 'pair', round: 1, slots: [3, 0] })).toEqual({ type: 'pair', round: 1, slots: [3, 0] });
  expect(readAction({ type: 'peek', turn: 1, target: 0, slot: 2 })).toEqual({ type: 'peek', turn: 1, target: 0, slot: 2 });
  expect(readAction({ type: 'trade', turn: 1, slot: 2, target: 0, other: 3, x: 1 })).toEqual({ type: 'trade', turn: 1, slot: 2, target: 0, other: 3 });
  for (const bad of [{ type: 'peek', turn: 1, slot: 2 }, { type: 'peek', turn: 1, target: '__proto__', slot: 0 }, { type: 'trade', turn: 1, slot: 2, target: 0 }, { type: 'skip' }]) expect(readAction(bad)).toBeNull();
  for (const bad of [null, 'draw', {}, { type: 'draw' }, { type: 'swap', turn: 1 }, ...[-1, 0.5, '__proto__', [], [-1], [0.5], ['0'], [1, 1], [0, 1, 2]].flatMap((slots) => [{ type: 'snap', discard: 1, slots }, { type: 'pair', round: 1, slots }]), { type: 'pair', round: 1, slots: [1] }, { type: 'win' }])
    expect(readAction(bad)).toBeNull();
});
