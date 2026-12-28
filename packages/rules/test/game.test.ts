import { describe, expect, test } from 'vitest';
import { createGame, DEFAULT_SETTINGS, restoreGame, wakeAt } from '../src/index.ts';
import { Host, table } from './host.ts';

const two = { hands: ['2s 3s 4s 5s', '7h 8h 9h Th'], top: 'Qs', next: 'Ah 6h' };
const three = { hands: ['2s 3s 4s 5s', '7h 8h 9h Th', '7d 2c 3c 4c'], top: 'Qs', next: '7s 6h Jh' };

describe('the start', () => {
  test('two to five players', () => {
    const env = { now: 0, randomInt: () => 0 };
    for (const n of [0, 1, 6, 2.5]) expect(() => createGame(n, DEFAULT_SETTINGS, env)).toThrow(RangeError);
    for (const n of [2, 3, 4, 5]) expect(createGame(n, DEFAULT_SETTINGS, env).players.map((p) => p.slots.length)).toEqual(Array(n).fill(4));
  });

  const up = (h: Host, player: number) => h.view(player).players[player]!.slots.flatMap((c, slot) => (c === 'down' ? [] : [slot]));

  test('everyone chooses which two to see, and they open together', () => {
    const h = new Host(3);
    expect(h.game.phase).toBe('choose');
    expect(h.say(0, { type: 'look', slots: [0, 3] })).toBe('done');
    expect(h.say(1, { type: 'look', slots: [1] })).toBe('done');
    expect(h.say(1, { type: 'look', slots: [2, 1] })).toBe('done');
    // Not even their own yet, and nobody is told what another one chose.
    for (const p of [0, 1, 2]) expect(up(h, p)).toEqual([]);
    expect([h.view(0).seeing, h.view(1).seeing, h.view(2).seeing]).toEqual([[0, 3], [2, 1], []]);
    expect(h.view(2).players.map((p) => p.ready)).toEqual([true, true, false]);
    // Final once it is two.
    expect(h.say(0, { type: 'look', slots: [1, 2] })).toBe('late');
    h.pass(5);
    expect(h.say(2, { type: 'look', slots: [0, 1] })).toBe('done');
    expect(h.game.phase).toBe('memorize');
    expect([0, 1, 2].map((p) => up(h, p))).toEqual([[0, 3], [1, 2], [0, 1]]);
    expect(h.say(2, { type: 'look', slots: [2, 3] })).toBe('late');
    // The time to look starts now, whole.
    h.pass(9.9);
    expect(h.game.phase).toBe('memorize');
    h.pass(0.1);
    expect(h.game.phase).toBe('turn');
    expect([0, 1, 2].map((p) => up(h, p))).toEqual([[], [], []]);
  });

  test('out of time: the nearest fill in what is missing, and an absent player holds nobody up', () => {
    const h = new Host(3);
    h.say(0, { type: 'look', slots: [3] });
    h.say(1, { type: 'look', slots: [0, 1] });
    h.pass(15.9);
    expect(h.game.phase).toBe('choose');
    h.pass(0.1);
    expect([0, 1, 2].map((p) => up(h, p))).toEqual([[2, 3], [0, 1], [2, 3]]);
    for (const event of [{ type: 'presence', player: 2, present: false }, { type: 'leave', player: 2 }] as const) {
      const other = new Host(3);
      for (const p of [0, 1]) other.say(p, { type: 'look', slots: [0, 1] });
      other.run(event);
      expect(other.game.phase).toBe('memorize');
    }
  });

  test('how many comes from the lobby, and choices that make no sense are refused', () => {
    for (const seen of [1, 2, 3]) {
      const h = new Host(2, { seen }), all = [0, 1, 2, 3];
      for (const slots of [all, [0, 0], [4], [0, 4]]) expect(h.say(0, { type: 'look', slots })).toBe('bad-move');
      expect(h.view(0).seeing).toEqual([]);
      for (const p of [0, 1]) h.say(p, { type: 'look', slots: all.slice(0, seen) });
      expect(up(h, 0)).toEqual(all.slice(0, seen));
    }
    // All four: nothing to choose.
    const h = new Host(2, { seen: 4 });
    expect([h.game.phase, up(h, 0)]).toEqual(['memorize', [0, 1, 2, 3]]);
  });

  test('you see them for the time set, then never again', () => {
    const h = new Host(3, { memorize: 7, seen: 4 });
    expect(h.view(1).players[1]!.slots).toEqual(h.slots(1));
    expect(h.view(1).players[0]!.slots).toEqual(['down', 'down', 'down', 'down']);
    expect(h.view(1).discard).toBeNull();
    expect(h.say(h.game.current, { type: 'draw' })).toBe('late');
    h.pass(6.9);
    expect(h.game.phase).toBe('memorize');
    h.pass(0.1);
    expect(h.game.phase).toBe('turn');
    for (const p of h.view(1).players) expect(p.slots).toEqual(['down', 'down', 'down', 'down']);
    expect(h.view(1).discard!.card).toBe(h.top);
  });

  test('the first card on the discard pile can be matched', () => {
    const h = table({ ...two, top: '7s' });
    expect(h.say(1, { type: 'snap', slots: [0] })).toBe('done');
  });

  test('who begins goes round the table', () => {
    const h = table(three).pass(3);
    const began = [h.game.current];
    for (let i = 0; i < 3; i++) {
      h.say(h.game.current, { type: 'pedrito' });
        for (const p of [0, 1, 2]) h.say(p, { type: 'next' });
      h.pass(13);
      began.push(h.game.current);
    }
    expect(began).toEqual([0, 1, 2, 0]);
  });
});

describe('a turn', () => {
  test('draw and swap: the old card is discarded, the new one stays secret', () => {
    const h = table(two).pass(3);
    expect(h.say(0, { type: 'draw' })).toBe('done');
    expect(h.view(0).drawn).toBe('Ah');
    expect(h.view(1).drawn).toBeNull();
    expect(h.view(1).turn!.drew).toBe(true);
    expect(h.say(0, { type: 'swap', slot: 2 })).toBe('done');
    expect(h.slots(0)).toEqual(['2s', '3s', 'Ah', '5s']);
    expect(h.top).toBe('4s');
    expect(h.game.current).toBe(1);
    expect(h.game.moves).toEqual([{ type: 'swapped', player: 0, slot: 2, from: 'pile', card: '4s' }]);
  });

  test('draw and discard', () => {
    const h = table(two).pass(3);
    h.say(0, { type: 'draw' });
    expect(h.say(0, { type: 'discard' })).toBe('done');
    expect(h.slots(0)).toEqual(['2s', '3s', '4s', '5s']);
    expect(h.top).toBe('Ah');
  });

  test('take the top of the discard pile', () => {
    const h = table(two).pass(3);
    expect(h.say(0, { type: 'take', slot: 0 })).toBe('done');
    expect(h.slots(0)).toEqual(['Qs', '3s', '4s', '5s']);
    expect(h.game.discard).toEqual(['2s']);
  });

  test('what is not allowed', () => {
    const h = table(two).pass(3);
    for (const type of ['draw', 'discard', 'pedrito'] as const) expect(h.say(1, { type })).toBe('not-your-turn');
    expect(h.say(0, { type: 'discard' })).toBe('bad-move');
    expect(h.say(0, { type: 'swap', slot: 0 })).toBe('bad-move');
    expect(h.say(0, { type: 'take', slot: 4 })).toBe('bad-move');
    h.say(0, { type: 'draw' });
    expect(h.say(0, { type: 'draw' })).toBe('bad-move');
    expect(h.say(0, { type: 'take', slot: 0 })).toBe('bad-move');
    expect(h.say(0, { type: 'pedrito' })).toBe('bad-move');
    expect(h.say(0, { type: 'swap', slot: 9 })).toBe('bad-move');
  });

  test('something meant for an earlier turn is ignored', () => {
    const h = table(two).pass(3), turn = h.game.turn;
    h.say(0, { type: 'draw' });
    h.say(0, { type: 'discard' });
    expect(h.say(0, { type: 'draw', turn })).toBe('late');
  });

  test('no swapping into an empty place', () => {
    const h = table({ ...two, top: '2h' });
    h.say(0, { type: 'snap', slots: [0] });
    h.say(0, { type: 'draw' });
    expect(h.say(0, { type: 'swap', slot: 0 })).toBe('bad-move');
  });
});

describe('the quick discard', () => {
  /** Player 0 has just discarded the 7 of spades. */
  const seven = (settings = {}) => {
    const h = table(three, settings).pass(3);
    h.say(0, { type: 'draw' });
    h.say(0, { type: 'discard' });
    expect(h.top).toBe('7s');
    return h;
  };

  test('out of turn, a match leaves an empty place and nothing moves', () => {
    const h = seven();
    expect(h.say(2, { type: 'snap', slots: [0] })).toBe('done');
    expect(h.slots(2)).toEqual([null, '2c', '3c', '4c']);
    expect(h.view(0).players[2]!.slots).toEqual([null, 'down', 'down', 'down']);
    expect(h.top).toBe('7d');
    expect(h.game.current).toBe(1);
  });

  test('everyone gets one in, also when what they sent was for the card below', () => {
    const h = table({ hands: ['3s 9s 9h 9d', '3h 5h 6h 8h', '3d 5d 6d 8d', '3c 5c 6c 8c'], top: 'Qs', next: 'Ah' }).pass(3);
    h.say(0, { type: 'draw' });
    h.say(0, { type: 'swap', slot: 0 });
    const discard = h.game.discardId, until = h.game.window!.until;
    expect(h.say(1, { type: 'snap', slots: [0], discard })).toBe('done');
    h.pass(1);
    expect(h.say(2, { type: 'snap', slots: [0], discard })).toBe('done');
    expect(h.say(3, { type: 'snap', slots: [0] })).toBe('done');
    for (const p of [1, 2, 3]) expect(h.slots(p)[0]).toBeNull();
    expect(h.game.discard.slice(-4)).toEqual(['3s', '3h', '3d', '3c']);
    // It gives nobody more time.
    expect(h.game.window!.until).toBe(until);
  });

  test('one each: a second try pays nothing and shows nothing', () => {
    const h = table({ hands: ['2s 3s 4s 5s', '7h 7d 9h Th', '7c 2c 3c 4c'], top: '7s' });
    expect(h.say(1, { type: 'snap', slots: [0] })).toBe('done');
    expect([0, 1, 2].map((p) => h.view(p).snapOpen)).toEqual([true, false, true]);
    const { stored } = h;
    for (const slot of [1, 2]) expect(h.say(1, { type: 'snap', slots: [slot] })).toBe('late');
    expect(h.stored).toBe(stored);
  });

  test('a card for an earlier discard is too late', () => {
    const h = seven(), discard = h.game.discardId;
    h.pass(3).say(1, { type: 'draw' });
    h.say(1, { type: 'discard' });
    expect(h.say(2, { type: 'snap', slots: [0], discard })).toBe('late');
  });

  test('a wrong one is shown to all for a moment, goes back and costs a card', () => {
    const h = seven();
    expect(h.say(1, { type: 'snap', slots: [1] })).toBe('done');
    for (const p of [0, 1, 2]) expect(h.view(p).players[1]!.slots).toEqual(['down', '8h', 'down', 'down', 'down']);
    expect(h.slots(1)).toEqual(['7h', '8h', '9h', 'Th', '6h']);
    expect(h.game.moves).toEqual([{ type: 'missed', player: 1, slots: [1], cards: ['8h'], extra: [4] }]);
    h.pass(3);
    for (const p of [0, 1, 2]) expect(JSON.stringify(h.view(p))).not.toContain('8h');
  });

  test('a wrong one leaves it open, for them too', () => {
    const h = seven();
    h.say(1, { type: 'snap', slots: [1] });
    expect(h.say(1, { type: 'snap', slots: [1] })).toBe('late'); // a double tap
    expect(h.slots(1)).toHaveLength(5);
    h.say(1, { type: 'snap', slots: [2] });
    expect(h.slots(1)).toHaveLength(6);
    expect(h.say(1, { type: 'snap', slots: [0] })).toBe('done');
    expect(h.slots(1)[0]).toBeNull();
  });

  test('a penalty card goes into the first empty place', () => {
    const h = seven();
    h.say(1, { type: 'snap', slots: [0] });
    h.pass(3).say(1, { type: 'draw' });
    h.say(1, { type: 'discard' });
    h.say(1, { type: 'snap', slots: [3] });
    expect(h.slots(1)).toEqual(['Jh', '8h', '9h', 'Th']);
  });

  test('the penalty is a setting', () => {
    for (const snapPenalty of [0, 2, 3]) {
      const h = seven({ snapPenalty });
      h.say(1, { type: 'snap', slots: [1] });
      expect(h.slots(1)).toHaveLength(4 + snapPenalty);
    }
  });

  test('the next player has to wait, also after someone matched it', () => {
    const h = seven();
    expect(h.say(1, { type: 'draw' })).toBe('wait');
    expect(h.say(1, { type: 'take', slot: 0 })).toBe('wait');
    h.pass(2.9);
    expect(h.say(1, { type: 'draw' })).toBe('wait');
    h.say(2, { type: 'snap', slots: [0] });
    expect(h.say(1, { type: 'draw' })).toBe('wait');
    h.pass(0.1);
    expect(h.say(1, { type: 'draw' })).toBe('done');
  });

  test('it stays open until the next player draws or takes', () => {
    const h = seven(), discard = h.game.discardId;
    h.pass(20);
    expect(h.view(2).snapOpen).toBe(true);
    h.say(1, { type: 'draw' });
    expect(h.view(2).snapOpen).toBe(false);
    expect(h.say(2, { type: 'snap', slots: [0], discard })).toBe('late');

    const taken = seven(), id = taken.game.discardId;
    taken.pass(3).say(1, { type: 'take', slot: 1 });
    expect(taken.say(2, { type: 'snap', slots: [0], discard: id })).toBe('late');
  });

  test('taking a card that was just covered does nothing', () => {
    const h = seven().pass(3), discard = h.game.discardId;
    h.say(2, { type: 'snap', slots: [0] });
    expect(h.say(1, { type: 'take', slot: 0, discard })).toBe('late');
    expect(h.game.current).toBe(1);
  });

  test('a card replaced while it is being shown is not shown any more', () => {
    const h = table(two, { expose: 10 });
    h.say(0, { type: 'snap', slots: [0] });
    h.pass(3).say(0, { type: 'take', slot: 0 });
    expect(h.view(1).players[0]!.slots[0]).toBe('down');
  });

  test('two at once, when both match', () => {
    const h = table({ hands: ['2s 3s 4s 5s', '7h 7d 9h Th'], top: '7s' });
    expect(h.say(1, { type: 'snap', slots: [0, 1] })).toBe('done');
    expect(h.slots(1)).toEqual([null, null, '9h', 'Th']);
    expect(h.game.discard).toEqual(['7s', '7h', '7d']);
    expect(h.game.moves).toEqual([{ type: 'snapped', player: 1, slots: [0, 1], cards: ['7h', '7d'] }]);
    expect(h.view(1).snapOpen).toBe(false);
  });

  test('two at once with one wrong: both are shown, both go back, one penalty', () => {
    const h = table({ hands: ['2s 3s 4s 5s', '7h 8d 9h Th'], top: '7s' });
    expect(h.say(1, { type: 'snap', slots: [0, 1] })).toBe('done');
    expect(h.view(0).players[1]!.slots).toEqual(['7h', '8d', 'down', 'down', 'down']);
    h.pass(3);
    expect(h.view(0).players[1]!.slots).toEqual(['down', 'down', 'down', 'down', 'down']);
    expect(h.view(0).snapOpen).toBe(true);
  });

  test('two that match each other but not the discard are wrong', () => {
    const h = table({ hands: ['2s 3s 4s 5s', '8h 8d 9h Th'], top: '7s' });
    h.say(1, { type: 'snap', slots: [0, 1] });
    expect(h.slots(1)).toHaveLength(5);
  });

  test('nobody goes below two cards, and trying costs and shows nothing', () => {
    const h = table({ hands: ['7c 8c', '7h 7d 9h'], top: '7s' }), stored = h.stored;
    for (const slots of [[0], [1]] as const) expect(h.say(0, { type: 'snap', slots })).toBe('too-few-cards');
    expect(h.say(1, { type: 'snap', slots: [0, 1] })).toBe('too-few-cards');
    expect(h.stored).toBe(stored);
    expect(h.say(1, { type: 'snap', slots: [0] })).toBe('done');
    expect(h.game.phase).toBe('turn');
  });
});

describe('a pair', () => {
  const setup = { hands: ['2s 3s 4s 5s', '7h 9h 7d Th', '8d 8c Kh Ks'], top: 'Qs', next: '6h' };
  /** Player 0 has drawn and is thinking. */
  const thinking = (settings = {}) => {
    const h = table(setup, settings).pass(3);
    h.say(0, { type: 'draw' });
    return h;
  };

  test('goes, whatever is on the discard pile, and the turn goes on', () => {
    const h = thinking();
    expect(h.say(1, { type: 'pair', slots: [0, 2] })).toBe('done');
    expect(h.slots(1)).toEqual([null, '9h', null, 'Th']);
    expect(h.game).toMatchObject({ current: 0, drawn: '6h', moves: [{ type: 'paired', player: 1, slots: [0, 2], cards: ['7h', '7d'] }] });
    expect(h.say(0, { type: 'discard' })).toBe('done');
  });

  test('a red and a black king are a pair', () => expect(thinking().say(2, { type: 'pair', slots: [2, 3] })).toBe('done'));

  test('opens no quick discard', () => {
    const h = thinking();
    h.say(1, { type: 'pair', slots: [0, 2] });
    expect(h.view(2).snapOpen).toBe(false);
    expect(h.say(2, { type: 'snap', slots: [0] })).toBe('late');
  });

  test('has no limit: others may discard theirs in the same turn', () => {
    const h = thinking();
    expect(h.say(1, { type: 'pair', slots: [0, 2] })).toBe('done');
    expect(h.say(2, { type: 'pair', slots: [0, 1] })).toBe('done');
    expect(h.slots(2)).toEqual([null, null, 'Kh', 'Ks']);
    expect(h.game).toMatchObject({ current: 0, drawn: '6h' });
  });

  test('a wrong one shows both, puts them back and costs one card', () => {
    const h = thinking();
    expect(h.say(1, { type: 'pair', slots: [0, 1] })).toBe('done');
    expect(h.view(0).players[1]!.slots).toEqual(['7h', '9h', 'down', 'down', 'down']);
    expect(h.say(1, { type: 'pair', slots: [0, 1] })).toBe('late'); // a double tap
    expect(h.slots(1)).toHaveLength(5);
    h.pass(3);
    expect(h.view(0).players[1]!.slots).not.toContain('7h');
  });

  test('goes while a quick discard on another card is open, and leaves that open', () => {
    const h = table({ hands: ['3s 4s 5s 6s', '2h 2d 8h Th', '9d 8c Kh Ks'], top: '9s' }), discard = h.game.discardId;
    expect(h.say(1, { type: 'pair', slots: [0, 1] })).toBe('done');
    expect(h.slots(1)).toEqual([null, null, '8h', 'Th']);
    expect(h.view(2)).toMatchObject({ snapOpen: true, discard: { id: discard, card: '9s' } });
    expect(h.say(2, { type: 'snap', slots: [0], discard })).toBe('done');
  });

  test('goes at any time in the turns of others', () => {
    const h = table(setup);
    h.pass(3);
    expect(h.say(1, { type: 'pair', slots: [0, 2] })).toBe('done'); // waiting for player 0 to draw
    h.say(0, { type: 'draw' });
    h.say(0, { type: 'discard' });
    expect(h.game.current).toBe(1);
    expect(h.say(2, { type: 'pair', slots: [0, 1] })).toBe('done'); // a card has just landed
  });

  test('a wrong one while a quick discard is open costs one card too', () => {
    const h = table(setup);
    h.say(1, { type: 'pair', slots: [0, 1] });
    expect(h.slots(1)).toHaveLength(5);
    expect(h.view(0).snapOpen).toBe(true);
  });

  test('one that matches the open quick discard is that quick discard', () => {
    const h = table({ ...setup, top: '7s' });
    expect(h.say(1, { type: 'pair', slots: [0, 2] })).toBe('done');
    expect(h.game.moves[0]!.type).toBe('snapped');
    expect([0, 1].map((p) => h.view(p).snapOpen)).toEqual([true, false]);
  });

  test('goes in your own turn too, before and after drawing, and does not use it up', () => {
    const h = table({ hands: ['2s 2h 5s 5h 9c Jc', '7h 9h 7d Th'], top: 'Qs', next: '6h' });
    expect(h.say(0, { type: 'pair', slots: [0, 1] })).toBe('done');
    h.pass(3);
    expect(h.say(0, { type: 'draw' })).toBe('done');
    expect(h.say(0, { type: 'pair', slots: [2, 3] })).toBe('done');
    expect(h.slots(0)).toEqual([null, null, null, null, '9c', 'Jc']);
    expect(h.game).toMatchObject({ current: 0, drawn: '6h' });
    expect(h.say(0, { type: 'swap', slot: 4 })).toBe('done');
  });

  test('a wrong one in your own turn costs a card, but not the turn', () => {
    const h = thinking();
    expect(h.say(0, { type: 'pair', slots: [0, 1] })).toBe('done');
    expect(h.slots(0)).toHaveLength(5);
    expect(h.game).toMatchObject({ current: 0, drawn: '6h' });
  });

  test('not in a later round, without a penalty', () => {
    const h = thinking();
    expect(h.say(1, { type: 'pair', slots: [0, 1], round: h.game.round - 1 })).toBe('late');
    expect(h.slots(1)).toHaveLength(4);
  });

  test('the discard can still be taken after it', () => {
    const h = table(setup).pass(3), discard = h.game.discardId;
    h.say(1, { type: 'pair', slots: [0, 2] });
    expect(h.say(0, { type: 'take', slot: 0, discard })).toBe('done');
    expect(h.slots(0)[0]).toBe('Qs');
  });

  test('it needs four cards', () => {
    const h = table({ hands: ['2s 3s', '7h 7d 9h'], top: 'Qs' }).pass(3);
    h.say(0, { type: 'draw' });
    expect(h.say(1, { type: 'pair', slots: [0, 1] })).toBe('too-few-cards');
  });
});

describe('a discarded 7, 8 or 9', () => {
  const hands = ['2s 3s 4s 5s', '6h Jh Qh Kh', 'As Ad Tc Jc'];
  const discarded = (card: string, settings = {}) => {
    const h = table({ hands, top: 'Qs', next: card }, { powers: 1, ...settings }).pass(3);
    h.say(0, { type: 'draw' });
    h.say(0, { type: 'discard' });
    return h;
  };

  test('7: you alone see one of your own, for a while', () => {
    const h = discarded('7h');
    expect(h.view(1).turn).toMatchObject({ player: 0, power: '7' });
    expect(h.say(1, { type: 'draw' })).toBe('not-your-turn');
    expect(h.say(0, { type: 'peek', target: 1, slot: 0 })).toBe('bad-move');
    expect(h.say(0, { type: 'peek', target: 0, slot: 2 })).toBe('done');
    expect(h.game).toMatchObject({ current: 0, power: null, looking: true, moves: [{ type: 'peeked', player: 0, target: 0, slot: 2 }] });
    expect(h.view(0).players[0]!.slots).toEqual(['down', 'down', '4s', 'down']);
    for (const p of [1, 2]) expect(h.view(p).players[0]!.slots).toEqual(['down', 'down', 'down', 'down']);
    h.pass(2.9);
    expect(h.view(0).players[0]!.slots[2]).toBe('4s');
    h.pass(0.1);
    expect(h.view(0).players[0]!.slots[2]).toBe('down');
    expect(h.game).toMatchObject({ current: 1, looking: false });
  });

  test("8: you alone see one of someone else's, and they don't", () => {
    const h = discarded('8h');
    expect(h.say(0, { type: 'peek', target: 0, slot: 0 })).toBe('bad-move');
    expect(h.say(0, { type: 'peek', target: 1, slot: 9 })).toBe('bad-move');
    expect(h.say(0, { type: 'peek', target: 1, slot: 3 })).toBe('done');
    expect(h.view(0).players[1]!.slots[3]).toBe('Kh');
    for (const p of [1, 2]) expect(h.view(p).players[1]!.slots[3]).toBe('down');
  });

  test('9: two cards change places and nobody sees them', () => {
    const h = discarded('9h');
    expect(h.say(0, { type: 'peek', target: 0, slot: 0 })).toBe('bad-move');
    expect(h.say(0, { type: 'trade', slot: 0, target: 0, other: 1 })).toBe('bad-move');
    expect(h.say(0, { type: 'trade', slot: 3, target: 2, other: 0 })).toBe('done');
    expect(h.slots(0)).toEqual(['2s', '3s', '4s', 'As']);
    expect(h.slots(2)).toEqual(['5s', 'Ad', 'Tc', 'Jc']);
    for (const p of [0, 1, 2]) expect(h.view(p).players.flatMap((x) => x.slots).every((c) => c === 'down')).toBe(true);
    expect(h.game.current).toBe(1);
  });

  test('a card that was being looked at is hidden once it is traded', () => {
    const h = table({ hands, top: 'Qs', next: '8h 9h' }, { powers: 1 }).pass(3);
    h.say(0, { type: 'draw' });
    h.say(0, { type: 'discard' });
    h.say(0, { type: 'peek', target: 1, slot: 0 });
    h.pass(6).say(1, { type: 'draw' });
    h.say(1, { type: 'discard' });
    h.say(1, { type: 'trade', slot: 0, target: 2, other: 0 });
    expect(h.view(0).players[1]!.slots[0]).toBe('down');
  });

  test('the quick discard on a 9 begins once the two cards have changed places, with all its time', () => {
    const h = table({ hands: ['2s 3s 4s 5s', '9d 9c 6c Qh', '9s 8d Tc Jc'], top: 'Qs', next: '9h' }, { powers: 1 }).pass(3);
    h.say(0, { type: 'draw' });
    h.say(0, { type: 'discard' });
    h.say(0, { type: 'trade', slot: 0, target: 2, other: 1 });
    const from = h.now + 1200;
    expect(h.view(1)).toMatchObject({ snapOpen: true, snapFrom: from, turn: { player: 1, from: from + 3000 }, deadline: from + 3000 + 30_000 });
    h.pass(1.1);
    expect(h.say(1, { type: 'snap', slots: [2] })).toBe('late'); // wrong, but too early to cost anything
    expect(h.say(1, { type: 'snap', slots: [0] })).toBe('late');
    expect(h.say(1, { type: 'draw' })).toBe('wait');
    h.pass(.1);
    expect(h.say(1, { type: 'snap', slots: [0] })).toBe('done');
    h.pass(2.9);
    expect(h.say(2, { type: 'snap', slots: [0] })).toBe('done');
    expect(h.say(1, { type: 'draw' })).toBe('wait');
    h.pass(.1);
    expect(h.say(1, { type: 'draw' })).toBe('done');
  });

  test('without a time for the quick discard, a trade holds nobody up', () => {
    const h = table({ hands: ['2s 3s 4s 5s', '9d 9c 6c Qh'], top: 'Qs', next: '9h' }, { powers: 1, snap: 0 });
    h.say(0, { type: 'draw' });
    h.say(0, { type: 'discard' });
    h.say(0, { type: 'trade', slot: 0, target: 1, other: 1 });
    expect(h.say(1, { type: 'draw' })).toBe('done');
  });

  test('a tap that was on its way during the trade costs nothing', () => {
    const h = discarded('9h');
    h.say(0, { type: 'trade', slot: 0, target: 2, other: 0 });
    expect(h.say(2, { type: 'snap', slots: [0] })).toBe('late');
    expect(h.say(2, { type: 'pair', slots: [0, 1] })).toBe('late');
    h.pass(1.2);
    expect(h.say(2, { type: 'snap', slots: [0] })).toBe('done');
    expect(h.slots(2)).toHaveLength(5);
  });

  test('it can be left unused, by choice or by the clock', () => {
    const h = discarded('8h');
    expect(h.say(0, { type: 'skip' })).toBe('done');
    expect(h.game).toMatchObject({ current: 1, power: null });
    const slow = discarded('8h').pass(15);
    expect(slow.game.current).toBe(0); // a last second for what is on its way
    expect(slow.pass(1).game).toMatchObject({ current: 1, power: null, moves: [{ type: 'skipped', player: 0 }] });
  });

  test('everyone else waits while it is used, and the quick discard on it opens after that', () => {
    const h = table({ hands: ['2s 3s 4s 5s', '7d 6h 6c Qh', '9s 9d Tc Jc'], top: 'Qs', next: '7h' }, { powers: 1 }).pass(3);
    h.say(0, { type: 'draw' });
    h.say(0, { type: 'discard' });
    const nobodyPlays = () => {
      expect(h.view(1)).toMatchObject({ snapOpen: false, turn: { player: 0 } });
      expect(h.say(1, { type: 'snap', slots: [0] })).toBe('late');
      expect(h.say(1, { type: 'pair', slots: [1, 2] })).toBe('late');
      expect(h.say(1, { type: 'draw' })).toBe('not-your-turn');
    };
    nobodyPlays();
    // Longer than a quick discard lasts.
    h.pass(10);
    nobodyPlays();
    expect(h.say(0, { type: 'peek', target: 0, slot: 0 })).toBe('done');
    nobodyPlays();
    expect(h.say(0, { type: 'draw' })).toBe('late');
    h.pass(3);
    expect(h.view(1)).toMatchObject({ snapOpen: true, turn: { player: 1, from: h.now + 3000, looking: false } });
    expect(h.say(1, { type: 'draw' })).toBe('wait');
    expect(h.say(1, { type: 'snap', slots: [0] })).toBe('done');
    h.pass(3);
    expect(h.say(1, { type: 'draw' })).toBe('done');
    expect(h.say(2, { type: 'pair', slots: [0, 1] })).toBe('done');
  });

  test('the one who looks may stop sooner', () => {
    const h = discarded('8h');
    h.say(0, { type: 'peek', target: 1, slot: 3 });
    expect(h.say(1, { type: 'skip' })).toBe('not-your-turn');
    expect(h.say(0, { type: 'skip' })).toBe('done');
    expect(h.game).toMatchObject({ current: 1, looking: false, moves: [] });
    expect(h.view(0).players[1]!.slots[3]).toBe('down');
  });

  test('nobody waits for a look at someone who left, or by someone who did', () => {
    for (const player of [0, 1]) {
      const h = discarded('8h');
      h.say(0, { type: 'peek', target: 1, slot: 3 });
      h.run({ type: 'leave', player });
      expect(h.game).toMatchObject({ phase: 'turn', current: player === 0 ? 1 : 2, looking: false, peeks: [] });
    }
  });

  test('everyone gone during a look: it goes on when someone is back', () => {
    const h = discarded('8h');
    h.say(0, { type: 'peek', target: 1, slot: 3 });
    for (const player of [0, 1, 2]) h.run({ type: 'presence', player, present: false });
    h.pass(60).run({ type: 'presence', player: 1, present: true });
    h.pass(1);
    expect(h.game).toMatchObject({ current: 1, looking: false });
  });

  test('one of your own that goes out for another card counts too', () => {
    for (const rank of ['7', '8', '9']) for (const from of ['pile', 'discard']) {
      const h = table({ hands: [`${rank}s 3s 4s 5s`, '6h Jh Qh Kh'], top: 'Qs', next: 'Ah' }, { powers: 1 }).pass(3);
      if (from === 'pile') h.say(0, { type: 'draw' });
      expect(h.say(0, from === 'pile' ? { type: 'swap', slot: 0 } : { type: 'take', slot: 0 })).toBe('done');
      expect(h.game).toMatchObject({ current: 0, power: rank, window: null });
      expect(h.view(1).snapOpen).toBe(false);
      expect(h.say(0, { type: 'skip' })).toBe('done');
      expect(h.view(1)).toMatchObject({ snapOpen: true, turn: { player: 1, power: null } });
    }
  });

  test('not in a quick discard, a pair or out of time', () => {
    const quick = table({ hands: ['2s 3s 4s 5s', '7s 6h 8h 8d'], top: '7h' }, { powers: 1 });
    expect(quick.say(1, { type: 'snap', slots: [0] })).toBe('done');
    expect(quick.game).toMatchObject({ current: 0, power: null });
    const pair = table({ hands: ['2s 3s 4s 5s', '7s 6h 8h 8d'], top: 'Qs' }, { powers: 1 });
    expect(pair.say(1, { type: 'pair', slots: [2, 3] })).toBe('done');
    expect(pair.game).toMatchObject({ current: 0, power: null });
    const late = table({ hands, top: 'Qs', next: '7h' }, { powers: 1 }).pass(3);
    late.say(0, { type: 'draw' });
    late.pass(40);
    expect(late.game.power).toBeNull();
    expect(late.game.current).not.toBe(0);
  });

  test('other cards do nothing, and it can be turned off', () => {
    expect(discarded('Th').game.current).toBe(1);
    expect(discarded('7h', { powers: 0 }).game).toMatchObject({ current: 1, power: null });
  });

  test('someone who leaves takes theirs along', () => {
    const h = discarded('9h');
    h.run({ type: 'leave', player: 0 });
    expect(h.game).toMatchObject({ current: 1, power: null });
  });
});

describe('Pedrito', () => {
  test('the round ends there: nobody plays again and all is shown', () => {
    const h = table(three).pass(3);
    expect(h.say(0, { type: 'pedrito' })).toBe('done');
    expect(h.game.phase).toBe('reveal');
    expect(h.game.moves.map((m) => m.type)).toEqual(['called', 'revealed']);
    expect(h.game.result).toMatchObject({ caller: 0, callerRight: true, players: [{ sum: 14, points: 0 }, { sum: 34, points: 34 }, { sum: 16, points: 16 }] });
    for (const p of [0, 1, 2]) expect(h.view(p).players.map((x) => x.slots)).toEqual([0, 1, 2].map((i) => h.slots(i)));
    expect(h.say(1, { type: 'draw' })).toBe('late');
  });

  test('it waits for the quick discard, like drawing', () => {
    const h = table({ ...three, top: '7s', next: '' });
    expect(h.say(0, { type: 'pedrito' })).toBe('wait');
    expect(h.say(2, { type: 'snap', slots: [0] })).toBe('done');
    expect(h.say(0, { type: 'pedrito' })).toBe('wait');
    h.pass(3);
    expect(h.say(0, { type: 'pedrito' })).toBe('done');
    expect(h.game.result!.players[2]?.sum).toBe(9);
  });

  test('a quick discard that comes after it is too late', () => {
    const h = table({ ...three, top: '7s', next: '' }).pass(3), discard = h.game.discardId;
    h.say(0, { type: 'pedrito' });
    expect(h.say(2, { type: 'snap', slots: [0], discard })).toBe('late');
  });

  test('the penalty is a setting', () => {
    const h = table({ hands: ['9s', '2h'], top: 'Qs', next: 'Ah' }, { callPenalty: 25 }).pass(3);
    h.say(0, { type: 'pedrito' });
    expect(h.game.result!.players).toEqual([{ sum: 9, points: 34 }, { sum: 2, points: 0 }]);
  });
});

describe('the end of the match', () => {
  const near = (totals: number[], pointLimit = 100) => {
    const h = table({ hands: ['As', '5h'], top: 'Qs' }, { pointLimit }).pass(3);
    const g = h.game;
    g.players.forEach((p, i) => { p.total = totals[i]!; });
    h.stored = JSON.stringify(g);
    h.say(0, { type: 'pedrito' });
    h.say(0, { type: 'next' });
    expect(h.say(1, { type: 'next' })).toBe('done');
    return h;
  };
  test('exactly the limit goes on', () => expect(near([0, 95]).game).toMatchObject({ phase: 'memorize', round: 2 }));
  test('more than the limit ends it, and the lowest wins', () => {
    const h = near([50, 96]);
    expect(h.game).toMatchObject({ phase: 'finished', deadline: null });
    expect(h.view(1).winners).toEqual([0]);
    expect(wakeAt(h.game)).toBeNull();
  });
  test('the limit is a setting', () => expect(near([0, 46], 50).game.phase).toBe('finished'));
});

describe('time and people', () => {
  test('out of time: a card is drawn and discarded', () => {
    const h = table(two).pass(3 + 30 + 0.9);
    expect(h.game.current).toBe(0);
    h.pass(0.1);
    expect(h.game.current).toBe(1);
    expect(h.top).toBe('Ah');
    expect(h.slots(0)).toEqual(['2s', '3s', '4s', '5s']);
  });

  test('out of time after drawing: that card goes', () => {
    const h = table(two).pass(3);
    h.say(0, { type: 'draw' });
    h.pass(31);
    expect(h.top).toBe('Ah');
    expect(h.game.current).toBe(1);
  });

  test('an absent player is not waited for long, and coming back adds no time', () => {
    const h = table(two).pass(3);
    h.run({ type: 'presence', player: 0, present: false });
    const { deadline } = h.game;
    expect(deadline).toBe(h.now + 10_000);
    h.pass(5).run({ type: 'presence', player: 0, present: true });
    expect(h.game.deadline).toBe(deadline);
    h.pass(6);
    expect(h.game.current).toBe(1);
  });

  test('with nobody there it stands still, and starts the turn afresh', () => {
    const h = table(two).pass(3);
    for (const player of [0, 1]) h.run({ type: 'presence', player, present: false });
    expect(wakeAt(h.game)).toBeNull();
    h.pass(3600);
    expect(h.game.current).toBe(0);
    h.run({ type: 'presence', player: 0, present: true });
    expect(h.game.deadline).toBe(h.now + 30_000);
  });

  test('nobody is dealt a new round alone', () => {
    const h = table({ hands: ['As', '5h'], top: 'Qs' }).pass(3);
    h.run({ type: 'presence', player: 1, present: false });
    h.say(0, { type: 'pedrito' });
    expect(h.game.phase).toBe('reveal');
    h.say(0, { type: 'next' });
    expect(h.game).toMatchObject({ phase: 'reveal', deadline: null, round: 1 });
    h.pass(3600);
    h.run({ type: 'presence', player: 1, present: true });
    expect(h.game).toMatchObject({ phase: 'memorize', round: 2 });
  });

  test('the next round starts by itself in the end', () => {
    const h = table({ hands: ['As', '5h'], top: 'Qs' }).pass(3);
    h.say(0, { type: 'pedrito' });
    h.pass(60);
    expect(h.game.round).toBe(2);
  });
});

describe('someone leaves for good', () => {
  test('their turn passes on, their cards go under the pile, and they get no more', () => {
    const h = table(three).pass(3);
    h.say(0, { type: 'draw' });
    expect(h.run({ type: 'leave', player: 0 })).toBe('done');
    expect(h.game).toMatchObject({ phase: 'turn', current: 1, drawn: null });
    expect(h.game.pile.slice(0, 5).sort()).toEqual(['2s', '3s', '4s', '5s', '7s']);
    expect(h.say(0, { type: 'snap', slots: [0] })).toBe('bad-move');
    expect(h.run({ type: 'presence', player: 0, present: true })).toBe('late');
    h.pass(3).say(1, { type: 'pedrito' });
    expect(h.game.result).toMatchObject({ caller: 1, players: [null, { sum: 34 }, { sum: 16 }] });
    h.say(1, { type: 'next' });
    h.say(2, { type: 'next' });
    expect(h.game.players.map((p) => p.slots.length)).toEqual([0, 4, 4]);
  });

  test('with one left the match is over', () => {
    const h = table(two);
    h.run({ type: 'leave', player: 0 });
    expect(h.game.phase).toBe('finished');
    expect(h.view(1).winners).toEqual([1]);
    expect(wakeAt(h.game)).toBeNull();
  });
});

describe('the pile runs out', () => {
  /** Moves cards within the stored game: `left` stay in the pile, `under` lie below the top of the discard pile, the rest go to player 1. */
  const dry = (left: number, under: number) => {
    const h = table(two), g = h.game;
    const rest = g.pile.splice(0, g.pile.length - left);
    g.discard.unshift(...rest.splice(0, under));
    g.players[1]!.slots.push(...rest);
    h.stored = JSON.stringify(g);
    h.check();
    return h;
  };

  test('the discard pile is shuffled again, all but its top', () => {
    const h = dry(0, 20).pass(3);
    h.say(0, { type: 'draw' });
    expect(h.game.discard).toEqual(['Qs']);
    expect(h.game.pile).toHaveLength(19);
    expect(h.game.moves.map((m) => m.type)).toEqual(['reshuffled', 'drew']);
  });

  test('also for a penalty', () => {
    const h = dry(0, 20);
    h.say(0, { type: 'snap', slots: [0] });
    expect(h.slots(0)).toHaveLength(5);
    expect(h.top).toBe('Qs');
  });

  test('with no card anywhere there is no penalty, and time runs out as a pass', () => {
    const h = dry(0, 0);
    expect(h.view(0).canDraw).toBe(false);
    h.say(0, { type: 'snap', slots: [0] });
    expect(h.slots(0)).toHaveLength(4);
    h.pass(3);
    expect(h.say(0, { type: 'draw' })).toBe('bad-move');
    h.pass(31);
    expect(h.game.current).toBe(1);
    expect(h.say(1, { type: 'take', slot: 0 })).toBe('done');
  });
});

test('only a game from this version comes back from storage', () => {
  const { game } = new Host(2);
  expect(restoreGame(game)).toBe(game);
  for (const bad of [null, undefined, {}, { ...game, v: 0 }]) expect(restoreGame(bad)).toBeNull();
});
