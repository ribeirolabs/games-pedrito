import { isRed, rankOf, type Card, type SlotView } from '@pedrito/rules';

const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' } as const;
const SUIT_NAME = { s: 'espadas', h: 'copas', d: 'ouros', c: 'paus' } as const;
const RANK_NAME: Record<string, string> = { A: 'ás', T: '10', J: 'valete', Q: 'dama', K: 'rei' };

const suitOf = (card: Card) => card[1] as keyof typeof SUIT;
const cardName = (card: Card): string => (rankOf(card) === 'X' ? 'curinga' : `${RANK_NAME[rankOf(card)] ?? rankOf(card)} de ${SUIT_NAME[suitOf(card)]}`);

/** One place on the table. A button when `onTap` is there. */
export function CardView({ card, label, moved, disabled, onTap }: { card: SlotView; label: string; moved?: boolean; disabled?: boolean; onTap?: () => void }) {
  const joker = card !== null && card !== 'down' && rankOf(card) === 'X';
  const look = card === null ? 'gap' : card === 'down' ? 'down' : `up${isRed(card) ? ' red' : ''}${joker ? ' joker' : ''}`;
  const face = card && card !== 'down' && (joker
    ? <><b>★</b><small>curinga</small></>
    : <><b>{rankOf(card) === 'T' ? '10' : rankOf(card)}</b><i>{SUIT[suitOf(card)]}</i></>);
  const props = {
    className: `card ${look}${moved ? ' moved' : ''}`,
    'aria-label': `${label}: ${card === null ? 'vazio' : card === 'down' ? 'virada para baixo' : cardName(card)}`,
  };
  return onTap && card !== null
    ? <button type="button" {...props} disabled={disabled} onClick={onTap}>{face}</button>
    : <div role="img" {...props}>{face}</div>;
}
