import { createGame, DEFAULT_SETTINGS, step, viewFor, wakeAt, type Action, type Game } from '@pedrito/rules';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Bot, Bots } from './bots.ts';
import { dropMatch, keepChoice, keepMatch, keptMatch, lastChoice, pickUp } from './kept.ts';

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value), removeItem: (key: string) => kept.delete(key) });
  vi.useFakeTimers({ now: 1_000_000 });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const env = (now = Date.now()) => ({ now, randomInt: () => 0 });
/** At the first turn, with the quick discard on the first card open. */
function begun(players = 3): Game {
  let game = createGame(players, DEFAULT_SETTINGS, env());
  while (game.phase !== 'turn') game = step(game, { type: 'wake' }, env(wakeAt(game)!)).game;
  return game;
}

test('the last choice is kept, and a broken one gives the usual', () => {
  expect(lastChoice()).toEqual({ opponents: 2, settings: DEFAULT_SETTINGS });
  const choice = { opponents: 4, settings: { ...DEFAULT_SETTINGS, turn: 60 } };
  keepChoice(choice);
  expect(lastChoice()).toEqual(choice);
  keepChoice({ opponents: 9, settings: { ...DEFAULT_SETTINGS, turn: 1 } });
  expect(lastChoice()).toEqual({ opponents: 2, settings: DEFAULT_SETTINGS });
});

test('a match is kept until it is over, and one of another version is not offered', () => {
  const game = begun(), standing = { game, memory: [[['1-0', '7h']], []] as const };
  expect(keptMatch()).toBeNull();
  keepMatch(standing);
  expect(keptMatch()).toEqual({ ...standing, at: 1_000_000 });
  keepMatch({ ...standing, game: { ...game, phase: 'finished' } });
  expect(keptMatch()).toBeNull();
  keepMatch({ ...standing, game: { ...game, v: game.v - 1 } });
  expect(keptMatch()).toBeNull();
  localStorage.setItem('pedrito:solo-match', '{oops');
  expect(keptMatch()).toBeNull();
  keepMatch(standing);
  dropMatch();
  expect(keptMatch()).toBeNull();
});

test('time away does not count, and what the person has to decide gets its whole time again', () => {
  const HOUR = 3_600_000, game = begun(), start = game.window!.until - DEFAULT_SETTINGS.snap * 1000, at = start + 1_000;
  const theirs = pickUp({ game: { ...game, current: 1 }, memory: [], at }, at + HOUR);
  expect(theirs.deadline).toBe(game.deadline! + HOUR);
  expect(theirs.window).toMatchObject({ from: game.window!.from + HOUR, until: game.window!.until + HOUR });
  expect(theirs.moves).toEqual([]);
  const late = game.deadline! - 1_000, mine = pickUp({ game: { ...game, current: 0 }, memory: [], at: late }, late + HOUR);
  expect(mine.deadline).toBe(late + HOUR + DEFAULT_SETTINGS.turn * 1000);
  expect(step(mine, { type: 'wake' }, env(late + HOUR)).tell).toBe(false);
  // A look at a card is not a decision: it lasts what was left of it.
  const until = at + 2_000, looking = pickUp({ game: { ...game, current: 0, looking: true, deadline: until, peeks: [{ viewer: 0, player: 0, slot: 1, until }] }, memory: [], at }, at + HOUR);
  expect(looking.deadline).toBe(until + HOUR);
  expect(looking.peeks[0]!.until).toBe(until + HOUR);
});

test('the computer goes on with what it knew, and with nothing more', () => {
  const kept = createGame(2, DEFAULT_SETTINGS, env()), shown = step(kept, { type: 'wake' }, env(wakeAt(kept)!)).game, bot = new Bot(1, () => .5);
  bot.see(viewFor(shown, 1));
  expect(bot.memory.map(([place]) => place).sort()).toEqual(['1-2', '1-3']);
  const again = new Bots([1], () => {});
  again.recall((player) => viewFor(shown, player), JSON.parse(JSON.stringify([bot.memory])));
  expect(again.memory).toEqual([bot.memory]);
  const blank = new Bots([1], () => {});
  blank.recall((player) => viewFor(begun(2), player), []);
  expect(blank.memory).toEqual([[]]);
  again.stop();
  blank.stop();
});

test('a match stopped and picked up at every turn still comes to its end, with nothing refused', () => {
  const refused: string[] = [], seats = [0, 1, 2];
  let game = createGame(3, { ...DEFAULT_SETTINGS, pointLimit: 10 }, env()), bots: Bots, timer: ReturnType<typeof setTimeout>, stops = 0;
  const arm = () => { clearTimeout(timer); const at = wakeAt(game); if (at !== null) timer = setTimeout(() => run({ type: 'wake' }), at - Date.now()); };
  const run = (event: Parameters<typeof step>[1]): void => {
    const out = step(game, event, { now: Date.now(), randomInt: (below) => Math.floor(Math.random() * below) });
    if (out.error) refused.push(`${out.error} ${JSON.stringify(event)}`);
    if (!out.tell) return;
    const turned = out.game.turn !== game.turn;
    game = out.game;
    bots.see((player) => viewFor(game, player));
    arm();
    if (turned) setTimeout(stop, 500);
  };
  const act = (player: number, action: Action) => run({ type: 'action', player, action });
  const stop = () => {
    if (game.phase === 'finished') return;
    stops++;
    bots.stop();
    clearTimeout(timer);
    keepMatch({ game, memory: bots.memory });
    vi.setSystemTime(Date.now() + 600_000);
    const kept = keptMatch()!;
    game = pickUp(kept, Date.now());
    bots = new Bots(seats, act);
    bots.recall((player) => viewFor(game, player), kept.memory);
    arm();
  };
  bots = new Bots(seats, act);
  bots.see((player) => viewFor(game, player));
  arm();
  for (let i = 0; i < 3_000 && game.phase !== 'finished'; i++) vi.advanceTimersByTime(10_000);
  expect(game.phase).toBe('finished');
  expect(stops).toBeGreaterThan(3);
  expect(refused).toEqual([]);
});
