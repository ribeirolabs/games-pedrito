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

/** The options come from the rules. Without `onChange` it only shows them. */
export function SettingsForm({ value, onChange }: { value: Settings; onChange?: (next: Settings) => void }) {
  return (
    <div className="settings">{GROUPS.map(([title, keys]) => <section key={title}><h3>{title}</h3><dl>
      {keys.map((key) => {
        const [label, unit] = SETTING_LABELS[key], { min, max, step } = SETTINGS_RANGE[key], n = value[key];
        const button = (by: number, sign: string, word: string) => onChange && (
          <button type="button" aria-label={`${label}: ${word}`} disabled={n + by < min || n + by > max} onClick={() => onChange({ ...value, [key]: n + by })}>{sign}</button>
        );
        return (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{button(-step, '−', 'menos')}<output>{YES_NO.has(key) ? (n ? 'Sim' : 'Não') : `${n}${unit}`}</output>{button(step, '+', 'mais')}</dd>
          </div>
        );
      })}
    </dl></section>)}</div>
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
