import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createGame, DEFAULT_SETTINGS, MAX_PLAYERS, MIN_PLAYERS, step, viewFor, wakeAt, type Game, type GameEvent, type GameView, type Settings } from '@pedrito/rules';
import { SettingsForm } from './SettingsForm.tsx';
import { Table } from './Table.tsx';
import { problemText } from './texts.ts';
import '@fontsource-variable/rubik/index.css';
import '@fontsource-variable/rubik/wght-italic.css';
import './styles.css';

/** One device plays everyone, with no server. Only to try the rules out: here the page does hold every card. */
const NAMES = ['Ana', 'Beto', 'Cida', 'Duda', 'Edu'];
/** One person plays for all, so there is more time. */
const SETTINGS: Settings = { ...DEFAULT_SETTINGS, turn: 120 };
const COUNTS = Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i);

const env = () => ({ now: Date.now(), randomInt: (below: number) => Math.floor((crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32) * below) });

function peekAll(view: GameView, game: Game): GameView {
  return { ...view, players: view.players.map((p, i) => ({ ...p, slots: game.players[i]!.slots })) };
}

function Trial() {
  const [settings, setSettings] = useState(SETTINGS);
  const [count, setCount] = useState(3);
  const [game, setGame] = useState<Game | null>(null);
  const [seat, setSeat] = useState(0);
  const [follow, setFollow] = useState(true);
  const [peek, setPeek] = useState(false);
  const [problem, setProblem] = useState('');

  const run = (event: GameEvent) => {
    if (!game) return;
    const out = step(game, event, env());
    setProblem(out.error ? problemText(out.error) : '');
    if (out.tell) setGame(out.game);
  };
  useEffect(() => {
    const at = game && wakeAt(game);
    if (at === null) return;
    const timer = setTimeout(() => setGame((g) => g && step(g, { type: 'wake' }, env()).game), Math.max(0, at - Date.now()) + 5);
    return () => clearTimeout(timer);
  }, [game]);
  const turn = game?.phase === 'turn' ? game.turn : null;
  // Stays while a card is shown to this player only, after a 7 or 8.
  const looking = game?.peeks.some((p) => p.viewer === seat) ?? false;
  const followed = useRef<number | null>(null);
  useEffect(() => {
    if (!follow || turn === null || !game || looking || followed.current === turn) return;
    followed.current = turn;
    setSeat(game.current);
  }, [follow, turn, looking]);

  if (!game) {
    return (
      <main className="page lobby">
        <section>
          <h1>Pedrito: teste das regras</h1>
          <p>Você joga por todos, neste aparelho. Escolha embaixo quem você controla: assim dá para fazer o descarte rápido de alguém fora da vez.</p>
          <h2>Jogadores</h2>
          <div className="counts">{COUNTS.map((n) => <button key={n} type="button" aria-pressed={n === count} onClick={() => setCount(n)}>{n}</button>)}</div>
          <button type="button" className="main" onClick={() => { followed.current = null; setSeat(0); setProblem(''); setGame(createGame(count, settings, env())); }}>Começar</button>
        </section>
        <section><h2>Regras da sala</h2><SettingsForm value={settings} onChange={setSettings} /></section>
      </main>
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
            <label><input id="follow" type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> Seguir quem joga</label>
            <label><input id="peek" type="checkbox" checked={peek} onChange={(e) => setPeek(e.target.checked)} /> Espiar todas as cartas</label>
            <button type="button" onClick={() => setGame(null)}>Encerrar partida</button>
          </>
        )}
        after={<button type="button" className="gold" onClick={() => setGame(null)}>Nova partida</button>} />
      <nav aria-label="Quem você controla">
        {game.players.map((p, i) => <button key={i} type="button" aria-pressed={i === seat} onClick={() => { followed.current = turn; setSeat(i); }}>{NAMES[i]}{game.phase === 'reveal' && p.ready ? ' ✓' : ''}</button>)}
      </nav>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Trial />);
