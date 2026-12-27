/* Protótipo de sensação: uma rodada contra o computador, só no navegador. As regras de verdade estão em packages/rules. */
const $ = (id) => document.getElementById(id), game = $('game');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FEEL = calm ? { k: 170, d: 26, shake: 0, bits: .2, tilt: 0 } : { k: 330, d: 25, shake: 1, bits: 1, tilt: 1 };
const NAMES = ['Você', 'Bia', 'Bernardo', 'Vó Lu', 'Rafa'], COLOR = { s: '#14161c', h: '#dd1530', d: '#dd1530', c: '#14161c' };
const SUIT = { s: 'espadas', h: 'copas', d: 'ouros', c: 'paus' }, RANKS = 'A23456789TJQK';
const RN = { A: 'ás', T: '10', J: 'valete', Q: 'dama', K: 'rei', X: 'curinga' };
/** Lugares fixos da mão, coluna e linha: as 4 primeiras em 2×2 no meio, as extras dos lados. */
const SPOT = [[1, 0], [2, 0], [1, 1], [2, 1], [3, 0], [3, 1], [0, 0], [0, 1]];
/** O que fazem as cartas especiais: anúncio, o que dizer com ela na mão e o botão de desistir. */
const POWER = { 7: ['Veja uma carta sua', 'ver uma carta sua', 'Não quero ver'], 8: ['Veja a carta de alguém', 'ver a carta de alguém', 'Não quero ver'], 9: ['Troque uma carta com alguém', 'trocar uma carta com alguém', 'Não quero trocar'] };
const rnd = (n) => Math.floor(Math.random() * n), pick = (a) => a[rnd(a.length)], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const points = (c) => (c.r === 'X' ? 0 : c.r === 'K' ? ('hd'.includes(c.s) ? 0 : 13) : RANKS.indexOf(c.r) + 1);
const cfg = { players: 5 };
let G = null, run = 0, L = {}, W = 0, H = 0, totals = [31, 24, 58, 12, 47];

/* ── verso e feltro, desenhados uma vez ── */
function paintBack() {
  const c = document.createElement('canvas'), w = c.width = 360, h = c.height = 504, x = c.getContext('2d');
  const g = x.createRadialGradient(w / 2, h * .4, 20, w / 2, h / 2, h * .62); g.addColorStop(0, '#e2243c'); g.addColorStop(.6, '#a90f26'); g.addColorStop(1, '#5e0614');
  x.fillStyle = '#fbf6ee'; x.fillRect(0, 0, w, h); x.fillStyle = g; x.beginPath(); x.roundRect(17, 17, w - 34, h - 34, 20); x.fill(); x.save(); x.clip();
  const gold = x.createLinearGradient(0, 0, w, h); ['#fff0b8', '#d99a35', '#ffe6a0', '#b87420', '#ffefb5'].forEach((v, i) => gold.addColorStop(i / 4, v));
  x.strokeStyle = gold; x.translate(w / 2, h / 2);
  for (const [R, n, a, o] of [[205, 18, 34, .34], [150, 14, 30, .5], [98, 12, 22, .75]]) { x.globalAlpha = o; x.lineWidth = 1.3; for (let k = 0; k < 7; k++) { x.beginPath(); for (let i = 0; i <= 360; i++) { const t = i * Math.PI / 180, r = R + a * Math.sin(n * t + k * Math.PI * 2 / 7); x.lineTo(Math.cos(t) * r * .82, Math.sin(t) * r * 1.12); } x.stroke(); } }
  x.globalAlpha = 1; x.restore(); x.strokeStyle = gold; x.lineWidth = 4; x.beginPath(); x.roundRect(28, 28, w - 56, h - 56, 13); x.stroke();
  x.save(); x.translate(w / 2, h / 2); x.fillStyle = '#7b0819'; x.beginPath(); x.arc(0, 0, 66, 0, 7); x.fill(); x.lineWidth = 5; x.stroke(); x.lineWidth = 1.5; x.beginPath(); x.arc(0, 0, 56, 0, 7); x.stroke();
  x.fillStyle = gold; x.font = 'italic 900 92px Rubik, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('P', -5, 6); x.restore();
  game.style.setProperty('--back', `url(${c.toDataURL()})`);
}
function paintFelt() {
  const c = document.createElement('canvas'), n = c.width = c.height = 220, x = c.getContext('2d'), d = x.createImageData(n, n);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 20; }
  x.putImageData(d, 0, 0); x.globalAlpha = .07;
  for (let i = 0; i < 700; i++) { x.strokeStyle = i % 2 ? '#fff' : '#000'; const a = Math.random() * 7, u = rnd(n), v = rnd(n); x.beginPath(); x.moveTo(u, v); x.lineTo(u + Math.cos(a) * 7, v + Math.sin(a) * 7); x.stroke(); }
  $('felt').style.backgroundImage = `url(${c.toDataURL()})`; $('felt').style.backgroundSize = '110px';
}

/* ── cartas com mola ── */
let cid = 0;
function make(code, at) {
  const [r, s] = code, el = document.createElement('div'), c = { id: ++cid, r, s, el, v: {}, t: null, hold: 0, x: at.x, y: at.y, w: at.w, rot: 0, flip: at.up ? 180 : 0, vx: 0, vy: 0, vw: 0, vr: 0, vf: 0, bump: 0, vb: 0 };
  el.className = 'card'; el.innerHTML = '<div class="sh"></div><div class="glow"></div><div class="f back"></div><div class="f face"></div>';
  const f = el.lastChild; f.style.setProperty('--c', COLOR[s] ?? '#fff');
  if (r === 'X') { f.classList.add('joker'); f.innerHTML = '<i>★</i><em>Curinga</em>'; }
  else { if (r === 'T') f.classList.add('ten'); if (POWER[r]) f.classList.add('power'); f.innerHTML = `<b>${r === 'T' ? 10 : r}</b><svg class="z"><use href="#${s}"/></svg>${POWER[r] ? `<div class="sp"><svg><use href="#i${r}"/></svg></div>` : `<svg class="a"><use href="#${s}"/></svg>`}`; }
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(c); });
  el.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && tap(c));
  $('cards').append(el); all.add(c); return c;
}
const all = new Set();
const kill = (c) => { c.el.remove(); all.delete(c); };
function step(c, dt, now) {
  const t = c.t; if (!t) return;
  if (c.hold) { if (now < c.hold) return; c.hold = 0; c.snd?.(); c.snd = null; }
  const { k, d } = FEEL, sp = (p, v, to, kk = k, dd = d) => { c[v] += ((to - c[p]) * kk - c[v] * dd) * dt; c[p] += c[v] * dt; };
  sp('x', 'vx', t.x, t.soft ? k * .55 : k); sp('y', 'vy', t.y, t.soft ? k * .55 : k); sp('w', 'vw', t.w); sp('rot', 'vr', t.rot + clamp(c.vx * .014, -24, 24) * FEEL.tilt, k * .8, d * .8); sp('flip', 'vf', t.up ? 180 : 0, 190, 21); sp('bump', 'vb', 0, 260, 15);
}
function place(c) {
  const speed = Math.hypot(c.vx, c.vy), lift = Math.min(.24, speed / 7000) + Math.abs(Math.sin(c.flip * Math.PI / 180)) * .13 + c.bump, z = (c.w / 120) * (1 + lift);
  c.el.style.transform = `translate3d(${c.x.toFixed(2)}px,${(c.y - lift * 34).toFixed(2)}px,0) perspective(900px) rotateX(${clamp(-c.vy * .008, -16, 16) * FEEL.tilt}deg) rotateZ(${c.rot.toFixed(2)}deg) rotateY(${c.flip.toFixed(1)}deg) scale(${z.toFixed(4)})`;
  const far = speed > 60 || Math.abs(c.vf) > 60, zi = (c.t?.z ?? 1) + (far ? 300 : 0); if (zi !== c.zi) c.el.style.zIndex = c.zi = zi;
  const sh = c.el.firstChild, l = Math.round(lift * 100); if (l !== c.sl) { c.sl = l; sh.style.transform = `translate(${l * .25}px,${5 + l * 1.5}px)`; sh.style.opacity = .42 - l * .006; }
}

/* ── faíscas, ondas e confete ── */
const fx = $('fx'), pen = fx.getContext('2d'); let bits = [], quake = 0, dirty = false;
const sparks = (x, y, n, cols = ['#fff6d5', '#ffd466', '#ff9d2e'], pow = 420) => { for (let i = 0; i < n * FEEL.bits; i++) { const a = Math.random() * 6.283, v = pow * (.25 + Math.random()); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, c: pick(cols), s: 1.5 + Math.random() * 2.5, l: .35 + Math.random() * .5, m: .85 }); } };
const wave = (x, y, c, r = 170) => bits.push({ ring: r, x, y, c, l: .5, m: .5 });
const confetti = () => { for (let i = 0; i < 170 * FEEL.bits; i++) bits.push({ paper: 1, x: W / 2 + (Math.random() - .5) * W * .5, y: H * .3, vx: (Math.random() - .5) * 900, vy: -Math.random() * 800, c: pick(['#ffd466', '#f0283c', '#fff', '#35d6a4', '#2f8bff']), s: 5 + Math.random() * 6, l: 2.4 + Math.random(), m: 3, a: Math.random() * 6 }); };
function drawFx(dt) {
  if (!bits.length) { if (dirty) { pen.clearRect(0, 0, W, H); dirty = false; } return; }
  dirty = true; pen.clearRect(0, 0, W, H); bits = bits.filter((b) => (b.l -= dt) > 0);
  for (const b of bits) {
    const f = b.l / b.m; pen.globalAlpha = Math.min(1, f * 1.6);
    if (b.ring) { const u = 1 - f; pen.strokeStyle = b.c; pen.lineWidth = 9 * f; pen.beginPath(); pen.arc(b.x, b.y, 30 + b.ring * (1 - (1 - u) ** 3), 0, 7); pen.stroke(); continue; }
    b.vy += (b.paper ? 700 : 500) * dt; if (b.paper) { b.vx *= 1 - 1.6 * dt; b.vy = Math.min(b.vy, 210); b.a += dt * 7; }
    const ox = b.x, oy = b.y; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.paper) { pen.fillStyle = b.c; pen.save(); pen.translate(b.x, b.y); pen.rotate(b.a); pen.scale(1, Math.cos(b.a * 1.7)); pen.fillRect(-b.s / 2, -b.s / 3, b.s, b.s * .66); pen.restore(); }
    else { pen.strokeStyle = b.c; pen.lineWidth = b.s; pen.lineCap = 'round'; pen.beginPath(); pen.moveTo(ox - b.vx * .012, oy - b.vy * .012); pen.lineTo(b.x, b.y); pen.stroke(); }
  }
  pen.globalAlpha = 1;
}
const shake = (n) => { quake = Math.max(quake, n * FEEL.shake); if (navigator.vibrate) try { navigator.vibrate(n * 3); } catch { /* sem vibração */ } };
function pop(text, x, y, cls) {
  const e = document.createElement('div'); e.className = `pop ${cls}`; e.textContent = text; game.append(e); const w = e.offsetWidth / 2 + 8; x = clamp(x, w, W - w);
  const at = (dy, s) => `translate(${x}px,${y + dy}px) translate(-50%,-50%) rotate(-5deg) scale(${s})`;
  e.animate([{ transform: at(0, 0), opacity: 1 }, { transform: at(-8, 1.35), offset: .14 }, { transform: at(-10, 1), offset: .25 }, { transform: at(-16, 1), offset: .75, opacity: 1 }, { transform: at(-40, .9), opacity: 0 }], { duration: 1500, easing: 'ease-out' }).onfinish = () => e.remove();
}
async function slam(big, small) {
  const e = $('slam'); e.innerHTML = `<strong>${big}</strong><span>${small}</span>`; const [a, b] = e.children;
  a.animate([{ transform: 'scale(3.6) rotate(-14deg)', opacity: 0 }, { transform: 'scale(.9) rotate(-6deg)', opacity: 1, offset: .62 }, { transform: 'scale(1.06) rotate(-6deg)', offset: .8 }, { transform: 'scale(1) rotate(-6deg)' }], { duration: 340, easing: 'cubic-bezier(.5,0,.8,1)', fill: 'forwards' });
  b.animate([{ transform: 'scale(0)' }, { transform: 'scale(0)', offset: .6 }, { transform: 'scale(1.15) rotate(-2deg)', offset: .85 }, { transform: 'scale(1) rotate(-2deg)' }], { duration: 620, fill: 'both' });
  await sleep(210); S.slam(); shake(20); wave(W / 2, H * .47, '#fff', W * .7); wave(W / 2, H * .47, '#f0283c', W * .5); sparks(W / 2, H * .47, 90, undefined, 800);
}
const unslam = () => { const e = $('slam'); e.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.7)' }], { duration: 200 }).onfinish = () => { e.innerHTML = ''; }; };

/* ── medidas ── */
function layout() {
  W = game.clientWidth; H = game.clientHeight; const dpr = Math.min(2, devicePixelRatio || 1); fx.width = W * dpr; fx.height = H * dpr; pen.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cs = getComputedStyle($('said')), st = parseFloat(cs.top) - 7, sb = SB; const n = cfg.players - 1, wide = W > H * 1.1, big = Math.min(W, H) >= 600;
  const top = st + (big ? 58 : 46), btn = big ? 62 : 50, ph = big ? 38 : 27, foot = H - sb - btn - (big ? 20 : 13);
  // a mão: 2 linhas de 4 lugares
  const mw = Math.min((W - 22) / 4 - 6, (H - st - sb) * (wide ? .152 : .152) / 1.4), gap = mw * .075, handH = 2 * mw * 1.4 + gap, handY = foot - ph - (big ? 12 : 5) - handH, me = { w: mw, gap, x: wide ? W / 2 + mw * 1.2 : W / 2, y: handY };
  // lugares dos outros
  const rows = wide || n < 4 ? [n] : n === 4 ? [2, 2] : [3, 2], per = Math.max(...rows), promptH = big ? 74 : 40;
  const full = !!G && [1, n].some((p) => (G.hands[p]?.length ?? 0) > 6), area = handY - promptH - top - ph * .5, pileH = Math.min(mw * 1.4 * 1.2, area * .5);
  const side = rows.length > 1, rowH0 = side ? area * (big ? .4 : .47) : wide ? area - 8 : Math.max(area - pileH - 26, area * .5);
  const ow = Math.min((side && !big ? Math.min((W - 8) / 3, 112) : (W - 16) / Math.max(per, wide ? 4 : 2.6)) / 4 - 3, (rowH0 - ph - 9) / 2 / 1.4 - 1, mw * .8), sw = 4 * ow + 9, rowH = side ? Math.min(rowH0, (ph + 2.95 * ow + 12) * (big ? 1.2 : 1.12)) : rowH0;
  const seats = []; rows.forEach((k, r) => { for (let i = 0; i < k; i++) { const edge = sw / 2 + (big ? 26 : 5); seats.push({ x: k === 1 ? W / 2 : side && r === 1 || k === 2 && side ? (i ? W - edge : edge) : k === 3 && !wide ? [edge, W / 2, W - edge][i] : (i + .5) * W / k, y: top + r * rowH + (wide ? Math.max(0, rowH0 - ph - 2.8 * ow - 20) * .3 : 0), w: ow }); } });
  // volta à mesa no sentido do relógio, a partir da esquerda
  const order = n === 5 && side ? [3, 0, 1, 2, 4] : n === 4 && side ? [2, 0, 1, 3] : seats.map((_, i) => i);
  const topSeats = top + (side ? rowH : 0) + ph + 2 * ow * 1.4 + 8, dw0 = Math.min(mw * 1.12, (W - 2 * (sw * (big || full ? 1 : .78) + 8)) / 1.76), pc = side ? Math.min(topSeats + dw0 * (big ? .35 : .9), handY - promptH - dw0 * .72 - 4) : (topSeats + handY - promptH) / 2 + 4, dw = side ? dw0 : Math.min(mw * 1.14, (handY - promptH - topSeats) / 1.4 - 8);
  L = { many: full, st, sb, top, btn, ph, foot, me, seats: order.map((i) => seats[i]), pile: { x: W / 2 - dw * .53, y: pc + dw * .1, w: dw * .72 }, disc: { x: W / 2 + dw * .39, y: pc, w: dw }, prompt: handY - promptH / 2 - 1, big, wide, handH };
  if (wide) { const w = mw * 1.3, cx = W / 2 - mw * 2.4, y = handY + handH / 2; Object.assign(L, { pile: { x: cx - w * .53, y: y + w * .1, w: w * .72 }, disc: { x: cx + w * .39, y, w } }); }
  $('logo').style.top = `${wide ? handY - promptH * 1.7 : pc}px`;
  $('act').style.cssText = `left:12px;right:12px;bottom:${sb + (big ? 14 : 9)}px`; if (G) arrange();
}
let SB = 0;
/** Os adversários (e, no fim, todos) em grade, com cartas grandes o bastante para o dedo. */
function grid(ids, y0, y1) {
  const cols = ids.length === 1 ? 1 : L.wide ? 3 : 2, rows = Math.ceil(ids.length / cols), cw = (W - 8) / cols, ch = (y1 - y0) / rows, w = Math.min((cw - 6) / 4 - 3, (ch - L.ph - 26) / 2 / 1.4 - 1, L.me.w * 1.1), body = L.ph + 8 + 2 * w * 1.4;
  return Object.fromEntries(ids.map((p, i) => { const r = Math.floor(i / cols), inRow = Math.min(cols, ids.length - r * cols); return [p, { x: W / 2 + (i % cols - (inRow - 1) / 2) * cw, y: y0 + r * ch + (ch - body) / 2 + L.ph / 2, w }]; }));
}
const spotAt = (seat, i, gap = seat.w * .07) => { const [c, r] = SPOT[i] ?? [i % 4, 2]; return { x: seat.x + (c - 1.5) * (seat.w + gap), y: seat.y + (seat.w * 1.4 + gap) * r, w: seat.w }; };

/** Diz a cada coisa onde ela deve estar; as molas fazem o resto. */
function arrange() {
  if (!G) return; const many = [1, cfg.players - 1].some((p) => (G.hands[p]?.length ?? 0) > 6); if (many !== L.many) { layout(); return; } const ids = G.hands.map((_, i) => i), others = ids.slice(1), reveal = G.phase === 'reveal';
  const z = reveal ? grid([...others, 0], L.top - 4, L.foot - (L.big ? 84 : 54)) : G.focus ? grid(others, L.top - 4, L.foot - (L.big ? 140 : 86)) : null;
  G.view = z; const holes = [];
  ids.forEach((p) => {
    const s = z?.[p] ?? (p ? L.seats[p - 1] : null), hidden = !p && G.focus, seat = s ? { ...s, y: s.y + L.ph / 2 + (reveal ? 16 : 6) + s.w * .7 } : { x: L.me.x, y: L.me.y + L.me.w * .7 + (hidden ? H : 0), w: L.me.w };
    G.hands[p].forEach((c, i) => {
      const at = spotAt(seat, i); if (!c) { holes.push(at); return; }
      const sel = G.sel.includes(c), chosen = sel && G.focus;
      c.t = chosen ? { x: W - 12 - c.w / 2 - 14, y: L.foot - (L.big ? 70 : 42), w: L.big ? 74 : 46, rot: 4, up: false, z: 90 } : { ...at, y: at.y - (sel ? at.w * .1 : 0), rot: 0, up: !!(c.expo || c.peek || G.up || c.shown), z: 10 + i + (c.peek || c.expo ? 80 : 0), soft: !!z };
      if (c.peek && p && !chosen) { c.t.w *= 1.45; c.t.x = clamp(c.t.x, c.t.w / 2 + 6, W - c.t.w / 2 - 6); } else if (c.peek) c.t.w *= 1.12;
      c.el.classList.toggle('sel', sel); c.el.classList.toggle('bad', !!c.expo);
      const can = p ? canOther() : canOwn(); c.el.classList.toggle('pick', !!can && !sel && !c.expo && !hidden); c.el.setAttribute('role', 'button'); c.el.tabIndex = can && !hidden ? 0 : -1;
      c.el.setAttribute('aria-label', `${p ? NAMES[p] + ', carta' : 'Sua carta'} ${i + 1}: ${c.t.up ? nameOf(c) : 'virada para baixo'}`);
    });
  });
  const away = z ? { y: -200 } : {}, hot = G.snapOpen && G.phase === 'turn';
  G.disc.forEach((c, i) => { const last = i === G.disc.length - 1; c.t = { ...L.disc, w: L.disc.w * (hot && last ? 1.05 : 1), rot: c.tilt, up: true, z: 20 + i, ...away }; c.el.classList.toggle('hot', !!G.taking && last); c.el.classList.toggle('sel', false); c.el.classList.remove('bad'); c.el.classList.toggle('pick', last && (G.ask?.kind === 'start' && !G.taking || G.ask?.kind === 'drawn')); });
  while (G.disc.length > 4) kill(G.disc.shift());
  if (G.drawn) { const mine = G.turn === 0; G.drawn.t = mine ? { x: L.pile.x - 4, y: L.disc.y + 2, w: L.disc.w * 1.04, rot: -5, up: true, z: 120 } : { x: (L.pile.x + L.seats[G.turn - 1].x) / 2, y: (L.pile.y + L.seats[G.turn - 1].y + 40) / 2, w: L.pile.w * .8, rot: -6, up: false, z: 120 }; G.drawn.el.classList.remove('pick', 'sel', 'bad'); }
  const k = $('stack'); k.style.transition = 'transform .35s,opacity .25s'; k.style.transform = `translate(${L.pile.x}px,${L.pile.y}px) scale(${L.pile.w / 120})`; k.style.opacity = z ? 0 : 1; k.style.pointerEvents = z ? 'none' : ''; k.lastChild.textContent = G.deck.length; k.setAttribute('aria-label', `Monte, ${G.deck.length} cartas`); k.classList.toggle('pick', G.ask?.kind === 'start' && !G.taking);
  $('ring').style.visibility = z ? 'hidden' : ''; $('ring').style.transform = `translate(${L.disc.x}px,${L.disc.y}px) scale(${L.disc.w / 120 * 1.08})`;
  document.querySelectorAll('.hole').forEach((h) => h.remove()); if (!hiddenHoles()) for (const h of holes) { const e = document.createElement('div'); e.className = 'hole'; e.style.transform = `translate(${h.x}px,${h.y}px) scale(${h.w / 120})`; $('cards').prepend(e); }
  plates(z); ui();
}
const hiddenHoles = () => G.phase === 'deal';
const nameOf = (c) => (c.r === 'X' ? 'curinga' : `${RN[c.r] ?? c.r} de ${SUIT[c.s]}`);
function plates(z) {
  const box = $('plates'); while (box.children.length > G.hands.length) box.lastChild.remove(); while (box.children.length < G.hands.length) { const e = document.createElement('div'); e.className = 'plate'; e.innerHTML = '<div><span></span><b></b></div>'; box.append(e); }
  G.hands.forEach((_, p) => {
    const e = box.children[p], s = z?.[p] ?? (p ? L.seats[p - 1] : { x: L.me.x - 2 * (L.me.w * 1.075) + (L.big ? 70 : 43), y: L.prompt }), h = L.ph, note = G.phase === 'reveal' ? [G.caller === p && 'Pedrito!', G.final && `soma ${G.final[p]}`].filter(Boolean).join(' ') : G.note[p];
    // a sua plaquinha fica embaixo, fora do caminho da mão
    const mine = !p && !z, away = !p && G.focus, pw = L.big ? 176 : Math.min(118, W / 3 - 5), x = mine || away ? L.me.x : clamp(s.x, pw / 2 + 3, W - pw / 2 - 3), y = away ? H + 200 : mine ? L.foot - h / 2 : s.y;
    e.style.cssText = `--h:${h}px;--w:${pw}px;transform:translate(${x}px,${y}px);transition:transform .4s cubic-bezier(.2,1.2,.3,1)`;
    e.className = `plate${G.phase === 'turn' && G.turn === p ? ' on' : ''}${note && G.phase !== 'reveal' ? ' off' : ''}${G.sums ? ' sum' : ''}${G.phase === 'reveal' && G.caller === p ? ' call' : ''}${G.low?.includes(p) ? ' low' : ''}`;
    const [name, num] = e.firstChild.children; name.textContent = NAMES[p]; num.textContent = G.sums ? G.sums[p] ?? '?' : totals[p];
    e.querySelector('em')?.remove(); if (note) { const t = document.createElement('em'); t.textContent = note; e.append(t); }
  });
}

/* ── o que dá para fazer, e o que está escrito ── */
const live = (p) => G.hands[p].filter(Boolean).length;
const canOwn = () => { const k = G.ask?.kind; return G.phase === 'turn' && !!(!!G.pair || k === 'drawn' || k === 'seven' || k === 'nineA' || G.taking || (G.snapOpen && G.phase === 'turn' && live(0) > 2 && !['eight', 'nineB', 'seen'].includes(k))); };
const canOther = () => G.ask?.kind === 'eight' || G.ask?.kind === 'nineB';
const canPair = () => G.phase === 'turn' && !G.power && !G.focus && live(0) >= 4 && !(G.turn === 0 && G.drawn) && (!G.ask || G.ask.kind === 'start');
function ui() {
  const k = G.ask?.kind, set = (a, b = '') => { const p = $('prompt'); p.firstChild.textContent = a; p.lastChild.textContent = b; };
  const reveal = G.phase === 'reveal'; $('prompt').style.top = `${reveal ? L.foot - (L.big ? 40 : 26) : G.focus ? L.foot - (L.big ? 72 : 44) : L.prompt}px`; $('prompt').style.paddingRight = G.focus && G.sel.length ? '70px' : '';
  game.classList.toggle('mine', G.phase === 'turn' && G.turn === 0 && !(G.snapNow && !k)); game.classList.toggle('snap', G.phase === 'turn' && !!G.snapNow && !G.focus && !['seven', 'nineA', 'seen'].includes(k)); game.classList.toggle('dim', reveal || G.focus || G.phase === 'mem');
  if (G.phase === 'deal') set('Nova rodada');
  else if (G.phase === 'mem') set('Decore suas cartas', 'Elas fecham em instantes');
  else if (reveal) set(G.verdict?.[0] ?? '', G.verdict?.[1] ?? '');
  else if (G.pair) set('Descartar par', G.pair.length ? 'Agora toque na outra' : 'Toque em duas cartas suas iguais');
  else if (k === 'start' && G.confirm) set('Chamar Pedrito?', 'A rodada acaba na hora');
  else if (G.taking) set('Pegar o descarte', 'Toque na sua carta que vai sair');
  else if (k === 'start') set('Sua vez!', 'Compre, pegue o descarte ou chame Pedrito');
  else if (k === 'drawn') set('Trocar ou descartar?', POWER[G.drawn?.r] ? `Descarte para ${POWER[G.drawn.r][1]}` : 'Toque numa carta sua para trocar');
  else if (k === 'seven') set('Veja uma carta sua', 'Toque nela');
  else if (k === 'eight') set('Veja a carta de alguém', 'Toque nela');
  else if (k === 'nineA') set('Troque uma carta com alguém', '1º: toque na sua carta');
  else if (k === 'nineB') set('Trocar com quem?', '2º: toque na carta da outra pessoa');
  else if (k === 'seen') set('Olhe bem!', 'Só você está vendo');
  else if (G.snapNow) set('Descarte rápido!', 'Tem uma igual? Toque nela');
  else set(G.turn === 0 ? 'Sua vez!' : `Vez de ${NAMES[G.turn]}`, '');
  const B = [], add = (label, cls, on, off) => B.push({ label, cls, on, off });
  if (reveal) { if (k === 'next') add('Próxima rodada', 'gold', () => answer('next')); }
  else if (G.pair) add('Cancelar par', '', () => { G.pair = null; G.sel = []; arrange(); });
  else if (k === 'drawn') add('Descartar a comprada', 'gold', () => answer('discard'));
  else if (k === 'seen') add('Já vi', 'gold', () => answer(null));
  else if (k === 'nineB') { add('Voltar', '', () => answer('back')); add('Não quero trocar', '', () => answer(null)); }
  else if (['seven', 'eight', 'nineA'].includes(k)) add(k === 'nineA' ? 'Não quero trocar' : 'Não quero ver', '', () => answer(null));
  else if (G.taking) add('Voltar', '', () => { G.taking = false; arrange(); });
  else if (G.confirm && k === 'start') { add('Voltar', '', () => { G.confirm = false; ui(); }); add('Sim, Pedrito!', 'red', () => answer('call')); }
  else if (G.phase === 'turn') { add('Descartar par', '', () => { G.pair = []; S.tap(); arrange(); }, !canPair()); add('Pedrito!', 'red', () => { G.confirm = true; S.tap(); ui(); }, k !== 'start'); }
  const sig = B.map((b) => b.label + !!b.off).join('|'), act = $('act'); acts = B; if (act.dataset.sig === sig) return; act.dataset.sig = sig; act.innerHTML = B.map((b, i) => `<button type="button" class="b ${b.cls}" data-i="${i}"${b.off ? ' disabled' : ''}>${b.label}</button>`).join('');
}
let acts = []; $('act').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) acts[b.dataset.i]?.on(); });
const say = (t) => { const e = $('said'); e.innerHTML = '<span></span>'; e.firstChild.textContent = t; e.firstChild.animate([{ transform: 'translateY(-14px) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,1.6,.4,1)' }); };

/* ── tempo ── */
const sleep = (ms) => { const me = run; return new Promise((ok) => setTimeout(() => me === run && ok(), ms)); };
const clock = (ms) => { G.clock = { t: performance.now(), ms, last: 99 }; };
/** Espera a pessoa. `null` quando ela pula ou o tempo acaba. */
function ask(kind, ms) { const me = run; if (ms) clock(ms); return new Promise((ok) => { const a = G.ask = { kind, ok: (v) => { if (me !== run || G.ask !== a) return; G.ask = null; clearTimeout(a.timer); ok(v); } }; if (ms) a.timer = setTimeout(() => a.ok('late'), ms); arrange(); }); }
const answer = (v) => G.ask?.ok(v);

function tap(c) {
  if (!G) return; const p = G.hands.findIndex((h) => h.includes(c)), i = p < 0 ? -1 : G.hands[p].indexOf(c), k = G.ask?.kind, top = G.disc.at(-1) === c;
  if (p === 0 && G.pair) { S.tap(); c.vb += 2; if (G.pair.includes(c)) G.pair = []; else G.pair.push(c); G.sel = [...G.pair]; if (G.pair.length === 2) { const two = G.pair; G.pair = null; G.sel = []; const top = G.disc.at(-1); if (G.snapOpen && two.every((x) => x.r === top.r)) snap(0, two); else pair(0, two); } return arrange(); }
  if (k === 'drawn') { if (p === 0) return answer(i); if (top || c === G.drawn) return answer('discard'); }
  if (k === 'start' && top) { G.pair = null; G.sel = []; G.taking = !G.taking; G.confirm = false; S.tap(); return arrange(); }
  if (G.taking && p === 0) { G.taking = false; return answer(['take', i]); }
  if (p === 0 && (k === 'seven' || k === 'nineA')) return answer(i);
  if (p > 0 && (k === 'eight' || k === 'nineB')) return answer([p, i]);
  if (p === 0 && canOwn() && !c.expo) { if (performance.now() - G.played < 400) return; return snap(0, [c]); }
}
$('stack').addEventListener('pointerdown', () => { if (G?.ask?.kind === 'start' && !G.taking) answer('draw'); });

/* ── jogadas ── */
const spawn = (code) => make(code, { ...L.pile });
const toDisc = (c) => { c.tilt = (Math.random() - .5) * 13; c.shown = c.expo = c.peek = false; G.disc.push(c); };
function drawCard(p) { if (!G.deck.length) G.deck = fresh(); G.drawn = spawn(G.deck.pop()); G.snapOpen = G.snapNow = false; S.slide(); say(p ? `${NAMES[p]} comprou do monte` : 'Você comprou'); arrange(); if (!p) setTimeout(() => S.flip(), 90); }
function openSnap() {
  G.snapOpen = true; G.snapNow = true; G.snapAt = performance.now(); G.played = performance.now(); const me = run, top = G.disc.at(-1);
  setTimeout(() => { if (me === run) { S.land(); const d = L.disc; if (!G.view) sparks(d.x, d.y, 9, ['#ffffff'], 190); } }, 190); setTimeout(() => me === run && G.snapNow && S.open(), 260);
  setTimeout(() => { if (me === run && G.disc.at(-1) === top && G.snapNow) { G.snapNow = false; arrange(); } }, G.quick ? 8000 : 3000);
  if (!G.quiet) for (let p = 1; p < G.hands.length; p++) { if (G.note[p]) continue; const c = G.hands[p].find((x) => x && x.r === top.r && G.know[p].has(x)), dumb = !c && Math.random() < .035 && pick(G.hands[p].filter(Boolean)); if ((c && Math.random() < .6) || dumb) setTimeout(() => { if (me === run && G.snapOpen && G.disc.at(-1) === top && G.hands[p].includes(c || dumb)) snap(p, [c || dumb]); }, 1300 + rnd(1500)); }
  arrange();
}
function take(p, cards) { cards.forEach((c) => { G.hands[p][G.hands[p].indexOf(c)] = null; }); }
function snap(p, cards) {
  const top = G.disc.at(-1); if (!G.snapOpen || cards.some((c) => c.expo)) return; if (live(p) - cards.length < 2) return say('Você precisa ficar com pelo menos 2 cartas');
  if (cards.some((c) => c.r !== top.r)) return miss(p, cards);
  take(p, cards); cards.forEach(toDisc); G.snapOpen = G.snapNow = false; G.played = performance.now(); say(`${NAMES[p]} ${p ? 'acertou' : 'acertou'} o descarte rápido`); S.slide(); arrange(); const me = run;
  setTimeout(() => { if (me !== run) return; const { x, y } = L.disc; if (p) { S.other(); shake(5); if (!G.view) { wave(x, y, '#ffffff', 90); sparks(x, y, 16); pop(NAMES[p] + '!', x, y - 50, 'gold'); } } else { S.hit(); shake(13); wave(x, y, '#ffd466', 190); sparks(x, y, 60, undefined, 620); pop(cards.length > 1 ? 'Par na mosca!' : 'Na mosca!', x - 20, y - 60, 'gold'); } }, 170);
}
function pair(p, cards) {
  if (live(p) - 2 < 2) return say('Você precisa ficar com pelo menos 2 cartas'); if (cards[0].r !== cards[1].r) return miss(p, cards);
  take(p, cards); const top = G.disc.pop(); cards.forEach(toDisc); G.disc.push(top); S.hit(); shake(8); const at = L.disc; sparks(at.x, at.y, 40); pop('Par!', at.x, at.y - 60, 'gold'); say(`${NAMES[p]} descartou um par`); arrange();
}
async function miss(p, cards) {
  cards.forEach((c) => { c.expo = true; c.vb += 2.5; }); S.bad(); S.flip(); if (!p) shake(15); say(`${NAMES[p]} errou! Todos estão vendo`); const c = cards[0]; arrange(); pop('Errou!', c.x, c.y - c.w * .7, 'red'); sparks(c.x, c.y, p ? 8 : 26, ['#ff5063', '#f0283c', '#fff'], 330);
  await sleep(3000); cards.forEach((x) => { x.expo = false; }); S.flip(); arrange(); if (G.phase !== 'turn') return; await sleep(260); if (G.phase !== 'turn') return;
  const h = G.hands[p], at = h.indexOf(null) < 0 ? h.length : h.indexOf(null); if (at > 7 || !G.deck.length) return; const x = spawn(G.deck.pop()); h[at] = x; S.slide(); say(`${NAMES[p]} ganhou uma carta extra`); arrange(); const me = run; setTimeout(() => { if (me === run) { S.land(); pop('+1', x.x, x.y, 'red'); } }, 330);
}
async function effect(p, c) {
  if (!'789'.includes(c.r)) return; const foes = G.hands.map((_, i) => i).filter((i) => i !== p);
  if (p === 0) {
    G.sel = []; G.power = true; ui(); await announce(c.r); G.power = false;
    if (c.r === '7') { const i = await ask('seven', 20000); const x = G.hands[0][i]; if (Number.isInteger(i) && x) await seen(x); }
    if (c.r === '8') { G.focus = true; S.zoom(); const a = await ask('eight', 20000); if (Array.isArray(a)) { say(`Você espia uma carta de ${NAMES[a[0]]}`); await seen(G.hands[a[0]][a[1]]); } G.focus = false; }
    if (c.r === '9') for (;;) {
      const i = await ask('nineA', 20000), mine = G.hands[0][i]; if (!Number.isInteger(i) || !mine) break; S.tap(); G.sel = [mine]; G.focus = true; S.zoom(); const a = await ask('nineB', 20000);
      G.focus = false; G.sel = []; if (a === 'back') continue; if (Array.isArray(a)) { const j = G.hands[0].indexOf(mine), his = G.hands[a[0]][a[1]]; if (j >= 0 && his) { arrange(); await sleep(330); G.hands[0][j] = his; G.hands[a[0]][a[1]] = mine; S.swap(); say(`Você trocou uma carta com ${NAMES[a[0]]}`); arrange(); await sleep(520); S.land(); shake(3); } } break;
    }
    G.sel = []; G.focus = false; arrange(); return;
  }
  await sleep(900); const own = () => pick(G.hands[p].filter(Boolean));
  if (c.r === '7') { const x = own(); x.vb += 3; G.know[p].add(x); S.tap(); say(`${NAMES[p]} viu uma carta própria`); }
  if (c.r === '8') { const f = pick(foes), x = pick(G.hands[f].filter(Boolean)); x.vb += 3; G.know[p].add(x); S.tap(); say(f ? `${NAMES[p]} viu uma carta de ${NAMES[f]}` : `${NAMES[p]} viu uma carta sua`); }
  if (c.r === '9' && Math.random() < .7) { const f = pick(foes), a = own(), b = pick(G.hands[f].filter(Boolean)), i = G.hands[p].indexOf(a), j = G.hands[f].indexOf(b); G.hands[p][i] = b; G.hands[f][j] = a; S.swap(); say(f ? `${NAMES[p]} trocou uma carta com ${NAMES[f]}` : `${NAMES[p]} trocou uma carta com você!`); }
  arrange(); await sleep(900);
}
/** Diz o que a carta especial faz antes de pedir a escolha. */
async function announce(r) {
  const e = $('power'); e.innerHTML = `<div><svg aria-hidden="true"><use href="#i${r}"/></svg><p><small>Carta especial</small><b>${POWER[r][0]}</b></p></div>`; S.power(); const x = e.firstChild;
  x.animate([{ transform: 'scale(.3) rotate(-8deg)', opacity: 0 }, { transform: 'scale(1.08) rotate(1deg)', opacity: 1, offset: .16 }, { transform: 'none', offset: .24 }, { transform: 'none', opacity: 1, offset: .9 }, { transform: 'scale(.9)', opacity: 0 }], { duration: 1500, easing: 'ease-out', fill: 'forwards' }); await sleep(1400); e.innerHTML = '';
}
async function seen(x) { x.peek = true; S.flip(); S.peek(); arrange(); await ask('seen', 5000); x.peek = false; S.flip(); arrange(); await sleep(380); }
async function putDown(p, i, from) {
  if (i === null) { const c = G.drawn; G.drawn = null; toDisc(c); S.slide(); say(`${NAMES[p]} descartou`); openSnap(); if (from !== 'late') await effect(p, c); return; }
  const x = from ?? G.drawn, old = G.hands[p][i]; G.drawn = null; G.hands[p][i] = x; x.shown = false; if (p) G.know[p].add(x); S.swap(); say(`${NAMES[p]} ${from ? 'pegou o descarte' : 'trocou uma carta'}`); toDisc(old); openSnap();
}
async function human() {
  S.turn(); const a = G.auto ?? await ask('start', 30000); G.auto = null; G.taking = G.confirm = false;
  if (a === 'call') return 'call';
  if (Array.isArray(a)) { const c = G.disc.pop(); G.snapOpen = false; return putDown(0, a[1], c); }
  G.pair = null; G.sel = []; drawCard(0); if (a === 'late') { await sleep(900); return putDown(0, null, 'late'); }
  const b = await ask('drawn', 30000); return Number.isInteger(b) && G.hands[0][b] ? putDown(0, b) : putDown(0, null, b);
}
async function bot(p) {
  clock(30000); await sleep(900 + rnd(900)); const est = (c) => (G.know[p].has(c) ? points(c) : 6.5), hand = () => G.hands[p].map((c, i) => [c, i]).filter(([c]) => c).sort((a, b) => est(b[0]) - est(a[0]))[0];
  if (G.turns > cfg.players * 3 && G.hands[p].reduce((t, c) => t + (c ? est(c) : 0), 0) <= 6) return 'call';
  const top = G.disc.at(-1); if (points(top) <= 2 && est(hand()[0]) > 5) { G.disc.pop(); G.snapOpen = false; return putDown(p, hand()[1], top); }
  drawCard(p); await sleep(1000 + rnd(700)); const [c, i] = hand(); return points(G.drawn) < est(c) - 1 ? putDown(p, i) : putDown(p, null);
}

/* ── rodada ── */
function fresh() { const d = [...'shdc'].flatMap((s) => [...RANKS].map((r) => r + s)); d.push('X1', 'X2'); for (let i = d.length - 1; i; i--) { const j = rnd(i + 1); [d[i], d[j]] = [d[j], d[i]]; } return d; }
/** `o` arruma a mesa para um momento: hand, top, next (o monte), turn, sizes, note, call. */
async function round(o = {}) {
  run++; [...all].forEach(kill); $('slam').innerHTML = $('power').innerHTML = ''; $('said').innerHTML = ''; const n = cfg.players; if (totals.some((t) => t > 100)) totals = totals.map(() => 0);
  let deck = fresh(); const pull = (code) => { deck = deck.filter((x) => x !== code); return code; };
  G = { phase: 'deal', deck: [], hands: Array.from({ length: n }, () => []), disc: [], drawn: null, turn: o.turn ?? rnd(n), turns: 0, know: Array.from({ length: n }, () => new Set()), note: Array(n).fill(''), sel: [], ask: null, played: 0, up: false, quiet: o.quiet, quick: o.quick };
  if (o.note) { G.note[n - 1] = 'sem sinal'; if (n > 3) G.note[n - 2] = 'ausente'; }
  (o.next ?? []).forEach(pull); if (o.top) pull(o.top); const given = (o.hand ?? []).map(pull), size = o.size ?? 4; G.deck = deck; layout(); const now = performance.now(); let k = 0; const fast = o.fast ? 18 : 62;
  for (let i = 0; i < size; i++) for (let j = 0; j < n; j++) { const p = (G.turn + j) % n, c = spawn(p === 0 && given[i] ? given[i] : G.deck.pop()); c.hold = now + 250 + k * fast; const kk = k; if (!o.fast || kk % 3 === 0) c.snd = () => S.deal(kk); k++; G.hands[p][i] = c; if (p) G.know[p].add(c); }
  if (o.next) G.deck.push(...o.next); arrange(); await sleep(420 + k * fast + 350);
  if (!o.fast || o.mem) { G.phase = 'mem'; G.hands[0].forEach((c, i) => { setTimeout(() => { c.shown = true; S.flip(i); arrange(); }, i * 110); }); clock(10000); arrange(); await sleep(10000); G.hands[0].forEach((c) => { c.shown = false; }); S.flip(); arrange(); await sleep(450); }
  G.phase = 'turn'; const c = spawn(o.top ?? G.deck.shift()); toDisc(c); S.flip(); say('Começou!');
  if (o.call !== undefined) { G.snapOpen = false; arrange(); await sleep(700); return finish(o.call); }
  if (o.next && o.turn === 0) { arrange(); await sleep(500); G.auto = 'draw'; } else if (o.turn === 0) { G.snapOpen = true; arrange(); await sleep(400); } else openSnap();
  if (o.pair) { G.pair = []; arrange(); }
  for (;;) {
    while (G.snapNow) await sleep(80); arrange(); const p = G.turn; let r;
    if (G.note[p]) { clock(3000); await sleep(1600); drawCard(p); await sleep(900); await putDown(p, null, 'late'); } else r = p ? await bot(p) : await human();
    if (r === 'call') return finish(p); G.turn = (p + 1) % n; G.turns++; G.taking = G.confirm = false; arrange();
  }
}
async function finish(p) {
  G.phase = 'reveal'; G.caller = p; for (const h of G.hands) for (const c of h) if (c) c.expo = false; G.pair = null; G.sel = []; G.snapOpen = G.snapNow = G.focus = false; G.sums = []; G.note = G.note.map(() => ''); if (G.drawn) { kill(G.drawn); G.drawn = null; } say(`${NAMES[p]} chamou Pedrito!`); arrange(); await slam('Pedrito!', p ? `${NAMES[p]} chamou` : 'Você chamou'); await sleep(1150); unslam();
  const n = cfg.players, order = Array.from({ length: n }, (_, i) => (p + 1 + i) % n); let t = 0;
  for (const q of order) {
    let sum = 0; if (q === p) { S.roll(1); await sleep(1000); }
    for (const c of G.hands[q]) { if (!c) continue; c.shown = true; c.vb += 1.2; sum += points(c); G.sums[q] = sum; S.flip(); S.coin(Math.min(14, t++ * .45 | 0)); arrange(); await sleep(q === p ? 330 : 120); }
    G.sums[q] = sum; arrange(); await sleep(200);
  }
  const low = Math.min(...G.sums), right = G.sums[p] === low, v = G.view[p]; await sleep(300);
  G.verdict = right ? [p ? `${NAMES[p]} acertou!` : 'Você acertou!', 'Menor soma da mesa: não leva ponto'] : [p ? `${NAMES[p]} errou!` : 'Você errou!', 'Alguém tinha menos: +10 pontos']; G.low = G.sums.flatMap((s, i) => (s === low ? [i] : [])); arrange();
  if (right) { S.win(); confetti(); shake(10); wave(v.x, v.y + 40, '#ffd466', 220); sparks(v.x, v.y + 40, 60, undefined, 600); } else { S.lose(); shake(18); wave(v.x, v.y + 40, '#f0283c', 200); }
  await sleep(1300); const add = G.sums.map((s, i) => (i !== p ? s : right ? 0 : s + 10));
  add.forEach((a, i) => { const s = G.view[i]; setTimeout(() => { pop(`+${a}`, s.x + 34, s.y - 4, a ? 'red' : 'gold'); S.coin(i); }, i * 110); }); await sleep(n * 110 + 700);
  G.final = G.sums; G.sums = null; totals = totals.map((x, i) => x + (add[i] ?? 0)); arrange(); S.land(); await ask('next'); round();
}

/* ── menu de momentos ── */
const MOMENTS = [
  ['Rodada completa', {}], ['Decorar', { mem: true, fast: true, turn: 0 }], ['Sua vez', { fast: true, turn: 0 }], ['Você comprou', { fast: true, turn: 0, next: ['Jd'] }],
  ['Descarte rápido', { fast: true, turn: 1, hand: ['5h', 'Qs', '5d', '2c'], top: '5s', quick: true, quiet: true }], ['Descartar par', { fast: true, turn: 1, hand: ['5h', 'Qs', 'Qd', '2c', '9c'], size: 5, top: '3s', pair: true, quiet: true }],
  ['Carta 7: ver uma sua', { fast: true, turn: 0, next: ['7c'], quiet: true }], ['Carta 8: ver a de outro', { fast: true, turn: 0, next: ['8h'], quiet: true }], ['Carta 9: trocar', { fast: true, turn: 0, next: ['9s'], quiet: true }],
  ['Alguém sem sinal', { fast: true, turn: 1, note: true }], ['Mesa cheia: 8 cartas', { fast: true, turn: 0, size: 8 }], ['Pedrito certo', { fast: true, turn: 0, hand: ['Ah', 'Kd', 'X1', '2c'], call: 0 }], ['Pedrito errado', { fast: true, turn: 0, hand: ['Qh', 'Ks', 'Js', '9c'], call: 0 }],
];
function sheet() {
  const e = $('sheet'); e.hidden = false; const btn = (d, t, on) => `<button type="button" ${d}${on === undefined ? '' : ` aria-pressed="${on}"`}>${t}</button>`;
  e.innerHTML = `<div><h2>Ir para um momento</h2><section>${MOMENTS.map(([t], i) => btn(`data-m="${i}"`, t)).join('')}</section><h2>Jogadores</h2><section class="n">${[2, 3, 4, 5].map((n) => btn(`data-n="${n}"`, n, n === cfg.players)).join('')}</section><h2>Som</h2><section>${btn('data-s="sound"', 'Efeitos', audio.sound)}${btn('data-s="music"', 'Música', audio.music)}</section><button type="button" class="b x" data-x>Voltar ao jogo</button></div>`;
}
const muted = () => $('mute').classList.toggle('off', !audio.sound && !audio.music);
$('menu').onclick = sheet;
$('mute').onclick = () => { const on = !(audio.sound || audio.music); audio.sound = audio.music = on; muted(); };
$('sheet').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) { if (e.target === $('sheet')) $('sheet').hidden = true; return; } const { m, n, s } = b.dataset;
  if (s) { audio[s] = !audio[s]; muted(); return sheet(); } $('sheet').hidden = true;
  if (m) round(MOMENTS[m][1]); if (n) { cfg.players = +n; round({ fast: true, turn: 0 }); }
};
$('go').onclick = () => { wake(); const i = $('intro'); i.style.opacity = 0; i.style.pointerEvents = 'none'; setTimeout(() => { i.hidden = true; }, 400); round(); };

/* ── quadro a quadro ── */
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; acc += dt; while (acc > 1 / 120) { acc -= 1 / 120; for (const c of all) step(c, 1 / 120, now); } for (const c of all) place(c);
  drawFx(dt); if (quake > .1) { quake *= Math.exp(-dt * 9); $('world').style.transform = `translate(${(Math.random() - .5) * quake}px,${(Math.random() - .5) * quake}px) rotate(${(Math.random() - .5) * quake * .04}deg)`; } else if (quake) { quake = 0; $('world').style.transform = ''; }
  if (G) {
    if (G.clock) { const f = clamp(1 - (now - G.clock.t) / G.clock.ms, 0, 1), left = Math.ceil(f * G.clock.ms / 1000); if (G.phase === 'turn') $('plates').children[G.turn]?.style.setProperty('--p', f); if (G.phase === 'mem' && left !== G.clock.last) $('prompt').lastChild.textContent = `Elas fecham em ${left} s`; if (left !== G.clock.last && left <= 5 && left > 0 && (G.phase === 'mem' || (G.phase === 'turn' && G.ask && G.ask.kind !== 'next'))) S.tick(5 - left); G.clock.last = left; }
    if (G.snapNow) $('ring').style.setProperty('--p', clamp(1 - (now - G.snapAt) / (G.quick ? 8000 : 3000), 0, 1));
  }
  requestAnimationFrame(frame);
}
const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;bottom:0;height:env(safe-area-inset-bottom,0px)'; document.body.append(probe);
const resize = () => { SB = probe.offsetHeight; layout(); };
paintFelt(); paintBack(); document.fonts?.load('italic 900 92px Rubik').then(paintBack);
G = { phase: 'deal', deck: fresh(), hands: Array.from({ length: 5 }, () => []), disc: [], sel: [], note: [], know: [], turn: -1 }; resize(); new ResizeObserver(resize).observe(game); requestAnimationFrame(frame);
