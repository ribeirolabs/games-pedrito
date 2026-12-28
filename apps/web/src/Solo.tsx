import { useEffect, useLayoutEffect, useState } from 'react';
import { createGame, viewFor, type Settings } from '@pedrito/rules';
import { stayAwake } from './awake.ts';
import { CardValues, Logo, Page, Sheet, Sure } from './screens.tsx';
import { SettingsForm, summary } from './SettingsForm.tsx';
import { dropMatch, keepChoice, keepMatch, keptMatch, lastChoice, MAX_OPPONENTS, pickUp, type Choice, type Kept } from './kept.ts';
import { Table } from './Table.tsx';
import { env, useMatch } from './useMatch.ts';
import { useWide } from './useWide.ts';
import './solo.css';

/** The table calls place 0 "Você". */
const NAMES = ['Você', 'Ana', 'Beto', 'Cida', 'Duda'];
const COUNTS = Array.from({ length: MAX_OPPONENTS }, (_, i) => i + 1);
const computers = (players: number) => Array.from({ length: players - 1 }, (_, i) => i + 1);

export type SoloStart = 'new' | 'kept';

/** The way in from the first screen. */
export function SoloDoor({ onOpen }: { onOpen: (start: SoloStart) => void }) {
  const [kept] = useState(() => keptMatch() !== null);
  return (
    <div className="solo-door">
      {kept && <button type="button" onClick={() => onOpen('kept')}>Continuar partida</button>}
      <button type="button" className={kept ? 'quiet' : undefined} onClick={() => onOpen('new')}>Jogar contra o computador</button>
    </div>
  );
}

/** Against the computer, all on this device. It needs no server, so it works without internet too. */
export function Solo({ start, onExit }: { start: SoloStart; onExit: () => void }) {
  const { game, problem, run, begin, end, hold, standing } = useMatch();
  /** Another table for every match. */
  const [match, setMatch] = useState(0);
  const goOn = (kept: Kept) => begin(pickUp(kept, Date.now()), computers(kept.game.players.length), kept.memory);
  const play = ({ opponents, settings }: Choice) => {
    setMatch(match + 1);
    begin(createGame(opponents + 1, settings, env()), computers(opponents + 1));
  };

  useLayoutEffect(() => {
    const kept = start === 'kept' ? keptMatch() : null;
    if (kept) goOn(kept);
  }, []);
  const playing = game !== null;
  useEffect(() => (playing ? stayAwake() : undefined), [playing]);
  useEffect(() => { const now = standing(); if (now) keepMatch(now); }, [game]);
  // Out of sight the match stands still, and a phone may close the page without another word.
  useEffect(() => {
    let kept: Kept | null = null;
    const hide = () => { const now = kept ? null : hold(); if (now) kept = keepMatch(now); };
    const show = () => { if (kept) goOn(kept); kept = null; };
    const look = () => (document.hidden ? hide() : show());
    document.addEventListener('visibilitychange', look);
    addEventListener('pagehide', hide);
    addEventListener('pageshow', show);
    return () => { document.removeEventListener('visibilitychange', look); removeEventListener('pagehide', hide); removeEventListener('pageshow', show); };
  }, []);

  if (!game) return <SetUp onStart={(choice) => { keepChoice(choice); play(choice); }} onExit={onExit} />;
  const { settings, players, round } = game;
  return (
    <Table key={match} view={viewFor(game, 0)} names={NAMES} offset={0} send={(action) => run({ type: 'action', player: 0, action })}
      alert={problem && <p className="alert" role="alert">{problem}</p>}
      menu={(
        <>
          <header><h2>Contra o computador</h2><p>Rodada {round}<br />até {settings.pointLimit} pontos</p></header>
          <h3>Regras</h3>
          <p>{summary(settings)}</p>
        </>
      )}
      more={<><h3>Quanto vale cada carta</h3><CardValues settings={settings} /><Sure label="Sair da partida" question="Sair da partida? Não dá para voltar." yes="Sair" onYes={() => { end(); dropMatch(); onExit(); }} /></>}
      after={<button type="button" className="gold" onClick={() => play({ opponents: players.length - 1, settings })}>Jogar de novo</button>} />
  );
}

function SetUp({ onStart, onExit }: { onStart: (choice: Choice) => void; onExit: () => void }) {
  const [{ opponents, settings }, setChoice] = useState(lastChoice), [kept] = useState(() => keptMatch() !== null);
  const [open, setOpen] = useState<'rules' | 'values' | null>(null), wide = useWide();
  const form = <SettingsForm value={settings} onChange={(next: Settings) => setChoice({ opponents, settings: next })} />;
  return (
    <Page className="lobby solo">
      <section className="who">
        <Logo small />
        <h1>Contra o computador</h1>
        <h2 id="opponents">Adversários</h2>
        <div className="counts" role="group" aria-labelledby="opponents">{COUNTS.map((n) => <button key={n} type="button" aria-pressed={n === opponents} onClick={() => setChoice({ opponents: n, settings })}>{n}</button>)}</div>
        {kept && <p>Começar outra partida encerra a que está guardada.</p>}
      </section>
      {wide ? <section className="rules"><h2>Regras da partida</h2>{form}</section>
        : <button type="button" className="rules" onClick={() => setOpen('rules')}><b>Regras da partida</b><span>{summary(settings)}</span><em>Mudar</em></button>}
      <div className="more"><button type="button" className="quiet" onClick={() => setOpen('values')}>Quanto vale cada carta</button><button type="button" className="quiet" onClick={onExit}>Voltar ao início</button></div>
      <div className="start"><button type="button" className="main" onClick={() => onStart({ opponents, settings })}>Começar</button></div>
      {open === 'rules' && !wide && <Sheet label="Regras da partida" close="Pronto" onClose={() => setOpen(null)}><h2>Regras da partida</h2>{form}</Sheet>}
      {open === 'values' && <Sheet label="Quanto vale cada carta" close="Entendi" onClose={() => setOpen(null)}><h2>Quanto vale cada carta</h2><CardValues settings={settings} /></Sheet>}
    </Page>
  );
}
