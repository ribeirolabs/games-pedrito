import type { Place } from './feel.ts';

/**
 * Where each card of a hand goes, as column and row. They never move: the first four are a square in the middle, and
 * extra cards go to its sides.
 */
const SPOTS: readonly (readonly [number, number])[] = [[1, 0], [2, 0], [1, 1], [2, 1], [3, 0], [3, 1], [0, 0], [0, 1]];
export const RATIO = 1.4;

export interface Layout {
  width: number; height: number;
  big: boolean; wide: boolean;
  /** The first line below the top bar, and the last above the buttons. */
  top: number; foot: number;
  /** Height of a name plate, and its width. */
  plate: number; plateWidth: number;
  /** Middle of the top edge of the hand. */
  me: Place; handHeight: number;
  /** Middle of each opponent's plate, clockwise from your left. `w`: the width of their cards. */
  seats: Place[];
  pile: Place; discard: Place;
  /** Middle of the line that says what to do. */
  prompt: number;
}

/** `full`: someone at the side of the piles has so many cards that the piles must leave them room. */
export function layoutFor(width: number, height: number, safeTop: number, safeBottom: number, others: number, full: boolean): Layout {
  const W = width, H = height, n = others, wide = W > H * 1.1, big = Math.min(W, H) >= 600;
  const top = safeTop + (big ? 58 : 46), button = big ? 62 : 50, plate = big ? 31 : 22, foot = H - safeBottom - button - (big ? 20 : 13);
  const mw = Math.min((W - 22) / 4 - 6, (H - safeTop - safeBottom) * .152 / RATIO), handHeight = 2 * mw * RATIO + mw * .075;
  const handY = foot - plate - (big ? 12 : 5) - handHeight, promptHeight = big ? 74 : 40, plateWidth = big ? 142 : 101;

  // Four opponents sit two by two at the sides on an upright screen. Otherwise all are in one row.
  const side = !wide && n >= 4, across = side ? 2 : n, area = handY - promptHeight - top - plate / 2;
  const pileHeight = Math.min(mw * RATIO * 1.2, area / 2);
  const room = side ? area * (big ? .4 : .47) : wide ? area - 8 : Math.max(area - pileHeight - 26, area / 2);
  const w = Math.min((side && !big ? Math.min((W - 8) / 3, 126) : (W - 16) / Math.max(across, wide ? 4 : 2.6)) / 4 - 3, (room - plate - 9) / 2 / RATIO - 1, mw * .8);
  const span = 4 * w + 9, row = Math.min(room, (plate + 2.95 * w + 12) * (big ? 1.2 : 1.12)), edge = span / 2 + (big ? 26 : 5);
  const drop = wide ? Math.max(0, room - plate - 2.8 * w - 20) * .3 : 0;
  const seats = side
    ? [{ x: edge, y: top + row, w }, { x: edge, y: top, w }, { x: W - edge, y: top, w }, { x: W - edge, y: top + row, w }]
    : Array.from({ length: n }, (_, i) => ({ x: n === 3 && !wide ? [edge, W / 2, W - edge][i]! : (i + .5) * W / n, y: top + drop, w }));

  const seatsEnd = top + (side ? row : 0) + plate + 2 * w * RATIO + 8;
  let dw = side ? Math.min(mw * 1.12, (W - 2 * (span * (big || full ? 1 : .78) + 8)) / 1.76) : Math.min(mw * 1.14, (handY - promptHeight - seatsEnd) / RATIO - 8);
  let x = W / 2, y = side ? Math.min(seatsEnd + dw * (big ? .35 : .9), handY - promptHeight - dw * .72 - 4) : (seatsEnd + handY - promptHeight) / 2 + 4;
  if (wide) { dw = mw * 1.3; x = W / 2 - mw * 2.4; y = handY + handHeight / 2; }
  return {
    width, height, big, wide, top, foot, plate, plateWidth, handHeight, seats,
    me: { x: wide ? W / 2 + mw * 1.2 : W / 2, y: handY, w: mw },
    pile: { x: x - dw * .53, y: y + dw * .1, w: dw * .72 },
    discard: { x: x + dw * .39, y, w: dw },
    prompt: handY - promptHeight / 2 - 1,
  };
}

/** Everyone in `players` in a grid between `from` and `to`, with cards big enough for a finger. By player: the middle of their plate. `most`: the places in the longest hand. `gap`: between a plate and its cards. */
export function gridFor(l: Layout, players: readonly number[], from: number, to: number, most: number, gap: number): Map<number, Place> {
  const cols = players.length === 1 ? 1 : l.wide ? 3 : 2, rows = Math.ceil(players.length / cols), cw = (l.width - 8) / cols, ch = (to - from) / rows;
  // Up to four cards leave the outer columns empty. Then the hands need a gap between them, to see whose is whose.
  const w = Math.min((most > 4 ? (cw - 6) / 4 : (cw - 34) / 2) - 3, (ch - l.plate - gap - 10) / 2 / RATIO - 1, l.me.w * 1.1), body = l.plate + gap + 2 + 2 * w * RATIO;
  return new Map(players.map((p, i) => {
    const r = Math.floor(i / cols), inRow = Math.min(cols, players.length - r * cols);
    return [p, { x: l.width / 2 + (i % cols - (inRow - 1) / 2) * cw, y: from + r * ch + (ch - body) / 2 + l.plate / 2, w }];
  }));
}

/** The middle of place `slot` in a hand of `count` whose top edge has its middle at `at`. More than eight get smaller, to fit a third row. */
export function spotIn(at: Place, slot: number, count: number): Place {
  const w = count > 8 ? at.w * (2 / Math.ceil(count / 4)) : at.w, gap = w * .07, [col, row] = SPOTS[slot] ?? [slot % 4, Math.floor(slot / 4)];
  return { x: at.x + (col - 1.5) * (w + gap), y: at.y + w * RATIO / 2 + (w * RATIO + gap) * row, w };
}
