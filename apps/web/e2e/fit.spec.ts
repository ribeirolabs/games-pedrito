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
    await page.clock.runFor(2_000);
    const mine = page.locator('.card[aria-label^="Sua carta"]'), up = mine.and(page.locator('[data-face=up]')), chosen = page.locator('.card.chosen');
    await expect(page.locator('.status')).toHaveText('Escolha 2 cartas para ver');
    // One person chooses for all.
    for (let i = 0; i < count; i++) {
      await expect(chosen).toHaveCount(0);
      await mine.nth(3).click();
      await expect(chosen).toHaveCount(1);
      if (i === 0) await fits('escolher');
      await expect(up).toHaveCount(0);
      await mine.nth(0).click();
    }
    await page.clock.runFor(1_000);
    await expect(up).toHaveCount(2);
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

// The Claude app opens a page under its top bar, and moves it below the bar a moment later.
test('the table follows when the space kept for a top bar turns into a smaller screen', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 });
  await page.clock.install();
  await page.goto('/teste.html');
  await page.getByRole('button', { name: '2', exact: true }).click();
  await page.getByRole('button', { name: 'Começar' }).click();
  const screen = (height: number, bar: number) => page.evaluate(([height, bar]) => {
    document.getElementById('root')!.style.height = `${height}px`;
    document.querySelector<HTMLElement>('.table')!.style.paddingTop = `${bar}px`;
  }, [height, bar] as const);
  const plate = async () => (await page.locator('.plate', { hasText: 'Beto' }).boundingBox())!.y;
  await screen(874, 116);
  await page.clock.runFor(2_500);
  expect(await misfits(page)).toEqual([]);
  const under = await plate();
  for (const [height, bar, moved] of [[758, 0, 116], [758, 60, 56], [874, 116, 0]] as const) {
    await screen(height, bar);
    await page.clock.runFor(1_500);
    expect(await misfits(page)).toEqual([]);
    // A hair the other way rounds to -0, which is not `toBe(0)`.
    expect(Math.round(under - (await plate())) + 0).toBe(moved);
  }
});
