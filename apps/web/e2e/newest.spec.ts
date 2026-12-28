import { expect, test, type Page } from '@playwright/test';

test.use({ serviceWorkers: 'block' });
/** From now on the server has another build, until the page is loaded again. */
async function publish(page: Page): Promise<void> {
  await page.route('**/', async (route) => {
    if (route.request().isNavigationRequest()) return route.continue();
    const answer = await route.fetch();
    await route.fulfill({ response: answer, body: (await answer.text()).replace(/\/assets\/index-[^"]+\.js/, '/assets/index-other.js') });
  });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}
const news = (page: Page) => page.getByRole('button', { name: 'Tem uma versão nova Atualizar' });

for (const [name, width, height] of [['celular', 390, 780], ['pequeno', 360, 640], ['tablet', 1024, 768]] as const) {
  test(`a new version is offered on the first screen and in the lobby: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Criar uma sala' })).toBeVisible();
    await page.waitForTimeout(700);
    await expect(news(page)).toHaveCount(0);
    await publish(page);
    await expect(news(page)).toBeInViewport({ ratio: 1 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `test-results/versao-inicio-${name}.png` });
    await page.getByLabel('Seu apelido').fill('Ana');
    await page.unroute('**/');
    await Promise.all([page.waitForEvent('load'), news(page).click()]);
    await expect(page.getByLabel('Seu apelido')).toHaveValue('Ana');
    await expect(news(page)).toHaveCount(0);

    await page.getByRole('button', { name: 'Criar uma sala' }).click();
    await expect(page.locator('.people')).toContainText('Ana');
    const url = page.url();
    await publish(page);
    await expect(news(page)).toBeInViewport({ ratio: 1 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `test-results/versao-lobby-${name}.png` });
    await page.unroute('**/');
    await Promise.all([page.waitForEvent('load'), news(page).click()]);
    // Back in the same room, by itself.
    await expect(page.locator('.people')).toContainText('Ana');
    expect(page.url()).toBe(url);
    await expect(news(page)).toHaveCount(0);
  });
}
