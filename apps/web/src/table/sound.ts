/** Every sound is made here, with no files. Each has a name in `S`, so any of them can become a sample later. */
export type Channel = 'sound' | 'music';
const KEY = 'pedrito:audio';
const on: Record<Channel, boolean> = { sound: true, music: true };
try { Object.assign(on, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* Private browsing: both on. */ }
export const audioOn = (channel: Channel): boolean => on[channel];
export function setAudio(channel: Channel, value: boolean): void {
  on[channel] = value;
  try { localStorage.setItem(KEY, JSON.stringify(on)); } catch { /* Only for this visit then. */ }
  if (!on.sound && !on.music) drop(); else wake();
}

const MUSIC = .2;
let ac: AudioContext | null = null;
let out: GainNode, wet: GainNode, music: GainNode, noise: AudioBuffer;
/** The page was out of sight. An iPhone may then say its audio runs and play nothing, so it is made again at the next touch. */
let away = false;
/** Tables on screen: the music plays only at one. */
let tables = 0;
let timer: ReturnType<typeof setInterval> | undefined;

/** On an iPhone 'playback' is heard in silent mode too, but stops the music of other apps. So only while something here is on. */
function treatAs(type: 'playback' | 'auto'): void {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  try { if (session) session.type = type; } catch { /* Then silent mode mutes it. */ }
}
function drop(): void { treatAs('auto'); ac?.close().catch(() => {}); ac = null; }

/** Only works during a gesture. */
function wake(): void {
  if (!on.sound && !on.music) return;
  if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
  treatAs('playback');
  try {
    const a = ac = new AudioContext(), press = a.createDynamicsCompressor();
    press.threshold.value = -14; press.connect(a.destination);
    out = a.createGain(); out.gain.value = .6; out.connect(press);
    music = a.createGain(); music.gain.value = MUSIC; music.connect(press);
    noise = a.createBuffer(1, a.sampleRate, a.sampleRate);
    const n = noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    // A small room, so that nothing sounds dry.
    const echo = a.createBuffer(2, a.sampleRate * 1.1, a.sampleRate);
    for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 4; }
    const room = a.createConvolver();
    room.buffer = echo; room.connect(press);
    wet = a.createGain(); wet.gain.value = .22; wet.connect(room);
  } catch { ac = null; treatAs('auto'); }
}
for (const name of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(name, () => {
  if (away) { away = false; if (ac) drop(); }
  wake();
}, true);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { away = true; treatAs('auto'); ac?.suspend().catch(() => {}); }
  else ac?.resume().catch(() => {});
});

const running = (): AudioContext | null => (ac?.state === 'running' ? ac : null);
/** `bus`: the music, which has its own switch and no echo. */
function join(gain: GainNode, bus?: GainNode): void { gain.connect(bus ?? out); if (!bus) gain.connect(wet); }
function tone(f: number, len = .12, vol = .2, type: OscillatorType = 'sine', to = f, at = 0, bus?: GainNode): void {
  const a = running();
  if (!a || (!bus && !on.sound)) return;
  const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g); join(g, bus); o.start(t); o.stop(t + len + .02);
}
function hiss(f: number, len = .05, vol = .25, to = f, q = 1.1, at = 0, bus?: GainNode): void {
  const a = running();
  if (!a || (!bus && !on.sound)) return;
  const t = a.currentTime + at, s = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain();
  s.buffer = noise; s.loop = true; b.type = 'bandpass'; b.Q.value = q;
  b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  s.connect(b); b.connect(g); join(g, bus); s.start(t, Math.random() * .5); s.stop(t + len);
}
const bell = (f: number, len: number, vol: number, at = 0) => { tone(f, len, vol, 'sine', f, at); tone(f * 2.76, len * .35, vol * .3, 'sine', f * 2.76, at); tone(f * 5.4, len * .12, vol * .16, 'sine', f * 5.4, at); };
const SCALE = [0, 2, 4, 7, 9], note = (i: number) => 293.7 * 2 ** ((SCALE[i % 5]! + 12 * Math.floor(i / 5)) / 12);
/** The music steps back for a big moment. */
function room(to: number, seconds: number): void {
  if (!ac || !on.sound) return;
  const g = music.gain, t = ac.currentTime;
  g.cancelScheduledValues(t); g.setTargetAtTime(MUSIC * to, t, .04); g.setTargetAtTime(MUSIC, t + seconds, .5);
}

export const S = {
  deal: (i: number) => { hiss(2600 + i * 50, .06, .32, 1100); hiss(700, .03, .22, 400, 1, .05); },
  slide: () => hiss(1500, .16, .24, 3400, .7),
  land: () => { hiss(1200, .05, .5, 500, .8); tone(150, .08, .32, 'sine', 80); },
  flip: (i = 0) => { hiss(3000 + i * 160, .035, .5, 5200, .9); hiss(1100, .03, .3, 600, 1, .025); },
  tap: () => { hiss(3600, .025, .2); tone(660, .05, .06); },
  turn: () => { bell(note(5), .5, .13); bell(note(7), .7, .13, .09); },
  open: () => { hiss(900, .18, .4, 4200, .7); tone(note(5), .1, .1, 'triangle'); tone(note(8), .16, .12, 'triangle', note(8), .07); },
  tick: (k: number) => { tone(880 + k * 90, .04, .16, 'square', 640); hiss(3200, .02, .2); },
  hit: () => { room(.3, 1); tone(170, .35, .85, 'sine', 42); hiss(900, .13, .8, 220, .6); [5, 7, 9, 12].forEach((n, k) => bell(note(n), .5, .13, .05 + k * .055)); },
  other: () => { tone(150, .25, .6, 'sine', 48); hiss(900, .1, .6, 260, .6); },
  bad: () => { room(.15, 1.4); tone(190, .42, .3, 'sawtooth', 70); tone(196, .42, .25, 'square', 74); hiss(500, .25, .5, 130); },
  coin: (i: number) => bell(note(6 + i), .3, .11),
  peek: () => { [9, 11, 12, 14].forEach((n, k) => bell(note(n), .7, .06, k * .07)); hiss(5000, .4, .05, 9000, .8); },
  power: () => { room(.4, 1.2); [4, 7, 9, 12].forEach((n, k) => bell(note(n), .6, .12, .12 + k * .07)); hiss(2500, .35, .15, 8000, .8, .1); },
  swap: () => { hiss(700, .3, .4, 3600, .7); hiss(3600, .3, .35, 700, .7, .12); tone(300, .3, .12, 'triangle', 620); },
  taken: () => { tone(330, .16, .2, 'triangle', 300); tone(247, .3, .2, 'triangle', 210, .15); },
  zoom: () => hiss(400, .4, .35, 2600, .6),
  slam: () => { room(.05, 3); tone(130, .8, 1, 'sine', 30); hiss(700, .35, .9, 110, .5); [146.8, 220, 293.7, 370, 440].forEach((f, i) => { tone(f, 1.3, .1, 'sawtooth', f, .015); tone(f * 1.007, 1.3, .07, 'sawtooth', f * 1.007, .02 + i * .004); }); },
  roll: (len: number) => { room(.08, len + 1); const n = Math.floor(len / .045); for (let i = 0; i < n; i++) hiss(500 + i * 14, .045, .08 + .22 * i / n, 320, .9, i * .045); },
  win: () => { room(.2, 3); [5, 7, 9, 10, 12, 14, 15].forEach((n, k) => bell(note(n), .9, .15, k * .075)); [0, 2, 4].forEach((n) => tone(note(n), 1.6, .1, 'triangle', note(n), .5)); hiss(6000, 1.1, .09, 9500, .7, .3); },
  lose: () => { room(.1, 2.5); [311, 294, 262, 196].forEach((f, i) => tone(f, i === 3 ? 1 : .26, .17, 'sawtooth', i === 3 ? f * .8 : f, i * .19)); tone(90, 1, .5, 'sine', 36, .57); },
};

/** A bossa: electric piano, bass, shaker and rim. Eight bars, over and over. Bass note first, as MIDI numbers. */
const CHORDS = [[50, 65, 69, 72, 76], [43, 65, 69, 71, 76], [48, 64, 67, 71, 74], [45, 61, 67, 70, 77], [50, 65, 69, 72, 77], [44, 66, 70, 72, 77], [43, 65, 69, 71, 74], [45, 61, 65, 67, 73]];
const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12), EIGHTH = 60 / 128 / 2;
let beat = 0, when = 0;
function band(): void {
  const a = running();
  if (!a || !on.music || document.hidden) { when = 0; return; }
  if (when < a.currentTime) when = a.currentTime + .08;
  while (when < a.currentTime + .25) {
    const at = when - a.currentTime, s = beat % 16, b = beat % 8, [bass = 50, ...chord] = CHORDS[(beat >> 3) % 8]!;
    hiss(7000, .035, b % 2 ? .1 : .22, 7000, 1.5, at, music);
    if ([0, 3, 6, 10, 13].includes(s)) { hiss(1900, .025, .5, 1500, 5, at, music); tone(1700, .02, .12, 'triangle', 1500, at, music); }
    if (b % 4 === 0) tone(62, .13, .8, 'sine', 42, at, music);
    if ([0, 3, 4, 7].includes(b)) { const f = hertz(b > 2 && b < 7 ? bass - 5 : bass) / (bass < 46 ? 1 : 2); tone(f, b % 4 ? .16 : .42, .6, 'triangle', f, at, music); tone(f * 2, .12, .16, 'sine', f * 2, at, music); }
    if ([0, 3, 6, 10, 12].includes(s)) chord.forEach((n, i) => { const f = hertz(n), len = s % 4 ? .3 : .75; tone(f, len, .17, 'sine', f, at + i * .006, music); tone(f * 4, len * .15, .04, 'sine', f * 4, at + i * .006, music); });
    beat++;
    when += EIGHTH * (beat % 2 ? 1.06 : .94);
  }
}
/** Music from now until the function it returns is called. */
export function playMusic(): () => void {
  if (tables++ === 0) timer = setInterval(band, 60);
  return () => { if (--tables === 0) clearInterval(timer); };
}
