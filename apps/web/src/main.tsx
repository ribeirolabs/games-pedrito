import { useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { readCode } from '@ribeirolabs/multiplayer';
import { newRoom, savedName } from '@ribeirolabs/multiplayer/client';
import { useRoom } from '@ribeirolabs/multiplayer/react';
import { MAX_PLAYERS, MIN_PLAYERS } from '@pedrito/rules';
import { game, type RoomAction, type RoomView } from './room.ts';
import { SettingsForm, useDraft } from './SettingsForm.tsx';
import { Table } from './Table.tsx';
import { problemText } from './texts.ts';
import './styles.css';

const SERVER = '/';
const NAME_KEY = 'pedrito:name';

const codeInLink = () => readCode(new URLSearchParams(location.search).get('sala'));
const linkTo = (code: string | null) => (code ? `/?sala=${code}` : '/');
function lastName(): string {
  try { return localStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; }
}
function keepName(name: string): void {
  try { localStorage.setItem(NAME_KEY, name); } catch { /* Private browsing: ask again next time. */ }
}

function App() {
  const [entered, setEntered] = useState(() => {
    // Someone who was in that room goes straight back to their place.
    const code = codeInLink(), name = code && savedName(SERVER, code);
    return code && name ? { code, name } : null;
  });
  const go = (code: string, name: string) => {
    keepName(name);
    history.replaceState(null, '', linkTo(code));
    setEntered({ code, name });
  };
  const exit = () => {
    history.replaceState(null, '', linkTo(null));
    setEntered(null);
  };
  return entered ? <Room key={entered.code} {...entered} onExit={exit} /> : <Home onEnter={go} />;
}

function Home({ onEnter }: { onEnter: (code: string, name: string) => void }) {
  const invited = codeInLink();
  const [name, setName] = useState(lastName);
  const [code, setCode] = useState(invited ?? '');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const noName = !name.trim();

  const enter = (e: FormEvent) => {
    e.preventDefault();
    const read = readCode(code.trim());
    if (read) onEnter(read, name.trim());
    else setProblem('no-room');
  };
  const create = async () => {
    setBusy(true);
    const answer = await newRoom(SERVER);
    setBusy(false);
    if ('error' in answer) setProblem(answer.error);
    else onEnter(answer.code, name.trim());
  };
  return (
    <main className="page">
      <h1>Pedrito</h1>
      <p>Decore suas quatro cartas, livre-se dos pontos e chame Pedrito na hora certa. De 2 a {MAX_PLAYERS} jogadores.</p>
      <form onSubmit={enter}>
        <label>Seu apelido<input id="name" value={name} maxLength={12} autoComplete="nickname" onChange={(e) => setName(e.target.value)} /></label>
        <label>Código da sala<input id="code" className="code" value={code} maxLength={4} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(e) => setCode(e.target.value.toUpperCase())} /></label>
        <button className={invited ? 'main' : undefined} disabled={noName || code.trim().length < 4}>Entrar na sala</button>
        <button type="button" className={invited ? undefined : 'main'} disabled={noName || busy} onClick={create}>Criar uma sala</button>
      </form>
      <p className="problem" role="alert">{problem && problemText(problem)}</p>
    </main>
  );
}

function Room({ code, name, onExit }: { code: string; name: string; onExit: () => void }) {
  const { link, room, view, problem, clockOffset, send, remove, leave, retry } = useRoom<RoomView, RoomAction>({ server: SERVER, code, name, gameVersion: game.version });
  const why = problem && problemText(typeof problem === 'string' ? problem : problem.refused);

  if (link === 'closed') {
    return (
      <main className="page">
        <h1>Pedrito</h1>
        <p>{why ?? 'Você saiu da sala.'}</p>
        {problem === 'elsewhere' && <button type="button" className="main" onClick={retry}>Jogar aqui</button>}
        <button type="button" onClick={onExit}>Voltar ao início</button>
      </main>
    );
  }
  if (!room || !view) return <main className="page"><h1>Pedrito</h1><p role="status">Entrando na sala {code}…</p></main>;

  const isHost = room.creator === room.you;
  const seatOf = (id: string) => room.seats.find((s) => s.id === id);
  const people = (
    <ul className="people">
      {view.people.map(({ id, name }) => {
        const seat = seatOf(id);
        return (
          <li key={id}>
            <span>{name}{id === room.you && ' (você)'}</span>
            <small>{!seat ? 'saiu' : !seat.connected ? 'sem sinal' : id === room.creator ? 'anfitrião' : ''}</small>
            {isHost && seat && id !== room.you && id !== room.owner && <button type="button" onClick={() => remove(id)}>Tirar</button>}
          </li>
        );
      })}
    </ul>
  );
  const alert = (link === 'lost' || why) && <p className="alert" role="alert">{link === 'lost' ? 'Sem sinal. Tentando voltar…' : why}</p>;

  if (!view.match) return <Lobby {...{ code, view, isHost, people, alert, send, leave }} />;

  return (
    <div className="game">
      <header>
        <b>Pedrito</b><span>Rodada {view.match.round} · até {view.settings.pointLimit} pts</span>
        <details className="menu">
          <summary>Sala {code}</summary>
          <div>{people}<button type="button" onClick={leave}>Sair da sala</button></div>
        </details>
      </header>
      {alert}
      <Table view={view.match} names={view.people.map((p) => p.name)} offset={clockOffset} send={(action) => send({ type: 'play', action })}
        note={(i) => (seatOf(view.people[i]!.id)?.connected === false ? 'sem sinal' : null)}
        after={isHost ? <button type="button" className="main" onClick={() => send({ type: 'again' })}>Jogar de novo</button> : <p>O anfitrião pode começar outra.</p>} />
    </div>
  );
}

function Lobby({ code, view, isHost, people, alert, send, leave }: { code: string; view: RoomView; isHost: boolean; people: ReactNode; alert: ReactNode; send: (action: RoomAction) => void; leave: () => void }) {
  const { settings, change, flush } = useDraft(view.settings, (next) => send({ type: 'settings', settings: next }));
  const few = view.people.length < MIN_PLAYERS;
  return (
    <main className="page lobby">
      {alert}
      <section>
        <h1>Sala <span className="code">{code}</span></h1>
        <Invite code={code} />
        <h2>Jogadores <small>{view.people.length} de {MAX_PLAYERS}</small></h2>
        {people}
        {isHost
          ? <button type="button" className="main" disabled={few} onClick={() => { flush(); send({ type: 'start' }); }}>{few ? 'Esperando mais jogadores' : 'Começar'}</button>
          : <p>Esperando o anfitrião começar.</p>}
        <button type="button" onClick={leave}>Sair da sala</button>
      </section>
      <section>
        <h2>Regras da sala</h2>
        <SettingsForm value={isHost ? settings : view.settings} onChange={isHost ? change : undefined} />
      </section>
    </main>
  );
}

function Invite({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const url = new URL(linkTo(code), location.href).href;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Pedrito', text: `Vem jogar Pedrito! Sala ${code}`, url });
      else { await navigator.clipboard.writeText(url); setCopied(true); }
    } catch { /* They closed the share sheet, or the browser said no. The code is on screen. */ }
  };
  return <button type="button" onClick={share}>{copied ? 'Link copiado' : 'Convidar pelo link'}</button>;
}

createRoot(document.getElementById('root')!).render(<App />);
