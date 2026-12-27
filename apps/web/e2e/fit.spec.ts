import { expect, test } from '@playwright/test';
import { misfits } from './player.ts';

const SCREENS = { 'celular-pequeno': [360, 640], celular: [390, 844], 'tablet-em-pe': [768, 1024], 'tablet-deitado': [1024, 768], computador: [1440, 900] } as const;

for (const [name, [width, height]] of Object.entries(SCREENS)) for (const count of [2, 3, 4, 5])
  test(`${count} players fit on ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // Time passes when the test says so.
    await page.clock.install();
    await page.goto('/teste.html');
    await page.getByRole('button', { name: 'Controlo todos' }).click();
    await page.getByRole('button', { name: String(count), exact: true }).click();
    await page.getByRole('button', { name: 'Começar' }).click();
    const fits = async (what: string) => {
      await page.clock.runFor(1_600);
      expect(await misfits(page), what).toEqual([]);
      await page.screenshot({ path: `test-results/${name}-${count}-${what}.png` });
    };
    await page.clock.runFor(3_000);
    await expect(page.locator('.card[aria-label^="Sua carta"][data-face=up]')).toHaveCount(2);
    await fits('decorar');
    await page.clock.runFor(9_000);
    await expect(page.locator('.status')).toHaveText('Sua vez!');
    await fits('vez');
    await page.getByRole('button', { name: 'Monte' }).click();
    await fits('comprou');
    await page.getByRole('button', { name: 'Descartar esta' }).click();
    await fits('descartou');
    const no = page.getByRole('button', { name: 'Não quero' });
    if (await no.count()) await no.click();
    await page.clock.runFor(3_300);
    await page.getByRole('button', { name: 'Pedrito!' }).click();
    await page.getByRole('button', { name: 'Sim, Pedrito!' }).click();
    await page.clock.runFor(15_000);
    await expect(page.locator('.status')).toHaveText(/acertou!|errou!/);
    await expect(page.locator('.card[aria-label*="arta "][data-face=down]')).toHaveCount(0);
    await fits('fim');
  });
