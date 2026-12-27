import { expect } from 'vitest';
import {
  createGame, deckFor, DEFAULT_SETTINGS, readAction, restoreGame, step, viewFor, wakeAt,
  type Action, type Card, type Game, type GameEvent, type GameView, type RandomInt, type Refusal, type Settings,
} from '../src/index.ts';

/** Repeatable, for tests only. */
export function seeded(seed: number): RandomInt {
  let a = seed >>> 0;
  return (below) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * below);
  };
}

/** `Omit` that keeps the kinds of action apart. */
type Without<T, K extends string> = T extends unknown ? Omit<T, K> : never;
export type Said = 'late' | 'done' | Refusal;

/**
 * Stands in for the server. Stores the game as text after every step, keeps the clock, and after every change
 * checks the whole deck and what each player is sent.
 */
export class Host {
  now = 1_000_000;
  stored: string;
  views = 0;
  readonly random: RandomInt;

  constructor(players: number, settings: Partial<Settings> = {}, seed = 1) {
    this.random = seeded(seed);
    this.stored = JSON.stringify(createGame(players, { ...DEFAULT_SETTINGS, ...settings }, { now: this.now, randomInt: this.random }));
    this.check();
  }

  get game(): Game {
    return restoreGame(JSON.parse(this.stored))!;
  }
  view(player: number): GameView {
    return viewFor(this.game, player);
  }
  slots(player: number): (Card | null)[] {
    return this.game.players[player]!.slots;
  }
  get top(): Card {
    return this.game.discard.at(-1)!;
  }

  run(event: GameEvent): Said {
    const before = this.game, text = this.stored;
    const out = step(before, event, { now: this.now, randomInt: this.random });
    expect(JSON.stringify(before)).toBe(text); // the one passed in is never touched
    if (!out.tell) expect(out.game).toBe(before);
    this.stored = JSON.stringify(out.game);
    expect(JSON.parse(this.stored)).toStrictEqual(out.game); // nothing JSON would lose
    if (out.tell) this.check();
    return out.error ?? (out.tell ? 'done' : 'late');
  }

  check(): void {
    const g = this.game;
    const all = [...g.pile, ...g.discard, ...g.players.flatMap((p) => p.slots.filter((c) => c !== null)), ...(g.drawn ? [g.drawn] : [])];
    expect([...all].sort()).toEqual(deckFor(g.settings).sort());
    for (let i = 0; i < g.players.length; i++) this.checkView(g, i);
  }

  /** What a player may see, worked out here again from the rules and not with the code under test. */
  checkView(g: Game, you: number): void {
    this.views++;
    const open = g.phase === 'reveal' || g.phase === 'finished';
    const known = new Set<string>(g.discard.slice(-1));
    if (g.drawn && g.current === you) known.add(g.drawn);
    g.players.forEach((p, i) => p.slots.forEach((c, slot) => {
      if (c && (open || (g.phase === 'memorize' && i === you && g.players[you]!.seeing.includes(slot)) || g.exposed.some((e) => e.player === i && e.slot === slot && e.until > this.now)
        || (g.phase === 'turn' && g.peeks.some((e) => e.viewer === you && e.player === i && e.slot === slot && e.until > this.now)))) known.add(c);
    }));
    // Two cards thrown at once are both shown, although only one ends on top.
    for (const m of g.moves) if (m.type === 'snapped' || m.type === 'paired') m.cards.forEach((c) => known.add(c));
    // Reads the message as an attacker would: as text.
    const text = JSON.stringify(viewFor(g, you));
    for (const [word] of text.matchAll(/\b(?:[2-9TJQKA][shdc]|X[12])\b/g)) if (!known.has(word)) throw new Error(`Player ${you} was sent ${word} in ${g.phase}`);

    // Put another card in every place they may not see: their message has to stay the same to the letter.
    const deck = deckFor(g.settings), swap = (c: Card): Card => deck[(deck.indexOf(c) + 1) % deck.length]!;
    const maySee = (i: number, slot: number) => open || (g.phase === 'memorize' && i === you && g.players[you]!.seeing.includes(slot))
      || g.exposed.some((e) => e.player === i && e.slot === slot) || g.peeks.some((e) => e.viewer === you && e.player === i && e.slot === slot);
    const twin: Game = {
      ...g, pile: g.pile.map(swap), discard: g.discard.map((c, i, all) => (i === all.length - 1 ? c : swap(c))), drawn: g.drawn && g.current !== you ? swap(g.drawn) : g.drawn,
      players: g.players.map((p, i) => ({ ...p, slots: p.slots.map((c, slot) => (c && !maySee(i, slot) ? swap(c) : c)) })),
    };
    expect(JSON.stringify(viewFor(twin, you))).toBe(text);
  }

  /** Fills in the turn, the discard and the round on the table now, unless given. */
  say(player: number, action: Without<Action, 'turn' | 'discard' | 'round'> & { turn?: number; discard?: number; round?: number }): Said {
    const g = this.game;
    const full = readAction(JSON.parse(JSON.stringify({ turn: g.turn, discard: g.discardId, round: g.round, ...action })));
    return this.run({ type: 'action', player, action: full! });
  }
  /** Let time pass, waking the game exactly when it asked. */
  pass(seconds: number): this {
    const end = this.now + seconds * 1000;
    for (let at = wakeAt(this.game); at !== null && at <= end; at = wakeAt(this.game)) {
      this.now = Math.max(this.now, at);
      expect(this.run({ type: 'wake' })).toBe('done');
      expect(wakeAt(this.game) ?? Infinity).toBeGreaterThan(this.now);
    }
    this.now = end;
    return this;
  }
  /** Changes the stored game. Cards put somewhere are taken from where they were, so the deck stays whole. */
  arrange({ hands, top, next = '' }: { hands: string[]; top: string; next?: string }): this {
    const g = this.game, cards = (t: string) => t.split(' ').filter(Boolean) as Card[];
    const draws = cards(next);
    g.players.forEach((p, i) => { p.slots = cards(hands[i]!); });
    g.discard = cards(top);
    const used = new Set([...g.players.flatMap((p) => p.slots), ...g.discard, ...draws]);
    g.drawn = null;
    g.moves = [];
    g.pile = [...deckFor(g.settings).filter((c) => !used.has(c)), ...draws.reverse()];
    this.stored = JSON.stringify(g);
    this.check();
    return this;
  }
}

/** Two players or more, past the memorizing, with player 0 to move, known cards and the quick discard still closed to drawing. One pack with jokers, every card worth its rank,
 * all four cards seen at the start, and a 7, 8 or 9 that does nothing, unless `settings` says otherwise. */
export function table(setup: { hands: string[]; top: string; next?: string }, settings: Partial<Settings> = {}): Host {
  for (let seed = 1; ; seed++) {
    const h = new Host(setup.hands.length, { decks: 1, jokers: 1, queen: 0, powers: 0, seen: 4, ...settings }, seed);
    if (h.game.first !== 0) continue;
    return h.pass(h.game.settings.memorize).arrange(setup);
  }
}
