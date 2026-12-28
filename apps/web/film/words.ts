/** What lies over the game in the films: the band with the words, and the last picture. */
import { drawFelt } from '../src/table/art.ts';
import '@fontsource-variable/rubik/index.css';
import '@fontsource-variable/rubik/wght-italic.css';
import verso from '../../../design/site/peca-verso.png';
import nove from '../../../design/site/peca-nove.png';
import dama from '../../../design/site/peca-dama.png';

await Promise.all(["italic 900 84px 'Rubik Variable'", "800 66px 'Rubik Variable'", "600 46px 'Rubik Variable'"].map((f) => document.fonts.load(f, 'Pedrito ção')));
document.documentElement.style.setProperty('--grain', drawFelt());
const at = (id: string) => document.getElementById(id)!, words = at('words'), card = at('card'), images = [...card.querySelectorAll('img')], name = card.querySelector<HTMLElement>('.name')!;
[verso, nove, dama].forEach((src, i) => { images[i]!.src = src; });
await Promise.all(images.map((i) => i.decode()));
/** Past the end and back. */
const over = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2);
const PLACES = [[215, 470, -20, -500, 200], [850, 420, 15, 1500, 100], [800, 1180, 12, 1500, 1500]] as const;

/** `t`: seconds since these words, or the card, came. `lit`: which word is being said. */
export function paint(text: string | null, t: number, lit = -1): void {
  card.style.display = text === null ? '' : 'none';
  if (text === null) {
    PLACES.forEach(([x, y, turn, x0, y0], i) => { const k = over((t - 0.1 - i * 0.07) / 0.4), e = images[i]!; e.style.left = `${x0 + (x - x0) * k}px`; e.style.top = `${y0 + (y - y0) * k}px`; e.style.transform = `rotate(${turn + (1 - k) * 60 + Math.sin(t * 1.6 + i) * 1.5}deg)`; });
    name.style.transform = `translate(-50%,-50%) rotate(-6deg) scale(${1 + 1.6 * (1 - Math.min(1, t / 0.16)) ** 2 + 0.012 * Math.max(0, t - 0.16)})`;
    for (const [id, from] of [['url', 0.45], ['free', 0.65]] as const) { const k = over((t - from) / 0.3); at(id).style.opacity = String(Math.min(1, k)); at(id).style.transform = `scale(${0.6 + 0.4 * k})`; }
    return;
  }
  words.className = lit >= -1 && text.length > 34 ? 'small' : '';
  let i = 0;
  words.innerHTML = text.replace(/[^\s*]+|\*[^*]+\*/g, (w) => (w.startsWith('*') ? `<i>${w.slice(1, -1)}</i>` : i++ === lit ? `<i>${w}</i>` : w));
  const k = Math.min(1, t / 0.13);
  words.style.transform = `scale(${1.45 - 0.45 * k * (2 - k)})`;
  words.style.opacity = String(Math.min(1, 0.25 + k));
}
Object.assign(window, { paint });
