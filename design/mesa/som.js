/* Todo o som é gerado aqui, sem arquivos. Cada som tem um nome em S, para poder virar uma amostra depois. */
let ac = null, out, wet, music, noise;
const audio = { sound: true, music: true };
function wake() {
  if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const cp = ac.createDynamicsCompressor(); cp.threshold.value = -14; cp.connect(ac.destination);
    out = ac.createGain(); out.gain.value = .6; out.connect(cp);
    music = ac.createGain(); music.gain.value = .2; music.connect(cp);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); noise.getChannelData(0).forEach((_, i, a) => { a[i] = Math.random() * 2 - 1; });
    // uma sala pequena, para os sons não ficarem secos
    const ir = ac.createBuffer(2, ac.sampleRate * 1.1, ac.sampleRate);
    for (let c = 0; c < 2; c++) ir.getChannelData(c).forEach((_, i, a) => { a[i] = (Math.random() * 2 - 1) * (1 - i / a.length) ** 4; });
    const rv = ac.createConvolver(); rv.buffer = ir; wet = ac.createGain(); wet.gain.value = .22; wet.connect(rv); rv.connect(cp);
    setInterval(band, 60);
  } catch { ac = null; }
}
function tone(f, len = .12, vol = .2, type = 'sine', to = f, at = 0, bus = null) {
  if (!ac || (!bus && !audio.sound)) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g); g.connect(bus ?? out); if (!bus) g.connect(wet); o.start(t); o.stop(t + len + .02);
}
function hiss(f, len = .05, vol = .25, to = f, q = 1.1, at = 0, bus = null) {
  if (!ac || (!bus && !audio.sound)) return; const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; s.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(b); b.connect(g); g.connect(bus ?? out); if (!bus) g.connect(wet); s.start(t, Math.random() * .5); s.stop(t + len);
}
const bell = (f, len, vol, at = 0) => { tone(f, len, vol, 'sine', f, at); tone(f * 2.76, len * .35, vol * .3, 'sine', f * 2.76, at); tone(f * 5.4, len * .12, vol * .16, 'sine', f * 5.4, at); };
const SCALE = [0, 2, 4, 7, 9], note = (i) => 293.7 * 2 ** ((SCALE[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5)) / 12);
/** A música abre espaço para um momento grande. */
const room = (to, s) => { if (!ac) return; const g = music.gain, t = ac.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(.2 * to, t, .04); g.setTargetAtTime(.2, t + s, .5); };
const S = {
  deal: (i) => { hiss(2600 + i * 50, .06, .32, 1100); hiss(700, .03, .22, 400, 1, .05); },
  slide: () => hiss(1500, .16, .24, 3400, .7),
  land: () => { hiss(1200, .05, .5, 500, .8); tone(150, .08, .32, 'sine', 80); },
  flip: (i = 0) => { hiss(3000 + i * 160, .035, .5, 5200, .9); hiss(1100, .03, .3, 600, 1, .025); },
  tap: () => { hiss(3600, .025, .2); tone(660, .05, .06); },
  turn: () => { bell(note(5), .5, .13); bell(note(7), .7, .13, .09); },
  open: () => { hiss(900, .18, .4, 4200, .7); tone(note(5), .1, .1, 'triangle'); tone(note(8), .16, .12, 'triangle', note(8), .07); },
  tick: (k) => { tone(880 + k * 90, .04, .16, 'square', 640); hiss(3200, .02, .2); },
  hit: () => { room(.3, 1); tone(170, .35, .85, 'sine', 42); hiss(900, .13, .8, 220, .6); [5, 7, 9, 12].forEach((n, k) => bell(note(n), .5, .13, .05 + k * .055)); },
  other: () => { tone(150, .25, .6, 'sine', 48); hiss(900, .1, .6, 260, .6); },
  bad: () => { room(.15, 1.4); tone(190, .42, .3, 'sawtooth', 70); tone(196, .42, .25, 'square', 74); hiss(500, .25, .5, 130); },
  coin: (i) => { bell(note(6 + i), .3, .11); },
  peek: () => { [9, 11, 12, 14].forEach((n, k) => bell(note(n), .7, .06, k * .07)); hiss(5000, .4, .05, 9000, .8); },
  power: () => { room(.4, 1.2); [4, 7, 9, 12].forEach((n, k) => bell(note(n), .6, .12, .12 + k * .07)); hiss(2500, .35, .15, 8000, .8, .1); },
  swap: () => { hiss(700, .3, .4, 3600, .7); hiss(3600, .3, .35, 700, .7, .12); tone(300, .3, .12, 'triangle', 620); },
  zoom: () => hiss(400, .4, .35, 2600, .6),
  slam: () => { room(.05, 3); tone(130, .8, 1, 'sine', 30); hiss(700, .35, .9, 110, .5); [146.8, 220, 293.7, 370, 440].forEach((f, i) => { tone(f, 1.3, .1, 'sawtooth', f, .015); tone(f * 1.007, 1.3, .07, 'sawtooth', f * 1.007, .02 + i * .004); }); },
  roll: (len) => { room(.08, len + 1); const n = Math.floor(len / .045); for (let i = 0; i < n; i++) hiss(500 + i * 14, .045, .08 + .22 * i / n, 320, .9, i * .045); },
  win: () => { room(.2, 3); [5, 7, 9, 10, 12, 14, 15].forEach((n, k) => bell(note(n), .9, .15, k * .075)); [0, 2, 4].forEach((n) => tone(note(n), 1.6, .1, 'triangle', note(n), .5)); hiss(6000, 1.1, .09, 9500, .7, .3); },
  lose: () => { room(.1, 2.5); [311, 294, 262, 196].forEach((f, i) => tone(f, i === 3 ? 1 : .26, .17, 'sawtooth', i === 3 ? f * .8 : f, i * .19)); tone(90, 1, .5, 'sine', 36, .57); },
};
/* Bossa de salão: piano elétrico, baixo, chocalho e aro. Oito compassos que se repetem. */
const CH = [[50, 65, 69, 72, 76], [43, 65, 69, 71, 76], [48, 64, 67, 71, 74], [45, 61, 67, 70, 77], [50, 65, 69, 72, 77], [44, 66, 70, 72, 77], [43, 65, 69, 71, 74], [45, 61, 65, 67, 73]];
let beat = 0, when = 0; const mid = (n) => 440 * 2 ** ((n - 69) / 12), E = 60 / 128 / 2;
function band() {
  if (!ac || ac.state !== 'running' || !audio.music || document.hidden) { when = 0; return; }
  if (!when || when < ac.currentTime) when = ac.currentTime + .08;
  while (when < ac.currentTime + .25) {
    const at = when - ac.currentTime, s = beat % 16, c = CH[(beat >> 3) % 8], b = beat % 8;
    hiss(7000, .035, b % 2 ? .1 : .22, 7000, 1.5, at, music);
    if ([0, 3, 6, 10, 13].includes(s)) { hiss(1900, .025, .5, 1500, 5, at, music); tone(1700, .02, .12, 'triangle', 1500, at, music); }
    if (b === 0 || b === 4) tone(62, .13, .8, 'sine', 42, at, music);
    if (b === 0 || b === 3 || b === 4 || b === 7) { const f = mid(b > 2 && b < 7 ? c[0] - 5 : c[0]) / 2 * (c[0] < 46 ? 2 : 1); tone(f, b % 4 ? .16 : .42, .6, 'triangle', f, at, music); tone(f * 2, .12, .16, 'sine', f * 2, at, music); }
    if ([0, 3, 6, 10, 12].includes(s)) c.slice(1).forEach((n, i) => { const f = mid(n), l = s % 4 ? .3 : .75; tone(f, l, .17, 'sine', f, at + i * .006, music); tone(f * 4, l * .15, .04, 'sine', f * 4, at + i * .006, music); });
    beat++; when += E * (beat % 2 ? 1.06 : .94);
  }
}
for (const n of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(n, () => ac && wake(), true);
document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume().catch(() => {}); });
