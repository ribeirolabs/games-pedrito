/** Keeps the game on this device, so that it opens without internet. See `sw.js`. */
export function keepOffline(): void {
  // Not in the way of the page itself. In development there is no sw.js.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* Private browsing: online only. */ }); });
}
