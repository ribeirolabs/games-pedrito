import {
  createGame, DEFAULT_SETTINGS, MAX_PLAYERS, MIN_PLAYERS, readAction, readSettings, step, viewFor, wakeAt,
  type Action, type Env as RulesEnv, type Game as Match, type GameEvent, type GameView, type Settings,
} from '@pedrito/rules';
import type { Env, Game } from '@ribeirolabs/multiplayer';

/** `id` is the place in the room. The rules know a player by their position in this list. */
interface Person { id: string; name: string; away: boolean; /** Removed during the match. */ gone: boolean }

export interface RoomState {
  settings: Settings;
  people: Person[];
  /** null: in the lobby. Holds every card. */
  match: Match | null;
}

export type RoomAction =
  | { type: 'settings'; settings: Settings }
  | { type: 'start' }
  /** Back to the lobby after a match. */
  | { type: 'again' }
  | { type: 'play'; action: Action };

export interface RoomView {
  settings: Settings;
  /** In the order they play. */
  people: { id: string; name: string }[];
  match: GameView | null;
}

const rulesEnv = ({ now, random }: Env): RulesEnv => ({ now, randomInt: (below) => Math.floor(random() * below) });

/** Joins the rules to a room. No rule of the game belongs here. */
export const game: Game<RoomState, RoomAction, RoomView> = {
  /** Raise it when the state, the actions or the view change, also in the rules. */
  version: 12,
  maxSeats: MAX_PLAYERS,

  create: () => ({ settings: DEFAULT_SETTINGS, people: [], match: null }),
  inLobby: (state) => state.match === null,
  players: (state) => state.people.filter((p) => !p.gone).map(({ id, away }) => ({ id, away })),

  readAction(raw) {
    if (typeof raw !== 'object' || raw === null) return null;
    const { type, settings, action } = raw as Record<string, unknown>;
    if (type === 'start' || type === 'again') return { type };
    if (type === 'settings') {
      const read = readSettings(settings);
      return read && { type, settings: read };
    }
    const read = type === 'play' ? readAction(action) : null;
    return read && { type: 'play', action: read };
  },

  act(state, action, from, env) {
    switch (action.type) {
      case 'settings':
        return from.isCreator && !state.match ? { ...state, settings: action.settings } : state;
      case 'start': {
        if (!from.isCreator || state.match) return state;
        if (state.people.filter((p) => !p.away).length < MIN_PLAYERS) return { refused: 'too-few-players' };
        return { ...state, match: createGame(state.people.length, state.settings, rulesEnv(env)) };
      }
      case 'again':
        if (!from.isCreator || state.match?.phase !== 'finished') return state;
        return { ...state, match: null, people: state.people.filter((p) => !p.gone) };
      case 'play': {
        if (!state.match) return state;
        const player = state.people.findIndex((p) => p.id === from.id);
        const out = step(state.match, { type: 'action', player, action: action.action }, rulesEnv(env));
        return out.error ? { refused: out.error } : withMatch(state, out.game);
      }
    }
  },

  seat(state, event, env) {
    const { id } = event, player = state.people.findIndex((p) => p.id === id);
    const mark = (change: Partial<Person>): RoomState => ({ ...state, people: state.people.map((p) => (p.id === id ? { ...p, ...change } : p)) });
    const tell = (next: RoomState, e: GameEvent): RoomState => (next.match ? withMatch(next, step(next.match, e, rulesEnv(env)).game) : next);
    switch (event.type) {
      case 'joined':
        if (state.match) return { refused: 'started' };
        if (state.people.some((p) => p.name.toLowerCase() === event.name.toLowerCase())) return { refused: 'name-taken' };
        return { ...state, people: [...state.people, { id, name: event.name, away: false, gone: false }] };
      case 'away':
        return tell(mark({ away: true }), { type: 'presence', player, present: false });
      case 'back':
        return tell(mark({ away: false }), { type: 'presence', player, present: true });
      case 'left':
      case 'removed':
        // During a match the others keep their positions.
        return state.match ? tell(mark({ away: true, gone: true }), { type: 'leave', player }) : { ...state, people: state.people.filter((p) => p.id !== id) };
    }
  },

  wakeAt: (state) => state.match && wakeAt(state.match),
  wake: (state, env) => (state.match ? withMatch(state, step(state.match, { type: 'wake' }, rulesEnv(env)).game) : state),

  view: (state, to) => ({
    settings: state.settings,
    people: state.people.map(({ id, name }) => ({ id, name })),
    match: state.match && viewFor(state.match, state.people.findIndex((p) => p.id === to.id)),
  }),
};

/** The same state when the rules ignored it, which tells the library that nothing happened. */
const withMatch = (state: RoomState, match: Match): RoomState => (match === state.match ? state : { ...state, match });
