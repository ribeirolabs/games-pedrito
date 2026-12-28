/** Pictures for links and for the site: 1200 × 630. `pnpm exec vite art`, then /#a (the link, public/social.jpg), #b, #c or #d. */
import { drawBack, drawFelt, paintFace, SYMBOLS } from '../src/table/art.ts';
import '@fontsource-variable/rubik/index.css';
import '@fontsource-variable/rubik/wght-italic.css';
import '../src/styles.css';
import '../src/table/table.css';
await Promise.all([document.fonts.load("italic 900 90px 'Rubik Variable'"), document.fonts.load("800 90px 'Rubik Variable'")]);
document.documentElement.style.setProperty('--grain', drawFelt());
document.documentElement.style.setProperty('--back', drawBack());
document.body.insertAdjacentHTML('beforeend', `<svg style="display:none">${SYMBOLS}</svg>`);
const T = document.getElementById('t')!;
const el = (cls: string, css = '', html = '', to: Element = T) => { const e = document.createElement('div'); e.className = cls; e.style.cssText = css; e.innerHTML = html; to.append(e); return e; };
const world = () => el('w');
interface At { x: number; y: number; z?: number; s?: number; rx?: number; ry?: number; r?: number; blur?: number; dim?: number; glow?: boolean; lift?: number }
/** `z` moves it to the camera. A null card is face down. */
function card(w: Element, name: string | null, a: At) {
  const e = el(`card${a.glow ? ' pick' : ''}`, '', '<span class="shadow"></span><span class="back"></span><span class="face"></span><span class="glow"></span>', w);
  if (name) paintFace(e.querySelector('.face')!, name as never, { powers: 1, queen: 1 } as never);
  const sh = e.querySelector<HTMLElement>('.shadow')!, l = a.lift ?? 5; sh.style.transform = `translate(${-l * .4}px,${l}px)${name ? ' rotateY(180deg)' : ''}`; sh.style.filter = `blur(${l * .8 + 2}px)`;
  const Z = 3; e.style.setProperty('zoom', String(Z));
  e.style.transform = `translate3d(${a.x / Z}px,${a.y / Z}px,${(a.z ?? 0) / Z}px) rotateZ(${a.r ?? 0}deg) rotateX(${a.rx ?? 0}deg) rotateY(${(a.ry ?? 0) + (name ? 180 : 0)}deg) scale(${(a.s ?? 1) / Z})`;
  if (!name) e.querySelector<HTMLElement>('.face')!.style.display = 'none'; else e.querySelector<HTMLElement>('.back')!.style.display = 'none';
  if (a.blur || a.dim) e.style.filter = `${a.blur ? `blur(${a.blur}px)` : ''} ${a.dim ? `brightness(${a.dim})` : ''}`;
  return e;
}
const logo = (x: number, y: number, size: number) => el('logo1', `left:${x}px;top:${y}px;font-size:${size}px`, 'Pedrito');
const felt = (light: string) => { el('felt1'); el('lit', `background:${light}`); };
function paint(draw: (x: CanvasRenderingContext2D) => void) { const c = document.createElement('canvas'); c.width = 2400; c.height = 1260; T.append(c); const x = c.getContext('2d')!; x.scale(2, 2); draw(x); }
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
/** Light that goes out from a point. */
const rays = (cx: number, cy: number, n: number, a: string, b = 1500) => paint((x) => { x.translate(cx, cy); for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, d = Math.PI / n * (.35 + rnd() * .4), g = x.createRadialGradient(0, 0, 40, 0, 0, b * .55); g.addColorStop(0, a); g.addColorStop(1, '#0000'); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(t - d) * b, Math.sin(t - d) * b); x.lineTo(Math.cos(t + d) * b, Math.sin(t + d) * b); x.fill(); } });
const sparks = (cx: number, cy: number, n: number, r0: number, r1: number) => paint((x) => { x.translate(cx, cy); x.lineCap = 'round'; for (let i = 0; i < n; i++) { const t = rnd() * 7, r = r0 + rnd() * (r1 - r0), l = 8 + rnd() * 34; x.strokeStyle = ['#ffd466', '#fff3c9', '#ff9d2e', '#fff'][i % 4]!; x.shadowColor = '#ff9d2e'; x.shadowBlur = 12; x.lineWidth = 2 + rnd() * 4; x.beginPath(); x.moveTo(Math.cos(t) * r, Math.sin(t) * r * .8); x.lineTo(Math.cos(t) * (r + l), Math.sin(t) * (r + l) * .8); x.stroke(); } });

/** The red of the backs, between two lines of gold, from side to side behind the name. */
const band = (y: number, h: number, tilt: number) => el('band', `top:${y - h / 2}px;height:${h}px;transform:rotate(${tilt}deg)`);

const SCENES: Record<string, () => void> = {
  a() {
    felt('radial-gradient(60% 90% at 28% 50%,#7dffd155,#0000 75%),radial-gradient(90% 110% at 45% 50%,#0000 45%,#00100dcc)');
    band(330, 300, -6);
    const w = world();
    el('phone', 'left:640px;top:-175px;transform:rotateZ(8deg) rotateY(-20deg) rotateX(10deg) scale(1.0)', '<img src="./mesa.jpg">', w);
    card(w, 'Qs', { x: 655, y: 470, z: 260, s: .95, r: -20, ry: 22, rx: 8, lift: 30 });
    card(w, null, { x: 1035, y: 120, z: 200, s: .95, r: 24, ry: -28, rx: 14, lift: 26 });
    card(w, '8d', { x: 1010, y: 470, z: 330, s: .95, r: 14, ry: -24, rx: -10, lift: 30 });
    ['As', 'Kh', '7c', '9d'].forEach((c, i) => card(w, c, { x: 170 + i * 88, y: 170 + Math.abs(i - 1.5) * 7, s: .66, r: -12 + (i - 1.5) * 6 }));
    logo(312, 345, 150);
  },
  b() {
    el('lit', 'background:radial-gradient(circle at 50% 50%,#ff4a58,#c9142c 32%,#7d0719 68%,#3a020b)');
    rays(600, 315, 22, '#ffd46670');
    const w = world();
    const L: [string | null, At][] = [
      [null, { x: 330, y: 95, z: -300, s: 1.1, r: -30, ry: 30, rx: 25, dim: .8 }], ['5s', { x: 820, y: 70, z: -260, s: 1.1, r: 16, ry: -30, rx: 20, dim: .85 }],
      ['Js', { x: 560, y: 80, z: -120, s: 1.1, r: -8, rx: 28 }], [null, { x: 700, y: 560, z: -200, s: 1.1, r: 14, rx: -30, dim: .85 }],
      ['Kh', { x: 165, y: 215, z: 60, s: 1.15, r: -24, ry: 32, rx: 6 }], ['9h', { x: 1030, y: 300, z: 90, s: 1.2, r: 20, ry: -30, rx: 8 }],
      ['8c', { x: 470, y: 540, z: 60, s: 1.1, r: 12, ry: 22, rx: -24 }], ['Qs', { x: 880, y: 520, z: 130, s: 1.15, r: -14, ry: -24, rx: -18 }],
      ['7d', { x: 245, y: 500, z: 380, s: 1, r: -34, ry: 26, rx: -20, blur: 1.5 }], [null, { x: 985, y: 130, z: 380, s: 1, r: 38, ry: -30, rx: 26, blur: 2 }],
    ];
    L.forEach(([c, a]) => card(w, c, { lift: 22, ...a }));
    el('lit', 'background:radial-gradient(48% 34% at 50% 50%,#3a020bbb,#0000)');
    logo(600, 318, 215);
  },
  c() {
    felt('radial-gradient(45% 70% at 67% 50%,#9dffdc66,#0000 80%),radial-gradient(85% 110% at 62% 50%,#0000 40%,#00100dd9)');
    rays(805, 315, 26, '#ffe08a42');
    const w = world();
    card(w, 'Kd', { x: 800, y: 330, z: -40, s: 1.9, r: 14, rx: 22 }); card(w, '7s', { x: 800, y: 325, z: -20, s: 1.95, r: -9, rx: 22 });
    sparks(805, 320, 70, 215, 420);
    const w2 = world();
    card(w2, null, { x: 1130, y: 110, z: 60, s: 1.25, r: 32, rx: 30, ry: -24, lift: 24 }); card(w2, null, { x: 1115, y: 540, z: 120, s: 1.25, r: -22, rx: -24, ry: -26, lift: 24 });
    card(w2, '7h', { x: 800, y: 285, z: 330, s: 1.65, r: 9, rx: 20, ry: -14, lift: 38 });
    el('tag', 'left:810px;top:560px;font-size:56px', 'Descarte rápido!');
    logo(292, 300, 138);
  },
  d() {
    felt('radial-gradient(38% 75% at 74% 42%,#ffe9a8b0,#ffd46640 45%,#0000 85%),radial-gradient(80% 110% at 66% 45%,#0000 30%,#000c0ae0)');
    const w = world();
    const P = [[765, 165], [1010, 165], [765, 470], [1010, 470]] as const;
    P.forEach(([x, y], i) => i !== 1 && card(w, null, { x, y, s: 1.72, r: [-3, 0, 2, -2][i]!, rx: 14, lift: 8 }));
    card(w, '9h', { x: 962, y: 205, z: 230, s: 1.5, r: 9, ry: 34, rx: 6, lift: 34, glow: true });
    logo(305, 315, 148);
  },
};
SCENES[location.hash.slice(1)]!(); document.body.dataset.ok = '1';
