/** Films one shot of the real game, picture by picture, with its sound on the same clock. */
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

export const WIDTH = 1080, HEIGHT = 1920;
/** Where the game begins in the picture. The band with the words covers its top edge. */
export const TOP = 328;
/** The phone. */
const GAME = { w: 390, h: 850 }, FINE = 3, RATE = 48000;
/** The band ends about here, so this is the first line of the game that is seen. */
const SEEN = 480;
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), mix = (a, b, t) => a + (b - a) * t;

export async function serve() {
  const server = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, logLevel: 'error', server: { host: '127.0.0.1', port: 4197, strictPort: false } });
  await server.listen();
  return { url: `${server.resolvedUrls.local[0]}film/`, close: () => server.close() };
}

/** Where a finger goes. 'mine 2': your third card. 'their 1 0': the first card of player 1. Any other word: that button. */
const spot = (page, what) => page.evaluate((what) => {
  const [who, a, b] = what.split(' '), all = [...document.querySelectorAll('.table .card')], names = window.setup.names;
  const label = who === 'mine' ? `Sua carta ${+a + 1}:` : who === 'their' ? `${names[a]}, carta ${+b + 1}:` : who === 'discard' ? 'Descarte:' : null;
  const el = who === 'pile' ? document.querySelector('.stack') : label ? all.find((e) => e.getAttribute('aria-label').startsWith(label)) : [...document.querySelectorAll('.actions button')].find((e) => e.textContent === what);
  if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') throw new Error(`Nothing to tap: ${what} (${document.querySelector('.status').textContent})`);
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width * 0.55, y: r.y + r.height * 0.6 };
}, what);

/**
 * shot: { name, setup, from, seconds, cues, view }
 * cues: [second, 'tap', what] or [second, player, action], in seconds of the shot. Before 0 they are not seen.
 * view: [second, y, w][]: the camera. `y`: the first line of the game that is seen. `w`: how much of the width.
 */
export async function film(browser, url, shot, dir, { fps = 60, scale = 1 } = {}) {
  const page = await browser.newPage({ viewport: { width: GAME.w, height: GAME.h }, deviceScaleFactor: FINE }), broken = [];
  page.on('pageerror', (e) => broken.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) broken.push(m.text()); });
  await page.addInitScript({ path: fileURLToPath(new URL('clock.js', import.meta.url)) });
  await page.addInitScript(([setup, music]) => { window.setup = setup; localStorage.setItem('pedrito:audio', JSON.stringify({ sound: !music, music })); }, [shot.setup, !!shot.silent]);
  await page.goto(url);
  await page.waitForFunction(() => window.roll, null, { polling: 100 }).catch(() => {});
  if (broken.length) throw new Error(`${shot.name}: ${broken[0]}`);
  const cdp = await page.context().newCDPSession(page), ms = 1000 / fps, lead = shot.lead ?? 0.5, first = Math.round(lead * fps), n = Math.round(shot.seconds * fps);
  const out = { w: WIDTH * scale, h: (HEIGHT - TOP) * scale };
  const make = !shot.silent && spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-', '-vf', `scale=${out.w}:${out.h}:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-r', String(fps), `${dir}/${shot.name}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
  const step = (hand) => page.evaluate(([ms, hand]) => window.filming.step(ms, hand), [ms, hand]);
  await page.keyboard.press('Shift');
  await page.evaluate(() => { window.filming.begin(); window.roll(); });
  // The finger comes from below, and rests where it last tapped.
  const cues = [...shot.cues].sort((a, b) => a[0] - b[0]), hand = { x: 300, y: 720, down: false, seen: 0 };
  let next = 0, going = null, up = 0;
  const views = shot.view;
  for (let i = -first; i < n; i++) {
    const t = i / fps;
    await step(hand);
    // The pictures come after what happens, so a cue at 0 is in the first one.
    if (hand.down && t >= up) { hand.down = false; await page.mouse.up(); }
    while (next < cues.length && cues[next][0] <= t) {
      const [, who, what] = cues[next++];
      if (who !== 'tap') { await page.evaluate(([p, a]) => window.stage.act(p, a), [who, what]); continue; }
      const at = await spot(page, what);
      Object.assign(hand, at, { down: true, seen: 1 });
      await page.mouse.move(at.x, at.y);
      await page.mouse.down();
      up = t + 0.13; going = null;
    }
    const tap = cues.slice(next).find((c) => c[1] === 'tap'), GO = 0.38;
    if (tap && tap[0] - t <= GO && !hand.down) {
      // Its place may not be there yet, so it is looked up on the way.
      const at = await spot(page, tap[2]).catch(() => null);
      if (at) {
        going ??= { x: hand.x, y: hand.y, t };
        const k = ease(Math.min(1, (t - going.t) / Math.max(0.05, tap[0] - going.t)));
        Object.assign(hand, { x: mix(going.x, at.x, k), y: mix(going.y, at.y, k), seen: Math.min(1, hand.seen + 0.15) });
      }
    } else if (!hand.down && t > up + 0.25) hand.seen = Math.max(0, hand.seen - 0.1);
    if (broken.length) throw new Error(`${shot.name} at ${t.toFixed(2)}: ${broken[0]}`);
    if (i < 0 || shot.silent) continue;
    const to = views.findIndex((v) => v[0] > t), b = to < 0 ? views.at(-1) : views[to], a = to < 0 ? b : views[Math.max(0, to - 1)];
    const k = a === b ? 0 : ease((t - a[0]) / (b[0] - a[0])), y = mix(a[1], b[1], k), w = mix(a[2] ?? GAME.w, b[2] ?? GAME.w, k), px = w / WIDTH;
    const h = (HEIGHT - TOP) * px, clip = { x: (GAME.w - w) / 2, y: Math.max(0, Math.min(GAME.h - h, y - (SEEN - TOP) * px)), width: w, height: h, scale: out.w / (w * FINE) };
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, optimizeForSpeed: true, captureBeyondViewport: false, clip });
    if (!make.stdin.write(Buffer.from(data, 'base64'))) await once(make.stdin, 'drain');
  }
  if (make) { make.stdin.end(); await once(make, 'close'); }
  const sound = Buffer.from(await page.evaluate(() => window.filming.heard()), 'base64'), from = Math.round(lead * RATE) * 2;
  writeFileSync(`${dir}/${shot.name}.pcm`, sound.subarray(from, from + Math.round(shot.seconds * RATE) * 2));
  await page.close();
  console.log(shot.name);
}
export const ffmpeg = (...args) => execFileSync('ffmpeg', ['-y', '-v', 'error', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
