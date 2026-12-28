/**
 * The real table with a chosen deal, for filming. Everything on it went through the real rules: a shot begins with an
 * honest deal (every card is there as often as in the packs), and what happened before the camera rolls is played too.
 */
import { useEffect, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { createGame, deckFor, DEFAULT_SETTINGS, step, viewFor, wakeAt, type Action, type Card, type Game } from '@pedrito/rules';
import { Table } from '../src/Table.tsx';
import { useMatch } from '../src/useMatch.ts';
import '@fontsource-variable/rubik/index.css';
import '@fontsource-variable/rubik/wght-italic.css';
import '../src/styles.css';

/** Without what the table can tell by itself. */
type Say = Partial<Action> & { type: Action['type'] };
interface Setup {
  names: string[];
  hands: Card[][];
  /** The next cards of the pile. The first one opens the discard. */
  pile: Card[];
  /** Who begins. */
  starts: number;
  /** Points of the rounds before this one, by round. */
  past?: number[][];
  /** Played before the camera rolls: [seconds since the last one, player, what]. A null player only lets time pass. */
  before?: [number, number | null, Say?][];
  /** The deal after this round, when the film shows one. */
  next?: { hands: Card[][]; pile: Card[] };
}

/** Adds what the page would have added: the turn, the round and the discard they were looking at. */
const full = (g: Game, a: Say): Action => ({ turn: g.turn, round: g.round, discard: g.discardId, ...a }) as Action;

/** What chance has to say for `shuffle` to come to this deal. */
function rig({ hands, pile }: NonNullable<Setup['next']>): void {
  const from = deckFor(DEFAULT_SETTINGS), rest = [...from], take = (card: Card): Card => { const i = rest.indexOf(card); if (i < 0) throw new Error(`No ${card} left`); return rest.splice(i, 1)[0]!; };
  const last = [...pile].reverse().map(take), first = hands.map((hand) => hand.map(take)).reverse().flat(), to = [...rest, ...last, ...first], said: number[] = [];
  for (let i = from.length - 1; i > 0; i--) {
    const j = from.lastIndexOf(to[i]!, i);
    said.push(Math.ceil((j * 2 ** 32) / (i + 1)));
    [from[i], from[j]] = [from[j]!, from[i]!];
  }
  const real = crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues = ((a: Uint32Array) => { if (!said.length) return real(a); a[0] = said.shift()!; return a; }) as never;
}

function prepare({ names, hands, pile, starts, past = [], before = [] }: Setup): Game {
  const n = names.length, round = past.length + 1, start = Date.now() - before.reduce((sum, [s]) => sum + s * 1000, 0);
  for (const points of past) if (points.length !== n || !points.includes(0)) throw new Error('Somebody scores 0 in every round');
  let random = 7;
  const randomInt = (below: number) => (random = (random * 48271) % 2147483647) % below;
  let g = createGame(n, DEFAULT_SETTINGS, { now: start, randomInt });
  Object.assign(g, { round, first: (((starts - round + 1) % n) + n) % n });
  // The packs, dealt again as asked.
  const rest = [...g.pile, ...g.players.flatMap((p) => p.slots as Card[])];
  const take = (card: Card): Card => { const i = rest.indexOf(card); if (i < 0) throw new Error(`No ${card} left`); return rest.splice(i, 1)[0]!; };
  g.players.forEach((p, i) => { p.slots = hands[i]!.map(take); p.total = past.reduce((sum, points) => sum + points[i]!, 0); });
  const next = pile.map(take);
  g.pile = [...rest, ...next.reverse()];
  if (g.players.some((p) => p.total > g.settings.pointLimit)) throw new Error('That match was over already');
  let now = start;
  for (const [seconds, player, what] of before) {
    now += seconds * 1000;
    for (let at; (at = wakeAt(g)) !== null && at <= now; ) { const was = g; g = step(g, { type: 'wake' }, { now: at, randomInt }).game; if (g === was) break; }
    if (player === null) continue;
    const out = step(g, { type: 'action', player, action: full(g, what!) }, { now, randomInt });
    if (out.error || !out.tell) throw new Error(`${player} may not ${JSON.stringify(what)}: ${out.error}`);
    g = out.game;
  }
  return g;
}

function Stage() {
  const { game, problem, run, begin } = useMatch();
  const setup = (window as never as { setup: Setup }).setup;
  useLayoutEffect(() => begin(prepare(setup), []), []);
  useEffect(() => {
    Object.assign(window, { stage: { game, problem, act: (player: number, what: Say) => {
      if (what.type === 'next' && setup.next) rig(setup.next);
      const out = step(game!, { type: 'action', player, action: full(game!, what) }, { now: Date.now(), randomInt: () => 0 });
      if (out.error || !out.tell) throw new Error(`${player} may not ${JSON.stringify(what)}: ${out.error}`);
      run({ type: 'action', player, action: full(game!, what) });
    } } });
  });
  if (!game) return null;
  return <Table view={viewFor(game, 0)} names={setup.names} offset={0} send={(action) => run({ type: 'action', player: 0, action })} alert={problem && <p className="alert" role="alert">{problem}</p>} menu={null}
    after={<button type="button" className="gold">Jogar de novo</button>} />;
}

// The table waits for the letters: the backs of the cards are drawn with them.
await Promise.all(["italic 900 92px 'Rubik Variable'", "800 90px 'Rubik Variable'", "400 16px 'Rubik Variable'"].map((f) => document.fonts.load(f)));
Object.assign(window, { roll: () => createRoot(document.getElementById('root')!).render(<Stage />) });
