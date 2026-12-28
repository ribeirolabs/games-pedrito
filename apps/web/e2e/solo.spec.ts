import { expect, test, type Page } from '@playwright/test';
import { misfits, setRule } from './player.ts';

/** The cards of the first screens move by the browser's own clock. */
const shot = async (page: Page, name: string) => { await page.waitForTimeout(1_200); await page.screenshot({ path: `test-results/${name}.png` }); };
const status = (page: Page) => page.locator('.status'), button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const mine = (page: Page) => page.locator('.card[aria-label^="Sua carta"]');

async function setUp(page: Page, opponents: number): Promise<void> {
  await button(page, 'Jogar contra o computador').click();
  await button(page, String(opponents)).click();
}
/** From the deal to the first turn. */
async function open(page: Page): Promise<void> {
  await page.clock.runFor(2_000);
  await expect(status(page)).toHaveText('Escolha 2 cartas para ver');
  for (const slot of [0, 3]) await mine(page).nth(slot).click();
  await page.clock.runFor(5_500);
  await expect(status(page)).toHaveText('Decore suas cartas');
}
/** Until the person's turn. false: the round is over. */
async function myTurn(page: Page): Promise<boolean> {
  for (let i = 0; i < 200; i++) {
    if ((await status(page).innerText()) === 'Sua vez!') return true;
    if (await button(page, 'Continuar').count()) return false;
    await page.clock.runFor(1_000);
  }
  throw new Error('Nobody plays');
}
async function drawAndDiscard(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Monte' }).click();
  await page.clock.runFor(700);
  await button(page, 'Descartar esta').click();
  // A 7, 8 or 9 first tells what it does, and only then asks.
  await page.clock.runFor(1_500);
  const no = page.getByRole('button', { name: /^Não quero/ });
  if (await no.count()) await no.click();
}
/** Cards of others that lie face down, and still say in the page which they are. */
const given = (page: Page) => page.locator('.card[aria-label*=", carta "][data-face=down] b');

test('from the first screen: a match with no name, no room and no server, that goes on after a reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  const asked: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/api')) asked.push(r.url()); });
  page.on('websocket', (ws) => asked.push(ws.url()));
  await page.clock.install();
  await page.goto('/');
  await page.clock.runFor(1_500);
  await shot(page, 'solo-inicio');
  await setUp(page, 3);
  await page.locator('button.rules').click();
  await setRule(page, 'Limite de pontos', '50 pts');
  await button(page, 'Pronto').click();
  await expect(page.locator('button.rules')).toContainText('até 50 pontos');
  await page.clock.runFor(1_000);
  await shot(page, 'solo-preparar');
  await button(page, 'Começar').click();
  await open(page);
  await expect(page.locator('.plate')).toHaveCount(4);
  await expect(page.locator('.plate', { hasText: 'Ana' })).toBeVisible();
  let turns = 0;
  while (turns < 2 && await myTurn(page)) {
    await expect(given(page)).toHaveCount(0);
    await drawAndDiscard(page);
    turns++;
  }
  expect(turns).toBeGreaterThan(0);
  // The others never stop playing, so a card may be on its way: it fits once it has arrived.
  await expect.poll(async () => { await page.clock.runFor(500); return misfits(page); }, { timeout: 10_000 }).toEqual([]);
  await button(page, 'Menu').click();
  await expect(page.getByRole('dialog')).toContainText('até 50 pontos');
  await page.clock.runFor(500);
  await shot(page, 'solo-menu');
  await button(page, 'Voltar ao jogo').click();

  await myTurn(page);
  const print = await page.locator('.plates').innerText(), pile = await page.getByRole('button', { name: 'Monte' }).getAttribute('aria-label');
  await page.reload();
  await page.clock.runFor(1_500);
  await shot(page, 'solo-continuar');
  await page.clock.fastForward(600_000);
  await button(page, 'Continuar partida').click();
  await page.clock.runFor(200);
  expect(await page.locator('.plates').innerText()).toBe(print);
  expect(await page.getByRole('button', { name: 'Monte' }).getAttribute('aria-label')).toBe(pile);
  // The others still play.
  if (await myTurn(page)) { await drawAndDiscard(page); await myTurn(page); }

  // Leaving is for good, and the choice stays.
  await button(page, 'Menu').click();
  await button(page, 'Sair da partida').click();
  await button(page, 'Sair').click();
  await expect(button(page, 'Continuar partida')).toHaveCount(0);
  await button(page, 'Jogar contra o computador').click();
  await expect(button(page, '3')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('button.rules')).toContainText('até 50 pontos');
  expect(asked).toEqual([]);
});

test('out of sight the match stands still', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await setUp(page, 1);
  await button(page, 'Começar').click();
  await open(page);
  expect(await myTurn(page)).toBe(true);
  const see = (state: 'hidden' | 'visible') => page.evaluate((state) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => state === 'hidden' });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
  const table = () => page.locator('.table').getByRole('button', { name: /Monte|Descarte/ }).evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')));
  await page.clock.runFor(20_000);
  await see('hidden');
  const before = await table();
  await page.clock.runFor(45_000);
  expect(await table()).toEqual(before);
  await see('visible');
  expect(await table()).toEqual(before);
  // The whole time to decide again. The other one may discard a pair meanwhile.
  await page.clock.runFor(15_000);
  await expect(status(page)).toHaveText('Sua vez!');
  // Back in sight, the clock runs again.
  await page.clock.runFor(20_000);
  await expect(status(page)).not.toHaveText('Sua vez!');
});

test('after one visit it opens and plays without internet', async ({ page, context }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated');
  await context.setOffline(true);
  expect(await page.evaluate(() => fetch('/api/rooms', { method: 'POST' }).then(() => 'answered', () => 'nobody'))).toBe('nobody');
  await page.clock.install();
  await page.goto('/?sala=ABCD');
  await expect(button(page, 'Entrar na sala')).toBeVisible();
  await expect(button(page, 'Jogar contra o computador')).toHaveCount(0);
  await page.goto('/');
  await page.clock.runFor(1_500);
  // The backs of the cards wait for these.
  expect(await page.evaluate(() => document.fonts.load("italic 900 92px 'Rubik Variable'").then((fonts) => fonts.length))).toBeGreaterThan(0);
  await shot(page, 'solo-inicio-tablet');
  await setUp(page, 4);
  await page.clock.runFor(1_000);
  await shot(page, 'solo-preparar-tablet');
  await button(page, 'Começar').click();
  await open(page);
  if (await myTurn(page)) await drawAndDiscard(page);
  await page.clock.runFor(1_600);
  expect(await misfits(page)).toEqual([]);
  await shot(page, 'solo-mesa-tablet');
  await page.reload();
  await page.clock.runFor(1_500);
  await shot(page, 'solo-continuar-tablet');
  await button(page, 'Continuar partida').click();
  await expect(page.locator('.plate')).toHaveCount(5);
});
