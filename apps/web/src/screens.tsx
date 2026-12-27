import { useEffect, useRef, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, type Card } from '@pedrito/rules';
import { drawBack, drawFelt, paintFace, SYMBOLS } from './table/art.ts';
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

/** Everything that is not the table, on the same felt. */
export function Page({ className = '', children }: { className?: string; children: ReactNode }) {
  drawOnce();
  return (
    <main className={`page ${className}`}>
      <svg className="symbols" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SYMBOLS }} />
      {children}
    </main>
  );
}

/** Everyone's poker chip, in the lobby. */
export const CHIPS = ['#e0273c', '#2476e0', '#7a45d6', '#e58a1c', '#14161c'];

/** null: face down. */
const HAND: readonly (Card | null)[] = [null, 'Qs', '7h', null];

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className={`logo${small ? ' small' : ''}`}>
      <div className="fan" aria-hidden="true">{HAND.map((card, i) => <PaperCard key={i} card={card} />)}</div>
      <h1>Pedrito</h1>
    </div>
  );
}

function PaperCard({ card }: { card: Card | null }) {
  const face = useRef<HTMLSpanElement>(null);
  useEffect(() => { if (card) paintFace(face.current!, card, DEFAULT_SETTINGS); }, [card]);
  return <span className="card"><span className="shadow" />{card ? <span ref={face} className="face" /> : <span className="back" />}</span>;
}

/** The code of the room, one card for each letter. */
export function CodeCards({ code }: { code: string }) {
  return <p className="tiles" aria-label={`Código ${[...code].join(' ')}`}>{[...code].map((letter, i) => <span key={i} aria-hidden="true">{letter}</span>)}</p>;
}
