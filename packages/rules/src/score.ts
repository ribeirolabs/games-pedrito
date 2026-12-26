import { pointsOf, type Card } from './cards.ts';

export interface RoundInput {
  /** What each player still holds. */
  hands: readonly (readonly Card[])[];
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
  players: { sum: number; points: number }[];
}

/** An empty hand counts as a right Pedrito. A caller is right when nobody has less, so against an empty hand only with 0. */
export function scoreRound({ hands, caller, emptied, callPenalty }: RoundInput): RoundResult {
  const sums = hands.map((hand) => hand.reduce((sum, card) => sum + pointsOf(card), 0));
  const callerRight = caller === null ? null : sums[caller]! === Math.min(...sums);
  const points = (sum: number, i: number) => (i !== caller ? sum : callerRight ? 0 : sum + callPenalty);
  return { caller, callerRight, emptied, players: sums.map((sum, i) => ({ sum, points: points(sum, i) })) };
}

/** Everyone with the lowest total. More than one when they are level. */
export function winnersOf(totals: readonly number[]): number[] {
  const best = Math.min(...totals);
  return totals.flatMap((total, i) => (total === best ? [i] : []));
}
