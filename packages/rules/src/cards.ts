export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'] as const;
export const SUITS = ['s', 'h', 'd', 'c'] as const;
export const JOKERS = ['X1', 'X2'] as const;

export type Suit = (typeof SUITS)[number];
/** 'X' is the joker. */
export type Rank = (typeof RANKS)[number] | 'X';
/** Rank then suit: 'As', 'Td', '2c'. The jokers are 'X1' and 'X2'. */
export type Card = `${(typeof RANKS)[number]}${Suit}` | (typeof JOKERS)[number];

const PACK: readonly Card[] = SUITS.flatMap((s) => RANKS.map((r): Card => `${r}${s}`));

/** Every card of a match, in a fixed order. With two packs each card is there twice, and nothing tells the two apart. */
export const deckFor = ({ decks, jokers }: { decks: number; jokers: number }): Card[] =>
  Array.from({ length: decks }, () => [...PACK, ...(jokers ? JOKERS : [])]).flat();

export const rankOf = (card: Card): Rank => card[0] as Rank;
export const isRed = (card: Card): boolean => card[1] === 'h' || card[1] === 'd';

/** For the quick discard. Only the rank counts, so a red king matches a black one although they score differently. */
export const matches = (a: Card, b: Card): boolean => rankOf(a) === rankOf(b);

/** `queen`: 1 when the queen of spades is worth 0. */
export function pointsOf(card: Card, { queen }: { queen: number }): number {
  if (queen && card === 'Qs') return 0;
  const rank = rankOf(card);
  if (rank === 'X') return 0;
  if (rank === 'K') return isRed(card) ? 0 : 13;
  return RANKS.indexOf(rank) + 1;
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
