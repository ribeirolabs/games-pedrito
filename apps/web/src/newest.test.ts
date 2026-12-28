import { afterEach, expect, test, vi } from 'vitest';
import { filesOf, isOutdated } from './newest.tsx';

const page = (js: string) => `<script type="module" crossorigin src="/assets/${js}.js"></script><link rel="stylesheet" crossorigin href="/assets/styles-1.css"><link rel="icon" href="/icons/favicon.svg">`;
const have = filesOf(page('index-1'));
const answer = (body: string, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })));
afterEach(() => vi.unstubAllGlobals());

test('another build is news, the same one is not', async () => {
  expect(have).toBe('/assets/index-1.js,/assets/styles-1.css');
  answer(page('index-1'));
  expect(await isOutdated(have)).toBe(false);
  answer(page('index-2'));
  expect(await isOutdated(have)).toBe(true);
});
test('no internet, a broken server or a page of someone else, such as the door of a hotel: no news', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
  expect(await isOutdated(have)).toBe(false);
  answer(page('index-2'), 500);
  expect(await isOutdated(have)).toBe(false);
  answer('<h1>Wi-Fi</h1>');
  expect(await isOutdated(have)).toBe(false);
});
