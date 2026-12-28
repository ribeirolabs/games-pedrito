/** node film/try.mjs <folder> <shot>...: a contact sheet of a shot, quick and small. */
import { chromium } from '@playwright/test';
import { ffmpeg, film, serve } from './camera.mjs';
import * as shots from './shots.mjs';
const [dir, ...names] = process.argv.slice(2), server = await serve(), browser = await chromium.launch();
await Promise.all(names.map(async (n) => {
  try { await film(browser, server.url, shots[n], dir, { fps: 30, scale: 0.5 }); } catch (e) { return console.log(n, e.message.slice(0, 400)); }
  ffmpeg('-i', `${dir}/${n}.mp4`, '-vf', 'fps=3,scale=270:-1,tile=8x2', '-frames:v', '1', `${dir}/${n}.png`);
}));
await browser.close(); await server.close();
