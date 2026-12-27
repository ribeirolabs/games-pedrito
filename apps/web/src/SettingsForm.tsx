import { useEffect, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, SETTINGS_RANGE, type Settings } from '@pedrito/rules';
import { SETTING_LABELS } from './texts.ts';

/** 0 or 1. */
const YES_NO: ReadonlySet<keyof Settings> = new Set(['jokers', 'queen', 'powers']);
const GROUPS: readonly (readonly [string, readonly (keyof Settings)[]])[] = [
  ['Cartas', ['seen', 'decks', 'jokers', 'queen', 'powers']],
  ['Tempos', ['memorize', 'choose', 'turn', 'snap', 'expose', 'power', 'peek']],
  ['Pontos', ['snapPenalty', 'callPenalty', 'pointLimit']],
];
// A new setting must get a place in one of them.
const MISSING = Object.keys(DEFAULT_SETTINGS).filter((key) => !GROUPS.some(([, keys]) => (keys as string[]).includes(key)));
if (MISSING.length) throw new Error(`Settings in no group: ${MISSING}`);

/** The rules that say most about a game, in one line. */
export const summary = (s: Settings): string => [
  s.seen === 1 ? '1 carta vista' : `${s.seen} cartas vistas`, s.decks === 1 ? '1 baralho' : `${s.decks} baralhos`,
  s.jokers && 'com curingas', !s.queen && 'dama de espadas vale 12', !s.powers && 'sem especiais', `até ${s.pointLimit} pontos`,
].filter(Boolean).join(', ');

/** The options come from the rules. Without `onChange` it only shows them. A dot marks what is not as usual. */
export function SettingsForm({ value, onChange }: { value: Settings; onChange?: (next: Settings) => void }) {
  const [tab, setTab] = useState(GROUPS[0]![0]);
  const isOwn = (key: keyof Settings) => value[key] !== DEFAULT_SETTINGS[key];
  return (
    <div className="settings">
      <div className="tabs" role="tablist">{GROUPS.map(([title, keys]) => <button key={title} type="button" role="tab" aria-selected={title === tab} className={keys.some(isOwn) ? 'own' : undefined} onClick={() => setTab(title)}>{title}</button>)}</div>
      {GROUPS.map(([title, keys]) => (
        <dl key={title} hidden={title !== tab}>
          {keys.map((key) => {
            const [label, unit] = SETTING_LABELS[key], { min, max, step } = SETTINGS_RANGE[key], n = value[key];
            const set = (to: number) => onChange?.({ ...value, [key]: to });
            const button = (by: number, sign: string, word: string) => onChange && <button type="button" aria-label={`${label}: ${word}`} disabled={n + by < min || n + by > max} onClick={() => set(n + by)}>{sign}</button>;
            return (
              <div key={key} className={isOwn(key) ? 'own' : undefined}>
                <dt>{label}</dt>
                <dd>{YES_NO.has(key) && onChange
                  ? <button type="button" role="switch" className="switch" aria-checked={n === 1} aria-label={label} onClick={() => set(1 - n)}><output>{n ? 'Sim' : 'Não'}</output><i aria-hidden="true" /></button>
                  : <>{button(-step, '−', 'menos')}<output>{YES_NO.has(key) ? (n ? 'Sim' : 'Não') : `${n}${unit}`}</output>{button(step, '+', 'mais')}</>}</dd>
              </div>
            );
          })}
        </dl>
      ))}
      {onChange && GROUPS.some(([, keys]) => keys.some(isOwn)) && <button type="button" className="quiet" onClick={() => onChange(DEFAULT_SETTINGS)}>Voltar às regras de sempre</button>}
    </div>
  );
}

const SETTLES_MS = 300;
const ANSWERED_MS = 2_000;

/**
 * Shows a change at once and sends it when the host pauses. After that, what the server says counts.
 * `flush` sends what is still waiting: call it before starting, or the match begins with the old rules.
 */
export function useDraft(agreed: Settings, send: (next: Settings) => void) {
  const [draft, setDraft] = useState<Settings | null>(null);
  const unsent = useRef<Settings | null>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined), latest = useRef(send);
  latest.current = send;
  const flush = () => {
    if (unsent.current) latest.current(unsent.current);
    unsent.current = null;
  };
  const change = (next: Settings) => {
    clearTimeout(timer.current);
    setDraft(unsent.current = next);
    timer.current = setTimeout(() => { flush(); timer.current = setTimeout(() => setDraft(null), ANSWERED_MS); }, SETTLES_MS);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return { settings: draft ?? agreed, change, flush };
}
