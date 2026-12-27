import { DEFAULT_SETTINGS, type Action } from '@pedrito/rules';
import type { Seat } from '@ribeirolabs/multiplayer';
import { expect, test } from 'vitest';
import { game, type RoomState } from './room.ts';

const env = (now = 0) => ({ now, random: () => 0.3 });
const seat = (id: string): Seat => ({ id, name: `P${id}`, isCreator: id === '1' });
const ok = <T extends object>(result: T | { refused: string }): T => {
  if ('refused' in result) throw new Error(result.refused);
  return result as T;
};
const lobby = (n: number): RoomState => {
  let state = game.create(env());
  for (let i = 1; i <= n; i++) state = ok(game.seat(state, { type: 'joined', id: String(i), name: `P${i}` }, env()));
  return state;
};
const playing = (n: number) => ok(game.act(lobby(n), { type: 'start' }, seat('1'), env()));

test('entering', () => {
  expect(game.seat(lobby(1), { type: 'joined', id: '9', name: 'p1' }, env())).toEqual({ refused: 'name-taken' });
  expect(game.seat(playing(2), { type: 'joined', id: '9', name: 'Bia' }, env())).toEqual({ refused: 'started' });
  expect(ok(game.seat(lobby(3), { type: 'left', id: '2' }, env())).people.map((p) => p.id)).toEqual(['1', '3']);
});

test('only the host starts and sets the rules, and only in the lobby', () => {
  const state = lobby(2), settings = { ...DEFAULT_SETTINGS, turn: 60 };
  expect(game.act(state, { type: 'start' }, seat('2'), env())).toBe(state);
  expect(game.act(state, { type: 'settings', settings }, seat('2'), env())).toBe(state);
  expect(ok(game.act(state, { type: 'settings', settings }, seat('1'), env())).settings.turn).toBe(60);
  expect(game.act(lobby(1), { type: 'start' }, seat('1'), env())).toEqual({ refused: 'too-few-players' });
  const match = playing(2);
  expect(game.act(match, { type: 'settings', settings }, seat('1'), env())).toBe(match);
  expect(game.act(match, { type: 'again' }, seat('1'), env())).toBe(match);
});

test('each sees only their own cards, and a late action changes nothing', () => {
  let state = playing(3);
  expect(game.view(state, seat('2'), 0).match!.players.flatMap((p) => p.slots).every((c) => c === 'down')).toBe(true);
  for (const id of ['1', '2', '3']) state = ok(game.act(state, { type: 'play', action: { type: 'look', round: 1, slots: [0, 3] } }, seat(id), env()));
  const { match } = game.view(state, seat('2'), 0);
  expect(match!.you).toBe(1);
  expect(match!.players.map((p) => p.slots.filter((c) => c !== 'down').length)).toEqual([0, 2, 0]);
  expect(game.act(state, { type: 'play', action: { type: 'draw', turn: 99 } }, seat('1'), env())).toBe(state);
});

test('actions from outside', () => {
  const action: Action = { type: 'draw', turn: 1 };
  expect(game.readAction({ type: 'play', action, x: 1 })).toEqual({ type: 'play', action });
  expect(game.readAction({ type: 'settings', settings: DEFAULT_SETTINGS })).toEqual({ type: 'settings', settings: DEFAULT_SETTINGS });
  for (const bad of [null, 'start', {}, { type: 'play' }, { type: 'play', action: {} }, { type: 'settings', settings: { turn: 1 } }, { type: 'win' }]) expect(game.readAction(bad)).toBeNull();
});

test('away and back reach the rules, and a removed player leaves the others in place', () => {
  let state = ok(game.seat(playing(3), { type: 'away', id: '2' }, env()));
  expect(state.match!.players.map((p) => p.present)).toEqual([true, false, true]);
  expect(game.players(state)[1]).toEqual({ id: '2', away: true });
  state = ok(game.seat(state, { type: 'back', id: '2' }, env()));
  expect(state.match!.players[1]!.present).toBe(true);
  state = ok(game.seat(state, { type: 'removed', id: '2' }, env()));
  expect(state.match!.players.map((p) => p.out)).toEqual([false, true, false]);
  expect(game.players(state).map((p) => p.id)).toEqual(['1', '3']);
  expect(game.view(state, seat('3'), 0).match!.you).toBe(2);
  // One left: over, and back to the lobby without the ones who are gone.
  state = ok(game.seat(state, { type: 'removed', id: '3' }, env()));
  expect(state.match!.phase).toBe('finished');
  state = ok(game.act(state, { type: 'again' }, seat('1'), env()));
  expect(state).toMatchObject({ match: null, people: [{ id: '1' }] });
});

test('the clock always moves on', () => {
  let state = playing(2);
  for (let i = 0; i < 40; i++) {
    const at = game.wakeAt(state)!;
    state = game.wake(state, env(at));
    expect(game.wakeAt(state)!).toBeGreaterThan(at);
  }
});
