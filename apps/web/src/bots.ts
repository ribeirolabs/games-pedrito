import { matches, pointsOf, type Action, type Card, type GameView } from '@pedrito/rules';

/** A number from 0 up to, not including, 1. */
type Random = () => number;
interface Spot { player: number; slot: number }
/** For each of the computer's players, the cards they know and where. */
export type Memory = readonly (readonly (readonly [place: string, card: Card])[])[];

/** What a card is worth on average, for one they don't know. */
const UNKNOWN = 6;
/** In each turn, how often one of the cards they know slips their mind, or two of their own get mixed up. */
const FORGETS = .1, MIXES_UP = .01;
/** How often they go for a quick discard with a card they are not sure of. */
const GUESSES = .01;
const TAKES_AT_MOST = 3;

const at = (player: number, slot: number): string => `${player}-${slot}`;

/**
 * One player of the computer. It gets the same view as a person in its place and nothing else, so it knows only what it saw,
 * and it forgets like a person.
 */
export class Bot {
  private readonly knows = new Map<string, Card>();
  private last: GameView | null = null;

  constructor(readonly seat: number, private readonly random: Random) {}

  /** To be told after every single step, or it loses track of the cards. */
  see(view: GameView): void {
    const before = this.last;
    this.last = view;
    if (before?.round !== view.round) this.knows.clear();
    for (const m of view.moves) {
      if (m.type === 'swapped') {
        // From the discard pile, everyone saw which card it was. From the draw pile, only whoever drew it.
        const card = m.from === 'discard' ? before?.discard?.card : m.player === this.seat ? before?.drawn : null;
        this.note(m.player, m.slot, card ?? null);
      } else if (m.type === 'snapped' || m.type === 'paired') m.slots.forEach((slot) => this.note(m.player, slot, null));
      else if (m.type === 'missed') {
        m.slots.forEach((slot, i) => this.note(m.player, slot, m.cards[i]!));
        m.extra.forEach((slot) => this.note(m.player, slot, null));
      } else if (m.type === 'traded') {
        const mine = this.card(m.player, m.slot), theirs = this.card(m.target, m.other);
        this.note(m.player, m.slot, theirs);
        this.note(m.target, m.other, mine);
      }
    }
    view.players.forEach((p, player) => p.slots.forEach((card, slot) => { if (card !== 'down') this.note(player, slot, card); }));
    if (view.phase === 'turn' && before && before.turn?.id !== view.turn?.id) this.forget();
  }

  get memory(): Memory[number] { return [...this.knows]; }
  /** Instead of `see`, for a match that was kept: they already know what this view tells. */
  recall(view: GameView, memory: Memory[number]): void {
    this.last = view;
    this.knows.clear();
    for (const [place, card] of memory) this.knows.set(place, card);
  }

  private card(player: number, slot: number): Card | null { return this.knows.get(at(player, slot)) ?? null; }
  private note(player: number, slot: number, card: Card | null): void {
    if (card) this.knows.set(at(player, slot), card); else this.knows.delete(at(player, slot));
  }
  private forget(): void {
    const keys = [...this.knows.keys()];
    if (keys.length && this.random() < FORGETS) this.knows.delete(this.pick(keys));
    const [a, b] = this.places(this.seat).filter(({ slot }) => this.card(this.seat, slot));
    if (a && b && this.random() < MIXES_UP) {
      const one = this.card(this.seat, a.slot), other = this.card(this.seat, b.slot);
      this.note(this.seat, a.slot, other);
      this.note(this.seat, b.slot, one);
    }
  }

  private pick<T>(items: readonly T[]): T { return items[Math.floor(this.random() * items.length)]!; }
  private places(player: number): Spot[] {
    return this.last!.players[player]!.slots.flatMap((card, slot) => (card === null ? [] : [{ player, slot }]));
  }
  private worth(spot: Spot): number {
    const card = this.card(spot.player, spot.slot);
    return card ? pointsOf(card, this.last!.settings) : UNKNOWN;
  }
  private sum(player: number): number { return this.places(player).reduce((sum, spot) => sum + this.worth(spot), 0); }
  /** Of their own, the one they would rather be rid of. */
  private worst(): Spot { return this.places(this.seat).reduce((a, b) => (this.worth(b) > this.worth(a) ? b : a)); }

  /** Which of their cards to see at the start. */
  look(): Action {
    const v = this.last!, slots = this.places(this.seat).map(({ slot }) => slot);
    while (slots.length > v.settings.seen) slots.splice(Math.floor(this.random() * slots.length), 1);
    return { type: 'look', round: v.round, slots };
  }

  /** For the card that just landed. null: they have nothing, or didn't notice. */
  quick(): Action | null {
    const v = this.last!, own = this.places(this.seat);
    if (!v.snapOpen || !v.discard || own.length < 3) return null;
    const same = own.filter(({ slot }) => { const card = this.card(this.seat, slot); return card && matches(card, v.discard!.card); });
    if (same.length > 1 && own.length > 3) return { type: 'pair', round: v.round, slots: [same[0]!.slot, same[1]!.slot] };
    if (same.length) return { type: 'snap', discard: v.discard.id, slots: [same[0]!.slot] };
    const unsure = own.filter(({ slot }) => !this.card(this.seat, slot));
    return unsure.length && this.random() < GUESSES ? { type: 'snap', discard: v.discard.id, slots: [this.pick(unsure).slot] } : null;
  }

  /** Two of a kind, as far as they remember. */
  pair(): Action | null {
    const v = this.last!, own = this.places(this.seat);
    if (v.phase !== 'turn' || v.turn?.power || v.turn?.looking || own.length < 4) return null;
    for (const a of own) for (const b of own) {
      const one = this.card(this.seat, a.slot), other = this.card(this.seat, b.slot);
      if (a.slot < b.slot && one && other && matches(one, other)) return { type: 'pair', round: v.round, slots: [a.slot, b.slot] };
    }
    return null;
  }

  /** What to do now that it is their turn. */
  play(): Action | null {
    const v = this.last!, { turn, discard } = v;
    if (v.phase !== 'turn' || turn?.player !== this.seat || turn.looking) return null;
    if (turn.power) return this.use(turn.id);
    const worst = this.worst(), others = v.players.flatMap((p, i) => (i === this.seat || p.out ? [] : [i]));

    if (v.drawn) {
      const value = pointsOf(v.drawn, v.settings);
      return value < this.worth(worst) ? { type: 'swap', turn: turn.id, slot: worst.slot } : { type: 'discard', turn: turn.id };
    }
    const own = this.places(this.seat), known = own.filter(({ slot }) => this.card(this.seat, slot)).length, sum = this.sum(this.seat);
    if (known === own.length && sum <= 10 && sum < Math.min(...others.map((i) => this.sum(i)))) return { type: 'pedrito', turn: turn.id };
    const top = discard && pointsOf(discard.card, v.settings);
    if (discard && top !== null && (!v.canDraw || (top <= TAKES_AT_MOST && this.worth(worst) >= top + 3))) return { type: 'take', turn: turn.id, discard: discard.id, slot: worst.slot };
    return { type: 'draw', turn: turn.id };
  }

  private use(turn: number): Action {
    const v = this.last!, own = this.places(this.seat), theirs = v.players.flatMap((_, i) => (i === this.seat ? [] : this.places(i)));
    const unknown = (spots: Spot[]) => spots.filter(({ player, slot }) => !this.card(player, slot));
    if (v.turn!.power === '9') {
      const worst = this.worst(), best = theirs.reduce((a, b) => (this.worth(b) < this.worth(a) ? b : a));
      // Against a card they don't know, only a bad one is worth the risk.
      const other = this.card(best.player, best.slot) ? best : this.pick(theirs), gain = this.worth(worst) - this.worth(other);
      return gain >= 3 ? { type: 'trade', turn, slot: worst.slot, target: other.player, other: other.slot } : { type: 'skip', turn };
    }
    const spots = unknown(v.turn!.power === '7' ? own : theirs);
    if (!spots.length) return { type: 'skip', turn };
    const { player, slot } = this.pick(spots);
    return { type: 'peek', turn, target: player, slot };
  }
}

/** Plays every place in `seats`, taking about as long as a person would. */
export class Bots {
  private readonly bots: Bot[];
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  /** What each one has already set out to do. */
  private readonly begun = new Set<string>();
  private views = new Map<number, GameView>();

  constructor(seats: readonly number[], private readonly act: (player: number, action: Action) => void, private readonly random: Random = Math.random) {
    this.bots = seats.map((seat) => new Bot(seat, random));
  }

  /** After every step of the game, with what each place may see. */
  see(viewOf: (player: number) => GameView): void {
    for (const bot of this.bots) { const view = viewOf(bot.seat); this.views.set(bot.seat, view); bot.see(view); }
    for (const bot of this.bots) this.plan(bot);
  }
  /** To be kept with the game. */
  get memory(): Memory { return this.bots.map((bot) => bot.memory); }
  /** Goes on with a kept game, the first time in the place of `see`. */
  recall(viewOf: (player: number) => GameView, memory: Memory): void {
    this.bots.forEach((bot, i) => { const view = viewOf(bot.seat); this.views.set(bot.seat, view); bot.recall(view, memory[i] ?? []); });
    for (const bot of this.bots) this.plan(bot);
  }
  stop(): void { this.timers.forEach(clearTimeout); }

  private plan(bot: Bot): void {
    const v = this.views.get(bot.seat)!, { turn, discard, players } = v;
    if (players[bot.seat]!.out) return;
    if (v.phase === 'choose') this.once(bot, `look ${v.round}`, 1_500, 4_000, () => bot.look());
    if (v.phase === 'reveal') this.once(bot, `next ${v.round}`, 600, 1_500, () => ({ type: 'next', round: v.round }));
    if (v.phase !== 'turn' || !turn) return;
    const early = Math.max(0, (v.snapFrom ?? 0) - Date.now());
    if (v.snapOpen && discard) this.once(bot, `quick ${discard.id}`, early + 1_000, early + 2_800, () => (this.views.get(bot.seat)!.discard?.id === discard.id ? bot.quick() : null));
    this.once(bot, `pair ${turn.id}`, 1_500, 5_000, () => bot.pair());
    if (turn.player === bot.seat && !turn.looking) this.turn(bot);
  }

  private static stage({ turn }: GameView): string { return `turn ${turn?.id} ${turn?.drew} ${turn?.power}`; }
  private turn(bot: Bot): void {
    const v = this.views.get(bot.seat)!, stage = Bots.stage(v), wait = Math.max(0, (v.turn!.from ?? 0) - Date.now());
    this.once(bot, stage, wait + 900, wait + 2_200, () => (Bots.stage(this.views.get(bot.seat)!) === stage ? bot.play() : null), () => {
      // Someone's quick discard may have got in between: think again.
      const now = this.views.get(bot.seat)!;
      if (now.phase !== 'turn' || Bots.stage(now) !== stage) return;
      this.begun.delete(`${bot.seat} ${stage}`);
      this.turn(bot);
    });
  }

  /** Decides when the time has come, not before, with what they know by then. */
  private once(bot: Bot, what: string, from: number, to: number, decide: () => Action | null, after?: () => void): void {
    const key = `${bot.seat} ${what}`;
    if (this.begun.has(key)) return;
    this.begun.add(key);
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      const action = decide();
      if (action) this.act(bot.seat, action);
      after?.();
    }, from + this.random() * (to - from));
    this.timers.add(timer);
  }
}
