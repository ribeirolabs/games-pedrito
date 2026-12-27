import { expect, test } from 'vitest';
import { matches, scoreRound, type Card } from '../src/index.ts';
import { Host } from './host.ts';

/** Whole matches of careless, late, clumsy and absent players. `Host` checks the deck and every message sent. */
test.each(Array.from({ length: 200 }, (_, i) => i + 1))('random match %i', (seed) => {
  const players = 2 + (Math.floor(seed / 4) % 4);
  const h = new Host(players, { snapPenalty: seed % 4, snap: seed % 3, seen: 1 + (seed % 4), decks: 1 + (seed % 2), jokers: Math.floor(seed / 2) % 2, queen: Math.floor(seed / 3) % 2, powers: seed % 5 ? 1 : 0, pointLimit: 60 }, seed);
  const chance = (percent: number) => h.random(100) < percent;

  for (let i = 0; h.game.phase !== 'finished'; i++) {
    expect(i).toBeLessThan(6000);
    const g = h.game, player = h.random(players), me = g.players[player]!, slot = h.random(me.slots.length + 1);
    if (seed % 3 === 0 && i > 20 && h.random(400) === 0) h.run({ type: 'leave', player });
    else if (me.out) continue;
    else if (chance(2)) h.run({ type: 'presence', player, present: !me.present });
    else if (!me.present) { if (chance(20)) h.run({ type: 'presence', player, present: true }); }
    else if (g.phase === 'choose') h.say(player, { type: 'look', slots: [0, 1, 2, 3].filter(() => chance(50)) });
    else if (g.phase === 'reveal') h.say(player, { type: 'next' });
    else if (g.window && chance(50)) {
      // Often a good memory, sometimes not, sometimes for a card that is long gone.
      const right = me.slots.findIndex((c) => c && matches(c, h.top));
      if (right >= 0 || chance(15)) h.say(player, { type: 'snap', slots: [right >= 0 && chance(80) ? right : slot], discard: g.discardId - (chance(10) ? 1 : 0) });
    } else if (g.phase === 'turn' && chance(g.current === player ? 15 : 40)) {
      const same = me.slots.flatMap((c, a) => me.slots.flatMap((d, b) => (c && d && a < b && matches(c, d) ? [[a, b] as const] : [])))[0];
      if (same || chance(10)) h.say(player, { type: 'pair', slots: same ?? [0, 1] });
    } else if (g.phase === 'turn' && (g.current === player || chance(10))) {
      const target = g.power === '7' ? player : h.random(players), other = h.random(5);
      if (g.power) h.say(player, chance(10) ? { type: 'skip' } : g.power === '9' ? { type: 'trade', slot, target, other } : { type: 'peek', target, slot: other });
      else if (g.drawn) h.say(player, chance(70) ? { type: 'swap', slot } : { type: 'discard' });
      else h.say(player, chance(8) ? { type: 'pedrito' } : chance(30) ? { type: 'take', slot } : { type: 'draw' });
    }
    h.pass(h.random(20) / 10);

    const now = h.game;
    if (now.phase !== 'turn') expect(now.drawn).toBeNull();
    now.players.forEach((p, k) => {
      // Places never move and never go away within a round.
      if (!p.out) expect(p.slots.filter((c) => c !== null).length).toBeGreaterThanOrEqual(2);
      if (now.round === g.round && !p.out) expect(p.slots.length).toBeGreaterThanOrEqual(g.players[k]!.slots.length);
    });
    if (now.phase === 'reveal' && g.phase !== 'reveal') {
      const { settings } = now, { caller } = now.result!;
      expect(now.result).toEqual(scoreRound({ hands: now.players.map((p) => (p.out ? null : p.slots.filter((c): c is Card => c !== null))), caller, settings }));
      now.players.forEach((p, k) => expect(p.total).toBe((now.round === g.round ? g.players[k]!.total : NaN) + (now.result!.players[k]?.points ?? 0)));
    }
  }
  const g = h.game, left = g.players.filter((p) => !p.out), totals = g.players.map((p) => (p.out ? Infinity : p.total));
  expect(left.length === 1 || left.some((p) => p.total > 60)).toBe(true);
  expect(h.view(0).winners!.every((w) => totals[w] === Math.min(...totals))).toBe(true);
  expect(h.views).toBeGreaterThan(20);
});
