import { DEFAULT_SETTINGS, MAX_PLAYERS, readSettings, restoreGame, type Game, type Settings } from '@pedrito/rules';
import type { Standing } from './useMatch.ts';

/** What this device keeps of the matches against the computer. The person always has place 0. */
const CHOICE_KEY = 'pedrito:solo', MATCH_KEY = 'pedrito:solo-match';
export const MAX_OPPONENTS = MAX_PLAYERS - 1;

export interface Choice { opponents: number; settings: Settings }
/** `at`: when it stopped, ms. */
export interface Kept extends Standing { at: number }

function read(key: string): Record<string, unknown> | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; }
}
function write(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Private browsing: only for this visit then. */ }
}

export function lastChoice(): Choice {
  const kept = read(CHOICE_KEY), n = kept?.opponents;
  return { opponents: Number.isInteger(n) && (n as number) >= 1 && (n as number) <= MAX_OPPONENTS ? n as number : 2, settings: readSettings(kept?.settings) ?? DEFAULT_SETTINGS };
}
export const keepChoice = (choice: Choice): void => write(CHOICE_KEY, choice);

/** The match to go on with. null: none, it was over, or an older version of the rules wrote it. */
export function keptMatch(): Kept | null {
  const kept = read(MATCH_KEY), game = restoreGame(kept?.game);
  if (!game || game.phase === 'finished' || typeof kept!.at !== 'number') return null;
  return { game, memory: Array.isArray(kept!.memory) ? kept!.memory : [], at: kept!.at };
}
export function keepMatch(standing: Standing): Kept {
  const kept = { ...standing, at: Date.now() };
  if (kept.game.phase === 'finished') dropMatch(); else write(MATCH_KEY, kept);
  return kept;
}
export function dropMatch(): void {
  try { localStorage.removeItem(MATCH_KEY); } catch { /* Then nothing was kept either. */ }
}

/** The match as if no time had passed since `at`. What the person has to decide gets its whole time again: they come back having to remember where they were. */
export function pickUp({ game, at }: Kept, now: number): Game {
  const by = now - at, later = <T extends { until: number }>(e: T): T => ({ ...e, until: e.until + by });
  const { settings, window } = game, open = window && { ...later(window), from: window.from + by };
  const whole = game.phase === 'choose' ? settings.choose : game.phase === 'turn' && game.current === 0 && !game.looking ? (game.power ? settings.power : settings.turn) : 0;
  return {
    ...game, window: open, exposed: game.exposed.map(later), peeks: game.peeks.map(later), traded: game.traded.map(later),
    deadline: game.deadline === null ? null : Math.max(game.deadline + by, whole && Math.max(now, open?.until ?? 0) + whole * 1000),
    // Told already.
    moves: [],
  };
}
