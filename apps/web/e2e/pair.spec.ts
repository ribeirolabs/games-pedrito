import { expect, test } from '@playwright/test';
import { room, setRule, type Player } from './player.ts';

for (const [when, whose] of [['out of turn', 'others'], ['in your own turn, after drawing', 'me']] as const) test(`a pair ${when}, right and wrong, while another card lies on the discard`, async ({ page }) => {
  await page.clock.install();
  await page.goto('/teste.html');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Controlo todos').click();
  await button('5').click();
  await setRule(page, 'Cartas vistas no início', '4');
  // Deals until someone other than the first player holds a pair.
  for (let i = 0; ; i++) {
    expect(i).toBeLessThan(30);
    await button('Começar').click();
    await page.clock.fastForward(10_200);
    await button('Menu').click();
    await page.getByLabel('Espiar todas as cartas').check();
    await button('Voltar ao jogo').click();
    await page.clock.fastForward(4_300);
    await page.clock.runFor(50);
    const top = await page.getByLabel(/^Descarte:/).locator('b').textContent();
    const hands = await page.locator('.card').evaluateAll((all) => all.flatMap((el) => {
      const [, name = '', , slot = ''] = /^(Sua carta|([^,]+), carta) (\d+):/.exec(el.getAttribute('aria-label')!) ?? [];
      return name ? [{ name: name.replace(', carta', ''), slot: Number(slot) - 1, rank: el.querySelector('b')?.textContent }] : [];
    }));
    const found = [...new Set(hands.map((c) => c.name))].filter((name) => (name === 'Sua carta') === (whose === 'me')).flatMap((name) => {
      const hand = hands.filter((c) => c.name === name), first = hand.find((c) => c.rank !== top && hand.some((o) => o !== c && o.rank === c.rank));
      const second = hand.find((c) => c !== first && c.rank === first?.rank), odd = hand.find((c) => c.rank !== first?.rank);
      return first && second && odd ? [{ name, pair: [first.slot, second.slot], odd: odd.slot }] : [];
    })[0];
    if (!found) { await button('Menu').click(); await button('Encerrar partida').click(); continue; }

    if (whose === 'others') await page.getByRole('navigation').getByRole('button', { name: found.name }).click();
    else await page.getByRole('button', { name: 'Monte' }).click();
    const card = (slot: number) => page.getByRole('button', { name: `Sua carta ${slot + 1}:` });
    const mine = page.locator('.card[aria-label^="Sua carta"]'), rest = () => page.clock.runFor(1_200);
    await rest();
    await button('Descartar par').click();
    await expect(page.locator('.hint')).toHaveText('Toque em duas cartas suas iguais');
    await card(found.odd).click();
    await card(found.pair[0]!).click();
    await expect(mine).toHaveCount(5);
    await expect(page.locator('.said')).toContainText('errou');
    await page.clock.runFor(4_300);
    await button('Descartar par').click();
    await card(found.pair[0]!).click();
    await card(found.pair[1]!).click();
    await rest();
    await expect(mine).toHaveCount(3);
    await expect(page.locator('.hole')).toHaveCount(2);
    await expect(page.locator('.said')).toContainText('descartou um par de ');
    await expect(page.getByLabel(/^Descarte:/).locator('b')).toHaveText(top!);
    return;
  }
});

test('a card that lands between the two taps changes nothing for the pair', async ({ browser }) => {
  const [ana, beto] = (await room(browser, ['Ana', 'Beto'])) as [Player, Player];
  await ana.set('Tempo para decorar', '3s');
  await ana.set('Espera do descarte rápido', '0s');
  await ana.set('Cartas especiais', 'Não');
  await ana.set('Cartas vistas no início', '4');
  await ana.button('Começar').click();
  await expect.poll(() => ana.view?.phase).toBe('turn');
  const [now, other] = ana.view!.turn!.player === 0 ? [ana, beto] : [beto, ana];
  await now.button('Monte').click();
  await other.button('Descartar par').click();
  await other.card(0).click();
  await now.button('Descartar esta').click();
  await expect.poll(() => other.view!.snapOpen).toBe(true);
  await other.card(1).click();
  const { known } = other;
  if (known[0]![0] === known[1]![0]) await expect(other.mine).toHaveCount(2);
  else await expect(other.mine).toHaveCount(5);
  expect([...ana.leaks, ...beto.leaks]).toEqual([]);
});
