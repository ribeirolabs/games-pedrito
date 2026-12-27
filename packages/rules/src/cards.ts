export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'] as const;
export const SUITS = ['s', 'h', 'd', 'c'] as const;

export type Suit = (typeof SUITS)[number];
export type Rank = (typeof RANKS)[number];
/** Rank then suit: 'As', 'Td', '2c'. */
export type Card = `${Rank}${Suit}`;

const PACK: readonly Card[] = SUITS.flatMap((s) => RANKS.map((r): Card => `${r}${s}`));

/** Every card of a match, in a fixed order. With two packs each card is there twice, and nothing tells the two apart. */
export const deckFor = ({ decks }: { decks: number }): Card[] => Array.from({ length: decks }, () => PACK).flat();

export const rankOf = (card: Card): Rank => card[0] as Rank;

/** For the quick discard. Only the rank counts, whatever the cards are worth. */
export const matches = (a: Card, b: Card): boolean => rankOf(a) === rankOf(b);

/** `queen`: 1 when the queen of spades is worth 0. */
export function pointsOf(card: Card, { queen }: { queen: number }): number {
  if (queen && card === 'Qs') return 0;
  const rank = rankOf(card);
  return rank === 'K' ? 10 : RANKS.indexOf(rank) + 1;
}

/** A whole number from 0 up to, not including, `below`. The server passes a cryptographic one, tests a repeatable one. */
export type RandomInt = (below: number) => number;

/** A shuffled copy. */
export function shuffle<T>(items: readonly T[], randomInt: RandomInt): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
