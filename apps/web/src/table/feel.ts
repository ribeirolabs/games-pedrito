import type { Card } from '@pedrito/rules';
import { paintFace, wipeFace, type Marks } from './art.ts';

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FEEL = calm ? { k: 170, d: 26, tilt: 0 } : { k: 330, d: 25, tilt: 1 };
export const clamp = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));

/** Where a card should be. `w`: its width on the table. */
export interface Target { x: number; y: number; w: number; rot: number; up: boolean; z: number; /** Glides there, for cards that come closer to be looked at. */ slow?: boolean }
export interface Place { x: number; y: number; w: number }

type Spring = 'x' | 'y' | 'w' | 'rot' | 'flip' | 'bump';
const SPRINGS: readonly Spring[] = ['x', 'y', 'w', 'rot', 'flip', 'bump'];

/** The part of a trade in which the cards only rise. */
const RISE = .3;

/** One card on the table. Springs carry it to `to`, whatever it was doing. */
export class Body {
  readonly el = document.createElement('button');
  private readonly shadow: HTMLElement;
  private readonly face: HTMLElement;
  private readonly v: Record<Spring, number> = { x: 0, y: 0, w: 0, rot: 0, flip: 0, bump: 0 };
  x: number; y: number; w: number;
  rot = 0; flip = 0; bump = 0;
  to: Target | null = null;
  /** Null when this device does not know it. */
  card: Card | null = null;
  /** Face up, as far as the server is concerned. */
  shown = false;
  /** Not turned up yet, or turned down early by the player. */
  held = false;
  /** Everyone sees it: a wrong quick discard. */
  wrong = false;
  tilt = (Math.random() - .5) * 13;
  /** Stays where it is until this time, then makes `sound`. */
  hold = 0;
  sound: (() => void) | null = null;
  private wipe = 0;
  /** A trade: it rises where it is, and only then goes over, in its own time. The springs wait. */
  private flight: { x: number; y: number; w: number; from: number; time: number; bend: number; landed: () => void } | null = null;
  private z = -1;
  private lifted = -1;

  constructor(at: Place) {
    ({ x: this.x, y: this.y, w: this.w } = at);
    this.el.type = 'button';
    this.el.className = 'card';
    this.el.innerHTML = '<span class="shadow"></span><span class="glow"></span><span class="back"></span><span class="face"></span>';
    this.shadow = this.el.firstElementChild as HTMLElement;
    this.face = this.el.lastElementChild as HTMLElement;
  }

  show(card: Card, marks: Marks): void {
    this.wipe = 0;
    this.shown = true;
    if (this.card !== card) paintFace(this.face, this.card = card, marks);
  }
  /** The face is wiped once it has turned away. */
  hide(now: number): void {
    if (this.shown || this.card) this.wipe ||= now + 600;
    this.shown = this.held = this.wrong = false;
  }
  fly(from: number, time: number, bend: number, landed: () => void): void { this.hold = 0; this.flight = { x: this.x, y: this.y, w: this.w, from, time, bend, landed }; }
  get flying(): boolean { return !!this.flight; }
  kick(by: number): void { this.v.bump += by; }
  jump(): void { const t = this.to; if (t) Object.assign(this, { x: t.x, y: t.y, w: t.w, rot: t.rot, flip: t.up ? 180 : 0 }); }

  step(dt: number, now: number): void {
    const t = this.to;
    if (!t) return;
    if (this.hold) { if (now < this.hold) return; this.hold = 0; this.sound?.(); this.sound = null; }
    const f = this.flight;
    if (f) {
      const p = clamp((now - f.from) / f.time, 0, 1), up = Math.min(1, p / .16), q = clamp((p - RISE) / (1 - RISE), 0, 1), e = q * q * (3 - 2 * q), high = Math.sin(Math.PI * e) * f.bend;
      // Each to its own left, so that the two pass each other apart.
      this.x = f.x + (t.x - f.x) * e + (t.y - f.y) * high;
      this.y = f.y + (t.y - f.y) * e - (t.x - f.x) * high;
      this.w = (f.w + (t.w - f.w) * e) * (1 + .16 * up * (1 - e)) + 24 * Math.sin(Math.PI * e);
      this.rot = q ? Math.sin(Math.PI * 2 * e) * 7 : Math.sin(p * 70) * 5 * (1 - p / RISE);
      if (p === 1) { this.flight = null; this.rest(); f.landed(); }
    }
    const { k, d, tilt } = FEEL, glide = t.slow && !calm, move = glide ? 95 : k, brake = glide ? 19.5 : d;
    const go = (s: Spring, to: number, kk: number, dd: number) => { this.v[s] += ((to - this[s]) * kk - this.v[s] * dd) * dt; this[s] += this.v[s] * dt; };
    if (!f) {
      go('x', t.x, move, brake); go('y', t.y, move, brake); go('w', t.w, move, brake);
      go('rot', t.rot + clamp(this.v.x * .014, -24, 24) * tilt, k * .8, d * .8);
    }
    go('flip', t.up ? 180 : 0, 190, 21); go('bump', 0, 260, 15);
    if (this.wipe && now > this.wipe) { this.wipe = 0; this.card = null; wipeFace(this.face); }
  }

  /** Nothing to draw: at rest, and drawn there already. */
  private still = '';
  draw(): void {
    const { v, el } = this, speed = Math.hypot(v.x, v.y);
    const lift = Math.min(.24, speed / 7000) + Math.abs(Math.sin(this.flip * Math.PI / 180)) * .13 + this.bump;
    const transform = `translate3d(${this.x.toFixed(1)}px,${(this.y - lift * 34).toFixed(1)}px,0) perspective(900px) rotateX(${(clamp(-v.y * .008, -16, 16) * FEEL.tilt).toFixed(1)}deg) rotateZ(${this.rot.toFixed(1)}deg) rotateY(${this.flip.toFixed(1)}deg) scale(${(this.w / 120 * (1 + lift)).toFixed(3)})`;
    if (transform !== this.still) el.style.transform = this.still = transform;
    const z = (this.to?.z ?? 1) + (this.flight || speed > 60 || Math.abs(v.flip) > 60 ? 300 : 0);
    if (z !== this.z) el.style.zIndex = String(this.z = z);
    const l = Math.round(lift * 100);
    if (l !== this.lifted) { this.lifted = l; this.shadow.style.transform = `translate(${l * .25}px,${5 + l * 1.5}px)`; this.shadow.style.opacity = String(.42 - l * .006); }
  }
  /** Stops it dead. */
  rest(): void { for (const s of SPRINGS) this.v[s] = 0; }
}

interface Bit { kind: 'spark' | 'ring' | 'paper'; x: number; y: number; vx: number; vy: number; color: string; size: number; life: number; full: number; angle: number }

/** Sparks, rings and confetti, on one canvas over the table. */
export class Effects {
  private bits: Bit[] = [];
  private readonly pen: CanvasRenderingContext2D;
  private dirty = false;
  private width = 0; private height = 0;
  constructor(private readonly canvas: HTMLCanvasElement) { this.pen = canvas.getContext('2d')!; }

  resize(w: number, h: number): void {
    const ratio = Math.min(2, devicePixelRatio || 1);
    Object.assign(this.canvas, { width: w * ratio, height: h * ratio });
    this.pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.width = w; this.height = h;
  }
  private add(bit: Partial<Bit> & Pick<Bit, 'kind' | 'x' | 'y' | 'color' | 'life' | 'full'>): void { this.bits.push({ vx: 0, vy: 0, size: 2, angle: 0, ...bit }); }
  sparks(x: number, y: number, count: number, colors: readonly string[] = ['#fff6d5', '#ffd466', '#ff9d2e'], power = 420): void {
    for (let i = 0; i < count * (calm ? .2 : 1); i++) {
      const a = Math.random() * 6.283, v = power * (.25 + Math.random());
      this.add({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, color: colors[i % colors.length]!, size: 1.5 + Math.random() * 2.5, life: .35 + Math.random() * .5, full: .85 });
    }
  }
  ring(x: number, y: number, color: string, size = 170): void { this.add({ kind: 'ring', x, y, color, size, life: .5, full: .5 }); }
  confetti(): void {
    const colors = ['#ffd466', '#f0283c', '#ffffff', '#35d6a4', '#2f8bff'], { width: w, height: h } = this;
    for (let i = 0; i < (calm ? 30 : 170); i++) this.add({ kind: 'paper', x: w / 2 + (Math.random() - .5) * w * .5, y: h * .3, vx: (Math.random() - .5) * 900, vy: -Math.random() * 800, color: colors[i % 5]!, size: 5 + Math.random() * 6, life: 2.4 + Math.random(), full: 3, angle: Math.random() * 6 });
  }

  draw(dt: number): void {
    const { pen } = this;
    if (this.dirty) pen.clearRect(0, 0, this.width, this.height);
    this.dirty = this.bits.length > 0;
    this.bits = this.bits.filter((b) => (b.life -= dt) > 0);
    for (const b of this.bits) {
      const left = b.life / b.full;
      pen.globalAlpha = Math.min(1, left * 1.6);
      pen.strokeStyle = pen.fillStyle = b.color;
      if (b.kind === 'ring') { pen.lineWidth = 9 * left; pen.beginPath(); pen.arc(b.x, b.y, 30 + b.size * (1 - left ** 3), 0, 7); pen.stroke(); continue; }
      const { x, y } = b;
      b.vy += (b.kind === 'paper' ? 700 : 500) * dt;
      if (b.kind === 'paper') { b.vx *= 1 - 1.6 * dt; b.vy = Math.min(b.vy, 210); b.angle += dt * 7; }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.kind === 'paper') { pen.save(); pen.translate(b.x, b.y); pen.rotate(b.angle); pen.scale(1, Math.cos(b.angle * 1.7)); pen.fillRect(-b.size / 2, -b.size / 3, b.size, b.size * .66); pen.restore(); }
      else { pen.lineWidth = b.size; pen.lineCap = 'round'; pen.beginPath(); pen.moveTo(x - b.vx * .012, y - b.vy * .012); pen.lineTo(b.x, b.y); pen.stroke(); }
    }
    pen.globalAlpha = 1;
  }
}
