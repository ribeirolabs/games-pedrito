import { expect, test, type Page } from '@playwright/test';
import { misfits, setRule } from './player.ts';

async function start(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Começar' }).click();
  await page.clock.fastForward(10_200);
}

/** Plays on, discarding every drawn card, until the 7, 8 or 9 turns up. */
async function until(page: Page, rank: string): Promise<void> {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  for (let i = 1; i < 300; i++) {
    // Now and then all four are in the players' hands and never come: deal again.
    if (i % 40 === 0) {
      await button('Menu').click();
      await button('Encerrar partida').click();
      await start(page);
    }
    await page.clock.fastForward(3_300);
    await page.getByRole('button', { name: 'Monte' }).click();
    await page.clock.runFor(300);
    const drawn = await page.getByLabel(/^Carta comprada:/).locator('b').textContent();
    await button('Descartar esta').click();
    if (drawn === rank) return page.clock.runFor(2_600); // no wait for the quick discard
    const no = page.getByRole('button', { name: 'Não quero' });
    if (await no.count()) await no.click();
  }
  throw new Error(`No ${rank} in 300 cards`);
}

test('one of your own that goes out in a swap can be used too', async ({ page }) => {
  await page.clock.install();
  await page.goto('/teste.html');
  await page.getByRole('button', { name: 'Controlo todos' }).click();
  await page.getByRole('button', { name: '2', exact: true }).click();
  await start(page);
  const mine = page.locator('.card[aria-label^="Sua carta"]'), status = page.locator('.status');
  const uses = ['Veja uma carta sua', 'Veja a carta de alguém', 'Troque uma carta com alguém'];
  await page.clock.fastForward(60_000); // nobody chose: the cards open
  await page.clock.fastForward(11_000);
  for (let i = 0; i < 80; i++) {
    await page.clock.fastForward(3_300);
    await page.getByRole('button', { name: 'Monte' }).click();
    await page.clock.runFor(200);
    await mine.nth(0).click();
    const use = await status.innerText();
    if (!uses.includes(use)) continue;
    // A nervous second tap chooses nothing.
    await mine.nth(0).dispatchEvent('pointerdown');
    await page.clock.runFor(1_000);
    await expect(status).toHaveText(use);
    await expect(page.getByRole('button', { name: /^Não quero/ })).toBeVisible();
    return;
  }
  throw new Error('No 7, 8 or 9 in 80 swaps');
});

test('a 7, an 8 and a 9 on a small phone with five players', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.clock.install();
  await page.goto('/teste.html');
  await page.getByRole('button', { name: 'Controlo todos' }).click();
  await page.getByRole('button', { name: '5', exact: true }).click();
  await setRule(page, 'Cartas vistas no início', '4');
  await start(page);
  const mine = page.locator('.card[aria-label^="Sua carta"]'), theirs = page.locator('.card[aria-label*=", carta "]'), up = page.locator('.card[aria-label*="arta "][data-face=up]:not([aria-label^="Carta comprada"])');
  const status = page.locator('.status'), hint = page.locator('.hint');
  for (const rank of ['7', '8']) {
    await until(page, rank);
    await expect(status).toHaveText(rank === '7' ? 'Veja uma carta sua' : 'Veja a carta de alguém');
    // For an 8, their cards have grown enough for a finger.
    expect(await misfits(page)).toEqual([]);
    await page.screenshot({ path: `test-results/especial-${rank}.png` });
    await (rank === '7' ? mine : theirs).nth(1).click();
    // The page only follows the turn once the card is down again.
    await expect(up).toHaveCount(1);
    // An eye instead of the points of whoever looks, and the same blue round the card.
    await expect(page.locator('.plate.looking')).toHaveText('Você');
    await expect(page.locator('.card.watched')).toHaveCount(1);
    await page.clock.runFor(900);
    expect(await misfits(page)).toEqual([]);
    await page.screenshot({ path: `test-results/especial-${rank}-vendo.png` });
    if (rank === '7') await page.clock.runFor(2_300); else await page.getByRole('button', { name: 'Já vi' }).click();
    await expect(up).toHaveCount(0);
    await expect(page.locator('.looking, .watched, .eye')).toHaveCount(0);
  }

  await until(page, '9');
  expect(await misfits(page)).toEqual([]);
  await mine.nth(0).click();
  await expect(hint).toHaveText('2º: toque na carta da outra pessoa');
  await page.clock.runFor(1_200);
  expect(await misfits(page)).toEqual([]);
  await page.screenshot({ path: 'test-results/especial-9.png' });
  const who = await page.locator('nav [aria-pressed=true]').innerText();
  await theirs.nth(2).click();
  await expect(page.locator('nav [aria-pressed=true]')).not.toHaveText(who); // the page went on to the next player
  // The quick discard begins only once the two cards have arrived, with all its time.
  const quick = page.locator('.table.snapping'), left = () => page.locator('.ring').evaluate((e) => Number(getComputedStyle(e).getPropertyValue('--p')));
  await page.clock.runFor(700);
  await expect(quick).toHaveCount(0);
  await expect(status).toHaveText('Trocando as cartas');
  await page.screenshot({ path: 'test-results/especial-9-trocando.png' });
  await page.clock.runFor(600);
  await expect(quick).toHaveCount(1);
  await expect(status).toHaveText('Descarte rápido!');
  expect(await left()).toBeGreaterThan(.65); // the clock of the test goes on by itself too. Counted from the trade it would be .57 at most
  await page.clock.runFor(400);
  await page.screenshot({ path: 'test-results/especial-9-depois.png' });
  await expect(up).toHaveCount(0);
});
