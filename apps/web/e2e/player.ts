import { expect, type Browser, type Page } from '@playwright/test';
import type { GameView } from '@pedrito/rules';

const CARD = /\b(?:[2-9TJQKA][shdc]|X[12])\b/g;

/** One person on their own device. Reads everything the server sends, and fails on a card they should not get. */
export class Player {
  view: GameView | null = null;
  /** Their four cards, as someone with a perfect memory would keep them. */
  known: (string | null)[] = [];
  leaks: string[] = [];
  frames = 0;
  looks = 0;

  constructor(readonly page: Page, readonly name: string) {
    page.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => this.read(String(payload))));
  }

  static async open(browser: Browser, name: string, viewport = { width: 390, height: 844 }): Promise<Player> {
    const context = await browser.newContext({ viewport, hasTouch: true });
    return new Player(await context.newPage(), name);
  }

  private read(text: string): void {
    if (!text.startsWith('{')) return;
    const message = JSON.parse(text), match = message.view?.match as GameView | null | undefined;
    if (message.type !== 'view') { if (CARD.test(text)) this.leaks.push(text); return; }
    if (!match) { this.view = null; return; }
    this.frames++;
    const missed = match.moves.flatMap((m) => (m.type === 'missed' ? m.cards : []));
    const thrown = match.moves.flatMap((m) => (m.type === 'snapped' || m.type === 'paired' ? m.cards : []));
    // Shown to them alone after a 7 or 8.
    for (const m of match.moves) if (m.type === 'peeked' && m.player === match.you) {
      const card = match.players[m.target]!.slots[m.slot]!;
      this.looks++;
      this.shown.add(card);
      setTimeout(() => this.shown.delete(card), 7_000);
    }
    const allowed = new Set<string>([match.discard?.card, match.drawn, ...missed, ...thrown].filter((c) => c != null));
    const over = match.phase === 'reveal' || match.phase === 'finished';
    match.players.forEach((p, i) => p.slots.forEach((c) => {
      if (c === null || c === 'down') return;
      if (over || (match.phase === 'memorize' && i === match.you) || this.shown.has(c)) allowed.add(c);
    }));
    for (const card of missed) { this.shown.add(card); setTimeout(() => this.shown.delete(card), 5_000); }
    for (const [card] of text.matchAll(CARD)) if (!allowed.has(card)) this.leaks.push(`${match.phase}: ${card}`);
    if (match.drawn && match.turn?.player !== match.you) this.leaks.push('drawn');
    if (match.phase === 'memorize') this.known = match.players[match.you]!.slots.map(String);
    this.view = match;
  }
  private shown = new Set<string>();

  async create(): Promise<string> {
    await this.page.goto('/');
    await this.page.getByLabel('Seu apelido').fill(this.name);
    await this.page.getByRole('button', { name: 'Criar uma sala' }).click();
    await expect(this.page.getByText('Regras da sala')).toBeVisible();
    return new URL(this.page.url()).searchParams.get('sala')!;
  }
  async join(code: string): Promise<void> {
    await this.page.goto(`/?sala=${code}`);
    await this.page.getByLabel('Seu apelido').fill(this.name);
    await this.page.getByRole('button', { name: 'Entrar na sala' }).click();
  }
  async set(label: string, value: string): Promise<void> {
    // On a phone the rules open over the room.
    const open = this.page.locator('button.rules'), narrow = await open.count() > 0;
    if (narrow) await open.click();
    await setRule(this.page, label, value);
    if (narrow) await this.button('Pronto').click();
  }
  /** At the start of a round: chooses which two cards to see. */
  async look(slots: readonly number[] = [0, 3]): Promise<void> {
    for (const slot of slots) await this.card(slot).click();
  }
  card(slot: number) {
    return this.page.getByRole('button', { name: `Sua carta ${slot + 1}:` });
  }
  /** Your cards, whichever way up. */
  get mine() {
    return this.page.locator('.card[aria-label^="Sua carta"]');
  }
  /** Everyone else's. */
  get theirs() {
    return this.page.locator('.card[aria-label*=", carta "]');
  }
  plate(name: string) {
    return this.page.locator('.plate', { hasText: name });
  }
  button(name: string) {
    return this.page.getByRole('button', { name });
  }
}

/** One of the lobby's rules. */
export async function setRule(page: Page, label: string, value: string): Promise<void> {
  const row = page.locator('.settings dl > div').filter({ hasText: label }), now = () => row.locator('output').innerText();
  // Behind one of the tabs.
  for (const tab of await page.getByRole('tab').all()) { if (await row.isVisible()) break; await tab.click(); }
  const yesNo = row.getByRole('switch');
  if (await yesNo.count()) {
    if ((await now()) !== value) await yesNo.click();
    expect(await now()).toBe(value);
    return;
  }
  for (let i = 0; i < 40 && (await now()) !== value; i++) {
    await row.getByRole('button', { name: parseInt(await now()) > parseInt(value) ? 'menos' : 'mais' }).click();
  }
  expect(await now()).toBe(value);
}

/** What on the table is cut off, or lies where it should not. Call it when the cards have come to rest. */
export const misfits = (page: Page): Promise<string[]> => page.evaluate(() => {
  const table = document.querySelector('.table')!, frame = table.getBoundingClientRect(), out: string[] = [];
  const boxes = (selector: string) => [...table.querySelectorAll<HTMLElement>(selector)].map((el) => ({ el, r: el.getBoundingClientRect(), name: el.getAttribute('aria-label') ?? el.textContent ?? '' })).filter(({ r }) => r.width > 0 && r.bottom > frame.top - 20 && r.top < frame.bottom + 20);
  const cards = boxes('.card:not([aria-hidden])'), buttons = boxes('.actions button'), all = [...cards, ...buttons, ...boxes('.plate'), ...boxes('.prompt > *')];
  for (const { r, name } of all) if (r.left < frame.left - 1 || r.right > frame.right + 1 || r.top < frame.top - 1 || r.bottom > frame.bottom + 1) out.push(`cortado: ${name}`);
  for (const b of buttons) {
    if (b.r.height < 44) out.push(`botão baixo: ${b.name}`);
    for (const c of cards) if (c.r.bottom > b.r.top + 2 && c.r.right > b.r.left && c.r.left < b.r.right) out.push(`${c.name} sobre ${b.name}`);
  }
  for (const { el, r, name } of cards) if (el.classList.contains('pick') && r.width < 40) out.push(`carta pequena para tocar: ${name} ${Math.round(r.width)}`);
  return out;
});

export async function room(browser: Browser, names: string[], viewports: { width: number; height: number }[] = []): Promise<Player[]> {
  const players = await Promise.all(names.map((name, i) => Player.open(browser, name, viewports[i])));
  const code = await players[0]!.create();
  // One by one: the order of entering is the order of playing.
  for (const p of players.slice(1)) {
    await p.join(code);
    await expect(p.page.locator('.people')).toContainText(p.name);
  }
  await expect(players[0]!.page.locator('.people li')).toHaveCount(names.length);
  return players;
}
