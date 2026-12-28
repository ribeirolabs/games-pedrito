import type { Card } from './cards.ts';
import { canDraw, type Game, type Move, type Phase, type Power } from './game.ts';
import { winnersOf, type RoundResult } from './score.ts';
import type { Settings } from './settings.ts';

/** null: an empty place. 'down': a card you may not see. */
export type SlotView = Card | 'down' | null;

export interface PlayerView {
  slots: SlotView[];
  total: number;
  present: boolean;
  out: boolean;
  ready: boolean;
}

/** The game as one player may see it. */
export interface GameView {
  you: number;
  phase: Phase;
  settings: Settings;
  round: number;
  players: PlayerView[];
  /** The places you chose to see at the start of this round. Which ones the others chose is their business. */
  seeing: number[];
  /** How many cards are left to draw. */
  pile: number;
  canDraw: boolean;
  /** The top of the discard pile only. What lies under it is for the players to remember. */
  discard: { id: number; card: Card } | null;
  /** You may still quick discard on that card. */
  snapOpen: boolean;
  /** When the quick discard begins, server time in ms: a little later than now after a trade. null: there is none. */
  snapFrom: number | null;
  /** In `turn` only. `from`: when the player may draw or take, server time in ms. */
  turn: { id: number; player: number; from: number | null; /** Has drawn and is deciding. */ drew: boolean; /** Has discarded this one and may use it. */ power: Power | null; /** Is seeing the card. Nobody else can do anything, as with `power`. */ looking: boolean } | null;
  /** What you drew. Never anyone else's. */
  drawn: Card | null;
  /** Server time, ms. */
  deadline: number | null;
  /** In `reveal` and `finished`. */
  result: RoundResult | null;
  /** In `finished`. */
  winners: number[] | null;
  moves: Move[];
}

/** Built field by field, so nothing gets out by accident. */
export function viewFor(g: Game, you: number): GameView {
  const top = g.discard.at(-1);
  const playing = g.phase === 'turn';
  return {
    you,
    phase: g.phase,
    settings: g.settings,
    round: g.round,
    players: g.players.map((p, player) => ({
      slots: p.slots.map((card, slot) => (card === null ? null : maySee(g, you, player, slot) ? card : 'down')),
      total: p.total,
      present: p.present,
      out: p.out,
      ready: p.ready,
    })),
    seeing: g.players[you]!.seeing,
    pile: g.pile.length,
    canDraw: canDraw(g),
    discard: top ? { id: g.discardId, card: top } : null,
    snapOpen: g.window !== null && !g.window.by.includes(you),
    snapFrom: g.window?.from ?? null,
    turn: playing ? { id: g.turn, player: g.current, from: g.window?.until ?? null, drew: g.drawn !== null, power: g.power, looking: g.looking } : null,
    drawn: playing && g.current === you ? g.drawn : null,
    deadline: g.deadline,
    result: g.result,
    winners: g.phase === 'finished' ? winnersOf(g.players.map((p) => (p.out ? null : p.total))) : null,
    moves: g.moves,
  };
}

function maySee(g: Game, you: number, player: number, slot: number): boolean {
  if (g.phase === 'memorize') return player === you && g.players[you]!.seeing.includes(slot);
  if (g.phase === 'reveal' || g.phase === 'finished') return true;
  return g.exposed.some((e) => e.player === player && e.slot === slot)
    || g.peeks.some((e) => e.viewer === you && e.player === player && e.slot === slot);
}
