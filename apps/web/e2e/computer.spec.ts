import { expect, test } from '@playwright/test';
import { misfits } from './player.ts';

test('against the computer: the others play by themselves until the round is over', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await page.goto('/teste.html');
  await page.getByRole('button', { name: '4', exact: true }).click();
  await page.getByRole('button', { name: 'Começar' }).click();
  await expect(page.getByRole('navigation')).toHaveCount(0);
  const status = page.locator('.status'), mine = page.getByRole('button', { name: 'Descartar', exact: false }), next = page.getByRole('button', { name: 'Continuar' });
  let turns = 0;
  for (let i = 0; i < 400 && !(await next.count()); i++) {
    await page.clock.runFor(1_000);
    if ((await status.innerText()) !== 'Sua vez!') continue;
    // The person only draws and discards, so it is one of the others who calls.
    await page.getByRole('button', { name: 'Monte' }).click();
    await page.clock.runFor(700);
    await mine.filter({ hasText: /esta|a comprada/ }).click();
    const no = page.getByRole('button', { name: 'Não quero' });
    if (await no.count()) await no.click();
    turns++;
  }
  expect(turns).toBeGreaterThan(1);
  await expect(next).toBeVisible();
  expect(await misfits(page)).toEqual([]);
  await page.screenshot({ path: 'test-results/contra-computador.png' });
  await next.click();
  await page.clock.runFor(4_000);
  await expect(status).toHaveText('Decore suas cartas');
});
