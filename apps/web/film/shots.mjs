/** The moments of the films. Each is a deal and what is done with it; `stage.tsx` checks it against the rules. */
/** One beat of the music of the game. */
export const BEAT = 60 / 128;
const NAMES = ['Você', 'Ana', 'Beto', 'Cida'];
const look = (slots) => ({ type: 'look', slots });
/** Everyone chose and memorized. The first card is open, and its quick discard is over. */
const OPENED = [[1, 0, look([2, 3])], [0, 1, look([2, 3])], [0, 2, look([2, 3])], [0, 3, look([2, 3])], [10.1, null]];
const THREE = OPENED.slice(0, 3).concat(OPENED.slice(4));
const draw = { type: 'draw' }, discard = { type: 'discard' };
const HANDS = [['5c', 'Jh', '4d', '2s'], ['9c', '3h', 'Ts', '6d'], ['Kd', '8h', '5s', 'Ac'], ['7s', '6c', 'Qh', '3d']];
const b = (n) => n * BEAT;

/** The first round ends before the camera rolls, so that this one is dealt in front of it. */
const FIRST = { names: NAMES, hands: [['5h', 'Jd', '4s', '9h'], ['2c', '3c', 'Ah', '6s'], ['Kc', '8c', '5d', '2h'], ['7c', '6h', 'Qc', '3s']], pile: ['Tc'], starts: 1, before: [...OPENED, [3.5, 1, { type: 'pedrito' }], [9, 1, { type: 'next' }], [0.1, 2, { type: 'next' }], [0.1, 3, { type: 'next' }]], next: { hands: HANDS, pile: ['Td', '8s'] } };
export const deal = {
  name: 'deal', lead: 0.3, seconds: b(8), setup: FIRST,
  cues: [[-0.12, 0, { type: 'next' }], [b(3.4), 'tap', 'mine 2'], [b(4.4), 'tap', 'mine 3'], [b(4.5), 1, look([2, 3])], [b(4.6), 2, look([0, 3])], [b(4.7), 3, look([2, 3])]],
  view: [[0, 110], [0.7, 110], [b(3.2), 232], [b(6), 232], [b(8), 258, 350]],
};
/** What that first round came to. */
const AFTER = [[28, 0, 25, 26]];
/** The end of the ten seconds: the clock ticks and they close. */
export const close = {
  name: 'close', lead: 0.4, seconds: b(4), setup: { names: NAMES, hands: HANDS, pile: ['Td', '8s'], starts: 2, past: AFTER, before: [...OPENED.slice(0, 4), [8.4, null]] },
  cues: [], view: [[0, 258, 350], [b(4), 232]],
};
/** Beto discards a 4, and yours is known. */
export const snap = {
  name: 'snap', lead: 0.6, seconds: b(7), setup: { names: NAMES, hands: HANDS, pile: ['Td', '4s', '8s'], starts: 2, past: AFTER, before: [...OPENED, [3.5, 2, draw]] },
  cues: [[0.25, 2, discard], [b(4) - 0.03, 'tap', 'mine 2']],
  view: [[0, 192], [b(3), 192], [b(4), 196, 376], [b(7), 200, 366]],
};
const power = (name, card, seconds, cues, view, hands = HANDS) => ({
  name, lead: 0.6, seconds, setup: { names: NAMES.slice(0, 3), hands: hands.slice(0, 3), pile: ['Td', card, '2h'], starts: 0, before: [...THREE, [3.5, 0, draw]] },
  cues: [[-0.25, 'tap', 'Descartar esta'], ...cues], view,
});
export const seven = power('seven', '7h', b(5), [[1.0, 'tap', 'mine 0']], [[0, 215], [b(5), 232, 370]]);
export const eight = power('eight', '8d', b(6), [[1.55, 'tap', 'their 2 0']], [[0, 200], [0.9, 160], [b(6), 160, 380]]);
export const nine = power('nine', '9d', b(7), [[0.85, 'tap', 'mine 1'], [1.6, 'tap', 'their 1 3']], [[0, 230], [0.9, 230], [1.4, 170], [2.0, 170], [2.5, 150]]);
/** You draw the queen of spades and keep it. */
export const queen = {
  name: 'queen', lead: 0.6, seconds: b(5), setup: { names: NAMES.slice(0, 3), hands: HANDS.slice(0, 3), pile: ['Td', 'Qs', '2h'], starts: 0, before: [...THREE, [3.5, null]] },
  cues: [[0.15, 'tap', 'pile'], [b(3), 'tap', 'mine 1']], view: [[0, 205, 380], [b(2), 200, 330], [b(3), 225, 370], [b(5), 232, 370]],
};
const LAST = {
  names: NAMES.slice(0, 3), hands: [['Ah', 'Qs', '2d', '3s'], ['9c', '3h', 'Ts', '6d'], ['4c', '8h', '5s', 'Ac']], pile: ['Td', '8s'], starts: 0, past: [[0, 14, 9], [17, 0, 6]],
};
const CALL = [[0.55, 'tap', 'Pedrito!'], [b(3) - 0.2, 'tap', 'Sim, Pedrito!']];
export const call = { name: 'call', lead: 0.6, seconds: b(6), setup: { ...LAST, before: [...THREE, [3.5, null]] }, cues: CALL, view: [[0, 285], [b(3) - 0.1, 285], [b(3) + 0.2, 200], [b(6), 200, 375]] };
/** The same call, later: your cards turn up last. */
export const win = { ...call, name: 'win', lead: 4.05 + b(3), seconds: b(9), cues: CALL.map(([t, ...c]) => [t - 4.05 - b(3) + 0.745, ...c]), view: [[0, 130], [b(2), 225], [b(9), 225, 365]] };
// ---- The tutorial. Its times follow the voice, which begins 0.2 s after the first shot of each line.
const TRIO = NAMES.slice(0, 3), trio = (more, hands = HANDS.slice(0, 3)) => ({ names: TRIO, hands, starts: 0, before: [...THREE, [3.5, null]], ...more });
/** From "Sim, Pedrito!" to the verdict, by how many others there are: the slam, their cards, the roll and yours. */
const verdict = (others) => 1.5 + others * 0.68 + 1 + 1.52;
/** You called long enough ago for the verdict to come at `at`. */
const called = (others, at) => { const yes = at - verdict(others); return { lead: 0.9 - yes, cues: [[yes - 0.6, 'tap', 'Pedrito!'], [yes, 'tap', 'Sim, Pedrito!']] }; };

export const goal = { name: 'goal', seconds: b(7), ...called(1, 0.3), setup: { names: NAMES.slice(0, 2), hands: [['Ah', 'Qs', '2d', '2s'], ['9c', 'Kd', '7s', '6d']], pile: ['Tc'], starts: 0, before: [...OPENED.slice(0, 2), OPENED[4], [3.5, null]], past: [[0, 12], [9, 0]] }, view: [[0, 175, 372], [b(7), 175]] };
export const start = { ...deal, name: 'start', seconds: b(11), cues: [deal.cues[0], [2.55, 'tap', 'mine 2'], [3.05, 'tap', 'mine 3'], [3.15, 1, look([2, 3])], [3.2, 2, look([0, 3])], [3.25, 3, look([2, 3])]], view: [[0, 110], [1, 110], [2.2, 232], [3.6, 232], [b(11), 255, 350]] };
const turn = (name, beats, card, cues, view, drawn = true) => ({ name, lead: 0.6, seconds: b(beats), setup: trio({ pile: ['3c', card], before: [...THREE, [3.5, ...(drawn ? [0, draw] : [null])]] }), cues, view });
export const drawing = turn('drawing', 5, '2h', [[1.6, 'tap', 'pile']], [[0, 225], [b(5), 205, 372]], false);
export const taking = turn('taking', 3, '2h', [[0.3, 'tap', 'discard'], [0.95, 'tap', 'mine 1']], [[0, 215], [b(3), 215, 375]], false);
export const swapping = turn('swapping', 3, '2h', [[0.7, 'tap', 'mine 0']], [[0, 215], [b(3), 215, 375]]);
export const leaving = turn('leaving', 4, 'Kh', [[0.8, 'tap', 'Descartar esta']], [[0, 285], [0.8, 285], [1.3, 215]]);
export const quick = { ...snap, name: 'quick', cues: [[0.25, 2, discard], [b(4.5), 'tap', 'mine 2']] };
/** A 6 is there, and yours is a 5. */
export const wrong = { ...snap, name: 'wrong', seconds: b(6), setup: { ...snap.setup, pile: ['Td', '6s', '8s'] }, cues: [[-0.45, 2, discard], [0.6, 'tap', 'mine 0']], view: [[0, 215], [b(6), 225, 375]] };
export const pair = { name: 'pair', lead: 0.6, seconds: b(7), setup: trio({ pile: ['Jc', '2h'] }, [['8c', '5h', '8s', '2s'], ...HANDS.slice(1, 3).map((h) => h.map((c) => (c === '8h' ? '9h' : c)))]), cues: [[0.4, 'tap', 'Descartar par'], [1.0, 'tap', 'mine 0'], [1.65, 'tap', 'mine 2']], view: [[0, 275], [0.4, 275], [1.0, 205], [b(7), 200, 372]] };
export const using7 = { ...seven, name: 'using7', seconds: b(8), cues: [[0.75, 'tap', 'Descartar esta'], [2.35, 'tap', 'mine 0']], view: [[0, 270], [0.75, 270], [1.3, 220], [b(8), 230, 370]] };
export const using8 = { ...eight, name: 'using8', seconds: b(5), cues: [eight.cues[0], [1.3, 'tap', 'their 2 0']], view: [[0, 200], [0.9, 160], [b(5), 160, 385]] };
/** Ana calls, and your cards turn up first: three times 10, and the queen of spades. */
export const worth = { name: 'worth', lead: 1.9, seconds: b(12), setup: { names: TRIO, hands: [['Jh', 'Qd', 'Kc', 'Qs'], ['2c', 'Ah', '3s', '2d'], ['6d', '9c', '4h', '5s']], pile: ['Tc'], starts: 1, before: [...THREE, [3.5, null]] }, cues: [[-1.2, 1, { type: 'pedrito' }]], view: [[0, 230, 330], [2.6, 230, 330], [3.3, 262, 262], [b(12), 262, 256]] };
export const calling = { ...call, name: 'calling', seconds: b(11), cues: [[0.75, 'tap', 'Pedrito!'], [1.72, 'tap', 'Sim, Pedrito!']], view: [[0, 285], [1.7, 285], [2.1, 200], [3.1, 200], [4, 85], [b(11), 85]] };
export const right = { ...call, name: 'right', seconds: b(5), ...called(2, 0.2), view: [[0, 225], [b(5), 225, 365]] };
export const mistake = { ...call, name: 'mistake', seconds: b(7), ...called(2, 0.25), setup: { ...call.setup, hands: [['5c', '2h', '4d', '3s'], ['Ac', '2c', '3h', 'As'], ['4c', '8h', '5s', '6c']] }, view: [[0, 225], [b(7), 225, 365]] };
/** Ana goes over 100 when the points are paid, 2.2 s after the verdict. */
const last = called(2, -1.6);
export const finish = {
  name: 'finish', seconds: b(12), lead: last.lead, cues: [...last.cues, [1.9, 1, { type: 'next' }], [2.2, 2, { type: 'next' }], [2.85, 'tap', 'Continuar']],
  setup: { ...call.setup, hands: [['Ah', '2c', '2d', '3s'], ['9c', '3h', 'Ts', '6d'], ['4c', '8h', '5s', 'Ac']], past: [[12, 0, 15], [0, 21, 9], [14, 18, 0], [0, 26, 11], [8, 0, 22], [10, 19, 0]] }, view: [[0, 78], [1.9, 78], [2.8, 270], [3.4, 215], [b(12), 215, 372]],
};
/** Only to write down the music of the game. */
export const music = (seconds) => ({ name: 'music', lead: 0, seconds, silent: true, setup: { names: NAMES, hands: HANDS, pile: ['Td'], starts: 1 }, cues: [], view: [[0, 200]] });
