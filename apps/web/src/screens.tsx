import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { pointsOf, type Card, type Settings } from '@pedrito/rules';
import { drawBack, drawFelt, paintFace, SYMBOLS } from './table/art.ts';
import { S } from './table/sound.ts';
import './table/table.css';

/** The felt and the backs of the cards are drawn once, for every screen. */
let ready = false;
function drawOnce(): void {
  if (ready) return;
  ready = true;
  const { style } = document.documentElement, back = () => style.setProperty('--back', drawBack());
  style.setProperty('--grain', drawFelt());
  back();
  void document.fonts.load("italic 900 92px 'Rubik Variable'").then(back, () => {});
}

/** Buttons outside the table sound like the ones on it. */
const clicked = (e: React.MouseEvent) => { if ((e.target as Element).closest('button, [role=switch]')) S.tap(); };

/** Everything that is not the table, on the same felt. */
export function Page({ className = '', children }: { className?: string; children: ReactNode }) {
  drawOnce();
  return (
    <main className={`page ${className}`} onClickCapture={clicked}>
      <svg className="symbols" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SYMBOLS }} />
      {children}
    </main>
  );
}

/** A card outside the table. null: face down. */
function PaperCard({ card, down = card === null }: { card: Card | null; down?: boolean }) {
  const face = useRef<HTMLSpanElement>(null);
  useEffect(() => { if (card) paintFace(face.current!, card, true); }, [card]);
  return <span className={`card${down ? ' down' : ''}`}><span className="shadow" /><span className="back" /><span ref={face} className="face" /></span>;
}

const HAND: readonly Card[] = ['Kh', 'Qs', '7h', '9c'];

/** The name of the game over a hand of cards. They are dealt, two turn up, and a tap turns any of them over. */
export function Logo({ small = false }: { small?: boolean }) {
  const [up, setUp] = useState([false, true, true, false]);
  const turn = (i: number) => { S.flip(i); setUp(up.map((u, k) => (k === i ? !u : u))); };
  return (
    <div className={`logo${small ? ' small' : ''}`}>
      <div className="fan" aria-hidden="true">{HAND.map((card, i) => <div key={card} style={{ '--i': i - 1.5, '--n': i } as CSSProperties} onPointerDown={() => turn(i)}><PaperCard card={card} down={!up[i]} /></div>)}</div>
      <h1>Pedrito</h1>
    </div>
  );
}

const letters = (code: string) => [...code].map((letter, i) => <span key={i} aria-hidden="true" style={{ '--n': i } as CSSProperties}><i /><b>{letter}</b></span>);

/** The code of the room, one card for each letter. `waiting`: they keep turning over. */
export function CodeCards({ code, waiting = false, small = false }: { code: string; waiting?: boolean; small?: boolean }) {
  return <p className={`tiles${waiting ? ' waiting' : ''}${small ? ' small' : ''}`} role="img" aria-label={`Código ${[...code].join(' ')}`}>{letters(code)}</p>;
}

export const CODE_LENGTH = 4;
/** Four empty places on the felt. Each letter lands on one as a card. A pasted link works too. */
export function CodeInput({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const change = (text: string) => {
    const next = (/sala=(\w+)/i.exec(text)?.[1] ?? text.replace(/[^a-z0-9]/gi, '')).toUpperCase().slice(0, CODE_LENGTH);
    if (next.length > value.length) S.deal(next.length); else if (next !== value) S.tap();
    onChange(next);
  };
  return (
    <label className="code-input">Código da sala
      <span className="tiles">
        <input id="code" value={value} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} onChange={(e) => change(e.target.value)} />
        {letters(value)}
        {Array.from({ length: CODE_LENGTH - value.length }, (_, i) => <span key={`free ${i}`} className="place" aria-hidden="true" />)}
      </span>
    </label>
  );
}

/** Slides up from the bottom of a phone, or opens in the middle of a bigger screen. */
export function Sheet({ label, onClose, close, children }: { label: string; onClose: () => void; /** What the button that closes it says. */ close: string; children: ReactNode }) {
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    const before = document.activeElement;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') latest.current(); };
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); if (before instanceof HTMLElement) before.focus(); };
  }, []);
  return (
    <div className="sheet" onClickCapture={clicked} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={label}>
        <div className="scroller">{children}</div>
        <button type="button" className="main" autoFocus onClick={onClose}>{close}</button>
      </div>
    </div>
  );
}

/** A button that asks once more before it does something that cannot be undone. */
export function Sure({ label, question, yes, onYes }: { label: string; question: string; yes: string; onYes: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className="quiet" onClick={() => setAsking(true)}>{label}</button>;
  return (
    <div className="sure" role="group" aria-label={question}>
      <p>{question}</p>
      <button type="button" autoFocus onClick={() => setAsking(false)}>Não</button>
      <button type="button" className="red" onClick={onYes}>{yes}</button>
    </div>
  );
}

export interface Person { id: string; name: string; you: boolean; host: boolean; /** Such as "sem sinal". */ note: string; canRemove: boolean }

/** Everyone in the room, each on the name plate they have at the table. `free`: places left. */
export function People({ people, free = 0, onRemove }: { people: readonly Person[]; free?: number; onRemove: (id: string) => void }) {
  const [asking, setAsking] = useState<string | null>(null);
  return (
    <>
      <ul className="people">
        {people.map(({ id, name, you, host, note, canRemove }) => (asking === id && canRemove
          ? <li key={id} className="asking"><span className="name">Tirar {name}?</span><button type="button" autoFocus onClick={() => setAsking(null)}>Não</button><button type="button" className="red" aria-label={`Tirar ${name}`} onClick={() => { setAsking(null); onRemove(id); }}>Tirar</button></li>
          : (
            <li key={id} className={note ? 'off' : undefined}>
              <span className="name">{name}{you && <small> (você)</small>}</span>
              {(note || host) && <b>{note || 'anfitrião'}</b>}
              {canRemove && <button type="button" onClick={() => setAsking(id)}>Tirar</button>}
            </li>
          )))}
      </ul>
      {free > 0 && <div className="free" aria-hidden="true">{Array.from({ length: free }, (_, i) => <span key={i}>Livre</span>)}</div>}
    </>
  );
}

/** What each card is worth, and what the 7, 8 and 9 do, by the rules of this room. */
export function CardValues({ settings }: { settings: Settings }) {
  const worth = (card: Card) => pointsOf(card, settings), rows: [Card, string, string][] = [
    ['As', 'Ás', `${worth('As')}`], ['5h', 'Números', '2 a 10'], ['Jc', 'Valete', `${worth('Jc')}`], ['Qh', 'Dama', `${worth('Qh')}`],
    ...(settings.queen ? [['Qs', 'Dama de espadas', `${worth('Qs')}`] as [Card, string, string]] : []),
    ['Kh', 'Rei vermelho', `${worth('Kh')}`], ['Ks', 'Rei preto', `${worth('Ks')}`],
    ...(settings.jokers ? [['X1', 'Curinga', `${worth('X1')}`] as [Card, string, string]] : []),
  ];
  const powers: [Card, string][] = [['7c', 'Veja uma carta sua'], ['8d', 'Veja a carta de alguém'], ['9s', 'Troque uma sua com a de alguém']];
  return (
    <div className="values">
      <ul>{rows.map(([card, name, points]) => <li key={card}><span className="mini"><PaperCard card={card} /></span><span>{name}</span><b>{points}</b></li>)}</ul>
      {settings.powers > 0 && <><p>Compre uma destas e descarte para usar:</p><ul className="powers">{powers.map(([card, does]) => <li key={card}><span className="mini"><PaperCard card={card} /></span><span>{does}</span></li>)}</ul></>}
    </div>
  );
}

/** In the style of the special cards: see ICONS.md. */
const NOTICES = {
  door: 'M8 3h17a4 4 0 0 1 4 4v34a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM22.500 21a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM32 21.500h4.500V14L46 24l-9.500 10v-7.500H32z',
  windows: 'M7 4h22a4 4 0 0 1 4 4v7.500H16.500a4 4 0 0 0-4 4V32H7a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4zM19.500 18H41a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H19.500a4 4 0 0 1-4-4V22a4 4 0 0 1 4-4zM19.500 26v14H41V26z',
  hourglass: 'M10 3h28a3 3 0 0 1 0 6H10a3 3 0 0 1 0-6zM10 39h28a3 3 0 0 1 0 6H10a3 3 0 0 1 0-6zM12.500 11.500h23c0 6.500-5.500 9.500-8.500 12.500 3 3 8.500 6 8.500 12.500h-23c0-6.500 5.500-9.500 8.500-12.500-3-3-8.500-6-8.500-12.500zM18 14.500c1.500 2.500 4 4 6 6 2-2 4.500-3.500 6-6z',
  nothing: 'M14 3h20a5 5 0 0 1 5 5v32a5 5 0 0 1-5 5H14a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5zM14 6.500A1.500 1.500 0 0 0 12.500 8v32a1.500 1.500 0 0 0 1.500 1.500h20a1.500 1.500 0 0 0 1.500-1.500V8A1.500 1.500 0 0 0 34 6.500zM18.500 16l5.500 5.500 5.500-5.500 2.500 2.500-5.500 5.500 5.500 5.500-2.500 2.500-5.500-5.500-5.500 5.500-2.500-2.500 5.500-5.500-5.500-5.500z',
} as const;
export type NoticeIcon = keyof typeof NOTICES;

/** Why someone is not in the room, on one big card that turns up, and what they can do about it. */
export function Notice({ icon, text, children }: { icon: NoticeIcon; text: string; children: ReactNode }) {
  return (
    <Page className="notice-page">
      <div className="big-card" aria-hidden="true"><i /><b className={icon === 'door' ? 'red' : undefined}><svg viewBox="0 0 48 48"><path fill="currentColor" fillRule="evenodd" d={NOTICES[icon]} /></svg></b></div>
      <p className="notice" role="alert">{text}</p>
      <div className="panel">{children}</div>
    </Page>
  );
}
