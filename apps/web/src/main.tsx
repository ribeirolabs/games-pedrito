import { useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { readCode } from '@ribeirolabs/multiplayer';
import { newRoom, savedName } from '@ribeirolabs/multiplayer/client';
import { useRoom } from '@ribeirolabs/multiplayer/react';
import { MAX_PLAYERS, MIN_PLAYERS } from '@pedrito/rules';
import { game, type RoomAction, type RoomView } from './room.ts';
import { CHIPS, CodeCards, Logo, Page } from './screens.tsx';
import { SettingsForm, useDraft } from './SettingsForm.tsx';
import { Table } from './Table.tsx';
import { problemText } from './texts.ts';
import '@fontsource-variable/rubik/index.css';
import '@fontsource-variable/rubik/wght-italic.css';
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
    <Page className="home">
      <Logo />
      <div className="panel">
        <p>{invited ? <>Você foi convidado para a sala <b className="code">{invited}</b>.</> : `Decore suas cartas, livre-se dos pontos e chame Pedrito na hora certa. De 2 a ${MAX_PLAYERS} jogadores.`}</p>
        <form onSubmit={enter}>
          <label>Seu apelido<input id="name" value={name} maxLength={12} autoComplete="nickname" onChange={(e) => setName(e.target.value)} /></label>
          {!invited && <button type="button" className="main" disabled={noName || busy} onClick={create}>{busy ? 'Criando…' : 'Criar uma sala'}</button>}
          {!invited && <p className="or">ou entre na sala de alguém</p>}
          <label>Código da sala<input id="code" className="code" value={code} maxLength={4} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(e) => setCode(e.target.value.toUpperCase())} /></label>
          <button className={invited ? 'main' : undefined} disabled={noName || code.trim().length < 4}>Entrar na sala</button>
          {invited && <button type="button" disabled={noName || busy} onClick={create}>Criar outra sala</button>}
        </form>
        <p className="problem" role="alert">{problem && problemText(problem)}</p>
      </div>
    </Page>
  );
}

function Room({ code, name, onExit }: { code: string; name: string; onExit: () => void }) {
  const { link, room, view, problem, clockOffset, send, remove, leave, retry } = useRoom<RoomView, RoomAction>({ server: SERVER, code, name, gameVersion: game.version });
  const why = problem && problemText(typeof problem === 'string' ? problem : problem.refused);

  if (link === 'closed') {
    return (
      <Page className="home">
        <Logo />
        <div className="panel">
          <p className="notice" role="alert">{why ?? 'Você saiu da sala.'}</p>
          {problem === 'elsewhere' && <button type="button" className="main" onClick={retry}>Jogar aqui</button>}
          <button type="button" onClick={onExit}>Voltar ao início</button>
        </div>
      </Page>
    );
  }
  if (!room || !view) return <Page className="home"><Logo /><p className="notice" role="status">Entrando na sala {code}…</p></Page>;

  const isHost = room.creator === room.you;
  const seatOf = (id: string) => room.seats.find((s) => s.id === id);
  const people = (
    <ul className="people">
      {view.people.map(({ id, name }, i) => {
        const seat = seatOf(id);
        return (
          <li key={id}>
            <i aria-hidden="true" data-letter={name.slice(0, 1).toUpperCase()} style={{ '--chip': CHIPS[i % CHIPS.length] } as CSSProperties} />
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
    <Table view={view.match} names={view.people.map((p) => p.name)} offset={clockOffset} send={(action) => send({ type: 'play', action })}
      note={(i) => (seatOf(view.people[i]!.id)?.connected === false ? 'sem sinal' : null)}
      alert={alert}
      menu={<><h2>Sala <span className="code">{code}</span></h2><p>Rodada {view.match.round}, até {view.settings.pointLimit} pontos</p>{people}<button type="button" onClick={leave}>Sair da sala</button></>}
      after={isHost ? <button type="button" className="gold" onClick={() => send({ type: 'again' })}>Jogar de novo</button> : <p>O anfitrião pode começar outra.</p>} />
  );
}

function Lobby({ code, view, isHost, people, alert, send, leave }: { code: string; view: RoomView; isHost: boolean; people: ReactNode; alert: ReactNode; send: (action: RoomAction) => void; leave: () => void }) {
  const { settings, change, flush } = useDraft(view.settings, (next) => send({ type: 'settings', settings: next }));
  const few = view.people.length < MIN_PLAYERS;
  return (
    <Page className="lobby">
      {alert}
      <section>
        <h1>Sala</h1>
        <CodeCards code={code} />
        <Invite code={code} />
        <h2>Jogadores <small>{view.people.length} de {MAX_PLAYERS}</small></h2>
        {people}
        {/* Each free place, so that it shows how many more fit. */}
        <div className="free" aria-hidden="true">{Array.from({ length: MAX_PLAYERS - view.people.length }, (_, i) => <i key={i} />)}</div>
        {isHost
          ? <button type="button" className="main" disabled={few} onClick={() => { flush(); send({ type: 'start' }); }}>{few ? 'Esperando mais jogadores' : 'Começar'}</button>
          : <p className="notice">Esperando o anfitrião começar.</p>}
        <button type="button" className="quiet" onClick={leave}>Sair da sala</button>
      </section>
      <section>
        <h2>Regras da sala</h2>
        <SettingsForm value={isHost ? settings : view.settings} onChange={isHost ? change : undefined} />
      </section>
    </Page>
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
