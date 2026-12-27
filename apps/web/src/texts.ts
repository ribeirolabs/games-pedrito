import { rankOf, type Card, type Move } from '@pedrito/rules';

const PAIR_NAME: Record<string, string> = { A: 'ases', T: '10', J: 'valetes', Q: 'damas', K: 'reis', X: 'curingas' };
const pairName = (card: Card): string => PAIR_NAME[rankOf(card)] ?? rankOf(card);

/** Why something didn't work, from the room or from the rules. */
const PROBLEMS: Record<string, string> = {
  'no-room': 'Essa sala não existe ou já acabou.',
  full: 'A sala está cheia.',
  removed: 'O anfitrião tirou você da sala.',
  elsewhere: 'Você abriu esta sala em outra aba.',
  'old-version': 'O jogo foi atualizado. Recarregue a página.',
  'too-many-tries': 'Muitas tentativas. Espere um minuto.',
  'not-allowed': 'Só o anfitrião pode fazer isso.',
  'bad-message': 'Isso não funcionou.',
  'no-signal': 'Sem conexão. Tente de novo.',
  started: 'A partida já começou. Espere a próxima.',
  'name-taken': 'Já tem alguém com esse apelido na sala.',
  'too-few-players': 'Precisa de pelo menos 2 jogadores.',
  'not-your-turn': 'Não é a sua vez.',
  wait: 'Espere: o descarte rápido está aberto.',
  'too-few-cards': 'Você precisa ficar com pelo menos 2 cartas.',
  'bad-move': 'Essa jogada não vale agora.',
};
export const problemText = (code: string): string => PROBLEMS[code] ?? 'Algo deu errado.';

/** What the last step was. Names no card, except for a pair: that goes under the discard, where nobody would see it. */
export function movesText(moves: readonly Move[], nameOf: (player: number) => string, you: number): string {
  return moves.flatMap((m) => {
    switch (m.type) {
      case 'drew': return moves.length === 1 ? `${nameOf(m.player)} comprou do monte` : [];
      case 'swapped': return m.from === 'pile' ? `${nameOf(m.player)} trocou uma carta` : `${nameOf(m.player)} pegou o descarte`;
      case 'discarded': return moves.some((x) => x.type === 'drew') ? (m.player === you ? 'Seu tempo acabou' : `O tempo de ${nameOf(m.player)} acabou`) : `${nameOf(m.player)} descartou`;
      case 'snapped': return `${nameOf(m.player)} ${m.slots.length === 2 ? 'descartou um par no descarte rápido' : 'acertou o descarte rápido'}`;
      case 'paired': return `${nameOf(m.player)} descartou um par de ${pairName(m.cards[0]!)}`;
      case 'missed': return `${nameOf(m.player)} errou${m.extra.length ? ` e comprou ${m.extra.length === 1 ? 'uma carta' : `${m.extra.length} cartas`}` : ''}`;
      case 'peeked': return m.target === m.player ? `${nameOf(m.player)} viu uma carta ${m.player === you ? 'sua' : 'própria'}` : `${nameOf(m.player)} viu uma carta ${m.target === you ? 'sua' : `de ${nameOf(m.target)}`}`;
      case 'traded': return `${nameOf(m.player)} trocou uma carta com ${m.target === you ? 'você' : nameOf(m.target)}`;
      case 'skipped': return `${nameOf(m.player)} não usou a carta especial`;
      case 'called': return `${nameOf(m.player)} chamou Pedrito!`;
      case 'passed': return `${nameOf(m.player)} passou a vez`;
      case 'left': return `${nameOf(m.player)} saiu da partida`;
      case 'reshuffled': return 'O descarte foi reembaralhado';
      case 'opened': return 'Começou!';
      default: return [];
    }
  }).join(' · ');
}

export const SETTING_LABELS = {
  memorize: ['Tempo para decorar', 's'],
  seen: ['Cartas vistas no início', ''],
  choose: ['Tempo para escolher quais ver', 's'],
  decks: ['Baralhos', ''],
  jokers: ['Curingas', ''],
  queen: ['Dama de espadas vale 0', ''],
  turn: ['Tempo por jogada', 's'],
  snap: ['Espera do descarte rápido', 's'],
  expose: ['Carta errada à mostra', 's'],
  powers: ['Cartas especiais (7, 8 e 9)', ''],
  power: ['Tempo para usar a especial', 's'],
  peek: ['Tempo vendo a carta', 's'],
  snapPenalty: ['Cartas extras por erro', ''],
  callPenalty: ['Penalidade do Pedrito errado', ' pts'],
  pointLimit: ['Limite de pontos', ' pts'],
} as const;
