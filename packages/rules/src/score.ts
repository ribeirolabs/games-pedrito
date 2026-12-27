import { pointsOf, type Card } from './cards.ts';

export interface RoundInput {
  /** What each player still holds. null for one who left the match. */
  hands: readonly (readonly Card[] | null)[];
  /** Who called Pedrito. */
  caller: number | null;
  /** Who got rid of every card, which ended the round. */
  emptied: number | null;
  callPenalty: number;
}

export interface RoundResult {
  caller: number | null;
  /** Whether the caller was right. null when nobody called. */
  callerRight: boolean | null;
  emptied: number | null;
  /** null for one who left the match. */
  players: ({ sum: number; points: number } | null)[];
}

/** An empty hand counts as a right Pedrito. A caller is right when nobody has less. */
export function scoreRound({ hands, caller, emptied, callPenalty }: RoundInput): RoundResult {
  const sums = hands.map((hand) => hand && hand.reduce((sum, card) => sum + pointsOf(card), 0));
  const best = Math.min(...sums.filter((sum) => sum !== null));
  const callerRight = caller === null ? null : sums[caller] === best;
  const points = (sum: number, i: number) => (i !== caller ? sum : callerRight ? 0 : sum + callPenalty);
  return { caller, callerRight, emptied, players: sums.map((sum, i) => (sum === null ? null : { sum, points: points(sum, i) })) };
}

/** Everyone with the lowest total. More than one when they are level. null for one who left the match. */
export function winnersOf(totals: readonly (number | null)[]): number[] {
  const best = Math.min(...totals.filter((total) => total !== null));
  return totals.flatMap((total, i) => (total === best ? [i] : []));
}
