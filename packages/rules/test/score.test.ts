import { describe, expect, test } from 'vitest';
import { deckFor, DEFAULT_SETTINGS, matches, pointsOf, readAction, readSettings, scoreRound, SETTINGS_RANGE, winnersOf, type Card } from '../src/index.ts';

const round = (hands: string[], caller: number, queen = 0) =>
  scoreRound({ hands: hands.map((h) => h.split(' ').filter(Boolean) as Card[]), caller, settings: { callPenalty: 10, queen } });
const points = (...args: Parameters<typeof round>) => round(...args).players.map((p) => p?.points);

test('one pack or two', () => {
  for (const decks of [1, 2]) {
    const deck = deckFor({ decks });
    expect([deck.length, new Set(deck).size]).toEqual([decks * 52, 52]);
    expect(deck.reduce((sum, c) => sum + pointsOf(c, { queen: 0 }), 0)).toBe(decks * 4 * (45 + 4 * 10));
  }
  expect(deckFor(DEFAULT_SETTINGS)).toHaveLength(104);
});

test('the queen of spades is worth 0, or 10 like the others', () => {
  expect(pointsOf('Qs', DEFAULT_SETTINGS)).toBe(0);
  expect(pointsOf('Qs', { ...DEFAULT_SETTINGS, queen: 0 })).toBe(10);
  for (const card of ['Qh', 'Qd', 'Qc'] as const) expect(pointsOf(card, DEFAULT_SETTINGS)).toBe(10);
  expect(matches('Qs', 'Qh')).toBe(true);
  expect(round(['Qs As', '2h'], 0, 1)).toMatchObject({ callerRight: true, players: [{ sum: 1 }, { sum: 2 }] });
  expect(DEFAULT_SETTINGS.queen).toBe(1);
});

test.each([['As', 1], ['2h', 2], ['9c', 9], ['Td', 10], ['Js', 10], ['Qh', 10], ['Ks', 10], ['Kc', 10], ['Kh', 10], ['Kd', 10]] as const)('%s is worth %i', (card, value) => {
  expect(pointsOf(card, DEFAULT_SETTINGS)).toBe(value);
});

test('the quick discard goes by rank, not by points', () => {
  expect(matches('Kh', 'Ks')).toBe(true);
  expect(matches('7h', '7s')).toBe(true);
  expect(matches('7h', '8h')).toBe(false);
});

describe('a round', () => {
  test('a caller with the least scores 0, the others their own', () => expect(points(['As 2s', '5h', 'Ks'], 0)).toEqual([0, 5, 10]));
  test('level is right too, and both score 0', () => expect(points(['5s', '5h', '9h'], 0)).toEqual([0, 0, 9]));
  test('whoever has the least scores 0 when someone else called and was wrong', () => {
    expect(points(['3s 4c', 'Ks 7h 7d', 'Ah Ac'], 0)).toEqual([17, 24, 0]);
    expect(points(['3s 4c', 'As Ad', 'Ah Ac'], 0)).toEqual([17, 0, 0]);
  });
  test('a wrong caller scores their own plus the penalty', () => expect(points(['6s', '5h', 'As'], 0)).toEqual([16, 5, 0]));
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
