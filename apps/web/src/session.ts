import {
  createGame,
  eventsFor,
  type GameEvent,
  type GameOptions,
  type GameState,
  type Order,
  resolveTurn,
  type TechId,
} from '@driftward/rules';

export interface Session {
  readonly state: GameState;
  readonly current: number;
  readonly phase: 'handoff' | 'orders' | 'over';
  readonly submitted: Readonly<Record<number, readonly Order[]>>;
  readonly logs: Readonly<Record<number, readonly GameEvent[]>>;
  readonly asleep?: Readonly<Record<number, readonly string[]>>;
  readonly plans?: Readonly<Record<number, readonly TechId[]>>;
}

const STORAGE_KEY = 'driftward:hotseat:v4';

const firstAlive = (state: GameState, after = -1): number | null =>
  state.players.find((p) => p.id > after && !p.eliminated)?.id ?? null;

export const startSession = (options: GameOptions): Session => {
  const state = createGame(options);
  return { state, current: 0, phase: 'handoff', submitted: {}, logs: {} };
};

export const submitOrders = (session: Session, orders: readonly Order[]): Session => {
  const submitted = { ...session.submitted, [session.current]: orders };
  const next = firstAlive(session.state, session.current);
  if (next !== null) return { ...session, submitted, current: next, phase: 'handoff' };
  const { state, events } = resolveTurn(session.state, submitted);
  const logs = Object.fromEntries(state.players.map((p) => [p.id, eventsFor(events, p.id)]));
  return {
    state,
    current: firstAlive(state) ?? 0,
    phase: state.result ? 'over' : 'handoff',
    submitted: {},
    logs,
    ...(session.asleep ? { asleep: session.asleep } : {}),
    ...(session.plans ? { plans: session.plans } : {}),
  };
};

export const saveSession = (session: Session | null) => {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
};

export const loadSession = (): Session | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
};
