import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { readCode } from '@ribeirolabs/multiplayer';
import { newRoom, savedName } from '@ribeirolabs/multiplayer/client';
import { QrCode, useRoom } from '@ribeirolabs/multiplayer/react';
import { MAX_PLAYERS, MIN_PLAYERS } from '@pedrito/rules';
import { stayAwake } from './awake.ts';
import { NewVersion } from './newest.tsx';
import { keepOffline } from './offline.ts';
import { game, type RoomAction, type RoomView } from './room.ts';
import { CardValues, CODE_LENGTH, CodeCards, CodeInput, Logo, Notice, Page, People, Sheet, Sure, type NoticeIcon } from './screens.tsx';
import { SettingsForm, summary, useDraft } from './SettingsForm.tsx';
import { Solo, SoloDoor, type SoloStart } from './Solo.tsx';
import { S } from './table/sound.ts';
import { Table } from './Table.tsx';
import { problemText } from './texts.ts';
import { useWide } from './useWide.ts';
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
  const [solo, setSolo] = useState<SoloStart | null>(null);
  const go = (code: string, name: string) => {
    keepName(name);
    history.replaceState(null, '', linkTo(code));
    setEntered({ code, name });
  };
  /** `code`: back to its door, to go in again, maybe with another name. */
  const exit = (code: string | null = null) => {
    history.replaceState(null, '', linkTo(code));
    setEntered(null);
  };
  if (solo) return <Solo start={solo} onExit={() => setSolo(null)} />;
  return entered ? <Room key={entered.code} {...entered} onExit={exit} /> : <Home onEnter={go} onSolo={setSolo} />;
}

function Home({ onEnter, onSolo }: { onEnter: (code: string, name: string) => void; onSolo: (start: SoloStart) => void }) {
  const [invited, setInvited] = useState(codeInLink);
  const [name, setName] = useState(lastName);
  const [code, setCode] = useState(invited ?? '');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  /** Their name, or null after asking for it. */
  const named = (): string | null => {
    if (name.trim()) return name.trim();
    setProblem('Primeiro, escreva seu apelido.');
    field.current!.focus();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) field.current!.animate([0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), 320);
    return null;
  };
  const enter = () => {
    const who = named(), read = readCode(code);
    if (!who) return;
    if (read) onEnter(read, who);
    else setProblem(code.length < CODE_LENGTH ? `O código tem ${CODE_LENGTH} letras e números.` : problemText('no-room'));
  };
  const create = async () => {
    const who = named();
    if (!who) return;
    setBusy(true);
    const answer = await newRoom(SERVER);
    setBusy(false);
    if ('error' in answer) setProblem(problemText(answer.error));
    else onEnter(answer.code, who);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code) enter(); else void create();
  };
  const decline = () => {
    history.replaceState(null, '', linkTo(null));
    setInvited(null);
    setCode('');
  };
  return (
    <Page className="home">
      <NewVersion before={() => { if (name.trim()) keepName(name); }} />
      <Logo />
      <form className="panel" onSubmit={submit}>
        {invited && <div className="invited"><p>Você foi convidado para a sala</p><CodeCards code={invited} /></div>}
        <label>Seu apelido<input ref={field} id="name" value={name} maxLength={12} autoComplete="nickname" enterKeyHint="go" onChange={(e) => { setName(e.target.value); setProblem(''); }} /></label>
        {invited
          ? <><button type="button" className="main" onClick={enter}>Entrar na sala</button><button type="button" className="quiet" onClick={decline}>Ir para outra sala</button></>
          : (
            <>
              <button type="button" className="main" disabled={busy} onClick={create}>{busy ? 'Criando…' : 'Criar uma sala'}</button>
              <p className="or"><span>ou entre na de alguém</span></p>
              <div className="enter"><CodeInput value={code} onChange={(next) => { setCode(next); setProblem(''); }} /><button type="button" className={code.length === CODE_LENGTH ? 'green' : undefined} onClick={enter}>Entrar</button></div>
            </>
          )}
        <p className="problem" role="alert">{problem}</p>
        {!invited && <SoloDoor onOpen={onSolo} />}
      </form>
    </Page>
  );
}

/** Why the door is closed: the picture, and the way on that makes sense. */
const CLOSED: Record<string, { icon: NoticeIcon; way?: 'retry' | 'rename' | 'reload'; label?: string }> = {
  removed: { icon: 'door' },
  elsewhere: { icon: 'windows', way: 'retry', label: 'Jogar aqui' },
  started: { icon: 'hourglass', way: 'retry', label: 'Tentar de novo' },
  full: { icon: 'hourglass', way: 'retry', label: 'Tentar de novo' },
  'too-many-tries': { icon: 'hourglass', way: 'retry', label: 'Tentar de novo' },
  'name-taken': { icon: 'nothing', way: 'rename', label: 'Trocar o apelido' },
  'old-version': { icon: 'hourglass', way: 'reload', label: 'Recarregar a página' },
  'no-room': { icon: 'nothing' },
};

function Room({ code, name, onExit }: { code: string; name: string; onExit: (code?: string | null) => void }) {
  // In the lobby too: a locked phone loses its connection to the room.
  useEffect(stayAwake, []);
  const { link, room, view, problem, clockOffset, send, remove, leave, retry } = useRoom<RoomView, RoomAction>({ server: SERVER, code, name, gameVersion: game.version });
  const reason = problem && (typeof problem === 'string' ? problem : problem.refused), why = reason && problemText(reason);

  if (link === 'closed') {
    // With no reason, they left by themselves.
    const { icon, way, label } = reason ? CLOSED[reason] ?? { icon: 'nothing', way: 'retry', label: 'Tentar de novo' } : { icon: 'door', way: 'rename', label: 'Entrar de novo' } as const;
    const go = { retry, rename: () => onExit(code), reload: () => location.reload() };
    return (
      <Notice icon={icon} text={why || 'Você saiu da sala.'}>
        {way && <button type="button" className="main" onClick={go[way]}>{label}</button>}
        <button type="button" className={way ? 'quiet' : 'main'} onClick={() => onExit()}>Voltar ao início</button>
      </Notice>
    );
  }
  if (!room || !view) return <Page className="notice-page"><CodeCards code={code} waiting /><p className="notice" role="status">Entrando na sala…</p><button type="button" className="quiet" onClick={() => onExit()}>Voltar ao início</button></Page>;

  const isHost = room.creator === room.you;
  const seatOf = (id: string) => room.seats.find((s) => s.id === id);
  const people = view.people.map(({ id, name }) => {
    const seat = seatOf(id);
    return { id, name, you: id === room.you, host: id === room.creator, note: !seat ? 'saiu' : !seat.connected ? 'sem sinal' : '', canRemove: isHost && !!seat && id !== room.you && id !== room.owner };
  });
  const alert = (link === 'lost' || why) && <p className="alert" role="alert">{link === 'lost' ? 'Sem sinal. Tentando voltar…' : why}</p>;

  if (!view.match) return <Lobby {...{ code, view, isHost, alert, send, leave }} people={(free) => <People people={people} free={free} onRemove={remove} />} />;

  return (
    <Table view={view.match} names={view.people.map((p) => p.name)} offset={clockOffset} send={(action) => send({ type: 'play', action })}
      note={(i) => (seatOf(view.people[i]!.id)?.connected === false ? 'sem sinal' : null)}
      alert={alert}
      menu={(
        <>
          <header><h2>Sala</h2><CodeCards code={code} small /><p>Rodada {view.match.round}<br />até {view.settings.pointLimit} pontos</p></header>
          <h3>Jogadores</h3>
          <People people={people} onRemove={remove} />
        </>
      )}
      more={<><h3>Quanto vale cada carta</h3><CardValues settings={view.settings} /><Sure label="Sair da partida" question="Sair da partida? Não dá para voltar." yes="Sair" onYes={leave} /></>}
      after={isHost ? <button type="button" className="gold" onClick={() => send({ type: 'again' })}>Jogar de novo</button> : <p>O anfitrião pode começar outra.</p>} />
  );
}

function Lobby({ code, view, isHost, people, alert, send, leave }: { code: string; view: RoomView; isHost: boolean; people: (free: number) => ReactNode; alert: ReactNode; send: (action: RoomAction) => void; leave: () => void }) {
  const { settings, change, flush } = useDraft(view.settings, (next) => send({ type: 'settings', settings: next }));
  const [open, setOpen] = useState<'rules' | 'values' | null>(null), wide = useWide();
  const count = view.people.length, few = count < MIN_PLAYERS, now = isHost ? settings : view.settings, before = useRef(count);
  useEffect(() => {
    if (count > before.current) S.deal(count); else if (count < before.current) S.slide();
    before.current = count;
  }, [count]);
  const form = <SettingsForm value={now} onChange={isHost ? change : undefined} />;
  return (
    <Page className="lobby">
      <NewVersion />
      {alert}
      <section className="who">
        <div className="door"><h1>Sala</h1><CodeCards code={code} /><Invite code={code} /></div>
        <h2>Jogadores <small>{count} de {MAX_PLAYERS}</small></h2>
        <div className="places">{people(MAX_PLAYERS - count)}</div>
      </section>
      {wide ? <section className="rules"><h2>Regras da sala</h2>{form}</section>
        : <button type="button" className="rules" onClick={() => setOpen('rules')}><b>Regras da sala</b><span>{summary(now)}</span><em>{isHost ? 'Mudar' : 'Ver'}</em></button>}
      <div className="more"><button type="button" className="quiet" onClick={() => setOpen('values')}>Quanto vale cada carta</button><button type="button" className="quiet" onClick={leave}>Sair da sala</button></div>
      <div className="start">
        {isHost
          ? <button type="button" className="main" disabled={few} onClick={() => { flush(); send({ type: 'start' }); }}>{few ? 'Esperando mais jogadores' : 'Começar'}</button>
          : <p className="notice">Esperando o anfitrião começar<i aria-hidden="true" /></p>}
      </div>
      {open === 'rules' && !wide && <Sheet label="Regras da sala" close="Pronto" onClose={() => setOpen(null)}><h2>Regras da sala</h2>{form}</Sheet>}
      {open === 'values' && <Sheet label="Quanto vale cada carta" close="Entendi" onClose={() => setOpen(null)}><h2>Quanto vale cada carta</h2><CardValues settings={now} /></Sheet>}
    </Page>
  );
}

function Invite({ code }: { code: string }) {
  const [copied, setCopied] = useState(false), [open, setOpen] = useState(false);
  const url = new URL(linkTo(code), location.href).href;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Pedrito', text: `Vem jogar Pedrito! Sala ${code}`, url });
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2_500); }
    } catch { /* They closed the share sheet, or the browser said no. The code is on screen. */ }
  };
  return (
    <div className="invite">
      <button type="button" className="green" onClick={share}>{copied ? 'Link copiado!' : 'Convidar'}</button>
      <button type="button" onClick={() => setOpen(true)}>QR code</button>
      {open && <Sheet label="QR code" close="Pronto" onClose={() => setOpen(false)}><h2>Aponte a câmera</h2><QrCode text={url} className="qr" role="img" aria-label="QR code da sala" /><CodeCards code={code} /></Sheet>}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
keepOffline();
