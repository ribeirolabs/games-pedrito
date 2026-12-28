/** What is added to the sounds of the game: a drum under its music, and air when the picture changes. */
export const RATE = 48000;
let seed = 7;
const noise = () => (seed = (seed * 16807) % 2147483647) / 1073741824 - 1;
export function kick(out, at, vol) {
  for (let i = 0, from = Math.round(at * RATE), p = 0; i < RATE * 0.22 && from + i < out.length; i++) { const t = i / RATE; p += (46 + 110 * Math.exp(-t * 38)) / RATE; out[from + i] += Math.sin(p * 2 * Math.PI) * Math.exp(-t * 17) * vol; }
}
export function clap(out, at, vol) {
  for (let i = 0, from = Math.round(at * RATE), last = 0; i < RATE * 0.12 && from + i < out.length; i++) { const t = i / RATE, n = noise(), high = n - last; last = n; out[from + i] += high * Math.exp(-t * 42) * vol * 0.5; }
}
/** Rises until `at` and falls after it. */
export function air(out, at, vol) {
  for (let i = -Math.round(RATE * 0.2), low = 0, from = Math.round(at * RATE); i < RATE * 0.16; i++) {
    const t = i / RATE, k = t < 0 ? (1 + t / 0.2) ** 3 : Math.exp(-t * 26); low += (noise() - low) * (0.05 + 0.35 * k);
    if (from + i >= 0 && from + i < out.length) out[from + i] += low * k * vol;
  }
}
export function boom(out, at, vol) {
  for (let i = 0, from = Math.round(at * RATE), p = 0, low = 0; i < RATE * 1.4 && from + i < out.length; i++) { const t = i / RATE; p += (34 + 90 * Math.exp(-t * 16)) / RATE; low += (noise() - low) * 0.12; out[from + i] += (Math.sin(p * 2 * Math.PI) * Math.exp(-t * 3.4) + low * Math.exp(-t * 9)) * vol; }
}
