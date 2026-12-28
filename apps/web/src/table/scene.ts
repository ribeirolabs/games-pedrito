import { AWAY_SECONDS, type Action, type GameView, type Move, type Power } from '@pedrito/rules';
import { movesText } from '../texts.ts';
import { cardName, drawBack, drawFelt, powerIcon, CROWN } from './art.ts';
import { Body, calm, clamp, Effects, type Place } from './feel.ts';
import { gridFor, layoutFor, spotIn, type Layout } from './layout.ts';
import { S } from './sound.ts';

export interface SceneProps {
  view: GameView;
  names: readonly string[];
  /** Server clock minus this device's. */
  offset: number;
  send: (action: Action) => void;
  /** Something to say about a player, such as "sem sinal". */
  note?: (player: number) => string | null;
}

const POWERS: Record<Power, { does: string; to: string; no: string }> = {
  7: { does: 'Veja uma carta sua', to: 'ver uma carta sua', no: 'Não quero ver' },
  8: { does: 'Veja a carta de alguém', to: 'ver a carta de alguém', no: 'Não quero ver' },
  9: { does: 'Troque uma carta com alguém', to: 'trocar uma carta com alguém', no: 'Não quero trocar' },
};
/** A second tap on the card just played would otherwise be a wrong quick discard. */
const DOUBLE_TAP_MS = 400;
/** After sending something, how long to ignore more taps for the same turn when nothing comes back. */
const SENT_MS = 1_500;
const ANNOUNCE_MS = 750;

interface Button { label: string; look?: 'red' | 'gold'; off?: boolean; do: () => void }

const EYE = '<svg viewBox="0 0 48 48" role="img" aria-label="vendo uma carta"><path d="M2 24C8 13 15 8 24 8s16 5 22 16c-6 11-13 16-22 16S8 35 2 24z" fill="#fff"/><circle cx="24" cy="24" r="10" fill="#0b6fa8"/><circle cx="24" cy="24" r="5" fill="#04121b"/></svg>';

const HTML = `
  <div class="world">
    <div class="felt"><div class="beat"><span></span></div><b>Pedrito<small></small></b><i></i></div>
    <button type="button" class="stack"><i></i><i></i><i></i><i></i><span class="back"></span><b></b></button>
    <div class="dark"></div><div class="ring"></div>
    <div class="holes"></div><div class="cards"></div><div class="plates"></div>
  </div>
  <canvas class="effects" aria-hidden="true"></canvas>
  <p class="said" aria-live="polite"></p>
  <div class="prompt" role="status"><b class="status"></b><span class="hint"></span></div>
  <div class="actions"></div>
  <div class="slam"></div><div class="special"></div>`;

/**
 * The table on screen. It is told what the server says (`update`) and works out how the cards get there: `moves` say which
 * card went where, and `match` then puts right whatever they did not explain. It decides nothing about the game.
 */
export class Scene {
  private p: SceneProps;
  private l!: Layout;
  private hands: (Body | null)[][] = [];
  private pile: Body[] = [];
  private drawn: Body | null = null;
  private readonly bodies = new Set<Body>();
  private readonly fx: Effects;
  private readonly at: Record<'world' | 'felt' | 'stack' | 'ring' | 'holes' | 'cards' | 'plates' | 'said' | 'prompt' | 'actions' | 'slam' | 'special', HTMLElement>;
  private readonly plates = new Map<number, HTMLElement>();
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly watches: ResizeObserver[] = [];
  private frame = 0;
  private last = performance.now();
  private spare = 0;
  private quake = 0;
  private key = '';
  private step = '';
  /** What the time allowed when everything was last arranged, to notice when time alone changes it. */
  private phase = '';
  private second = -1;
  private spots: Map<number, Place> | null = null;

  /** Whose plate is lit. The turn moves on only when the quick discard and a trade are over, and its light slides there. */
  private lit: number | null = null;
  /** Where the light is going. */
  private sliding: number | null = null;
  private readonly where = new Map<number, { x: number; y: number }>();

  /** What the player is in the middle of. */
  private taking = false;
  private asking = false;
  private pairing: Body[] | null = null;
  /** For a 9: yours, chosen first. */
  private offer: Body | null = null;
  private peeked: Body | null = null;
  /** Cards that someone else is looking at now, and what shows it. */
  private readonly watched = new Map<Body, HTMLElement>();
  /** At the start of a round: the places they tapped to see. */
  private seeing: number[] = [];
  private announcing = false;
  /** The others' cards have the whole table, big enough for a finger. */
  private focus = false;
  /** Until when cards on their way there or back go slowly. */
  private gliding = 0;
  private played = 0;
  private sent: { key: string; at: number } | null = null;
  private buttons: Button[] = [];

  /** The end of a round is told step by step. null: it is not being told. */
  private telling: { sums: Map<number, number>; verdict: boolean; paid: boolean; fast: boolean } | null = null;
  private run = 0;

  constructor(private readonly root: HTMLElement, props: SceneProps) {
    this.p = props;
    root.innerHTML = HTML;
    const get = (name: string) => root.querySelector<HTMLElement>(`:scope .${name}`)!;
    this.at = { world: get('world'), felt: get('felt'), stack: get('stack'), ring: get('ring'), holes: get('holes'), cards: get('cards'), plates: get('plates'), said: get('said'), prompt: get('prompt'), actions: get('actions'), slam: get('slam'), special: get('special') };
    this.fx = new Effects(root.querySelector('canvas')!);
    this.at.felt.style.backgroundImage = drawFelt();
    const back = () => root.style.setProperty('--back', drawBack());
    back();
    void document.fonts.load("italic 900 92px 'Rubik Variable'").then(back, () => {});
    this.press(this.at.stack, () => this.tapPile());
    this.at.actions.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b) this.buttons[Number(b.dataset.i)]?.do(); });
    root.addEventListener('pointerdown', () => { if (this.telling) this.telling.fast = true; });
    this.measure();
    this.update(props);
    // The size with its padding and the size without: when a phone's bar comes or goes, one of them may stay the same.
    for (const box of ['border-box', 'content-box'] as const) {
      const watch = new ResizeObserver(() => { this.measure(); this.arrange(); });
      watch.observe(root, { box });
      this.watches.push(watch);
    }
    this.frame = requestAnimationFrame(this.tick);
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.watches.forEach((w) => w.disconnect());
    this.timers.forEach(clearTimeout);
    this.run++;
    this.root.replaceChildren();
  }

  // ---- What the server says

  update(props: SceneProps): void {
    const before = this.key ? this.p.view : null;
    this.p = props;
    const v = props.view, step = JSON.stringify([v.moves, v.phase, v.round, v.turn, v.discard, v.pile]), key = step + JSON.stringify(v.players.map((p) => p.slots));
    if (key !== this.key) {
      this.key = key;
      this.sent = null;
      if (!before) { this.seeing = [...v.seeing]; this.match(); }
      else {
        const wasMine = this.free();
        // The same step can be told twice, after a lost signal.
        const isNew = step !== this.step;
        if (isNew) for (const move of v.moves) this.play(move, before);
        this.match();
        if (before.phase === 'choose' && v.phase === 'memorize') this.openSeen();
        if (isNew && v.moves.length && v.moves.at(-1)!.type !== 'revealed') this.say(movesText(v.moves, this.name, v.you));
        if (v.phase === 'finished' && before.phase !== 'finished') { S.win(); this.crowned(); }
        if (!wasMine && this.free()) S.turn();
      }
    }
    this.step = step;
    this.arrange();
    if (!before) this.bodies.forEach((b) => b.jump());
  }

  private readonly name = (player: number): string => (player === this.p.view.you ? 'Você' : this.p.names[player] ?? '');

  /** Carries one move out with the cards that are on the table. Whatever does not fit is left for `match`. */
  private play(m: Move, before: GameView): void {
    const v = this.p.view, { settings } = v, hand = 'player' in m ? this.hands[m.player] ??= [] : [];
    switch (m.type) {
      case 'dealt': return this.deal();
      case 'opened': { const b = this.spawn(); b.show(m.card, settings); this.toPile(b); S.flip(); return; }
      case 'drew': this.drawn = this.spawn(); S.slide(); if (m.player === v.you) this.later(90, () => S.flip()); return;
      case 'swapped': {
        const old = hand[m.slot] ?? this.spawn();
        const into = m.from === 'pile' ? this.drawn ?? this.spawn() : this.pile.pop() ?? this.spawn();
        if (m.from === 'pile') this.drawn = null;
        into.hide(this.last);
        hand[m.slot] = into;
        old.show(m.card, settings);
        this.toPile(old);
        S.swap();
        this.special(m.player);
        return this.landed();
      }
      case 'discarded': {
        const b = this.drawn ?? this.spawn();
        this.drawn = null;
        b.show(m.card, settings);
        this.toPile(b);
        S.slide();
        this.special(m.player);
        return this.landed();
      }
      case 'snapped': case 'paired': {
        const top = m.type === 'paired' ? this.pile.pop() : undefined;
        m.slots.forEach((slot, i) => {
          const b = hand[slot] ?? this.spawn();
          hand[slot] = null;
          b.show(m.cards[i]!, settings);
          this.toPile(b);
        });
        if (top) this.pile.push(top);
        S.slide();
        const mine = m.player === v.you, text = !mine ? `${this.name(m.player)}!` : m.type === 'paired' ? 'Par!' : m.slots.length > 1 ? 'Par na mosca!' : 'Na mosca!';
        this.later(170, () => {
          const { x, y, w } = this.l.discard;
          if (mine) { S.hit(); this.shake(13); this.fx.ring(x, y, '#ffd466', 190); this.fx.sparks(x, y, 60, undefined, 620); }
          else { S.other(); this.shake(5); if (this.spots) return; this.fx.ring(x, y, '#ffffff', 90); this.fx.sparks(x, y, 16); }
          this.pop(text, x, y - w * .7, 'gold');
        });
        return;
      }
      case 'missed': {
        const mine = m.player === v.you;
        for (const slot of m.slots) { const b = hand[slot]; if (b) { b.wrong = true; b.kick(2.5); } }
        S.bad(); S.flip();
        if (mine) this.shake(15);
        this.later(0, () => { const b = hand[m.slots[0]!]; if (b) { this.pop('Errou!', b.x, b.y - b.w * .7, 'red'); this.fx.sparks(b.x, b.y, mine ? 26 : 8, ['#ff5063', '#f0283c', '#ffffff'], 330); } });
        m.extra.forEach((slot, i) => {
          const b = this.spawn();
          b.hold = this.last + 700 + i * 200;
          b.sound = S.slide;
          hand[slot] = b;
          this.later(1_050 + i * 200, () => { S.land(); this.pop('+1', b.x, b.y, 'red'); });
        });
        return;
      }
      case 'peeked': {
        const b = this.hands[m.target]?.[m.slot];
        if (!b) return;
        if (m.player === v.you) { this.peeked = b; S.flip(); S.peek(); } else this.watch(b, m.target);
        return;
      }
      case 'traded': {
        const theirs = this.hands[m.target] ??= [], a = hand[m.slot] ?? null;
        // Whoever was looking at one of them sees it no more.
        for (const b of [a, theirs[m.other]]) if (b) this.unwatch(b);
        hand[m.slot] = theirs[m.other] ?? null;
        theirs[m.other] = a;
        this.trade(a, hand[m.slot]!, m.player === v.you ? 'mine' : m.target === v.you ? 'taken' : 'theirs');
        return;
      }
      case 'revealed': {
        const caller = v.result?.caller;
        if (caller !== undefined) void this.tell(caller, before);
        return;
      }
      case 'reshuffled': this.later(200, () => S.deal(3)); return;
      default:
    }
  }

  /** `out` leaves whoever used the 9, `back` goes to them. Slow enough to follow, and slower when a card of yours is taken. */
  private trade(out: Body | null, back: Body | null, whose: 'mine' | 'taken' | 'theirs'): void {
    // Within TRADE_MS of the rules.
    const taken = whose === 'taken', time = calm ? 600 : taken ? 1_150 : 900;
    for (const b of [out, back]) {
      if (!b) continue;
      const look = taken && b === back ? 'taken' : 'traded';
      b.el.classList.remove('taken', 'traded');
      b.el.classList.add(look);
      b.fly(this.last, time, calm ? 0 : .2, () => {
        S.land();
        b.kick(.16);
        if (whose !== 'theirs') { this.fx.ring(b.x, b.y, '#ffffff', 26); this.shake(4); }
        this.later(350, () => { b.el.classList.remove(look); this.arrange(); });
      });
    }
    if (taken && back) { S.taken(); this.pop('Trocaram sua carta!', this.l.me.x, this.l.me.y + this.l.me.w * .75, 'red'); }
    this.later(time * .3, S.swap);
  }

  /** Makes the table hold exactly what the view says: nothing more, nothing less, and no face it should not show. */
  private match(): void {
    const v = this.p.view, { settings } = v;
    this.hands.length = v.players.length;
    v.players.forEach((p, i) => {
      const hand = this.hands[i] ??= [];
      for (let slot = 0; slot < Math.max(hand.length, p.slots.length); slot++) {
        const card = p.slots[slot] ?? null;
        if (card === null) { this.kill(hand[slot]); hand[slot] = null; continue; }
        const b = hand[slot] ??= this.spawn();
        if (card === 'down') b.hide(this.last); else b.show(card, settings);
      }
      hand.length = p.slots.length;
    });
    const top = this.pile.at(-1);
    if (!v.discard) { this.pile.forEach((b) => this.kill(b)); this.pile = []; }
    else if (top?.card !== v.discard.card) { const b = this.spawn(); b.show(v.discard.card, settings); this.toPile(b); }
    while (this.pile.length > 4) this.kill(this.pile.shift());
    if (!v.turn?.drew) { this.kill(this.drawn); this.drawn = null; }
    else { this.drawn ??= this.spawn(); if (v.drawn) this.drawn.show(v.drawn, settings); }

    const held = new Set([...this.hands.flat(), ...this.pile, this.drawn]);
    this.bodies.forEach((b) => { if (!held.has(b)) this.kill(b); });
    // Whatever the player was choosing may be gone, or someone else's.
    const mine = this.hands[v.you] ?? [];
    if (v.phase !== 'turn' || this.paused() || this.pairing?.some((b) => !mine.includes(b))) this.pairing = null;
    if (!this.using() || (this.offer && !mine.includes(this.offer))) this.offer = null;
    if (!this.free()) this.taking = this.asking = false;
    if (!v.turn?.looking || !this.peeked?.shown) this.peeked = null;
    if (v.phase !== 'reveal') this.telling = null;
    for (const b of this.watched.keys()) if (!v.turn?.looking || !this.hands.some((h) => h.includes(b))) this.unwatch(b);
  }

  /** Everyone sees who is looking at which card, for as long as it lasts: an eye on both. */
  private watch(b: Body, owner: number): void {
    const eye = document.createElement('span');
    this.unwatch(b);
    eye.className = 'eye';
    eye.innerHTML = EYE;
    b.el.append(eye);
    this.watched.set(b, eye);
    b.kick(3);
    S.peek();
    if (owner === this.p.view.you) this.shake(7);
  }
  private unwatch(b: Body): void {
    this.watched.get(b)?.remove();
    this.watched.delete(b);
  }
  /** Is looking at a card, or about to choose which. */
  private isLooking(p: number): boolean {
    const { turn } = this.p.view;
    return turn?.player === p && (turn.looking || turn.power === '7' || turn.power === '8');
  }

  private spawn(): Body {
    const b = new Body(this.l.pile);
    this.press(b.el, () => this.tap(b));
    this.at.cards.append(b.el);
    this.bodies.add(b);
    return b;
  }
  private kill(b: Body | null | undefined): void { if (b) { b.el.remove(); this.bodies.delete(b); } }
  private toPile(b: Body): void { b.held = b.wrong = false; this.pile.push(b); }

  private deal(): void {
    const v = this.p.view;
    this.run++;
    this.telling = null;
    this.seeing = [];
    this.bodies.forEach((b) => this.kill(b));
    this.hands = v.players.map(() => []);
    this.pile = [];
    this.drawn = null;
    this.at.slam.replaceChildren();
    const players = this.order(), most = Math.max(...v.players.map((p) => p.slots.length));
    let n = 0;
    for (let slot = 0; slot < most; slot++) for (const p of players) {
      if (v.players[p]!.slots[slot] == null) continue;
      const b = this.spawn(), i = n++;
      b.hold = this.last + 150 + i * (calm ? 15 : 45);
      b.sound = () => S.deal(i);
      this.hands[p]![slot] = b;
      if (p === v.you && v.players[p]!.slots[slot] !== 'down') { b.held = true; this.later(150 + players.length * most * (calm ? 15 : 45) + 250 + slot * 90, () => { b.held = false; S.flip(slot); this.arrange(); }); }
    }
  }

  /** The ones they chose, one after the other. */
  private openSeen(): void {
    this.hands[this.p.view.you]?.filter((b) => b?.shown).forEach((b, i) => {
      b!.held = true;
      this.later(150 + i * 140, () => { b!.held = false; S.flip(i); this.arrange(); });
    });
  }

  private landed(): void {
    this.later(190, () => { S.land(); if (!this.spots) this.fx.sparks(this.l.discard.x, this.l.discard.y, 9, ['#ffffff'], 190); });
    this.later(260, () => { if (this.waiting()) S.open(); });
  }

  // ---- The end of a round

  /** Turns everyone's cards up one by one, the caller's last, and only then says who was right. A tap makes it quicker. */
  private async tell(caller: number, before: GameView): Promise<void> {
    const run = ++this.run, v = this.p.view, result = v.result!, told: NonNullable<Scene['telling']> = this.telling = { sums: new Map(), verdict: false, paid: false, fast: false };
    const wait = (ms: number) => new Promise<void>((go) => {
      const until = performance.now() + ms;
      const look = () => { if (this.run !== run) return; if (performance.now() >= until || (told.fast && performance.now() >= until - ms * .85)) go(); else this.later(16, look); };
      look();
    });
    const order = [...this.order().filter((p) => p !== caller), caller];
    this.bodies.forEach((b) => { b.wrong = false; });
    // Those already lying open stay open.
    order.forEach((p) => this.hands[p]?.forEach((b, slot) => { if (b && before.players[p]?.slots[slot] === 'down') b.held = true; }));
    this.at.said.textContent = '';
    this.slam(caller === v.you ? 'Você chamou' : `${this.name(caller)} chamou`);
    await wait(1_500);
    this.at.slam.replaceChildren();
    let coins = 0;
    for (const p of order) {
      if (p === caller) { S.roll(told.fast ? .15 : 1); await wait(1_000); }
      for (const b of this.hands[p] ?? []) {
        if (!b) continue;
        b.held = false;
        b.kick(1.2);
        S.flip(); S.coin(Math.min(14, Math.floor(coins++ * .45)));
        this.arrange();
        await wait(p === caller ? 330 : 120);
      }
      told.sums.set(p, result.players[p]?.sum ?? 0);
      this.arrange();
      await wait(200);
    }
    told.verdict = true;
    this.arrange();
    const at = this.spots?.get(caller);
    if (result.callerRight) { S.win(); this.fx.confetti(); this.shake(10); } else { S.lose(); this.shake(18); }
    if (at) { this.fx.ring(at.x, at.y + 40, result.callerRight ? '#ffd466' : '#f0283c', 210); if (result.callerRight) this.fx.sparks(at.x, at.y + 40, 60, undefined, 600); }
    await wait(1_200);
    order.forEach((p, i) => this.later(i * 100, () => {
      const s = this.spots?.get(p), points = result.players[p]?.points ?? 0;
      if (s && this.run === run) { this.pop(`+${points}`, s.x + this.l.plateWidth * .3, s.y - 4, points ? 'red' : 'gold'); S.coin(i); }
    }));
    await wait(order.length * 100 + 700);
    told.paid = true;
    S.land();
    this.arrange();
  }

  // ---- The end of the match

  /** The cards go, and whoever won has the table: the name, with a crown, and the others below. */
  private ending: HTMLElement | null = null;
  private finale(): void {
    const v = this.p.view, won = v.winners ?? [];
    if (v.phase !== 'finished' || !won.length) { this.ending?.remove(); this.ending = null; return; }
    let i = 0;
    for (const b of this.bodies) {
      if (!this.ending) b.hold = this.last + i++ * 22;
      b.to = { x: b.to?.x ?? b.x, y: this.l.height + 260, w: b.to?.w ?? b.w, rot: b.tilt * 9, up: b.shown && !b.held, z: 10, slow: true };
      this.mark(b, '', false, false);
    }
    this.at.holes.replaceChildren();
    if (this.ending) return;
    const el = this.ending = document.createElement('div'), rest = this.order().filter((p) => !won.includes(p)).sort((a, b) => v.players[a]!.total - v.players[b]!.total), points = (n: number) => `${n} ${n === 1 ? 'ponto' : 'pontos'}`;
    el.className = 'finale';
    el.innerHTML = `<div class="rays"></div><div class="winner"><div class="crown">${CROWN}</div><h2></h2><h3>${won.length > 1 ? 'empataram!' : 'venceu!'}</h3></div><p>${points(v.players[won[0]!]!.total)}<small>Ganha quem tem menos</small></p><ol></ol>`;
    const name = el.querySelector('h2')!;
    name.textContent = won.map(this.name).join(' e ');
    el.lastElementChild!.append(...rest.map((p, k) => {
      const li = document.createElement('li'), [place, who, total] = ['b', 'span', 'em'].map((tag) => document.createElement(tag)) as [HTMLElement, HTMLElement, HTMLElement];
      place.textContent = `${won.length + 1 + rest.findIndex((q) => v.players[q]!.total === v.players[p]!.total)}º`;
      who.textContent = this.name(p);
      total.textContent = String(v.players[p]!.total);
      li.style.setProperty('--n', String(k));
      li.classList.toggle('me', p === v.you);
      li.append(place, who, total);
      return li;
    }));
    this.root.append(el);
    // A long name gets smaller letters.
    const size = parseFloat(getComputedStyle(name).fontSize), room = this.l.width - 36;
    if (name.scrollWidth > room) { name.style.fontSize = `${Math.max(26, size * room / name.scrollWidth)}px`; el.classList.add('long'); }
  }
  /** When the crown lands. */
  private crowned(): void {
    this.fx.confetti();
    const land = (): void => {
      // By the crown's own clock: a busy phone may start it late. It touches the name 40% in.
      const crown = this.ending?.querySelector('.crown'), name = this.ending?.querySelector('h2');
      if (!crown || !name) return;
      const left = 960 - Number(crown.getAnimations()[0]?.currentTime ?? 960);
      if (left > 8) { this.later(left, land); return; }
      const box = name.getBoundingClientRect(), at = this.root.getBoundingClientRect();
      S.land(); this.shake(9);
      this.fx.sparks(box.x + box.width / 2 - at.x, box.y - at.y + 8, 60, undefined, 560);
    };
    // After the update that makes it.
    this.later(0, land);
    for (const ms of [1_500, 3_000]) this.later(ms, () => { if (this.ending) this.fx.confetti(); });
  }

  // ---- What the player may do now

  private now(): number { return Date.now() + this.p.offset; }
  private mine(): boolean { return this.p.view.turn?.player === this.p.view.you; }
  private using(): Power | null { return this.mine() ? this.p.view.turn!.power : null; }
  /** Someone is using a 7, 8 or 9: only they can do anything. */
  private paused(): boolean { const { turn } = this.p.view; return !!turn && (!!turn.power || turn.looking); }
  /** The quick discard still has the table. */
  private waiting(): boolean { const { turn } = this.p.view; return turn?.from != null && this.now() < turn.from; }
  /** The cards of a 9 are still changing places, and the quick discard begins after that. */
  private early(): boolean { const { snapFrom } = this.p.view; return snapFrom !== null && this.now() < snapFrom; }
  /** May draw, take or call. */
  private free(): boolean { const { turn } = this.p.view; return this.mine() && !turn!.drew && !this.paused() && !this.waiting(); }
  private standing(): string { return `${this.early()} ${this.waiting()} ${this.free()}`; }
  private count(): number { return this.p.view.players[this.p.view.you]?.slots.filter((c) => c !== null).length ?? 0; }
  /** Still has cards to pick for the start. */
  private choosing(): boolean { const { phase, players, you } = this.p.view; return phase === 'choose' && !players[you]!.ready; }
  private over(): boolean { return this.p.view.phase === 'reveal' || this.p.view.phase === 'finished'; }
  /** Your place, then the others in the order they play. */
  private order(): number[] {
    const { you, players } = this.p.view;
    return players.map((_, i) => (you + i) % players.length).filter((i) => !players[i]!.out);
  }
  /** Tapping one of your cards does something. */
  private canTapMine(): boolean {
    const v = this.p.view, using = this.using();
    if (v.phase === 'choose') return this.choosing();
    if (v.phase !== 'turn') return false;
    // A second tap on the card that just went in must not choose it.
    if (using) return !this.announcing && (using === '7' || (using === '9' && !this.offer));
    return !!this.pairing || !!v.drawn || this.taking || (v.snapOpen && !this.early() && this.count() > 2);
  }
  private canTapTheirs(): boolean { const using = this.using(); return this.focus && (using === '8' || (using === '9' && !!this.offer)); }
  private canTapTop(): boolean { return !this.pairing && (this.free() || !!this.p.view.drawn); }

  /** Sends something that belongs to this turn, once. */
  private act(action: Action): void {
    const { turn } = this.p.view, key = JSON.stringify(turn);
    if (this.sent?.key === key && performance.now() - this.sent.at < SENT_MS) return;
    this.sent = { key, at: performance.now() };
    this.played = performance.now();
    this.taking = this.asking = false;
    this.p.send(action);
    this.arrange();
  }

  /** At once under a finger, and also for a keyboard or a screen reader. */
  private press(el: HTMLElement, go: () => void): void {
    let touched = 0;
    el.addEventListener('pointerdown', (e) => { if (e.button) return; touched = performance.now(); go(); });
    el.addEventListener('click', (e) => { if (e.detail === 0 && performance.now() - touched > 700) go(); });
  }

  private tapPile(): void {
    const { turn, canDraw } = this.p.view;
    if (turn && canDraw && this.free()) { this.pairing = null; this.act({ type: 'draw', turn: turn.id }); }
  }

  private tap(b: Body): void {
    const v = this.p.view, { turn, discard, you } = v;
    if (this.choosing()) return this.look(this.hands[you]!.indexOf(b));
    if (!turn || v.phase !== 'turn') return;
    if (b === this.pile.at(-1) || b === this.drawn) {
      if (v.drawn) return this.act({ type: 'discard', turn: turn.id });
      if (b !== this.drawn && this.free()) { this.pairing = null; this.asking = false; this.taking = !this.taking; S.tap(); this.arrange(); }
      return;
    }
    const player = this.hands.findIndex((h) => h.includes(b)), slot = this.hands[player]?.indexOf(b) ?? -1, using = this.using();
    if (slot < 0) return;
    if (b === this.peeked) return this.seen();
    if (player !== you) {
      if (!this.canTapTheirs()) return;
      if (using === '8') return this.act({ type: 'peek', turn: turn.id, target: player, slot });
      const own = this.hands[you]!.indexOf(this.offer);
      return own < 0 ? undefined : this.act({ type: 'trade', turn: turn.id, slot: own, target: player, other: slot });
    }
    if (!this.canTapMine()) return;
    b.kick(1.5);
    S.tap();
    if (using === '7') return this.act({ type: 'peek', turn: turn.id, target: you, slot });
    if (using === '9') { this.offer = b; return this.arrange(); }
    if (this.pairing && !using) return this.choose(b);
    if (v.drawn) return this.act({ type: 'swap', turn: turn.id, slot });
    if (this.taking && discard) return this.act({ type: 'take', turn: turn.id, discard: discard.id, slot });
    if (discard && !b.wrong && performance.now() - this.played > DOUBLE_TAP_MS) { this.played = performance.now(); this.p.send({ type: 'snap', discard: discard.id, slots: [slot] }); }
  }

  /** Enough of the card: the others need not wait any longer. */
  private seen(): void {
    const { turn } = this.p.view;
    if (!turn || !this.peeked) return;
    this.peeked.held = true;
    this.peeked = null;
    S.flip();
    this.act({ type: 'skip', turn: turn.id });
  }

  private look(slot: number): void {
    const { round, settings } = this.p.view, at = this.seeing.indexOf(slot);
    if (slot < 0) return;
    if (at >= 0) this.seeing.splice(at, 1);
    else if (this.seeing.length < settings.seen) this.seeing.push(slot);
    else return;
    this.hands[this.p.view.you]![slot]?.kick(1.5);
    S.tap();
    this.p.send({ type: 'look', round, slots: [...this.seeing] });
    this.arrange();
  }

  private choose(b: Body): void {
    const chosen = this.pairing!, [first] = chosen, mine = this.hands[this.p.view.you]!;
    if (!first) chosen.push(b);
    else if (first === b) chosen.length = 0;
    else {
      this.pairing = null;
      this.played = performance.now();
      this.p.send({ type: 'pair', round: this.p.view.round, slots: [mine.indexOf(first), mine.indexOf(b)] });
    }
    this.arrange();
  }

  // ---- Where everything goes

  private measure(): void {
    const style = getComputedStyle(this.root), { you, players } = this.p.view;
    const others = players.map((_, i) => (you + 1 + i) % players.length).slice(0, -1).filter((i) => !players[i]!.out);
    const full = [others[0], others.at(-1)].some((i) => i !== undefined && players[i]!.slots.length > 6);
    this.l = layoutFor(this.root.clientWidth || 360, this.root.clientHeight || 640, parseFloat(style.paddingTop) || 0, parseFloat(style.paddingBottom) || 0, others.length, full);
    this.fx.resize(this.l.width, this.l.height);
    this.shape = `${others.length}${full}`;
    const { l } = this;
    this.root.classList.toggle('big', l.big);
    this.at.actions.style.bottom = `${(parseFloat(style.paddingBottom) || 0) + (l.big ? 14 : 9)}px`;
// Printed on the felt where the table is empty. Extra cards at the sides just lie on it.
    const print = this.at.felt.querySelector('b')!, [first, second] = l.seats, { style: at } = print;
    if (first && second && first.x === second.x) {
      const from = second.y, to = l.discard.y - l.discard.w * .75, gap = l.width - 2 * (Math.max(first.x, l.plateWidth / 2 + 3) + l.plateWidth / 2);
      Object.assign(at, { top: `${(from + to) / 2}px`, fontSize: `${Math.min(gap / 3.9, (to - from) * .4)}px` });
    } else Object.assign(at, { top: `${l.wide ? l.prompt - 60 : l.discard.y}px`, fontSize: '' });
    print.classList.toggle('open', at.fontSize !== '');
  }
  private shape = '';

  /** Tells every card, plate and button where it belongs. The springs do the rest. */
  private arrange(): void {
    const v = this.p.view, players = this.order(), others = players.filter((p) => p !== v.you), over = this.over(), using = this.using();
    const full = [others[0], others.at(-1)].some((i) => i !== undefined && v.players[i]!.slots.length > 6);
    if (this.shape !== `${others.length}${full}`) this.measure();
    // The card of someone else that they look at stays where they tapped it.
    const { l } = this, focus = !over && !this.announcing && (using === '8' || (using === '9' && !!this.offer) || (!!this.peeked && !this.hands[v.you]!.includes(this.peeked)));
    if (focus && !this.focus) S.zoom();
    // One hand after the other, so that the eye can follow whose cards come from where.
    if (focus !== this.focus && !over && !calm) others.forEach((p, i) => this.hands[p]?.forEach((b) => { if (b) b.hold = this.last + i * 90; }));
    if (focus !== this.focus) this.gliding = this.last + 1_200;
    this.focus = focus;
    const most = Math.max(...others.map((i) => v.players[i]!.slots.length), over ? v.players[v.you]!.slots.length : 0);
    const spots = this.spots = over ? gridFor(l, [...others, ...players.filter((p) => p === v.you)], l.top - 4, l.foot - (l.big ? 84 : 54), most, 17)
      : focus ? gridFor(l, others, l.top - 4, l.foot - (l.big ? 140 : 86), most, 6) : null;
    const holes: Place[] = [], tapMine = this.canTapMine(), tapTheirs = this.canTapTheirs(), seeing = v.phase !== 'choose' ? [] : this.choosing() ? this.seeing : v.seeing;

    for (const p of players) {
      const mine = p === v.you, away = mine && focus, spot = spots?.get(p) ?? (mine ? null : l.seats[others.indexOf(p)]);
      const hand = this.hands[p] ?? [], at = spot ? { ...spot, y: spot.y + l.plate / 2 + (over ? 17 : 6) } : { ...l.me, y: l.me.y + (away ? l.height : 0) };
      hand.forEach((b, slot) => {
        const to = spotIn(at, slot, hand.length);
        if (!b) { holes.push(to); return; }
        const chosen = (mine && seeing.includes(slot)) || b === this.offer || !!this.pairing?.includes(b), up = b.shown && !b.held, peeking = b === this.peeked && up;
        b.to = b === this.offer && focus ? { x: l.width - (l.big ? 60 : 40), y: l.foot - (l.big ? 70 : 42), w: l.big ? 74 : 46, rot: 4, up: false, z: 90 }
          : { ...to, y: to.y - (chosen && v.phase !== 'choose' ? to.w * .1 : 0), rot: 0, up, z: 10 + slot + (peeking || b.wrong ? 80 : 0), slow: !!spots || this.last < this.gliding };
        if (this.watched.has(b)) { b.to.w *= mine ? 1.08 : 1.22; b.to.z += 70; }
        b.el.classList.toggle('watched', peeking || this.watched.has(b));
        if (peeking) {
          // Someone else's card is small on a phone, so the one you look at comes closer.
          const w = b.to.w = mine ? to.w * 1.12 : Math.max(to.w * 1.3, l.me.w);
          b.to.x = clamp(b.to.x, w / 2 + 6, l.width - w / 2 - 6);
          if (!mine) b.to.y = Math.max(b.to.y, l.top + l.plate + w * .7);
        }
        this.mark(b, `${mine ? 'Sua carta' : `${this.p.names[p]}, carta`} ${slot + 1}`, peeking || (mine ? tapMine && !away : tapTheirs), chosen);
      });
    }

    const hidden = over || focus;
    this.pile.forEach((b, i) => {
      const top = i === this.pile.length - 1;
      b.to = { ...l.discard, w: l.discard.w * (top && v.snapOpen && !this.early() ? 1.05 : 1), rot: b.tilt, up: true, z: 20 + i, ...(hidden && { y: -200 }) };
      this.mark(b, top ? 'Descarte' : '', top && !hidden && this.canTapTop(), top && this.taking);
    });
    if (this.drawn) {
      const seat = l.seats[others.indexOf(v.turn!.player)];
      this.drawn.to = this.mine() || !seat ? { x: l.pile.x - 4, y: l.discard.y + 2, w: l.discard.w * 1.04, rot: -5, up: this.drawn.shown, z: 120 }
        : { x: (l.pile.x + seat.x) / 2, y: (l.pile.y + seat.y + 40) / 2, w: l.pile.w * .8, rot: -6, up: false, z: 120 };
      this.mark(this.drawn, 'Carta comprada', false, false);
    }

    const { stack, ring } = this.at, open = v.canDraw && this.free();
    stack.style.transform = `translate(${l.pile.x}px,${l.pile.y}px) scale(${l.pile.w / 120})`;
    stack.classList.toggle('away', hidden);
    stack.classList.toggle('empty', !v.canDraw);
    stack.classList.toggle('pick', open);
    stack.setAttribute('aria-disabled', String(!open));
    stack.setAttribute('aria-label', `Monte: ${v.pile} cartas`);
    stack.lastElementChild!.textContent = String(v.pile);
    // On the felt, which is 24 px bigger than the table on every side.
    this.at.felt.querySelector<HTMLElement>('.beat')!.style.translate = `${l.discard.x + 24}px ${l.discard.y + 24}px`;
    ring.style.transform = `translate(${l.discard.x}px,${l.discard.y}px) scale(${l.discard.w / 120 * 1.08})`;
    this.at.holes.replaceChildren(...holes.map((h) => {
      const e = document.createElement('div');
      e.className = 'hole';
      e.style.transform = `translate(${h.x}px,${h.y}px) scale(${h.w / 120})`;
      return e;
    }));
    this.root.dataset.phase = v.phase;
    this.at.felt.querySelector('small')!.textContent = `Rodada ${v.round}`;
    this.finale();
    this.root.classList.toggle('peeking', !!this.peeked);
    this.phase = this.standing();
    this.drawPlates(players, others, focus);
    if (this.pass()) this.drawPlates(players, others, focus);
    this.speak(focus);
  }

  private mark(b: Body, label: string, can: boolean, chosen: boolean): void {
    const { el, to } = b;
    el.classList.toggle('pick', can && !chosen && !b.wrong);
    el.classList.toggle('chosen', chosen);
    el.classList.toggle('wrong', b.wrong);
    el.tabIndex = can ? 0 : -1;
    el.setAttribute('aria-disabled', String(!can));
    el.toggleAttribute('aria-hidden', !label);
    el.setAttribute('aria-label', `${label}: ${to?.up && b.card ? cardName(b.card) : 'virada para baixo'}`);
    const face = to?.up ? 'up' : 'down';
    if (el.dataset.face !== face) el.dataset.face = face;
  }

  /** Lights the plate of whoever plays now. True: a plate has to be drawn again. */
  private pass(): boolean {
    const { turn } = this.p.view, { lit } = this;
    if (!turn) { this.lit = this.sliding = null; return lit !== null; }
    const to = turn.player;
    if (lit !== null && (to === lit || to === this.sliding || this.waiting() || [...this.bodies].some((b) => b.flying))) return false;
    const from = lit === null ? undefined : this.where.get(lit), at = this.where.get(to);
    if (!from || !at || calm) { this.lit = to; this.sliding = null; return true; }
    this.sliding = to;
    const e = document.createElement('div'), time = 300 + Math.min(160, Math.hypot(at.x - from.x, at.y - from.y) / 4), put = (p: { x: number; y: number }) => ({ transform: `translate(${p.x}px,${p.y}px)` });
    e.className = 'plate on slider';
    e.style.setProperty('--h', `${this.l.plate}px`);
    e.style.setProperty('--w', `${this.l.plateWidth}px`);
    e.innerHTML = '<div></div>';
    this.at.plates.append(e);
    e.animate([put(from), put(at)], { duration: time, easing: 'cubic-bezier(.55,0,.2,1)', fill: 'forwards' });
    this.later(time, () => {
      if (this.sliding === to) { this.lit = to; this.sliding = null; this.arrange(); }
      e.remove();
    });
    return true;
  }

  private drawPlates(players: readonly number[], others: readonly number[], focus: boolean): void {
    const v = this.p.view, { l, telling } = this, over = this.over(), caller = v.result?.caller, low = v.phase === 'finished' ? v.winners ?? [] : [];
    this.plates.forEach((el, p) => { if (!players.includes(p)) { el.remove(); this.plates.delete(p); } });
    const best = v.result && Math.min(...v.result.players.flatMap((r) => (r ? [r.sum] : [])));
    for (const p of players) {
      let el = this.plates.get(p);
      if (!el) {
        el = document.createElement('div');
        el.innerHTML = '<div><span></span><b></b></div><em></em>';
        this.plates.set(p, el);
        this.at.plates.append(el);
      }
      const mine = p === v.you, them = v.players[p]!, spot = this.spots?.get(p) ?? (mine ? null : l.seats[others.indexOf(p)]), looking = this.isLooking(p);
      const x = spot ? clamp(spot.x, l.plateWidth / 2 + 3, l.width - l.plateWidth / 2 - 3) : l.me.x, y = spot ? spot.y : l.foot - l.plate / 2 + (focus ? 300 : 0);
      el.style.transform = `translate(${x}px,${y}px)`;
      this.where.set(p, { x, y });
      el.style.setProperty('--h', `${l.plate}px`);
      el.style.setProperty('--w', `${l.plateWidth}px`);
      const counting = !!telling && !telling.paid, sum = over && !counting ? v.result?.players[p]?.sum : undefined, note = over ? [caller === p && 'Pedrito!', sum !== undefined && `soma ${sum}`].filter(Boolean).join(' ') : this.p.note?.(p) ?? (them.present ? '' : 'ausente');
      const wins = v.phase === 'finished' ? low.includes(p) : v.phase === 'reveal' && (!telling || telling.verdict) && v.result?.players[p]?.sum === best;
      el.className = `plate${mine ? ' me' : ''}${this.lit === p && this.sliding === null ? ' on' : ''}${!over && note ? ' off' : ''}${counting ? ' sum' : ''}${over && caller === p ? ' caller' : ''}${wins ? ' wins' : ''}${looking ? ' looking' : ''}`;
      const [name, total] = el.firstElementChild!.children as unknown as [HTMLElement, HTMLElement];
      name.textContent = mine ? 'Você' : this.p.names[p] ?? '';
      if (looking) { if (!total.firstElementChild) total.innerHTML = EYE; }
      else total.textContent = String(counting ? telling.sums.get(p) ?? '?' : them.total);
      el.lastElementChild!.textContent = note;
    }
  }

  /** What to do now, and the buttons for it. */
  private speak(focus: boolean): void {
    const v = this.p.view, { turn } = v, using = this.using(), waiting = this.waiting(), free = this.free(), over = this.over(), result = v.result, early = v.phase === 'turn' && this.early();
    const snapping = v.phase === 'turn' && waiting && !early && v.snapOpen && !this.pairing && !v.drawn;
    const drawnRank = v.settings.powers && v.drawn ? POWERS[v.drawn[0] as Power] : undefined;
    let status = '', hint = '';
    if (v.phase === 'choose') {
      const { seen } = v.settings;
      status = this.choosing() ? `Escolha ${seen === 1 ? '1 carta' : `${seen} cartas`} para ver` : 'Esperando os outros';
      hint = this.starting();
    } else if (v.phase === 'memorize') { status = 'Decore suas cartas'; hint = this.starting(); }
    else if (v.phase === 'finished') {
      const who = v.winners ?? [];
      status = who.length === 1 ? (who[0] === v.you ? 'Você venceu!' : `${this.name(who[0]!)} venceu!`) : `${who.map(this.name).join(' e ')} dividiram a vitória!`;
      hint = 'Fim da partida: ganha quem tem menos pontos';
    } else if (over && result) {
      if (!this.telling || this.telling.verdict) {
        status = `${this.name(result.caller)} ${result.callerRight ? 'acertou!' : 'errou!'}`;
        hint = v.deadline === null ? 'Esperando mais alguém voltar para continuar' : result.callerRight ? 'Menor soma da mesa: não leva ponto' : `Menor soma leva 0. Quem errou: +${v.settings.callPenalty}`;
      }
    } else if (this.pairing) { status = 'Descartar par'; hint = this.pairing.length ? 'Agora toque na outra' : 'Toque em duas cartas suas iguais'; }
    else if (using === '9') { status = this.offer ? 'Trocar com quem?' : POWERS[9].does; hint = this.offer ? '2º: toque na carta da outra pessoa' : '1º: toque na sua carta'; }
    else if (using) { status = POWERS[using].does; hint = 'Toque nela'; }
    else if (v.drawn) { status = 'Trocar ou descartar?'; hint = drawnRank ? `Descarte para ${drawnRank.to}` : 'Toque numa carta sua para trocar'; }
    else if (this.taking) { status = 'Pegar o descarte'; hint = 'Toque na sua carta que vai sair'; }
    else if (free && this.asking) { status = 'Chamar Pedrito?'; hint = 'A rodada acaba na hora'; }
    else if (early) status = 'Trocando as cartas';
    else if (snapping) { status = 'Descarte rápido!'; hint = 'Tem uma igual? Toque nela'; }
    else if (this.peeked) { status = 'Olhe bem!'; hint = 'Só você está vendo'; }
    else if (free) { status = 'Sua vez!'; hint = v.canDraw ? 'Compre, pegue o descarte ou chame Pedrito' : 'Pegue o descarte ou chame Pedrito'; }
    else if (turn) { status = this.mine() ? 'Sua vez!' : `Vez de ${this.name(turn.player)}`; if (this.paused()) hint = turn.power ? `Usando o ${turn.power}: a mesa espera` : 'Vendo uma carta: a mesa espera'; }

    const { l } = this, { prompt } = this.at, [title, line] = prompt.children as unknown as [HTMLElement, HTMLElement];
    if (title.textContent !== status) title.textContent = status;
    if (line.textContent !== hint) line.textContent = hint;
    prompt.style.top = `${over ? l.foot - (l.big ? 40 : 26) : focus ? l.foot - (l.big ? 72 : 44) : l.prompt}px`;
    prompt.style.paddingRight = focus && this.offer ? `${l.big ? 110 : 70}px` : '';
    this.root.classList.toggle('mine', v.phase === 'turn' && this.mine() && !snapping && !early);
    this.root.classList.toggle('snapping', snapping);
    // The ring goes on around the card while the player does something else.
    this.root.classList.toggle('open', v.phase === 'turn' && waiting && !early && !focus);
    this.root.classList.toggle('dim', over || focus || v.phase === 'choose' || v.phase === 'memorize');

    const back = (label: string, go: () => void): Button => ({ label, do: () => { go(); S.tap(); this.arrange(); } });
    const canPair = v.phase === 'turn' && !this.paused() && this.count() >= 4, buttons: Button[] = [];
    const pair = back('Descartar par', () => { this.pairing = []; this.taking = this.asking = false; });
    if (v.phase === 'reveal') {
      const ready = v.players[v.you]?.ready;
      if (v.deadline !== null && (!this.telling || this.telling.paid)) buttons.push({ label: ready ? 'Esperando os outros…' : 'Continuar', look: 'gold', off: !!ready, do: () => this.p.send({ type: 'next', round: v.round }) });
    } else if (v.phase !== 'turn' || !turn) { /* Nothing to do. */ }
    else if (this.pairing) buttons.push(back('Cancelar par', () => { this.pairing = null; }));
    else if (using) {
      if (this.offer) buttons.push(back('Voltar', () => { this.offer = null; }));
      buttons.push({ label: POWERS[using].no, do: () => this.act({ type: 'skip', turn: turn.id }) });
    } else if (this.peeked) buttons.push({ label: 'Já vi', do: () => this.seen() });
    else if (v.drawn) {
      if (canPair) buttons.push(pair);
      buttons.push({ label: canPair ? 'Descartar esta' : 'Descartar a comprada', look: 'gold', do: () => this.act({ type: 'discard', turn: turn.id }) });
    } else if (this.taking) buttons.push(back('Voltar', () => { this.taking = false; }));
    else if (free && this.asking) buttons.push(back('Voltar', () => { this.asking = false; }), { label: 'Sim, Pedrito!', look: 'red', do: () => this.act({ type: 'pedrito', turn: turn.id }) });
    else buttons.push({ ...pair, off: !canPair }, { ...back('Pedrito!', () => { this.asking = true; }), look: 'red', off: !free });
    this.buttons = buttons;
    const { actions } = this.at, sig = JSON.stringify(buttons);
    if (actions.dataset.sig === sig) return;
    actions.dataset.sig = sig;
    actions.innerHTML = buttons.map((b, i) => `<button type="button" class="${b.look ?? ''}" data-i="${i}"${b.off ? ' disabled' : ''}>${b.label}</button>`).join('');
  }
  /** What the clock says before the first turn. */
  private starting(): string {
    const { deadline, phase } = this.p.view;
    if (deadline === null) return '';
    const left = `${Math.max(0, Math.ceil((deadline - this.now()) / 1000))} s`;
    return phase === 'memorize' ? `Elas fecham em ${left}` : this.choosing() ? `Toque nelas: ${left}` : `As cartas abrem em até ${left}`;
  }

  // ---- Big moments

  private later(ms: number, go: () => void): void { const t = setTimeout(() => { this.timers.delete(t); go(); }, ms); this.timers.add(t); }
  private shake(by: number): void {
    if (!calm) this.quake = Math.max(this.quake, by);
    try { navigator.vibrate?.(by * 3); } catch { /* No matter. */ }
  }
  private say(text: string): void {
    if (!text) return;
    const e = document.createElement('span');
    e.textContent = text;
    this.at.said.replaceChildren(e);
    e.animate([{ transform: 'translateY(-14px) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,1.6,.4,1)' });
  }
  private pop(text: string, x: number, y: number, look: 'gold' | 'red'): void {
    const e = document.createElement('div');
    e.className = `pop ${look}`;
    e.textContent = text;
    e.setAttribute('aria-hidden', 'true');
    this.root.append(e);
    const half = e.offsetWidth / 2 + 8, left = clamp(x, half, this.l.width - half), at = (dy: number, size: number) => `translate(${left}px,${y + dy}px) translate(-50%,-50%) rotate(-5deg) scale(${size})`;
    e.animate([{ transform: at(0, 0), opacity: 1 }, { transform: at(-8, 1.35), offset: .14 }, { transform: at(-10, 1), offset: .25 }, { transform: at(-16, 1), offset: .75, opacity: 1 }, { transform: at(-40, .9), opacity: 0 }], { duration: 1_500, easing: 'ease-out', fill: 'forwards' });
    this.later(1_500, () => e.remove());
  }
  private special(player: number): void {
    const power = this.using();
    if (power && player === this.p.view.you) this.announce(power);
  }
  private announce(power: Power): void {
    this.announcing = true;
    this.at.special.innerHTML = `<div>${powerIcon(power)}<p><small>Carta especial</small><b>${POWERS[power].does}</b></p></div>`;
    this.at.special.firstElementChild!.animate([{ transform: 'scale(.3) rotate(-8deg)', opacity: 0 }, { transform: 'scale(1.08) rotate(1deg)', opacity: 1, offset: .16 }, { transform: 'none', offset: .24 }, { transform: 'none', opacity: 1, offset: .9 }, { transform: 'scale(.9)', opacity: 0 }], { duration: ANNOUNCE_MS + 100, easing: 'ease-out', fill: 'forwards' });
    S.power();
    this.later(ANNOUNCE_MS, () => { this.announcing = false; this.at.special.replaceChildren(); this.arrange(); });
  }
  private slam(who: string): void {
    const big = document.createElement('strong'), small = document.createElement('span'), { width: w, height: h } = this.l;
    big.textContent = 'Pedrito!';
    small.textContent = who;
    this.at.slam.replaceChildren(big, small);
    big.animate([{ transform: `scale(${calm ? 1 : 3.6}) rotate(-14deg)`, opacity: 0 }, { transform: 'scale(.9) rotate(-6deg)', opacity: 1, offset: .62 }, { transform: 'scale(1.06) rotate(-6deg)', offset: .8 }, { transform: 'scale(1) rotate(-6deg)' }], { duration: 340, easing: 'cubic-bezier(.5,0,.8,1)', fill: 'forwards' });
    small.animate([{ transform: 'scale(0)' }, { transform: 'scale(0)', offset: .6 }, { transform: 'scale(1.15) rotate(-2deg)', offset: .85 }, { transform: 'scale(1) rotate(-2deg)' }], { duration: 620, fill: 'both' });
    this.later(210, () => { S.slam(); this.shake(20); this.fx.ring(w / 2, h * .47, '#ffffff', w * .7); this.fx.ring(w / 2, h * .47, '#f0283c', w * .5); this.fx.sparks(w / 2, h * .47, 90, undefined, 800); });
  }

  // ---- Every frame

  private readonly tick = (now: number): void => {
    this.frame = requestAnimationFrame(this.tick);
    const dt = clamp((now - this.last) / 1000, 0, .05);
    this.last = now;
    this.spare += dt;
    for (; this.spare > 1 / 120; this.spare -= 1 / 120) for (const b of this.bodies) b.step(1 / 120, now);
    for (const b of this.bodies) b.draw();
    this.fx.draw(dt);
    if (this.quake > .1) {
      this.quake *= Math.exp(-dt * 9);
      const by = () => (Math.random() - .5) * this.quake;
      this.at.world.style.transform = `translate(${by()}px,${by()}px) rotate(${by() * .04}deg)`;
    } else if (this.quake) { this.quake = 0; this.at.world.style.transform = ''; }
    this.clock();
  };

  /** The time left, and what changes when it runs out before the server has said anything. */
  private clock(): void {
    const v = this.p.view, { turn, settings } = v, now = this.now();
    if (this.phase !== this.standing()) {
      if (this.free()) S.turn();
      else if (this.phase.startsWith('true') && this.waiting()) S.open();
      this.arrange();
    }
    if (this.waiting()) this.at.ring.style.setProperty('--p', String(clamp((turn!.from! - now) / (settings.snap * 1000 || 1), 0, 1)));
    if (v.deadline === null || (v.phase !== 'turn' && v.phase !== 'choose' && v.phase !== 'memorize')) return;
    const left = (v.deadline - now) / 1000, whole = Math.ceil(left);
    if (turn) {
      const full = !v.players[turn.player]!.present ? AWAY_SECONDS : turn.looking ? settings.peek : turn.power ? settings.power : settings.turn;
      this.plates.get(turn.player)?.style.setProperty('--p', String(clamp(left / full, 0, 1)));
    }
    if (whole === this.second) return;
    this.second = whole;
    if (v.phase !== 'turn') this.at.prompt.lastElementChild!.textContent = this.starting();
    if (whole > 0 && whole <= 5 && (v.phase === 'memorize' || this.choosing() || (this.mine() && !turn!.looking))) S.tick(5 - whole);
  }
}

