import { defineConfig } from 'vite';

export default defineConfig({
  build: { rollupOptions: { input: ['index.html', 'teste.html'] } },
  // In development the rooms come from `pnpm run server`.
  server: { proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } } },
});
