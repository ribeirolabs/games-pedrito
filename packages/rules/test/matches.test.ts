import { expect, test } from 'vitest';
import { matches, scoreRound, type Card } from '../src/index.ts';
import { Host } from './host.ts';

/** Whole matches of careless, late, clumsy and absent players. `Host` checks the deck and every message sent. */
test.each(Array.from({ length: 200 }, (_, i) => i + 1))('random match %i', (seed) => {
  const players = 2 + (seed % 5);
  const h = new Host(players, { snapPenalty: seed % 4, snap: seed % 3, pointLimit: 60 }, seed);
  const chance = (percent: number) => h.random(100) < percent;
  let rounds = 0;

  for (let i = 0; h.game.phase !== 'finished'; i++) {
    expect(i).toBeLessThan(6000);
    const g = h.game, player = h.random(players), me = g.players[player]!, slot = h.random(me.slots.length + 1);
    if (chance(2)) h.run({ type: 'presence', player, present: !me.present });
    else if (!me.present) { if (chance(20)) h.run({ type: 'presence', player, present: true }); }
    else if (g.phase === 'reveal') h.say(player, { type: 'next' });
    else if (g.window && chance(50)) {
      // Often a good memory, sometimes not, sometimes for a card that is long gone.
      const right = me.slots.findIndex((c) => c && matches(c, h.top));
      if (right >= 0 || chance(15)) h.say(player, { type: 'snap', slot: right >= 0 && chance(80) ? right : slot, discard: g.discardId - (chance(10) ? 1 : 0) });
    } else if (g.phase === 'turn' && (g.current === player || chance(10))) {
      if (g.drawn) h.say(player, chance(70) ? { type: 'swap', slot } : { type: 'discard' });
      else h.say(player, chance(8) ? { type: 'pedrito' } : chance(30) ? { type: 'take', slot } : { type: 'draw' });
    }
    h.pass(h.random(20) / 10);

    const now = h.game;
    if (now.phase !== 'turn') expect(now.drawn).toBeNull();
    now.players.forEach((p, k) => {
      // Places never move and never go away within a round.
      if (now.round === g.round && g.phase !== 'finished') expect(p.slots.length).toBeGreaterThanOrEqual(g.players[k]!.slots.length);
      if (now.round === g.round && k === g.caller) expect(p.slots).toEqual(g.players[k]!.slots);
    });
    if (now.phase === 'reveal' && g.phase !== 'reveal') {
      rounds++;
      const { callPenalty } = now.settings, { caller, emptied } = now.result!;
      expect(now.result).toEqual(scoreRound({ hands: now.players.map((p) => p.slots.filter((c): c is Card => c !== null)), caller, emptied, callPenalty }));
      now.players.forEach((p, k) => expect(p.total).toBe((now.round === g.round ? g.players[k]!.total : NaN) + now.result!.players[k]!.points));
      expect(caller !== null || emptied !== null).toBe(true);
    }
  }
  const g = h.game, totals = g.players.map((p) => p.total);
  expect(Math.max(...totals)).toBeGreaterThan(60);
  expect(h.view(0).winners!.every((w) => totals[w] === Math.min(...totals))).toBe(true);
  expect(rounds).toBeGreaterThan(0);
  expect(h.views).toBeGreaterThan(20);
});
