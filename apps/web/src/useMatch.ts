import { useEffect, useRef, useState } from 'react';
import { step, viewFor, wakeAt, type Env, type Game, type GameEvent } from '@pedrito/rules';
import { Bots, type Memory } from './bots.ts';
import { problemText } from './texts.ts';

export const env = (): Env => ({ now: Date.now(), randomInt: (below) => Math.floor((crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32) * below) });

/** A match as it stands, with what the computer's players remember of it. */
export interface Standing { game: Game; memory: Memory }

/**
 * Runs a match on this device, with no server: the clock, and the computer's players.
 * Here the page does hold every card. The computer's players are only told what they may see.
 */
export function useMatch() {
  const [game, setGame] = useState<Game | null>(null), [problem, setProblem] = useState('');
  /** The match as it stands. React may skip a step when two come at once, and the computer must see each one. */
  const current = useRef<Game | null>(null), bots = useRef<Bots | null>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined), held = useRef(false);

  const put = (next: Game | null) => {
    current.current = next;
    setGame(next);
  };
  const run = (event: GameEvent, byComputer = false) => {
    if (!current.current || held.current) return;
    const out = step(current.current, event, env());
    if (!byComputer) setProblem(out.error ? problemText(out.error) : '');
    if (!out.tell) return;
    put(out.game);
    bots.current?.see((player) => viewFor(out.game, player));
  };
  const standing = (): Standing | null => current.current && { game: current.current, memory: bots.current?.memory ?? [] };
  const still = () => {
    clearTimeout(timer.current);
    bots.current?.stop();
  };
  /** With `memory`, the match goes on from where it was kept. */
  const begin = (next: Game, computers: readonly number[], memory?: Memory) => {
    still();
    held.current = false;
    setProblem('');
    const made = bots.current = new Bots(computers, (player, action) => run({ type: 'action', player, action }, true)), viewOf = (player: number) => viewFor(next, player);
    put(next);
    if (memory) made.recall(viewOf, memory); else made.see(viewOf);
  };
  const end = () => {
    still();
    bots.current = null;
    put(null);
  };
  /** Nothing moves any more until `begin`. */
  const hold = (): Standing | null => {
    still();
    held.current = true;
    return standing();
  };

  useEffect(() => still, []);
  useEffect(() => {
    const at = game && wakeAt(game);
    if (at === null || held.current) return;
    timer.current = setTimeout(() => run({ type: 'wake' }, true), Math.max(0, at - Date.now()) + 5);
    return () => clearTimeout(timer.current);
  }, [game]);

  return { game, problem, run, begin, end, hold, standing };
}
