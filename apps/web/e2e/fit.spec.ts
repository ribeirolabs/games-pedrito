import { expect, test } from '@playwright/test';

const SCREENS = { 'celular-pequeno': [360, 640], celular: [390, 844], 'tablet-em-pe': [768, 1024], 'tablet-deitado': [1024, 768], computador: [1440, 900] } as const;

for (const [name, [width, height]] of Object.entries(SCREENS)) for (const count of [2, 4, 6])
  test(`${count} players fit on ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // Time passes when the test says so.
    await page.clock.install();
    await page.goto('/teste.html');
    await page.getByRole('button', { name: String(count), exact: true }).click();
    const memorize = page.locator('.settings > div').first();
    while ((await memorize.locator('output').innerText()) !== '3s') await memorize.getByRole('button', { name: 'menos' }).click();
    await page.getByRole('button', { name: 'Começar' }).click();
    const fits = async () => {
      const [w, h] = await page.evaluate(() => { const g = document.querySelector('.game')!; return [g.scrollWidth - g.clientWidth, g.scrollHeight - g.clientHeight]; });
      expect(w).toBeLessThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(0);
    };
    await fits();
    await page.clock.runFor(3_100);
    await expect(page.locator('.status')).toContainText('Sua vez');
    await page.clock.runFor(3_300);
    await page.getByRole('button', { name: 'Monte' }).click();
    await fits();
    await page.screenshot({ path: `test-results/${name}-${count}.png` });
    await page.getByRole('button', { name: 'Descartar a comprada' }).click();
    await page.getByRole('button', { name: 'Pedrito!' }).click();
    await page.getByRole('button', { name: 'Confirmar Pedrito!' }).click();
    for (let i = 1; i < count; i++) {
      await page.clock.runFor(3_300);
      await page.getByRole('button', { name: 'Monte' }).click();
      await page.getByRole('button', { name: 'Descartar a comprada' }).click();
    }
    await page.clock.runFor(6_300);
    await expect(page.locator('.result')).toBeVisible();
    await fits();
    await page.screenshot({ path: `test-results/${name}-${count}-fim.png` });
  });
