import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Writes `sw.js`, with the first page of this build and the names of the files it needs. The test page stays online only. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  enforce: 'post',
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      const html = bundle['index.html'], page = html?.type === 'asset' ? String(html.source) : '';
      const linked = [...page.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]!);
      // All of them: the page asks for every one with a space in it, and draws the backs of the cards only if none is missing.
      const fonts = Object.keys(bundle).filter((name) => name.endsWith('.woff2')).map((name) => `/${name}`);
      if (!linked.some((name) => name.endsWith('.js')) || !linked.some((name) => name.endsWith('.css')) || !fonts.length) this.error('sw.js would miss files the game needs');
      const files = [...linked, ...fonts], id = createHash('sha256').update(page + files).digest('hex').slice(0, 12);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const BUILD = ${JSON.stringify({ id, page, files })};\n${readFileSync(new URL('sw.js', import.meta.url), 'utf8')}` });
    },
  },
});

export default defineConfig({
  plugins: [offline()],
  build: { rollupOptions: { input: ['index.html', 'teste.html'] } },
  // In development the rooms come from `pnpm run server`.
  server: { proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } } },
});
