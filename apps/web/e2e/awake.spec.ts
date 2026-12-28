import { expect, test, type Page } from '@playwright/test';

/** Counts what the page asks of the display, in place of the browser. */
const watch = (page: Page) => page.addInitScript(() => {
  let on = 0;
  Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => {
    const lock = { released: false, release: async () => { if (!lock.released) on--; lock.released = true; } };
    on++;
    return lock;
  } } });
  Object.assign(window, { awake: () => on });
});
const awake = (page: Page) => expect.poll(() => page.evaluate(() => (window as never as { awake(): number }).awake()));
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

test('the display stays on in a match against the computer, and no longer after it', async ({ page }) => {
  await watch(page);
  await page.goto('/');
  await press(page, 'Jogar contra o computador');
  await awake(page).toBe(0);
  await press(page, 'Começar');
  await awake(page).toBe(1);
  await press(page, 'Menu');
  await press(page, 'Sair da partida');
  await press(page, 'Sair');
  await awake(page).toBe(0);
});

test('the display stays on while waiting for the others in a room', async ({ page }) => {
  await watch(page);
  await page.goto('/');
  await page.getByLabel('Seu apelido').fill('Ana');
  await awake(page).toBe(0);
  await press(page, 'Criar uma sala');
  await expect(page.locator('.people')).toContainText('Ana');
  await awake(page).toBe(1);
});
