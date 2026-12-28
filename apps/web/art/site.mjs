/** Draws design/site, the pictures of the game for ribeirolabs.games: node art/site.mjs, in apps/web. */
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const here = (path) => fileURLToPath(new URL(path, import.meta.url)), to = here('../../../design/site/');
mkdirSync(to, { recursive: true });
const server = await createServer({ root: here('.'), configFile: false, logLevel: 'error', server: { port: 4193 } });
await server.listen();
const browser = await chromium.launch();
async function open(scene, width, height, deviceScaleFactor) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  page.on('pageerror', (e) => console.log(scene, e.message));
  await page.goto(`${server.resolvedUrls.local[0]}#${scene}`);
  await page.locator('body[data-ok]').waitFor();
  await page.waitForTimeout(600);
  return page;
}
for (const [scene, file] of [['capa', '1'], ['partida', '2'], ['especiais', '3']]) await (await open(scene, 1200, 750, 1.6)).screenshot({ path: `${to}${file}.png` });
const page = await open('camadas', 1560, 1700, 1);
await page.screenshot({ path: `${to}tela.png`, omitBackground: true, clip: { x: 0, y: 0, width: 1560, height: 1070 } });
for (const [i, name] of ['verso', 'dama', 'nove'].entries()) await page.screenshot({ path: `${to}peca-${name}.png`, omitBackground: true, clip: { x: i * 380, y: 1100, width: 365, height: 447 } });
const icon = await browser.newPage({ viewport: { width: 512, height: 512 } });
await icon.setContent(`<style>body{margin:0}svg{display:block}</style>${readFileSync(here('../public/icons/favicon.svg'), 'utf8').replace('rx="15"', '')}`);
await icon.screenshot({ path: `${to}icone.png` });
await browser.close(); await server.close();
