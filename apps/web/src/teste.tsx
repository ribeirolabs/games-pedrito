import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createGame, DEFAULT_SETTINGS, MAX_PLAYERS, MIN_PLAYERS, step, viewFor, wakeAt, type Game, type GameEvent, type GameView, type Settings } from '@pedrito/rules';
import { Bots } from './bots.ts';
import { Logo, Page } from './screens.tsx';
import { SettingsForm } from './SettingsForm.tsx';
import { Table } from './Table.tsx';
import { problemText } from './texts.ts';
import '@fontsource-variable/rubik/index.css';
import '@fontsource-variable/rubik/wght-italic.css';
import './styles.css';

/**
 * A match on one device, with no server: against the computer, or playing for everyone to try the rules out.
 * Here the page does hold every card. The computer's players are only told what they may see.
 */
const NAMES = ['Ana', 'Beto', 'Cida', 'Duda', 'Edu'];
/** One person who plays for all needs more time. */
const TIMES = { computer: { turn: DEFAULT_SETTINGS.turn, choose: DEFAULT_SETTINGS.choose }, all: { turn: 120, choose: 60 } } as const;
type Mode = keyof typeof TIMES;
const MODES: readonly (readonly [Mode, string])[] = [['computer', 'Contra o computador'], ['all', 'Controlo todos']];
const COUNTS = Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i);

const env = () => ({ now: Date.now(), randomInt: (below: number) => Math.floor((crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32) * below) });

function peekAll(view: GameView, game: Game): GameView {
  return { ...view, players: view.players.map((p, i) => ({ ...p, slots: game.players[i]!.slots })) };
}

function Trial() {
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT_SETTINGS, ...TIMES.computer });
  const [mode, setMode] = useState<Mode>('computer');
  const [count, setCount] = useState(3);
  const [game, setGame] = useState<Game | null>(null);
  const [seat, setSeat] = useState(0);
  const [follow, setFollow] = useState(true);
  const [peek, setPeek] = useState(false);
  const [problem, setProblem] = useState('');

  /** The match as it stands. React may skip a step when two come at once, and the computer must see each one. */
  const current = useRef<Game | null>(null), bots = useRef<Bots | null>(null);
  const put = (next: Game | null) => {
    current.current = next;
    setGame(next);
    if (next) bots.current?.see((player) => viewFor(next, player));
    else { bots.current?.stop(); bots.current = null; }
  };
  const run = (event: GameEvent, byComputer = false) => {
    if (!current.current) return;
    const out = step(current.current, event, env());
    if (!byComputer) setProblem(out.error ? problemText(out.error) : '');
    if (out.tell) put(out.game);
  };
  const start = () => {
    followed.current = null;
    setSeat(0);
    setProblem('');
    if (mode === 'computer') bots.current = new Bots(Array.from({ length: count - 1 }, (_, i) => i + 1), (player, action) => run({ type: 'action', player, action }, true));
    put(createGame(count, settings, env()));
  };
  const choose = (next: Mode) => {
    // Times they set themselves stay.
    const now = { ...settings };
    for (const key of ['turn', 'choose'] as const) if (now[key] === TIMES[mode][key]) now[key] = TIMES[next][key];
    setSettings(now);
    setMode(next);
  };
  useEffect(() => () => bots.current?.stop(), []);
  useEffect(() => {
    const at = game && wakeAt(game);
    if (at === null) return;
    const timer = setTimeout(() => run({ type: 'wake' }, true), Math.max(0, at - Date.now()) + 5);
    return () => clearTimeout(timer);
  }, [game]);
  const turn = game?.phase === 'turn' ? game.turn : null;
  // Stays while a card is shown to this player only, after a 7 or 8.
  const looking = game?.peeks.some((p) => p.viewer === seat) ?? false;
  const followed = useRef<number | null>(null);
  useEffect(() => {
    if (mode === 'computer' || !follow || turn === null || !game || looking || followed.current === turn) return;
    followed.current = turn;
    setSeat(game.current);
  }, [follow, turn, looking]);
  // At the start everyone chooses, one after the other.
  const choosing = mode === 'all' && follow && game?.phase === 'choose' && game.players[seat]!.ready ? game.players.findIndex((p) => !p.ready) : -1;
  useEffect(() => { if (choosing >= 0) setSeat(choosing); }, [choosing]);

  if (!game) {
    return (
      <Page className="lobby">
        <section>
          <Logo small />
          <div className="modes">{MODES.map(([key, label]) => <button key={key} type="button" aria-pressed={key === mode} onClick={() => choose(key)}>{label}</button>)}</div>
          <p>{mode === 'computer'
            ? 'Você joga com um, e o computador com os outros. Eles só sabem o que viram, e às vezes esquecem.'
            : 'Você joga por todos, neste aparelho. Escolha embaixo quem você controla: assim dá para fazer o descarte rápido de alguém fora da vez.'}</p>
          <h2>Jogadores</h2>
          <div className="counts">{COUNTS.map((n) => <button key={n} type="button" aria-pressed={n === count} onClick={() => setCount(n)}>{n}</button>)}</div>
          <button type="button" className="main" onClick={start}>Começar</button>
        </section>
        <section><h2>Regras da sala</h2><SettingsForm value={settings} onChange={setSettings} /></section>
      </Page>
    );
  }

  const view = viewFor(game, seat);
  return (
    <div className="trial">
      <Table key={seat} view={peek ? peekAll(view, game) : view} names={NAMES} offset={0}
        send={(action) => run({ type: 'action', player: seat, action })}
        alert={problem && <p className="alert" role="alert">{problem}</p>}
        menu={(
          <>
            <h2>Teste</h2>
            <p>Rodada {game.round}, até {game.settings.pointLimit} pontos</p>
            {mode === 'all' && <label><input id="follow" type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> Seguir quem joga</label>}
            <label><input id="peek" type="checkbox" checked={peek} onChange={(e) => setPeek(e.target.checked)} /> Espiar todas as cartas</label>
            <button type="button" onClick={() => put(null)}>Encerrar partida</button>
          </>
        )}
        after={<button type="button" className="gold" onClick={() => put(null)}>Nova partida</button>} />
      {mode === 'all' && <nav aria-label="Quem você controla">
        {game.players.map((p, i) => <button key={i} type="button" aria-pressed={i === seat} onClick={() => { followed.current = turn; setSeat(i); }}>{NAMES[i]}{(game.phase === 'reveal' || game.phase === 'choose') && p.ready ? ' ✓' : ''}</button>)}
      </nav>}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Trial />);
