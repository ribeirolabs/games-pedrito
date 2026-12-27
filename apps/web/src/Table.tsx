import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Action, GameView } from '@pedrito/rules';
import { CardView } from './Card.tsx';
import { movesText } from './texts.ts';

export interface TableProps {
  view: GameView;
  names: readonly string[];
  /** Server clock minus this device's. */
  offset: number;
  send: (action: Action) => void;
  /** Something to say about a player, such as "sem sinal". */
  note?: (player: number) => string | null;
  /** After the match. */
  after?: ReactNode;
}

/** Places in a row, twice as many for your own on a wide screen. Two rows are always there, so that a penalty card moves nothing. */
const ACROSS = 4;
/** A second tap on the card just played would otherwise be a wrong quick discard. */
const DOUBLE_TAP_MS = 400;
const MOVED_MS = 1_500;
/** How long a pair that came too late stays chosen: the tap already on its way must not become a quick discard. */
const STALE_MS = 800;

/** Choosing two cards. In your own turn they go on the discard, otherwise they only have to match each other. */
type Pairing = { first: number | null } & ({ type: 'snap'; discard: number } | { type: 'pair'; round: number });

function useNow(every: number): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(timer);
  }, [every]);
  return now;
}

/** The last thing that happened, and the places it touched for a moment. */
function useLast(view: GameView, names: readonly string[]) {
  const [said, setSaid] = useState('');
  const [moved, setMoved] = useState<readonly string[]>([]);
  const name = useRef(names);
  name.current = names;
  useEffect(() => {
    if (!view.moves.length) return;
    setSaid(movesText(view.moves, (p) => name.current[p] ?? ''));
    setMoved(view.moves.flatMap((m) => m.type === 'peeked' ? [`${m.target}-${m.slot}`] : m.type === 'traded' ? [`${m.player}-${m.slot}`, `${m.target}-${m.other}`] : ('slot' in m ? [m.slot] : 'slots' in m ? [...m.slots, ...('extra' in m ? m.extra : [])] : []).map((slot) => `${'player' in m ? m.player : ''}-${slot}`)));
    const timer = setTimeout(() => setMoved([]), MOVED_MS);
    return () => clearTimeout(timer);
  }, [view]);
  return { said, moved };
}

export function Table({ view, names, offset, send, note, after }: TableProps) {
  const now = useNow(200) + offset;
  const { said, moved } = useLast(view, names);
  /** The card of the discard pile they are about to take. */
  const [taking, setTaking] = useState<number | null>(null);
  const [asking, setAsking] = useState<number | null>(null);
  const [pairing, setPairing] = useState<Pairing | null>(null);
  /** For a 9: the two cards, chosen in any order. */
  const [trade, setTrade] = useState<{ turn: number; slot?: number; theirs?: { player: number; slot: number } } | null>(null);
  const played = useRef(0);

  const { turn, discard, you, players } = view;
  const mine = turn?.player === you, power = turn?.power ?? null, using = mine ? power : null, choosing = mine && !turn.drew && !power;
  const waiting = turn?.from != null && now < turn.from;
  const free = choosing && !waiting;
  const isTaking = free && discard !== null && taking === discard.id;
  const isAsking = free && asking === turn.id;
  const canSnap = view.snapOpen && !isTaking;
  const me = players[you], caller = view.result?.caller ?? null;

  // Four, because nobody goes below two.
  const canPair = !using && view.phase === 'turn' && !view.drawn && (view.snapOpen || !mine) && !!me && me.slots.filter((c) => c !== null).length >= 4;
  const stale = pairing !== null && !(pairing.type === 'snap' ? view.snapOpen && pairing.discard === discard?.id : view.phase === 'turn' && !mine && pairing.round === view.round);
  useEffect(() => {
    if (!stale) return;
    const timer = setTimeout(() => setPairing(null), STALE_MS);
    return () => clearTimeout(timer);
  }, [stale]);
  useEffect(() => {
    // The card they had chosen is someone else's now.
    if (view.moves.some((m) => m.type === 'traded' && (m.player === you || m.target === you))) setPairing(null);
  }, [view]);
  const chosen = using === '9' && trade?.turn === turn?.id ? trade : null;
  const act = (action: Action) => { played.current = Date.now(); setTrade(null); send(action); };
  /** A tap on any card while using a 7, 8 or 9. */
  const pick = (target: number, slot: number) => {
    if (!turn) return;
    if (using !== '9') return act({ type: 'peek', turn: turn.id, target, slot });
    const next = target === you ? { ...chosen, turn: turn.id, slot } : { ...chosen, turn: turn.id, theirs: { player: target, slot } };
    if (next.slot === undefined || !next.theirs) return setTrade(next);
    act({ type: 'trade', turn: turn.id, slot: next.slot, target: next.theirs.player, other: next.theirs.slot });
  };
  const startPair = () => {
    setTaking(null);
    if (!mine) setPairing({ type: 'pair', round: view.round, first: null });
    else if (discard) setPairing({ type: 'snap', discard: discard.id, first: null });
  };
  const choose = (p: Pairing, slot: number) => {
    if (stale) return setPairing(null);
    if (p.first === null) return setPairing({ ...p, first: slot });
    if (p.first === slot) return setPairing({ ...p, first: null });
    played.current = Date.now();
    setPairing(null);
    const slots = [p.first, slot] as const;
    send(p.type === 'snap' ? { type: 'snap', discard: p.discard, slots } : { type: 'pair', round: p.round, slots });
  };

  const tap = (slot: number) => {
    if (using === '7' || using === '9') pick(you, slot);
    else if (pairing) choose(pairing, slot);
    else if (view.drawn && turn) { played.current = Date.now(); send({ type: 'swap', turn: turn.id, slot }); }
    else if (isTaking && turn) { played.current = Date.now(); setTaking(null); send({ type: 'take', turn: turn.id, discard: discard.id, slot }); }
    else if (canSnap && discard && Date.now() - played.current > DOUBLE_TAP_MS) send({ type: 'snap', discard: discard.id, slots: [slot] });
  };

  const rows = (count: number) => ({ '--rows': Math.max(2, Math.ceil(count / ACROSS)), '--wide-rows': Math.ceil(count / (2 * ACROSS)) }) as React.CSSProperties;
  const others = players.map((_, i) => (you + 1 + i) % players.length).slice(0, -1).filter((i) => !players[i]!.out);
  const left = view.deadline === null ? null : Math.max(0, Math.ceil((view.deadline - now) / 1000));
  const status = view.phase === 'memorize' ? 'Decore suas cartas'
    : view.phase === 'reveal' ? 'Fim da rodada'
    : view.phase === 'finished' ? 'Fim da partida'
    : mine ? 'Sua vez' : `Vez de ${names[turn?.player ?? 0]}`;
  const hint = view.phase !== 'turn' ? ''
    : stale ? (pairing.type === 'snap' ? 'Tarde demais: outra carta caiu' : 'Agora é a sua vez')
    : pairing ? (pairing.first === null ? (pairing.type === 'snap' ? 'Toque em duas cartas iguais à do descarte' : 'Toque nas duas cartas iguais') : 'Agora toque na outra')
    : using === '7' ? 'Toque numa carta sua para ver'
    : using === '8' ? 'Toque numa carta de outro jogador para ver'
    : using ? (!chosen ? 'Toque numa carta sua e numa de outro jogador para trocar' : chosen.theirs ? 'Agora toque na sua carta' : 'Agora toque na carta do outro jogador')
    : power ? `${names[turn!.player]} pode usar o ${power}`
    : view.drawn ? 'Toque numa carta sua para trocar, ou descarte'
    : isTaking ? 'Toque na sua carta que vai sair'
    : waiting && view.snapOpen ? 'Descarte rápido aberto'
    : free ? 'Compre do monte, pegue o descarte ou chame Pedrito' : '';
  const over = view.phase === 'reveal' || view.phase === 'finished';

  return (
    <main className={`table${over ? ' over' : ''}`}>
      <section className="others" data-count={others.length}>
        {others.map((i) => {
          const p = players[i]!, extra = note?.(i) ?? (p.present ? null : 'ausente');
          return (
            <article key={i} className={turn?.player === i ? 'player on' : 'player'} aria-label={names[i]}>
              <h2><span>{names[i]}</span><small>{p.total}</small></h2>
              {(extra || caller === i) && <p className="tag">{caller === i ? 'Pedrito!' : extra}</p>}
              <div className="slots" style={rows(p.slots.length)}>
                {p.slots.map((card, slot) => <CardView key={slot} card={card} label={`${names[i]}, carta ${slot + 1}`} moved={moved.includes(`${i}-${slot}`) || (chosen?.theirs?.player === i && chosen.theirs.slot === slot)}
                  onTap={using === '8' || using === '9' ? () => pick(i, slot) : undefined} />)}
              </div>
            </article>
          );
        })}
      </section>

      <section className="middle">
        <p className={mine ? 'status on' : 'status'} role="status">{status}{left !== null && view.phase !== 'finished' && <time>{left}s</time>}</p>
        {over ? <Result view={view} names={names} /> : (
          <div className="piles">
            <figure>
              <CardView card={view.canDraw ? 'down' : null} label="Monte" disabled={!free || !view.canDraw} onTap={() => turn && send({ type: 'draw', turn: turn.id })} />
              <figcaption>Monte · {view.pile}</figcaption>
            </figure>
            <figure className={isTaking ? 'chosen' : undefined}>
              <CardView card={discard?.card ?? null} label="Descarte" disabled={!free && !view.drawn}
                onTap={() => {
                  if (view.drawn && turn) { played.current = Date.now(); send({ type: 'discard', turn: turn.id }); }
                  else setTaking(isTaking ? null : discard!.id);
                }} />
              <figcaption>{view.snapOpen ? <mark>Descarte</mark> : 'Descarte'}</figcaption>
            </figure>
            {turn?.drew && (
              <figure className="drawn">
                <CardView card={view.drawn ?? 'down'} label="Carta comprada" />
                <figcaption>{mine ? 'Você comprou' : 'Comprada'}</figcaption>
              </figure>
            )}
          </div>
        )}
        <p className="said" aria-live="polite">{over ? '' : hint || said}</p>
      </section>

      {me && !me.out && (
        <section className={mine ? 'mine on' : 'mine'} aria-label="Suas cartas">
          <h2><span>{names[you]}</span>{caller === you && <em className="tag">Pedrito!</em>}<small>{me.total} pts</small></h2>
          <div className="slots" style={rows(me.slots.length)}>
            {me.slots.map((card, slot) => <CardView key={slot} card={card} label={`Sua carta ${slot + 1}`} moved={moved.includes(`${you}-${slot}`) || pairing?.first === slot || chosen?.slot === slot}
              onTap={view.phase === 'memorize' || over ? undefined : () => tap(slot)} />)}
          </div>
          <div className="actions">
            {view.phase === 'reveal' && (view.deadline === null
              ? <p>Esperando mais alguém voltar para continuar</p>
              : <button type="button" className="main" disabled={me.ready} onClick={() => send({ type: 'next', round: view.round })}>{me.ready ? 'Esperando os outros…' : 'Continuar'}</button>)}
            {view.phase === 'finished' && after}
            {view.drawn && turn && <button type="button" className="main" onClick={() => { played.current = Date.now(); send({ type: 'discard', turn: turn.id }); }}>Descartar a comprada</button>}
            {using && turn && <button type="button" onClick={() => act({ type: 'skip', turn: turn.id })}>Pular</button>}
            {(canPair || pairing) && !isAsking && <button type="button" aria-pressed={pairing !== null} onClick={() => (pairing ? setPairing(null) : startPair())}>{pairing ? 'Cancelar par' : 'Descartar par'}</button>}
            {choosing && !pairing && (isAsking
              ? <><button type="button" className="main" onClick={() => { setAsking(null); send({ type: 'pedrito', turn: turn.id }); }}>Confirmar Pedrito!</button><button type="button" onClick={() => setAsking(null)}>Voltar</button></>
              : <button type="button" disabled={!free} onClick={() => setAsking(turn.id)}>Pedrito!</button>)}
          </div>
        </section>
      )}
    </main>
  );
}

function Result({ view, names }: { view: GameView; names: readonly string[] }) {
  const { result, winners } = view;
  return (
    <div className="result">
      {winners && <p className="won">{winners.length === 1 ? `${names[winners[0]!]} venceu!` : `${winners.map((w) => names[w]).join(' e ')} dividiram a vitória!`}</p>}
      {result && (
        <table>
          <thead><tr><th>Jogador</th><th>Soma</th><th>Pontos</th><th>Total</th></tr></thead>
          <tbody>
            {result.players.map((p, i) => p && (
              <tr key={i}>
                <th scope="row">{names[i]}{result.caller === i && <em>{result.callerRight ? 'Pedrito certo' : 'Pedrito errado'}</em>}</th>
                <td>{p.sum}</td><td>+{p.points}</td><td><b>{view.players[i]!.total}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
