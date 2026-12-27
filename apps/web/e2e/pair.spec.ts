import { expect, test } from '@playwright/test';
import { room, type Player } from './player.ts';

for (const [when, whose] of [['out of turn', '.player'], ['in your own turn, after drawing', '.mine']] as const) test(`a pair ${when}, right and wrong, while another card lies on the discard`, async ({ page }) => {
  await page.clock.install();
  await page.goto('/teste.html');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('5').click();
  // Deals until someone other than the first player holds a pair.
  for (let i = 0; ; i++) {
    expect(i).toBeLessThan(30);
    await button('Começar').click();
    await page.clock.runFor(10_200);
    await page.getByText('Opções').click();
    await page.getByLabel('Espiar todas as cartas').check();
    await page.clock.runFor(3_300);
    const top = await page.getByLabel(/^Descarte:/).locator('b').textContent();
    const found = await page.locator(whose).evaluateAll((all, top) => all.flatMap((el) => {
      const ranks = [...el.querySelectorAll('.card b')].map((b) => b.textContent);
      const a = ranks.findIndex((r, k) => ranks.indexOf(r) !== k);
      const odd = ranks.findIndex((r) => r !== ranks[a]);
      return a < 0 || odd < 0 || ranks[a] === top ? [] : [{ name: el.getAttribute('aria-label')!, pair: [ranks.indexOf(ranks[a]!), a], odd }];
    })[0], top);
    if (!found) { await button('Encerrar partida').click(); continue; }

    await page.getByText('Opções').click();
    if (whose === '.player') await page.getByRole('navigation').getByRole('button', { name: found.name }).click();
    else await page.getByRole('button', { name: 'Monte' }).click();
    const card = (slot: number) => page.getByRole('button', { name: `Sua carta ${slot + 1}:` });
    await button('Descartar par').click();
    await expect(page.locator('.said')).toHaveText('Toque nas duas cartas iguais');
    await card(found.odd).click();
    await card(found.pair[0]!).click();
    await expect(page.locator('.mine .card')).toHaveCount(5);
    await page.clock.runFor(3_100);
    await button('Descartar par').click();
    await card(found.pair[0]!).click();
    await card(found.pair[1]!).click();
    await expect(page.locator('.mine .gap')).toHaveCount(2);
    await expect(page.locator('.said')).toContainText(whose === '.player' ? 'descartou um par de ' : 'Toque numa carta sua para trocar');
    await expect(page.getByLabel(/^Descarte:/).locator('b')).toHaveText(top!);
    return;
  }
});

test('a card that lands between the two taps changes nothing for the pair', async ({ browser }) => {
  const [ana, beto] = (await room(browser, ['Ana', 'Beto'])) as [Player, Player];
  await ana.set('Tempo para decorar', '3s');
  await ana.set('Espera do descarte rápido', '0s');
  await ana.set('Cartas especiais', 'Não');
  await ana.button('Começar').click();
  await expect.poll(() => ana.view?.phase).toBe('turn');
  const [now, other] = ana.view!.turn!.player === 0 ? [ana, beto] : [beto, ana];
  await now.button('Monte').click();
  await other.button('Descartar par').click();
  await other.card(0).click();
  await now.button('Descartar a comprada').click();
  await expect.poll(() => other.view!.snapOpen).toBe(true);
  await other.card(1).click();
  const { known } = other;
  if (known[0]![0] === known[1]![0]) await expect(other.page.locator('.mine .gap')).toHaveCount(2);
  else await expect(other.page.locator('.mine .card')).toHaveCount(5);
  expect([...ana.leaks, ...beto.leaks]).toEqual([]);
});
