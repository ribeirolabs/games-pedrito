import { expect, test, type Page } from '@playwright/test';

/** Plays on, discarding every drawn card, until the 7, 8 or 9 turns up. */
async function until(page: Page, rank: string): Promise<void> {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  for (let i = 0; i < 60; i++) {
    await page.clock.runFor(3_300);
    await page.getByRole('button', { name: 'Monte' }).click();
    const drawn = await page.locator('.drawn .card b').textContent();
    await button('Descartar a comprada').click();
    if (drawn === rank) return;
    if (await button('Pular').count()) await button('Pular').click();
  }
  throw new Error(`No ${rank} in 60 cards`);
}

test('a 7, an 8 and a 9 on a small phone with six players', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.clock.install();
  await page.goto('/teste.html');
  await page.getByRole('button', { name: '6', exact: true }).click();
  await page.getByRole('button', { name: 'Começar' }).click();
  await page.clock.runFor(10_200);
  const mine = page.locator('.mine .card'), theirs = page.locator('.player .card'), up = page.locator('.player .up, .mine .up'), said = page.locator('.said');
  for (const rank of ['7', '8']) {
    await until(page, rank);
    await expect(said).toHaveText(rank === '7' ? 'Toque numa carta sua para ver' : 'Toque numa carta de outro jogador para ver');
    await page.screenshot({ path: `test-results/especial-${rank}.png` });
    await (rank === '7' ? mine : theirs).nth(1).click();
    // The page only follows the turn once the card is down again.
    await expect(up).toHaveCount(1);
    await expect((rank === '7' ? mine : theirs).nth(1)).toHaveClass(/up/);
    await page.clock.runFor(5_100);
    await expect(up).toHaveCount(0);
  }

  await until(page, '9');
  await theirs.nth(2).click();
  await expect(said).toHaveText('Agora toque na sua carta');
  await page.screenshot({ path: 'test-results/especial-9.png' });
  const who = await page.locator('nav [aria-pressed=true]').innerText();
  await mine.nth(0).click();
  await page.locator('nav').getByRole('button', { name: who }).click(); // the page went on to the next player
  await expect(up).toHaveCount(0);
  await expect(said).toContainText('trocou uma carta com');
});
