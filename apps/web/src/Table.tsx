import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SYMBOLS } from './table/art.ts';
import { Scene, type SceneProps } from './table/scene.ts';
import { audioOn, playMusic, setAudio, type Channel } from './table/sound.ts';
import './table/table.css';

export interface TableProps extends SceneProps {
  /** After the match. */
  after?: ReactNode;
  /** Inside the menu, above the sound. */
  menu: ReactNode;
  /** Something is wrong. */
  alert?: ReactNode;
}

const CHANNELS: readonly (readonly [Channel, string])[] = [['sound', 'Efeitos'], ['music', 'Música']];

/** The table itself is drawn by `Scene`, outside React. Around it: the menu, the alerts and what comes after the match. */
export function Table({ view, names, offset, send, note, after, menu, alert }: TableProps) {
  const root = useRef<HTMLDivElement>(null), scene = useRef<Scene | null>(null);
  const [open, setOpen] = useState(false);
  const [audio, setOn] = useState(() => ({ sound: audioOn('sound'), music: audioOn('music') }));
  const props: SceneProps = { view, names, offset, send, note };
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    const made = scene.current = new Scene(root.current!, latest.current), stop = playMusic();
    return () => { stop(); made.destroy(); scene.current = null; };
  }, []);
  useEffect(() => { scene.current?.update(latest.current); });
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('keydown', close);
    return () => removeEventListener('keydown', close);
  }, [open]);

  return (
    <main className="game">
      <svg className="symbols" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SYMBOLS }} />
      <div className="table" ref={root} />
      <button type="button" className="open-menu" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(true)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg></button>
      {alert && <div className="alerts">{alert}</div>}
      {view.phase === 'finished' && after && <div className="after">{after}</div>}
      {open && (
        <div className="sheet" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-label="Menu">
            {menu}
            <h2>Som</h2>
            <div className="switches">
              {CHANNELS.map(([channel, label]) => (
                <button key={channel} type="button" aria-pressed={audio[channel]} onClick={() => { setAudio(channel, !audio[channel]); setOn({ ...audio, [channel]: !audio[channel] }); }}>{label}: {audio[channel] ? 'sim' : 'não'}</button>
              ))}
            </div>
            <button type="button" className="main" autoFocus onClick={() => setOpen(false)}>Voltar ao jogo</button>
          </div>
        </div>
      )}
    </main>
  );
}
