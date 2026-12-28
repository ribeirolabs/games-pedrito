import { deckFor, matches, rankOf, shuffle, type Card, type RandomInt } from './cards.ts';
import { scoreRound, type RoundResult } from './score.ts';
import { AWAY_SECONDS, CARDS_EACH, MAX_PLAYERS, MIN_CARDS, MIN_PLAYERS, REVEAL_SECONDS, type Settings } from './settings.ts';

const SECOND = 1000;
/** Something sent just before the clock ends still counts when it lands this much later. */
export const GRACE_MS = SECOND;
/** How long everyone watches the two cards of a 9 change places. The quick discard begins after that, so that nobody loses time to it. */
export const TRADE_MS = 1_200;
const GAME_VERSION = 11;

/**
 * choose: everyone picks which of their own cards to see. Nothing is shown yet.
 * memorize: everyone sees the ones they chose.
 * turn: `current` plays.
 * reveal: all cards up, the round is scored.
 * finished: the match is over.
 */
export type Phase = 'choose' | 'memorize' | 'turn' | 'reveal' | 'finished';

/** What discarding one of these in your turn lets you do, drawn or from your hand. 7: look at one of yours. 8: look at someone else's. 9: trade one of yours for someone else's, unseen. */
export type Power = '7' | '8' | '9';

export interface Player {
  /** Places never move. null is a place whose card is gone. */
  slots: (Card | null)[];
  total: number;
  /** false: their turns play themselves, and nobody waits for them. They keep being dealt in, because sitting out would score 0. */
  present: boolean;
  /** Gone for good: no cards, no turns, no points. The number stays, so that the others keep theirs. */
  out: boolean;
  /** In `choose`: has chosen. In `reveal`: ready for the next round. */
  ready: boolean;
  /** The places they chose to see at the start of this round. */
  seeing: number[];
}

/**
 * What just happened, for the animations. Only the last step's, and only what everyone may know:
 * each card in here is one that the whole table gets to see at that moment.
 */
export type Move =
  | { type: 'dealt' }
  /** The first card of the discard pile. */
  | { type: 'opened'; card: Card }
  | { type: 'drew'; player: number }
  /** The drawn card, or the top of the discard pile, went into `slot`. `card` came out and was discarded. */
  | { type: 'swapped'; player: number; slot: number; from: 'pile' | 'discard'; card: Card }
  /** The drawn card was discarded. */
  | { type: 'discarded'; player: number; card: Card }
  /** A right quick discard, of one card or two. The last one is on top. */
  | { type: 'snapped'; player: number; slots: number[]; cards: Card[] }
  /** Two of a kind. They go under the top of the discard pile, which stays as it was. */
  | { type: 'paired'; player: number; slots: number[]; cards: Card[] }
  /** A wrong quick discard or pair. `extra` is where the penalty cards went. */
  | { type: 'missed'; player: number; slots: number[]; cards: Card[]; extra: number[] }
  /** `player` looked at a card of `target`, maybe their own. Which card it was, only they know. */
  | { type: 'peeked'; player: number; target: number; slot: number }
  /** Two cards changed places. Nobody saw them. */
  | { type: 'traded'; player: number; slot: number; target: number; other: number }
  /** They did not use the 7, 8 or 9. */
  | { type: 'skipped'; player: number }
  | { type: 'called'; player: number }
  /** Out of time with nothing to draw. */
  | { type: 'passed'; player: number }
  | { type: 'left'; player: number }
  | { type: 'reshuffled' }
  | { type: 'revealed' };

/** One match. Plain JSON, so a host can store it anywhere. Holds every card: never send it to anyone, send `viewFor`. */
export interface Game {
  v: number;
  phase: Phase;
  settings: Settings;
  /** From 1. */
  round: number;
  /** Who began round 1. It goes round the table from there. */
  first: number;
  players: Player[];
  /** The last one is on top. */
  pile: Card[];
  /** The last one is on top. */
  discard: Card[];
  /** Another number for every card that lands on the discard pile. */
  discardId: number;
  /** While a quick discard is possible on the top card, from `from` on. The next player may draw from `until`.
   * `since`: the `discardId` it began with. `by`: who already got one in. Everyone may, once each, because a slow line must not decide it. */
  window: { from: number; until: number; since: number; by: number[] } | null;
  /** Another number for every turn. */
  turn: number;
  current: number;
  /** Drawn by `current`, not placed yet. */
  drawn: Card | null;
  /** `current` just discarded this one and may use it. Everyone else waits, and the quick discard on it opens once that is over, with their turn. */
  power: Power | null;
  /** `current` used a 7 or 8 and is seeing the card. Everyone still waits. */
  looking: boolean;
  /** When this phase or turn ends by itself, ms. null when no clock runs. In `reveal` that means too few players to go on. */
  deadline: number | null;
  /** Shown to everyone for a moment after a wrong quick discard. */
  exposed: { player: number; slot: number; until: number }[];
  /** Shown to `viewer` only, for a moment. */
  peeks: { viewer: number; player: number; slot: number; until: number }[];
  /** Places whose card was just traded. A tap already on its way was meant for the old one. */
  traded: { player: number; slot: number; until: number }[];
  /** From `reveal` until the next deal. */
  result: RoundResult | null;
  /** The next step replaces them. */
  moves: Move[];
}

/** One place or two different ones. */
export type Slots = readonly [number] | readonly [number, number];

/** `turn` and `discard` say what the player was looking at, so that something that arrives late is not taken for something else. */
export type Action =
  /** Which of your cards to see at the start, so far. With as many as `settings.seen` it is final. */
  | { type: 'look'; round: number; slots: readonly number[] }
  | { type: 'draw'; turn: number }
  /** The drawn card into `slot`. */
  | { type: 'swap'; turn: number; slot: number }
  /** The drawn card to the discard pile. */
  | { type: 'discard'; turn: number }
  /** The top of the discard pile into `slot`. */
  | { type: 'take'; turn: number; discard: number; slot: number }
  | { type: 'pedrito'; turn: number }
  /** With a 7: one of your own. With an 8: one of someone else's. */
  | { type: 'peek'; turn: number; target: number; slot: number }
  /** With a 9: your `slot` for `other` of `target`. */
  | { type: 'trade'; turn: number; slot: number; target: number; other: number }
  /** Leave the 7, 8 or 9 unused, or stop looking before the time is up. */
  | { type: 'skip'; turn: number }
  /** Quick discard of one card or two, in your turn or not. */
  | { type: 'snap'; discard: number; slots: Slots }
  /** Two of a kind, whatever lies on the discard pile, at any time in anyone's turn. It does not use up a turn. */
  | { type: 'pair'; round: number; slots: readonly [number, number] }
  /** Ready for the next round. */
  | { type: 'next'; round: number };

export type GameEvent =
  | { type: 'action'; player: number; action: Action }
  /** Someone went away or came back. How long to wait before calling a lost connection "away" is up to the host. */
  | { type: 'presence'; player: number; present: boolean }
  /** Out of the match for good, such as someone the host removed. */
  | { type: 'leave'; player: number }
  /** The time `wakeAt` asked for has come. Too early or too often does no harm. */
  | { type: 'wake' };

/** wait: the quick discard still has the table. too-few-cards: they would be left with fewer than `MIN_CARDS`. */
export type Refusal = 'not-your-turn' | 'wait' | 'too-few-cards' | 'bad-move';

/** What the rules need from outside. */
export interface Env { now: number; randomInt: RandomInt }

export interface Step {
  game: Game;
  /** Something changed: send everyone their view again. */
  tell: boolean;
  /** Tell this player only. The game is as it was. A late message is no error: it is quietly ignored. */
  error: Refusal | null;
}

export function createGame(players: number, settings: Settings, env: Env): Game {
  if (!Number.isInteger(players) || players < MIN_PLAYERS || players > MAX_PLAYERS) throw new RangeError(`Bad number of players: ${players}`);
  const game: Game = {
    v: GAME_VERSION, phase: 'memorize', settings: { ...settings }, round: 0, first: env.randomInt(players),
    players: Array.from({ length: players }, () => ({ slots: [], total: 0, present: true, out: false, ready: false, seeing: [] })),
    pile: [], discard: [], discardId: 0, window: null, turn: 0, current: 0, drawn: null, power: null, looking: false, deadline: null, exposed: [], peeks: [], traded: [], result: null, moves: [],
  };
  deal(game, env);
  return game;
}

/** A stored game, or null when there is none or an older version wrote it. */
export function restoreGame(stored: unknown): Game | null {
  const g = stored as Game | null | undefined;
  return g?.v === GAME_VERSION ? g : null;
}

/** When to send the next `wake`. null: not until something else happens. With nobody there, the game stands still. */
export function wakeAt(g: Game): number | null {
  if (!g.players.some((p) => p.present)) return null;
  const times = [...g.exposed, ...g.peeks].map((e) => e.until);
  if (g.deadline !== null) times.push(endOf(g, g.deadline));
  return times.length ? Math.min(...times) : null;
}

/** The only way a game changes. The one passed in is left as it was. */
export function step(before: Game, event: GameEvent, env: Env): Step {
  const g = JSON.parse(JSON.stringify(before)) as Game;
  g.moves = [];
  const shown = g.exposed.length + g.peeks.length;
  g.exposed = g.exposed.filter((e) => env.now < e.until);
  g.peeks = g.peeks.filter((e) => env.now < e.until);
  g.traded = g.traded.filter((e) => env.now < e.until);
  const did = event.type === 'action' ? act(g, event.player, event.action, env)
    : event.type === 'presence' ? presence(g, event.player, event.present, env)
    : event.type === 'leave' ? leave(g, event.player, env)
    : wake(g, env);
  if (did !== 'done' && did !== 'ignored') return { game: before, tell: false, error: did };
  const tell = did === 'done' || g.exposed.length + g.peeks.length !== shown;
  return { game: tell ? g : before, tell, error: null };
}

type Outcome = 'done' | 'ignored' | Refusal;

// ---- What players do

function act(g: Game, player: number, a: Action, env: Env): Outcome {
  const me = g.players[player];
  if (!me || me.out) return 'bad-move';
  if (a.type === 'snap') return snap(g, player, a, env);
  if (a.type === 'pair') return pair(g, player, a, env);
  if (a.type === 'look') return look(g, player, a, env);
  if (a.type === 'next') {
    if (g.phase !== 'reveal' || a.round !== g.round || me.ready) return 'ignored';
    me.ready = true;
    goOnIfReady(g, env);
    return 'done';
  }

  if (g.phase !== 'turn' || a.turn !== g.turn) return 'ignored';
  if (g.current !== player) return 'not-your-turn';
  if (g.power) return usePower(g, player, a, env);
  if (g.looking) {
    if (a.type !== 'skip') return 'ignored';
    g.peeks = [];
    nextTurn(g, env);
    return 'done';
  }
  switch (a.type) {
    case 'draw':
      if (g.drawn || !canDraw(g)) return 'bad-move';
      if (mustWait(g, env.now)) return 'wait';
      draw(g, env);
      return 'done';

    case 'swap': {
      const old = me.slots[a.slot];
      if (!g.drawn || !old) return 'bad-move';
      me.slots[a.slot] = g.drawn;
      placed(g, a.slot, 'pile', old, env);
      return 'done';
    }

    case 'discard':
      if (!g.drawn) return 'bad-move';
      discardDrawn(g, env, true);
      return 'done';

    case 'take': {
      const old = me.slots[a.slot];
      if (g.drawn || !old) return 'bad-move';
      // A quick discard got there first: this is not the card they chose.
      if (a.discard !== g.discardId) return 'ignored';
      if (mustWait(g, env.now)) return 'wait';
      me.slots[a.slot] = g.discard.pop()!;
      placed(g, a.slot, 'discard', old, env);
      return 'done';
    }

    case 'pedrito':
      if (g.drawn) return 'bad-move';
      // Like drawing: calling at once would take away the others' chance at the last discard.
      if (mustWait(g, env.now)) return 'wait';
      g.moves.push({ type: 'called', player });
      // The round ends here. Nobody gets another turn.
      endRound(g, env, player);
      return 'done';

    default:
      return 'bad-move';
  }
}

function look(g: Game, player: number, { round, slots }: Extract<Action, { type: 'look' }>, env: Env): Outcome {
  const me = g.players[player]!;
  if (g.phase !== 'choose' || round !== g.round || me.ready) return 'ignored';
  if (slots.length > g.settings.seen || new Set(slots).size !== slots.length || slots.some((slot) => !me.slots[slot])) return 'bad-move';
  me.seeing = [...slots];
  me.ready = slots.length === g.settings.seen;
  memorizeIfChosen(g, env);
  return 'done';
}

/** The 7, 8 or 9 they just discarded, once. */
function usePower(g: Game, player: number, a: Action, env: Env): Outcome {
  if (a.type === 'skip') g.moves.push({ type: 'skipped', player });
  else if (a.type === 'peek' && g.power !== '9') {
    if (!g.players[a.target]?.slots[a.slot] || (a.target === player) !== (g.power === '7')) return 'bad-move';
    const until = env.now + g.settings.peek * SECOND;
    g.peeks.push({ viewer: player, player: a.target, slot: a.slot, until });
    g.moves.push({ type: 'peeked', player, target: a.target, slot: a.slot });
    Object.assign(g, { power: null, looking: true, deadline: until });
    return 'done';
  } else if (a.type === 'trade' && g.power === '9') {
    const mine = g.players[player]!.slots, theirs = g.players[a.target]?.slots;
    if (!theirs || a.target === player || !mine[a.slot] || !theirs[a.other]) return 'bad-move';
    [mine[a.slot], theirs[a.other]] = [theirs[a.other]!, mine[a.slot]!];
    for (const at of [{ player, slot: a.slot }, { player: a.target, slot: a.other }]) {
      cover(g, at.player, at.slot);
      g.traded.push({ ...at, until: env.now + GRACE_MS });
    }
    g.moves.push({ type: 'traded', player, slot: a.slot, target: a.target, other: a.other });
    nextTurn(g, env, TRADE_MS);
    return 'done';
  } else return 'bad-move';
  nextTurn(g, env);
  return 'done';
}

/** One for each player. Another one's may land in between: the rank to match stays the same, so what was sent for the card below it still counts. */
function snap(g: Game, player: number, { discard, slots }: Extract<Action, { type: 'snap' }>, env: Env): Outcome {
  // Too early or too late, for whatever reason: no penalty, and nobody learns which card it was.
  if (!g.window || env.now < g.window.from || discard < g.window.since || discard > g.discardId || g.window.by.includes(player)) return 'ignored';
  const top = g.discard.at(-1)!;
  return throwCards(g, player, slots, 'snapped', (card) => matches(card, top), env);
}

/** Two cards of the same rank, whatever lies on the discard pile and whether or not a quick discard is open. */
function pair(g: Game, player: number, { round, slots }: Extract<Action, { type: 'pair' }>, env: Env): Outcome {
  if (g.phase !== 'turn' || round !== g.round || isPaused(g)) return 'ignored';
  const [first, second] = slots.map((slot) => g.players[player]!.slots[slot]), top = g.discard.at(-1)!;
  // Two that also match an open quick discard are one.
  const isSnap = g.window !== null && env.now >= g.window.from && !g.window.by.includes(player) && !!first && !!second && matches(first, top) && matches(second, top);
  return throwCards(g, player, slots, isSnap ? 'snapped' : 'paired', (card) => !!first && matches(card, first), env);
}

/** All of them right and they are gone, or any wrong and all are shown, go back and cost one penalty. */
function throwCards(g: Game, player: number, slots: readonly number[], type: 'snapped' | 'paired', isRight: (card: Card) => boolean, env: Env): Outcome {
  const me = g.players[player]!, cards = slots.map((slot) => me.slots[slot]).filter((c) => c != null);
  if (cards.length !== slots.length) return 'bad-move';
  if (slots.some((slot) => g.traded.some((t) => t.player === player && t.slot === slot))) return 'ignored';
  // Said before looking at the cards, so that it gives nothing away.
  if (me.slots.filter((c) => c !== null).length - cards.length < MIN_CARDS) return 'too-few-cards';

  if (cards.every(isRight)) {
    for (const slot of slots) {
      // A pair must not take the quick discard, or the card the next player may want, away from the others.
      if (type === 'snapped') land(g, me.slots[slot]!);
      else g.discard.splice(-1, 0, me.slots[slot]!);
      me.slots[slot] = null;
      cover(g, player, slot);
    }
    if (type === 'snapped') g.window!.by.push(player);
    g.moves.push({ type, player, slots: [...slots], cards });
    return 'done';
  }

  // Already lying face up as wrong: a second tap, not a second try.
  if (slots.every((slot) => g.exposed.some((e) => e.player === player && e.slot === slot))) return 'ignored';
  const extra: number[] = [];
  for (let i = 0; i < g.settings.snapPenalty && canDraw(g); i++) extra.push(addCard(me, fromPile(g, env)));
  for (const slot of slots) {
    cover(g, player, slot);
    g.exposed.push({ player, slot, until: env.now + g.settings.expose * SECOND });
  }
  g.moves.push({ type: 'missed', player, slots: [...slots], cards, extra });
  return 'done';
}

/** Into the first empty place, or a new one at the end. Nothing else moves. */
function addCard({ slots }: Player, card: Card): number {
  const gap = slots.indexOf(null), slot = gap < 0 ? slots.length : gap;
  slots[slot] = card;
  return slot;
}

function placed(g: Game, slot: number, from: 'pile' | 'discard', card: Card, env: Env): void {
  const player = g.current;
  g.drawn = null;
  cover(g, player, slot);
  land(g, card, env);
  g.moves.push({ type: 'swapped', player, slot, from, card });
  useOrPass(g, card, env);
}

/** `byHand`: they chose to, so a 7, 8 or 9 can be used. */
function discardDrawn(g: Game, env: Env, byHand = false): void {
  const card = g.drawn!;
  g.drawn = null;
  land(g, card, env);
  g.moves.push({ type: 'discarded', player: g.current, card });
  if (byHand) useOrPass(g, card, env);
  else nextTurn(g, env);
}

/** `current` put `card` on the discard pile as their play, whether they had just drawn it or it was one of theirs. */
function useOrPass(g: Game, card: Card, env: Env): void {
  const rank = rankOf(card);
  if (g.settings.powers && (rank === '7' || rank === '8' || rank === '9')) {
    g.power = rank;
    g.window = null;
    g.deadline = env.now + (g.players[g.current]!.present ? g.settings.power : AWAY_SECONDS) * SECOND;
  } else nextTurn(g, env);
}

/** Another card is in this place now, or none. */
function cover(g: Game, player: number, slot: number): void {
  g.exposed = g.exposed.filter((e) => e.player !== player || e.slot !== slot);
  g.peeks = g.peeks.filter((e) => e.player !== player || e.slot !== slot);
}

// ---- The piles

/** With `env`, the card opens a quick discard. One that came from a quick discard does not, nor does it give the others more time. */
function land(g: Game, card: Card, env?: Env): void {
  g.discard.push(card);
  g.discardId++;
  if (env) openWindow(g, env);
}

/** `after`: ms until it begins. Without a time for the quick discard, nobody waits for that either. */
function openWindow(g: Game, env: Env, after = 0): void {
  const from = env.now + (g.settings.snap ? after : 0);
  g.window = { from, until: from + g.settings.snap * SECOND, since: g.discardId, by: [] };
}

/** Someone is using a 7, 8 or 9. */
const isPaused = (g: Game): boolean => g.power !== null || g.looking;

const mustWait = (g: Game, now: number): boolean => g.window !== null && now < g.window.until;

/** false only when players hold every card but the top of the discard pile. */
export const canDraw = (g: Game): boolean => g.pile.length > 0 || g.discard.length > 1;

function fromPile(g: Game, env: Env): Card {
  if (!g.pile.length) {
    const top = g.discard.pop()!;
    g.pile = shuffle(g.discard, env.randomInt);
    g.discard = [top];
    g.moves.push({ type: 'reshuffled' });
  }
  return g.pile.pop()!;
}

function draw(g: Game, env: Env): void {
  g.window = null;
  g.drawn = fromPile(g, env);
  g.moves.push({ type: 'drew', player: g.current });
}

// ---- Rounds and turns

function deal(g: Game, env: Env): void {
  g.pile = shuffle(deckFor(g.settings), env.randomInt);
  for (const p of g.players) Object.assign(p, { slots: p.out ? [] : g.pile.splice(-CARDS_EACH), ready: false, seeing: [] });
  Object.assign(g, { phase: 'choose', round: g.round + 1, discard: [], window: null, drawn: null, power: null, looking: false, exposed: [], peeks: [], traded: [], result: null });
  g.deadline = env.now + g.settings.choose * SECOND;
  g.moves.push({ type: 'dealt' });
  // All of them: nothing to choose.
  if (g.settings.seen === CARDS_EACH) memorize(g, env);
}

/** Everyone looks at the same time, so nobody loses time to a slower one. */
function memorizeIfChosen(g: Game, env: Env): void {
  const here = g.players.filter((p) => p.present);
  if (here.length && here.every((p) => p.ready)) memorize(g, env);
}

/** Whoever did not choose in time sees the last ones, which are the nearest to them. */
function memorize(g: Game, env: Env): void {
  for (const p of g.players) {
    for (let slot = p.slots.length - 1; slot >= 0 && p.seeing.length < g.settings.seen; slot--) if (!p.seeing.includes(slot)) p.seeing.push(slot);
    p.ready = false;
  }
  Object.assign(g, { phase: 'memorize', deadline: env.now + g.settings.memorize * SECOND });
}

function open(g: Game, env: Env): void {
  const card = g.pile.pop()!;
  land(g, card, env);
  g.moves.push({ type: 'opened', card });
  let starter = (g.first + g.round - 1) % g.players.length;
  while (g.players[starter]!.out) starter = (starter + 1) % g.players.length;
  startTurn(g, starter, env);
}

function startTurn(g: Game, player: number, { now }: Env): void {
  const clock = g.players[player]!.present ? g.settings.turn : AWAY_SECONDS;
  Object.assign(g, { phase: 'turn', turn: g.turn + 1, current: player, drawn: null, power: null, looking: false });
  // Time spent waiting for the quick discard is not theirs to lose.
  g.deadline = Math.max(now, g.window?.until ?? 0) + clock * SECOND;
}

function nextTurn(g: Game, env: Env, after = 0): void {
  // The quick discard that had to wait.
  if (isPaused(g)) openWindow(g, env, after);
  let next = g.current;
  do next = (next + 1) % g.players.length; while (g.players[next]!.out);
  startTurn(g, next, env);
}

/** Only a call ends a round. */
function endRound(g: Game, env: Env, caller: number): void {
  const hands = g.players.map((p) => (p.out ? null : p.slots.filter((c) => c !== null)));
  g.result = scoreRound({ hands, caller, settings: g.settings });
  g.players.forEach((p, i) => { p.total += g.result!.players[i]?.points ?? 0; });
  Object.assign(g, { phase: 'reveal', window: null, drawn: null, power: null, looking: false, exposed: [], peeks: [], traded: [], deadline: env.now + REVEAL_SECONDS * SECOND });
  g.moves.push({ type: 'revealed' });
}

const presentCount = (g: Game): number => g.players.filter((p) => p.present).length;

function goOnIfReady(g: Game, env: Env): void {
  const here = g.players.filter((p) => p.present);
  if (here.length && here.every((p) => p.ready)) goOn(g, env);
}

/** After the reveal: the next round, the end, or a stop until enough players are back. */
function goOn(g: Game, env: Env): void {
  if (g.players.some((p) => p.total > g.settings.pointLimit)) Object.assign(g, { phase: 'finished', deadline: null });
  else if (presentCount(g) >= MIN_PLAYERS) deal(g, env);
  else g.deadline = null;
}

// ---- Coming and going

function presence(g: Game, player: number, present: boolean, env: Env): Outcome {
  const them = g.players[player];
  if (!them || them.out || them.present === present) return 'ignored';
  const wasEmpty = presentCount(g) === 0;
  them.present = present;

  if (g.phase === 'turn' && g.deadline !== null) {
    const from = Math.max(env.now, g.window?.until ?? 0);
    // The game stood still, so whoever's turn it was starts it afresh.
    if (wasEmpty) g.deadline = from + (g.looking ? 0 : !g.players[g.current]!.present ? AWAY_SECONDS : g.power ? g.settings.power : g.settings.turn) * SECOND;
    // Coming back does not add time: losing signal must not be a way to think longer.
    else if (!present && g.current === player) g.deadline = Math.min(g.deadline, from + AWAY_SECONDS * SECOND);
  } else if (g.phase === 'choose') memorizeIfChosen(g, env);
  else if (g.phase === 'reveal') {
    if (g.deadline !== null) goOnIfReady(g, env);
    else if (presentCount(g) >= MIN_PLAYERS) deal(g, env);
  }
  return 'done';
}

function leave(g: Game, player: number, env: Env): Outcome {
  const them = g.players[player];
  if (!them || them.out || g.phase === 'finished') return 'ignored';
  const theirTurn = g.phase === 'turn' && g.current === player;
  // Under the pile, where nobody sees them.
  g.pile.unshift(...them.slots.filter((c) => c !== null));
  if (theirTurn && g.drawn) g.pile.unshift(g.drawn);
  if (theirTurn) g.drawn = null;
  Object.assign(them, { slots: [], present: false, out: true, ready: false, seeing: [] });
  g.exposed = g.exposed.filter((e) => e.player !== player);
  g.peeks = g.peeks.filter((e) => e.player !== player && e.viewer !== player);
  g.moves.push({ type: 'left', player });

  if (g.players.filter((p) => !p.out).length < MIN_PLAYERS) {
    if (g.drawn) g.pile.unshift(g.drawn);
    Object.assign(g, { phase: 'finished', deadline: null, window: null, drawn: null, power: null, looking: false, exposed: [], peeks: [], traded: [] });
  } else if (theirTurn || (g.looking && !g.peeks.length)) nextTurn(g, env);
  else if (g.phase === 'choose') memorizeIfChosen(g, env);
  else if (g.phase === 'reveal' && g.deadline !== null) goOnIfReady(g, env);
  return 'done';
}

// ---- Time

function wake(g: Game, env: Env): Outcome {
  if (g.deadline === null || env.now < endOf(g, g.deadline)) return 'ignored';
  if (g.phase === 'choose') memorize(g, env);
  else if (g.phase === 'memorize') open(g, env);
  else if (g.phase === 'turn') playForThem(g, env);
  else goOn(g, env);
  return 'done';
}

/** Out of time: discard what they drew, or draw a card and discard it. A 7, 8 or 9 goes unused, and a card they were seeing is down again. */
function playForThem(g: Game, env: Env): void {
  if (g.looking) return nextTurn(g, env);
  if (g.power) {
    g.moves.push({ type: 'skipped', player: g.current });
    return nextTurn(g, env);
  }
  if (!g.drawn && !canDraw(g)) {
    g.moves.push({ type: 'passed', player: g.current });
    return nextTurn(g, env);
  }
  if (!g.drawn) draw(g, env);
  discardDrawn(g, env);
}

/** Only where a player's own action could be on its way. */
const endOf = (g: Game, deadline: number): number => deadline + ((g.phase === 'turn' && !g.looking) || g.phase === 'choose' ? GRACE_MS : 0);
