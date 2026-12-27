import { createGame, DEFAULT_SETTINGS, step, viewFor, wakeAt, type Game, type GameEvent } from '@pedrito/rules';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Bots } from './bots.ts';

beforeEach(() => { vi.useFakeTimers({ now: 1_000_000 }); });
afterEach(() => { vi.useRealTimers(); });

/** Repeatable, for tests only. */
const seeded = (seed: number) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };

test('they play whole matches among themselves, every way there is, and never break a rule', () => {
  const seen: Record<string, number> = {}, refused: string[] = [];
  let right = 0, rounds = 0;
  for (let n = 0; n < 40; n++) {
    const players = 2 + (n % 4), random = seeded(n + 1), env = () => ({ now: Date.now(), randomInt: (below: number) => Math.floor(random() * below) });
    let game: Game = createGame(players, DEFAULT_SETTINGS, env()), timer: ReturnType<typeof setTimeout> | undefined;
    const run = (event: GameEvent): void => {
      const out = step(game, event, env());
      if (out.error) refused.push(`${out.error} ${JSON.stringify(event)}`);
      if (!out.tell) return;
      game = out.game;
      for (const m of game.moves) seen[m.type] = (seen[m.type] ?? 0) + 1;
      if (game.moves.some((m) => m.type === 'revealed')) { rounds++; if (game.result!.callerRight) right++; }
      clearTimeout(timer);
      const at = wakeAt(game);
      if (at !== null) timer = setTimeout(() => run({ type: 'wake' }), at - Date.now());
      bots.see((player) => viewFor(game, player));
    };
    const bots = new Bots(Array.from({ length: players }, (_, i) => i), (player, action) => run({ type: 'action', player, action }), random);
    timer = setTimeout(() => run({ type: 'wake' }), wakeAt(game)! - Date.now());
    bots.see((player) => viewFor(game, player));
    for (let s = 0; s < 4 * 3600 && game.phase !== 'finished'; s += 10) vi.advanceTimersByTime(10_000);
    expect(game.phase, `match ${n}`).toBe('finished');
    bots.stop();
    clearTimeout(timer);
  }
  for (const move of ['swapped', 'discarded', 'snapped', 'paired', 'missed', 'peeked', 'traded', 'skipped', 'called']) expect(seen[move], move).toBeGreaterThan(5);
  expect(refused).toEqual([]);
  expect(right / rounds).toBeGreaterThan(.5);
  expect(right / rounds).toBeLessThan(1);
});
