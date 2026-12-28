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

/** The lines of the tutorial: how many beats, what is said in pieces as they are written, and what the one without a voice says instead. */
const LINES = [
  { beats: 7, says: ['Pedrito:', 'ganha quem tem\nmenos pontos!'], text: [[0, 'Como jogar\n*Pedrito*'], [3, 'Ganha quem tem\n*menos pontos.*']] },
  { beats: 11, says: ['Você tem quatro\ncartas viradas.', 'Escolha duas\npara ver,', 'e decore bem!'], text: [[0, '*4 cartas* viradas'], [4.5, 'Escolha *2* para ver'], [8, '*Decore bem!*']] },
  { beats: 15, says: ['Na sua vez,', 'compre do monte', 'ou pegue\no descarte.', 'Troque por uma\ndas suas,', 'ou descarte\na que comprou.'], text: [[0, 'Na sua vez,\ncompre do *monte*'], [5, 'ou pegue\no *descarte*'], [8, '*Troque* por\numa das suas'], [11, 'ou *descarte*\na que comprou']] },
  { beats: 13, says: ['Saiu uma carta\nigual à sua?', 'Descarte rápido!', 'Mas se errar,', 'você compra\nmais uma.'], text: [[0, 'Saiu uma carta\nigual à sua?'], [4, '*Descarte rápido!*'], [7, 'Errou?\nCompra *mais uma*']] },
  { beats: 7, says: ['Tem duas iguais?', 'Descarte o par.'], text: [[0, 'Tem duas iguais?'], [3, 'Descarte o *par*']] },
  { beats: 20, says: ['Descartou um sete\nna sua vez?', 'Veja uma\ncarta sua.', 'Oito:', 'veja a de alguém.', 'Nove:', 'troque com alguém,\nsem ver.'], text: [[0, 'Descartou um *7*\nna sua vez?'], [4, '*7:* veja uma\ncarta sua'], [8, '*8:* veja a\nde alguém'], [13, '*9:* troque com\nalguém, sem ver']] },
  { beats: 12, says: ['Valete, dama\ne rei', 'valem dez.', 'Só a dama\nde espadas', 'vale zero!'], text: [[0, 'Valete, dama e rei\nvalem *10*'], [6, 'Só a dama de\nespadas vale *0*']] },
  { beats: 11, says: ['Acha que tem\na menor soma?', 'Chame Pedrito!', 'A rodada acaba\nna hora.'], text: [[0, 'Acha que tem\na menor soma?'], [4, 'Chame *Pedrito!*'], [7, 'A rodada acaba\n*na hora*']] },
  { beats: 12, says: ['A menor soma\nmarca zero.', 'Chamou e errou?', 'Dez pontos a mais.'], text: [[0, 'A menor soma\nmarca *0*'], [5, 'Chamou e errou?\n*+10 pontos*']] },
  { beats: 12, says: ['Quando alguém\npassa de cem,', 'a partida acaba.', 'Ganha quem tem\nmenos pontos.'], text: [[0, 'Alguém passou\nde *100?* Acabou!'], [6, 'Ganha quem tem\n*menos pontos*']] },
  { beats: 0, says: ['Jogue de graça,', 'no navegador.', 'Chame os amigos!'], text: [] },
];
/** `ana.pcm`: when each word begins and when each line ends, in seconds, as ElevenLabs tells. The next lines are from there. */
const HEARD = [
  [0, 1.12, 1.52, 1.68, 2.04, 2.32, 3.04],
  [3.2, 3.44, 3.72, 4.08, 4.56, 5.36, 5.84, 6.16, 6.4, 6.96, 7.04, 7.48, 8.04],
  [8.32, 8.48, 8.72, 9.4, 9.68, 9.84, 10.4, 10.64, 10.907, 10.96, 12, 12.4, 12.56, 12.72, 12.96, 13.52, 13.76, 14.36, 14.44, 14.6, 14.96],
  [15.44, 15.76, 15.92, 16.16, 16.48, 16.64, 17.28, 17.84, 18.72, 18.96, 19.24, 19.64, 19.92, 20.32, 20.76, 20.96],
  [21.36, 21.6, 21.84, 22.64, 23.253, 23.36, 23.88],
  [24.08, 24.56, 24.72, 25.12, 25.24, 25.44, 26.16, 26.44, 26.56, 26.96, 27.84, 28.64, 28.96, 29.013, 29.12, 30, 30.8, 31.12, 31.28, 31.92, 32.16, 32.64],
  [32.88, 33.6, 34, 34.16, 34.56, 35.12, 35.76, 35.96, 36.16, 36.48, 36.56, 37.2, 37.44, 38.08],
  [38.32, 38.64, 38.8, 38.907, 38.96, 39.44, 40.16, 40.52, 41.36, 41.52, 42, 42.32, 42.56, 43],
  [43.12, 43.2, 43.68, 44.16, 44.56, 45.28, 45.76, 45.84, 46.56, 46.96, 47.36, 47.44, 48.04],
  [48.24, 48.44, 48.84, 49.16, 49.44, 49.813, 49.92, 50.4, 51.2, 51.56, 51.76, 52.12, 52.48, 53.36],
  [53.4, 53.68, 53.88, 54.44, 54.52, 55.44, 55.72, 55.84, 56.72],
];
const DELAY = 0.2, shots = [s.goal, s.start, s.drawing, s.taking, s.swapping, s.leaving, s.quick, s.wrong, s.pair, s.using7, s.using8, s.nine, s.worth, s.calling, s.right, s.mistake, s.finish];
const spoken = [], written = [], voice = [];
let beat = 0;
for (const [i, { beats: n, says, text }] of LINES.entries()) {
  const words = HEARD[i].slice(0, -1), end = HEARD[i].at(-1), at = b(beat) + DELAY - words[0];
  if (n && at + end > b(beat + n)) throw new Error(`Line ${i + 1} is longer than its shots`);
  let k = 0;
  if (n) for (const piece of says) { const said = piece.split(/\s+/).map(() => at + words[k++]); spoken.push({ at: said[0] - (piece === says[0] ? DELAY : 0), text: piece, said }); }
  if (n && k !== words.length) throw new Error(`Line ${i + 1}: ${k} words written, ${words.length} said`);
  written.push(...text.map(([t, words]) => ({ at: b(beat + t), text: words })));
  // A little before the first word and up to the next one, so that no breath is cut.
  const from = Math.max(0, words[0] - 0.06);
  voice.push({ at: at + from, file: 'ana.pcm', from, to: Math.min(end + 0.1, (HEARD[i + 1]?.[0] ?? 99) - 0.06) });
  beat += n;
}
if (Math.abs(shots.reduce((sum, x) => sum + x.seconds, 0) - b(beat)) > 0.01) throw new Error('The shots and the lines are not as long');
export const tutorial = { shots, words: spoken, voice, card: 4.4 };
/** The same, for those who watch without sound. */
export const tutorialSemVoz = { shots, words: written, card: 4.4 };
