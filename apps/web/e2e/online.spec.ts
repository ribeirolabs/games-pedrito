import { expect, test } from '@playwright/test';
import { Player, room } from './player.ts';

test('four devices play a whole match, all going for every quick discard', async ({ browser }) => {
  test.setTimeout(200_000);
  const players = await room(browser, ['Ana', 'Beto', 'Cida', 'Duda']), [host] = players as [Player];
  await host.set('Tempo para decorar', '3s');
  await host.set('Espera do descarte rápido', '1s');
  await host.set('Limite de pontos', '40 pts');
  await expect(players[1]!.page.locator('.rules')).toContainText('até 40 pontos');
  await expect(players[1]!.button('Começar')).toHaveCount(0);
  await host.button('Começar').click();

  let races = 0, snaps = 0, seen = -1, round = 0, turns = 0, powers = 0;
  const until = Date.now() + 170_000;
  while (host.view?.phase !== 'finished') {
    expect(Date.now()).toBeLessThan(until);
    const v = host.view;
    if (!v || v.phase === 'memorize') { await host.page.waitForTimeout(100); continue; }
    if (v.phase === 'choose') {
      const looked = v.round;
      // Each their own two, and nobody is sent a card before the last one has chosen.
      await Promise.all(players.map((p, i) => p.look([i % 4, (i + 1) % 4])));
      await expect.poll(() => players.every((p) => p.view!.round === looked && p.view!.phase !== 'choose')).toBe(true);
      players.forEach((p, i) => expect(p.known.flatMap((c, slot) => (c === 'down' ? [] : [slot]))).toEqual([i % 4, (i + 1) % 4].sort()));
      continue;
    }
    if (v.phase === 'reveal') {
      // A tap makes the telling of the round quicker.
      await Promise.all(players.map((p) => p.page.mouse.click(195, 440).then(() => p.button('Continuar').click({ timeout: 6_000 })).catch(() => {})));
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
        return slot >= 0 && p.view!.snapOpen && v.players[i]!.slots.filter((c) => c !== null).length > 2 ? [{ p, i, slot }] : [];
      });
      if (able.length) {
        const gaps = () => host.view!.players.map((x) => x.slots.filter((c) => c === null).length);
        await host.page.waitForTimeout(450); // whoever just played is guarded against a double tap
        const before = gaps(), sizes = v.players.map((x) => x.slots.length);
        // Like a finger, which does not wait for the card to come to rest. `click` does, and may give up.
        await Promise.all(able.map(({ p, slot }) => p.card(slot).dispatchEvent('pointerdown')));
        const wins = () => gaps().flatMap((n, i) => (n > before[i]! ? [i] : []));
        // Nobody shuts the others out.
        await expect.poll(wins).toEqual(able.map(({ i }) => i));
        if (host.view!.round === round && host.view!.phase !== 'reveal') {
          expect(host.view!.players.map((x) => x.slots.length)).toEqual(sizes); // nobody paid for coming second
          for (const { p, slot } of able) p.known[slot] = null;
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
      // It hung here once, with the card not to be tapped: say what the table was like if it ever does again.
      if (v.turn!.power !== '8') await now.card(own).click({ timeout: 12_000 }).catch((e) => { throw new Error(`${now.name}, card ${own + 1}: ${JSON.stringify([v.turn, now.view!.turn, now.view!.moves])}`, { cause: e }); });
      if (v.turn!.power !== '7') await other.click();
      await expect.poll(() => host.view!.turn?.id !== turn).toBe(true);
      if (v.turn!.power === '9') [now.known[own], players[target]!.known[theirs]] = [players[target]!.known[theirs]!, now.known[own]!];
      powers++;
      continue;
    }
    const pass = async () => { await expect.poll(() => host.view!.turn?.id !== turn || host.view!.phase !== 'turn' || host.view!.turn!.power !== null).toBe(true); };
    if (++turns > 9) {
      await now.button('Pedrito!').click();
      await now.button('Sim, Pedrito!').click();
      await pass();
      continue;
    }
    await now.button('Monte').click();
    await expect(now.page.locator('.status')).toHaveText('Trocar ou descartar?');
    const drawn = now.view!.drawn!, slot = now.known.findIndex((c) => c !== null);
    if (turns % 3 && !'789'.includes(drawn[0]!)) await now.card(slot).click().then(() => { now.known[slot] = drawn; });
    else await now.page.getByRole('button', { name: /^Descartar (esta|a comprada)$/ }).click();
    await pass();
  }
  console.log(`rodadas ${round}, descartes rápidos ${snaps}, disputados ${races}, especiais ${powers}, mensagens ${players.map((p) => p.frames)}`);
  for (const p of players) {
    expect(p.leaks).toEqual([]);
    await expect(p.page.locator('.status')).toHaveText(/venceu!|dividiram a vitória!/);
  }
  await host.button('Jogar de novo').click();
  await expect(players[2]!.page.getByText('Regras da sala')).toBeVisible();
});

test('reloading, a second tab, being offline and being removed', async ({ browser }) => {
  const [ana, beto, cida] = (await room(browser, ['Ana', 'Beto', 'Cida'])) as [Player, Player, Player];
  await ana.set('Tempo para decorar', '3s');
  await ana.button('Começar').click();
  await Promise.all([ana, beto, cida].map((p) => p.look()));
  await expect.poll(() => beto.view?.phase).toBe('turn');

  await beto.page.reload();
  await expect(beto.page.locator('.plate.me')).toBeVisible();
  await expect(beto.mine).toHaveCount(4);

  const tab = await beto.page.context().newPage();
  await tab.goto(beto.page.url());
  await expect(tab.locator('.plate.me')).toBeVisible();
  await expect(beto.page.getByText('Você abriu esta sala em outra aba.')).toBeVisible();
  await beto.button('Jogar aqui').click();
  await expect(beto.page.locator('.plate.me')).toBeVisible();

  // Closing the browser: the others see it, and the same device comes back to the same place.
  const url = cida.page.url();
  await cida.page.goto('about:blank');
  await expect(ana.plate('Cida')).toContainText('sem sinal');
  await cida.page.goto(url);
  await expect(cida.page.locator('.plate.me')).toBeVisible();
  await expect(ana.plate('Cida')).not.toContainText('sem sinal');

  const late = await Player.open(browser, 'Edu');
  await late.join(new URL(url).searchParams.get('sala')!);
  await expect(late.page.getByText('A partida já começou')).toBeVisible();

  await ana.button('Menu').click();
  await ana.page.locator('.people li', { hasText: 'Beto' }).getByRole('button', { name: 'Tirar' }).click();
  await ana.button('Tirar Beto').click();
  await expect(beto.page.getByText('O anfitrião tirou você da sala.')).toBeVisible();
  await expect(ana.page.locator('.plate')).toHaveCount(2);
  for (const p of [ana, beto, cida]) expect(p.leaks).toEqual([]);
});

test('a wrong quick discard: shown to all, then hidden, and nothing moves', async ({ browser }) => {
  const [ana, beto] = (await room(browser, ['Ana', 'Beto'])) as [Player, Player];
  await ana.set('Tempo para decorar', '3s');
  await ana.button('Começar').click();
  await Promise.all([ana, beto].map((p) => p.look()));
  await expect.poll(() => beto.view?.phase).toBe('turn');
  const wrong = beto.known.findIndex((c) => c !== 'down' && c![0] !== beto.view!.discard!.card[0]);
  const place = async () => { const box = (await beto.card(wrong).boundingBox())!; return [box.x, box.y].map(Math.round); };
  await beto.page.waitForTimeout(800); // the cards come to rest
  const before = await place();
  await beto.card(wrong).click();
  const up = beto.page.locator('[data-face=up]'), down = beto.page.locator('[data-face=down]');
  await expect(ana.theirs.and(ana.page.locator('[data-face=up]'))).toHaveCount(1);
  await expect(beto.mine.and(up)).toHaveCount(1);
  await expect(beto.mine).toHaveCount(5);
  await expect(ana.theirs.and(ana.page.locator('[data-face=up]'))).toHaveCount(0);
  await expect(beto.mine.and(down)).toHaveCount(5);
  await expect.poll(place).toEqual(before);
  // Not even the page still holds the card.
  await expect(beto.mine.locator('b')).toHaveCount(0);
  expect([...ana.leaks, ...beto.leaks]).toEqual([]);
});
