/** The films: which shots, and what is written over them. `*so*` is in gold. */
import * as s from './shots.mjs';
const { BEAT } = s, b = (n) => n * BEAT;
/** Words by the beat they come at. */
const beats = (list) => list.map(([at, text]) => ({ at: b(at), text }));

/** 8 + 4 + 7 + 5 + 6 + 7 + 5 + 6 + 9 beats. The last card turns on beat 4 of `win`. */
export const trailer = {
  shots: [s.deal, s.close, s.snap, s.seven, s.eight, s.nine, s.queen, s.call, s.win],
  words: beats([[0, '4 cartas.'], [3, 'Você só vê *2.*'], [8, '*Decorou?*'], [12, 'Saiu igual?'], [16, '*Descarte rápido!*'], [19, 'Espie uma *sua.*'], [24, 'Espie a de *alguém.*'], [30, 'Troque\nsem ninguém *ver.*'], [37, 'A dama de espadas\nvale *zero.*'], [42, 'Tem a menor soma?'], [45, 'Chame *Pedrito!*'], [52, '*Acertou!*']]),
  quiet: [[b(45), b(52)]],
};

/** What is said, with the second at which each word begins. */
const say = (from, lines) => lines.map(([text, ...said]) => ({ at: from + said[0], text, said: said.map((t) => from + t) }));
/** A taste of the one that is spoken, with the voice that was chosen: `ana.pcm`, 16 bits, 48 kHz, in the folder. */
export const sample = {
  shots: [s.deal, s.close, s.call, s.win],
  words: [...say(0.2, [['Você tem quatro\ncartas viradas,', 0, 0.32, 0.6, 0.96, 1.44], ['e só pode\nver duas.', 2.2, 2.32, 2.48, 2.84, 3.04], ['Decore bem!', 3.84, 4.28], ['Acha que tem\na menor soma?', 5.12, 5.44, 5.6, 5.72, 5.88, 6.32], ['Chame Pedrito!', 7.04, 7.36]]), { at: b(22), text: 'A menor soma\nmarca *zero.*' }],
  voice: [{ at: 0.2, file: 'ana.pcm' }],
  quiet: [[b(15), b(22)]],
};
