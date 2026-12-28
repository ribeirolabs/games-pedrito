/**
 * node film/make.mjs <folder> <film> [shot...]: makes a film from `films.mjs`, upright, 1080 by 1920.
 * With names of shots only those are filmed again, and with `none` it is only put together. DRAFT=1 is quick: 30 pictures a second.
 */
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { ffmpeg, film, HEIGHT, serve, TOP, WIDTH } from './camera.mjs';
import * as films from './films.mjs';
import { BEAT, music as record } from './shots.mjs';
import { air, boom, clap, kick, RATE } from './sound.mjs';

const [dir, which, ...only] = process.argv.slice(2), draft = !!process.env.DRAFT, fps = draft ? 30 : 60, it = films[which];
if (!dir || !it) throw new Error(`node film/make.mjs <folder> <${Object.keys(films).join('|')}>`);
mkdirSync(dir, { recursive: true });
const { url, close } = await serve(), browser = await chromium.launch(), CARD = it.card ?? 3.5;
let total = 0;
const shots = it.shots.map((s) => { const from = total; total += s.seconds; return { ...s, from }; }), end = total + CARD;

const queue = only.includes('none') ? [] : shots.filter((s) => !only.length || only.includes(s.name));
if (!existsSync(`${dir}/music.pcm`)) queue.unshift(record(75));
await Promise.all([1, 2, 3].map(async () => { for (let s; (s = queue.shift()); ) await film(browser, url, s, dir, { fps: s.silent ? 60 : fps }); }));

// ---------- the sound
const pcm = (file) => { const raw = readFileSync(file), out = new Float32Array(raw.length / 2); for (let i = 0; i < out.length; i++) out[i] = raw.readInt16LE(i * 2) / 32768; return out; };
const all = new Float32Array(Math.round(end * RATE)), game = pcm(`${dir}/music.pcm`), first = game.findIndex((v) => Math.abs(v) > 0.001);
for (const s of shots) {
  const heard = pcm(`${dir}/${s.name}.pcm`), to = Math.round(s.from * RATE);
  for (let i = 0; i < heard.length && to + i < all.length; i++) all[to + i] += heard[i] * (it.effects ?? 1) * Math.min(1, i / 200, (heard.length - i) / 1500);
  if (s.from) air(all, s.from, 0.5);
}
const quiet = (it.quiet ?? []), silent = (t) => quiet.some(([a, b]) => t >= a - 0.01 && t < b - 0.01), said = (it.voice ?? []).map((v) => ({ ...v, sound: pcm(`${dir}/${v.file}`).slice(Math.round((v.from ?? 0) * RATE), v.to && Math.round(v.to * RATE)) }));
const talking = new Float32Array(all.length);
for (const v of said) for (let i = 0, at = Math.round(v.at * RATE); i < v.sound.length && at + i < all.length; i++) { talking[at + i] = 1; all[at + i] = all[at + i] * 0.45 + v.sound[i] * (it.voiceLevel ?? 1.5) * Math.min(1, i / 300, (v.sound.length - i) / 900); }
let level = 1;
for (let i = 0; i < all.length; i++) {
  const t = i / RATE, want = silent(t) ? 0 : t > total ? Math.max(0, 1 - (t - total - CARD + 1.2) / 1.2) : talking[i] ? 0.4 : 1;
  level += (Math.min(1, want) - level) * (want < level ? 0.002 : 0.0006);
  if (first + i < game.length) all[i] += game[first + i] * level * (it.music ?? 2.6);
}
for (let k = 0; k * BEAT < total + 0.01; k++) if (!silent(k * BEAT)) { const v = talking[Math.round(k * BEAT * RATE)] ? 0.4 : 1; kick(all, k * BEAT, 0.3 * v); if (k % 2) clap(all, k * BEAT, 0.12 * v); }
air(all, total, 0.7);
boom(all, total, 0.55);
const mixed = Buffer.alloc(all.length * 2);
for (let i = 0; i < all.length; i++) mixed.writeInt16LE(Math.round(Math.tanh(all[i] * 0.55) * 32000), i * 2);
writeFileSync(`${dir}/${which}.pcm`, mixed);
/** As loud as the others in Reels and Shorts. */
const LOUD = -15, heard = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', `${dir}/${which}.pcm`, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
const gain = LOUD - Number(/I:\s+(-?[\d.]+) LUFS/.exec(heard)[1]) + 1;

// ---------- the words, over it
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
await page.goto(`${url}words.html`);
await page.waitForFunction(() => window.paint);
writeFileSync(`${dir}/${which}.txt`, shots.map((s) => `file '${dir}/${s.name}.mp4'`).join('\n'));
const file = `${dir}/pedrito-${which}${draft ? '-rascunho' : ''}.mp4`, rate = ['-framerate', String(fps)], BAND = 480;
/** Pictures into ffmpeg, one at a time. */
async function pipe(args, count, picture) {
  const make = spawn('ffmpeg', ['-y', '-v', 'error', ...args], { stdio: ['pipe', 'inherit', 'inherit'] }), done = once(make, 'close');
  for (let i = 0; i < count; i++) if (!make.stdin.write(await picture(i))) await Promise.race([once(make.stdin, 'drain'), done.then(() => { throw new Error('ffmpeg stopped'); })]);
  make.stdin.end();
  if ((await done)[0]) throw new Error('ffmpeg failed');
}
await pipe(['-f', 'image2pipe', '-c:v', 'mjpeg', ...rate, '-i', '-', '-vf', 'format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-r', String(fps), `${dir}/card.mp4`], Math.round(CARD * fps), async (i) => {
  await page.evaluate((t) => window.paint(null, t), i / fps);
  return page.screenshot({ type: 'jpeg', quality: 95 });
});
let key = '', png;
await pipe(['-f', 'concat', '-safe', '0', '-i', `${dir}/${which}.txt`, '-f', 'image2pipe', '-c:v', 'png', ...rate, '-i', '-', '-i', `${dir}/card.mp4`, '-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', `${dir}/${which}.pcm`,
  '-filter_complex', `[0]pad=${WIDTH}:${HEIGHT}:0:${TOP}[g];[g][1]overlay=0:0,format=yuv420p,setsar=1[f];[2]format=yuv420p,setsar=1[c];[f][c]concat=n=2[v]`, '-map', '[v]', '-map', '3:a', '-c:v', 'libx264', '-preset', draft ? 'veryfast' : 'medium', '-crf', draft ? '24' : '17', '-maxrate', '14M', '-bufsize', '28M', '-profile:v', 'high', '-r', String(fps),
  '-af', `volume=${gain.toFixed(1)}dB,alimiter=limit=0.84:attack=2:release=60:level=disabled`, '-ar', String(RATE), '-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-movflags', '+faststart', file], Math.round(total * fps), async (i) => {
  const t = i / fps, w = it.words.findLast((x) => x.at <= t + 0.001) ?? { at: 0, text: '' }, lit = w.said ? w.said.findLastIndex((from) => from <= t) : -1, now = JSON.stringify([w.text, w.at, Math.min(t - w.at, 0.15), lit]);
  if (now !== key) { key = now; await page.evaluate(([text, since, lit]) => window.paint(text, since, lit), [w.text, t - w.at, lit]); png = await page.screenshot({ omitBackground: true, type: 'png', clip: { x: 0, y: 0, width: WIDTH, height: BAND } }); }
  return png;
});
await browser.close(); await close();
console.log(file, end.toFixed(1));
