import { expect, test } from '@playwright/test';
import { Player, room } from './player.ts';

test('four devices play a whole match, racing for every quick discard', async ({ browser }) => {
  const players = await room(browser, ['Ana', 'Beto', 'Cida', 'Duda']), [host] = players as [Player];
  await host.set('Tempo para decorar', '3s');
  await host.set('Espera do descarte rápido', '1s');
  await host.set('Limite de pontos', '40 pts');
  await expect(players[1]!.page.locator('.settings')).toContainText('40 pts');
  await expect(players[1]!.button('Começar')).toHaveCount(0);
  await host.button('Começar').click();

  let races = 0, snaps = 0, seen = -1, round = 0, turns = 0, powers = 0;
  const until = Date.now() + 100_000;
  while (host.view?.phase !== 'finished') {
    expect(Date.now()).toBeLessThan(until);
    const v = host.view;
    if (!v || v.phase === 'memorize') { await host.page.waitForTimeout(100); continue; }
    if (v.phase === 'reveal') {
      await Promise.all(players.map((p) => p.button('Continuar').click({ timeout: 2_000 }).catch(() => {})));
      await host.page.waitForTimeout(150);
      continue;
    }
    if (v.round !== round) { round = v.round; turns = 0; }
    if (v.snapOpen && v.discard!.id !== seen) {
      const { id, card } = v.discard!;
      seen = id;
      // Everyone who holds that card goes for it at the same moment.
      const able = players.flatMap((p, i) => {
        const slot = p.known.findIndex((c) => c?.[0] === card[0]);
        // Whoever uses a 7 or 9 taps their cards for that.
        if (v.turn?.player === i && v.turn.power && v.turn.power !== '8') return [];
        return slot >= 0 && v.players[i]!.slots.filter((c) => c !== null).length > 2 ? [{ p, i, slot }] : [];
      });
      if (able.length) {
        const gaps = () => host.view!.players.map((x) => x.slots.filter((c) => c === null).length);
        await host.page.waitForTimeout(450); // whoever just played is guarded against a double tap
        const before = gaps(), sizes = v.players.map((x) => x.slots.length);
        await Promise.all(able.map(({ p, slot }) => p.card(slot).click({ timeout: 1_000 }).catch(() => {})));
        await host.page.waitForTimeout(150);
        if (host.view!.round === round && host.view!.phase !== 'reveal') {
          const won = gaps().flatMap((n, i) => (n > before[i]! ? [i] : []));
          expect(won).toHaveLength(1);
          expect(host.view!.players.map((x) => x.slots.length)).toEqual(sizes); // whoever was late paid nothing
          const winner = able.find((a) => a.i === won[0])!;
          winner.p.known[winner.slot] = null;
        }
        snaps++;
        if (able.length > 1) races++;
        continue;
      }
    }
    if (v.phase !== 'turn') { await host.page.waitForTimeout(100); continue; }
    const now = players[v.turn!.player]!, turn = v.turn!.id;
    if (v.turn!.power) {
      const target = (v.turn!.player + 1) % players.length, own = now.known.findIndex((c) => c !== null), theirs = players[target]!.known.findIndex((c) => c !== null);
      const other = now.page.getByRole('button', { name: `${players[target]!.name}, carta ${theirs + 1}:` });
      if (v.turn!.power !== '8') await now.card(own).click();
      if (v.turn!.power !== '7') await other.click();
      await expect.poll(() => host.view!.turn?.id !== turn).toBe(true);
      if (v.turn!.power === '9') [now.known[own], players[target]!.known[theirs]] = [players[target]!.known[theirs]!, now.known[own]!];
      powers++;
      continue;
    }
    const pass = async () => { await expect.poll(() => host.view!.turn?.id !== turn || host.view!.phase !== 'turn' || host.view!.turn!.power !== null).toBe(true); };
    if (++turns > 9) {
      await now.button('Pedrito!').click();
      await now.button('Confirmar Pedrito!').click();
      await pass();
      continue;
    }
    await now.button('Monte').click();
    await expect(now.page.locator('.drawn')).toContainText('Você comprou');
    const drawn = now.view!.drawn!, slot = now.known.findIndex((c) => c !== null);
    if (turns % 3 && !'789'.includes(drawn[0]!)) await now.card(slot).click().then(() => { now.known[slot] = drawn; });
    else await now.button('Descartar a comprada').click();
    await pass();
  }
  console.log(`rodadas ${round}, descartes rápidos ${snaps}, disputados ${races}, especiais ${powers}, mensagens ${players.map((p) => p.frames)}`);
  for (const p of players) {
    expect(p.leaks).toEqual([]);
    await expect(p.page.locator('.won')).toBeVisible();
  }
  await host.button('Jogar de novo').click();
  await expect(players[2]!.page.getByText('Regras da sala')).toBeVisible();
});

test('reloading, a second tab, being offline and being removed', async ({ browser }) => {
  const [ana, beto, cida] = (await room(browser, ['Ana', 'Beto', 'Cida'])) as [Player, Player, Player];
  await ana.set('Tempo para decorar', '3s');
  await ana.button('Começar').click();
  await expect.poll(() => beto.view?.phase).toBe('turn');

  await beto.page.reload();
  await expect(beto.page.locator('.mine')).toContainText('Beto');
  await expect(beto.page.locator('.mine .down')).toHaveCount(4);

  const tab = await beto.page.context().newPage();
  await tab.goto(beto.page.url());
  await expect(tab.locator('.mine')).toContainText('Beto');
  await expect(beto.page.getByText('Você abriu esta sala em outra aba.')).toBeVisible();
  await beto.button('Jogar aqui').click();
  await expect(beto.page.locator('.mine')).toContainText('Beto');

  // Closing the browser: the others see it, and the same device comes back to the same place.
  const url = cida.page.url();
  await cida.page.goto('about:blank');
  await expect(ana.page.locator('.player', { hasText: 'Cida' })).toContainText('sem sinal');
  await cida.page.goto(url);
  await expect(cida.page.locator('.mine')).toContainText('Cida');
  await expect(ana.page.locator('.player', { hasText: 'Cida' })).not.toContainText('sem sinal');

  const late = await Player.open(browser, 'Edu');
  await late.join(new URL(url).searchParams.get('sala')!);
  await expect(late.page.getByText('A partida já começou')).toBeVisible();

  await ana.page.getByText(/^Sala /).click();
  await ana.page.locator('.people li', { hasText: 'Beto' }).getByRole('button', { name: 'Tirar' }).click();
  await expect(beto.page.getByText('O anfitrião tirou você da sala.')).toBeVisible();
  await expect(ana.page.locator('.player')).toHaveCount(1);
  for (const p of [ana, beto, cida]) expect(p.leaks).toEqual([]);
});

test('a wrong quick discard: shown to all, then hidden, and nothing moves', async ({ browser }) => {
  const [ana, beto] = (await room(browser, ['Ana', 'Beto'])) as [Player, Player];
  await ana.set('Tempo para decorar', '3s');
  await ana.button('Começar').click();
  await expect.poll(() => beto.view?.phase).toBe('turn');
  const wrong = beto.known.findIndex((c) => c![0] !== beto.view!.discard!.card[0]);
  const place = () => beto.card(wrong).boundingBox();
  const before = await place();
  await beto.card(wrong).click();
  await expect(ana.page.locator('.player .up')).toHaveCount(1);
  await expect(beto.page.locator('.mine .up')).toHaveCount(1);
  await expect(beto.page.locator('.mine .card')).toHaveCount(5);
  expect(await place()).toEqual(before);
  await expect(ana.page.locator('.player .up')).toHaveCount(0);
  await expect(beto.page.locator('.mine .down')).toHaveCount(5);
  expect([...ana.leaks, ...beto.leaks]).toEqual([]);
});
