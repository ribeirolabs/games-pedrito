import { pointsOf, type Card } from './cards.ts';

export interface RoundInput {
  /** What each player still holds. null for one who left the match. */
  hands: readonly (readonly Card[] | null)[];
  /** Who called Pedrito, which ended the round. */
  caller: number;
  settings: { callPenalty: number; queen: number };
}

export interface RoundResult {
  caller: number;
  callerRight: boolean;
  /** null for one who left the match. */
  players: ({ sum: number; points: number } | null)[];
}

/** A caller is right when nobody has less. Whoever has the least scores 0, whether they called or not. */
export function scoreRound({ hands, caller, settings }: RoundInput): RoundResult {
  const sums = hands.map((hand) => hand && hand.reduce((sum, card) => sum + pointsOf(card, settings), 0));
  const best = Math.min(...sums.filter((sum) => sum !== null));
  const callerRight = sums[caller] === best;
  const points = (sum: number, i: number) => (sum === best ? 0 : i === caller ? sum + settings.callPenalty : sum);
  return { caller, callerRight, players: sums.map((sum, i) => (sum === null ? null : { sum, points: points(sum, i) })) };
}

/** Everyone with the lowest total. More than one when they are level. null for one who left the match. */
export function winnersOf(totals: readonly (number | null)[]): number[] {
  const best = Math.min(...totals.filter((total) => total !== null));
  return totals.flatMap((total, i) => (total === best ? [i] : []));
}
