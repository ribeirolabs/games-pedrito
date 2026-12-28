import { rankOf, type Card, type Settings } from '@pedrito/rules';

/** Suits, and what the 7, 8 and 9 do. The last three are in design/mesa/icones: see ICONS.md. */
export const SYMBOLS = `<symbol id="card-s" viewBox="0 0 100 100"><path d="M50 4C43 22 10 38 10 63c0 13 10 21 21 21 6 0 11-2 15-7-1 9-5 15-12 19h32c-7-4-11-10-12-19 4 5 9 7 15 7 11 0 21-8 21-21C90 38 57 22 50 4z"/></symbol><symbol id="card-h" viewBox="0 0 100 100"><path d="M50 94C38 78 7 58 7 33 7 18 18 8 30 8c9 0 16 5 20 14C54 13 61 8 70 8c12 0 23 10 23 25 0 25-31 45-43 61z"/></symbol><symbol id="card-d" viewBox="0 0 100 100"><path d="M50 3c9 17 20 32 35 47-15 15-26 30-35 47-9-17-20-32-35-47C30 35 41 20 50 3z"/></symbol><symbol id="card-c" viewBox="0 0 100 100"><path d="M50 5a21 21 0 0 0-17 33 22 22 0 1 0 12 37c0 9-4 16-11 21h32c-7-5-11-12-11-21a22 22 0 1 0 12-37A21 21 0 0 0 50 5z"/></symbol><symbol id="card-i7" viewBox="0 0 48 48"><path fill="currentColor" fill-rule="evenodd" d="M14 3h20a5 5 0 0 1 5 5v32a5 5 0 0 1-5 5H14a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5zM12.5 24C16 17.500 20 15.500 24 15.500S32 17.500 35.500 24C32 30.500 28 32.500 24 32.500S16 30.500 12.500 24zM24 19.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9z"/></symbol><symbol id="card-i8" viewBox="0 0 48 48"><path fill="currentColor" fill-rule="evenodd" d="M14.500 2.500a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM18.500 21.500V45H5a3 3 0 0 1-3-3v-6.500a14 14 0 0 1 14-14zM25.500 15H42a4.500 4.500 0 0 1 4.500 4.500v22A4.500 4.500 0 0 1 42 46H25.500a4.500 4.500 0 0 1-4.500-4.500v-22a4.500 4.500 0 0 1 4.500-4.500zM25.500 18.500a1 1 0 0 0-1 1v22a1 1 0 0 0 1 1H42a1 1 0 0 0 1-1v-22a1 1 0 0 0-1-1zM26 30.500C28.500 26.500 31 25 33.750 25S39 26.500 41.500 30.500C39 34.500 36.500 36 33.750 36S28.500 34.500 26 30.500zM33.750 28a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z"/></symbol><symbol id="card-i9" viewBox="0 0 48 48"><path fill="currentColor" fill-rule="evenodd" d="M6.500 2.500h12A4.500 4.500 0 0 1 23 7v19a4.500 4.500 0 0 1-4.500 4.500h-12A4.500 4.500 0 0 1 2 26V7a4.500 4.500 0 0 1 4.500-4.500zM29.500 17.500h12A4.500 4.500 0 0 1 46 22v19a4.500 4.500 0 0 1-4.500 4.500h-12A4.500 4.500 0 0 1 25 41V22a4.500 4.500 0 0 1 4.500-4.500zM29.500 21a1 1 0 0 0-1 1v19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V22a1 1 0 0 0-1-1zM26 2.500h4.500a7 7 0 0 1 7 6.500H42l-6.500 6L29 9h4.500a3 3 0 0 0-3-2.500H26zM22 45.500h-4.500a7 7 0 0 1-7-6.500H6l6.500-6 6.500 6h-4.500a3 3 0 0 0 3 2.500H22z"/></symbol>`;

/** Two colours only, like a real pack. The shapes tell the suits apart. */
const COLOR: Record<string, string> = { s: '#14161c', h: '#dd1530', d: '#dd1530', c: '#14161c' };
const SUIT: Record<string, string> = { s: 'espadas', h: 'copas', d: 'ouros', c: 'paus' };
const RANK: Record<string, string> = { A: 'ás', T: '10', J: 'valete', Q: 'dama', K: 'rei' };
export const cardName = (card: Card): string => `${RANK[rankOf(card)] ?? rankOf(card)} de ${SUIT[card[1]!]}`;

const use = (id: string, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#card-${id}"/></svg>`;
export const powerIcon = (power: string): string => use(`i${power}`);

/** For whoever wins the match. */
export const CROWN = `<svg viewBox="0 0 120 92" aria-hidden="true"><defs><linearGradient id="crown-gold" x2="0" y2="1"><stop offset=".1" stop-color="#fff3c0"/><stop offset=".5" stop-color="#ffc93f"/><stop offset=".55" stop-color="#f29a1f"/><stop offset="1" stop-color="#ffd466"/></linearGradient></defs><path d="M14 84 5 31a4 4 0 0 1 6.500-3.600L33 44 56 9a5 5 0 0 1 8 0l23 35 21.500-16.600A4 4 0 0 1 115 31l-9 53a5 5 0 0 1-5 4H19a5 5 0 0 1-5-4z" fill="#8f1020" transform="translate(0 4)"/><path d="M14 80 5 27a4 4 0 0 1 6.500-3.600L33 40 56 5a5 5 0 0 1 8 0l23 35 21.500-16.600A4 4 0 0 1 115 27l-9 53a5 5 0 0 1-5 4H19a5 5 0 0 1-5-4z" fill="url(#crown-gold)"/><path d="M13 66h94l-2 11H15z" fill="#b5651060"/><circle cx="60" cy="50" r="8.500" fill="#e01f38" stroke="#fff3c0" stroke-width="2.500"/><circle cx="33" cy="56" r="5" fill="#0b8a74" stroke="#fff3c0" stroke-width="2"/><circle cx="87" cy="56" r="5" fill="#0b8a74" stroke="#fff3c0" stroke-width="2"/></svg>`;

/** The rules that a card shows: what it does, or that it is worth 0. */
export type Marks = Pick<Settings, 'powers' | 'queen'>;

/** So that no card stays in the page after it is turned down. */
export function wipeFace(face: HTMLElement): void { face.className = 'face'; face.replaceChildren(); }

export function paintFace(face: HTMLElement, card: Card, marks: Marks): void {
  const rank = rankOf(card), suit = card[1]!, power = marks.powers > 0 && '789'.includes(rank);
  const zero = marks.queen > 0 && card === 'Qs';
  face.className = `face${rank === 'T' ? ' ten' : power || zero ? ' power' : ''}`;
  face.style.setProperty('--c', COLOR[suit] ?? '#fff');
  face.innerHTML = `<b>${rank === 'T' ? 10 : rank}</b>${use(suit, 'small')}${power ? `<i>${powerIcon(rank)}</i>` : zero ? '<i>0</i>' : use(suit, 'big')}`;
}

const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  return [c, c.getContext('2d')!];
};

/** The back of every card, as a CSS image. */
export function drawBack(): string {
  const w = 360, h = 504, [c, x] = canvas(w, h);
  const red = x.createRadialGradient(w / 2, h * .4, 20, w / 2, h / 2, h * .62);
  red.addColorStop(0, '#e2243c'); red.addColorStop(.6, '#a90f26'); red.addColorStop(1, '#5e0614');
  const gold = x.createLinearGradient(0, 0, w, h);
  ['#fff0b8', '#d99a35', '#ffe6a0', '#b87420', '#ffefb5'].forEach((v, i) => gold.addColorStop(i / 4, v));
  const box = (inset: number, radius: number) => { x.beginPath(); x.roundRect(inset, inset, w - 2 * inset, h - 2 * inset, radius); };
  const circle = (r: number) => { x.beginPath(); x.arc(0, 0, r, 0, 7); };
  x.fillStyle = '#fbf6ee'; x.fillRect(0, 0, w, h);
  x.fillStyle = red; box(17, 20); x.fill();
  x.save(); x.clip(); x.translate(w / 2, h / 2); x.strokeStyle = gold; x.lineWidth = 1.3;
  for (const [radius, waves, depth, alpha] of [[205, 18, 34, .34], [150, 14, 30, .5], [98, 12, 22, .75]] as const) {
    x.globalAlpha = alpha;
    for (let k = 0; k < 7; k++) {
      x.beginPath();
      for (let i = 0; i <= 360; i++) { const t = i * Math.PI / 180, r = radius + depth * Math.sin(waves * t + k * Math.PI * 2 / 7); x.lineTo(Math.cos(t) * r * .82, Math.sin(t) * r * 1.12); }
      x.stroke();
    }
  }
  x.restore(); x.strokeStyle = gold; x.lineWidth = 4; box(28, 13); x.stroke();
  x.translate(w / 2, h / 2); x.fillStyle = '#7b0819'; circle(66); x.fill(); x.lineWidth = 5; x.stroke(); x.lineWidth = 1.5; circle(56); x.stroke();
  x.fillStyle = gold; x.font = "italic 900 92px 'Rubik Variable', sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('P', -5, 6);
  return `url(${c.toDataURL()})`;
}

/** The grain of the felt, as a CSS image that repeats. */
export function drawFelt(): string {
  const n = 220, [c, x] = canvas(n, n), grain = x.createImageData(n, n);
  for (let i = 0; i < grain.data.length; i += 4) { const v = Math.random() * 255; grain.data.set([v, v, v, 20], i); }
  x.putImageData(grain, 0, 0); x.globalAlpha = .07;
  for (let i = 0; i < 700; i++) {
    const a = Math.random() * 7, u = Math.random() * n, v = Math.random() * n;
    x.strokeStyle = i % 2 ? '#fff' : '#000'; x.beginPath(); x.moveTo(u, v); x.lineTo(u + Math.cos(a) * 7, v + Math.sin(a) * 7); x.stroke();
  }
  return `url(${c.toDataURL()})`;
}
