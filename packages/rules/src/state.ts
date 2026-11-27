import { createDeckState, type DeckState } from './decks';
import type { Hex } from './hex';
import { generateMap, type GalaxyMap, type MapOptions, type PlayerCount } from './map';

export type ShipType = 'scout' | 'transport' | 'frigate';

export interface Ship {
  readonly id: string;
  readonly type: ShipType;
  readonly loaded: boolean;
}

export interface Fleet {
  readonly id: string;
  readonly owner: number;
  readonly hex: Hex;
  readonly ships: readonly Ship[];
  readonly destination: string | null;
  readonly route: readonly Hex[];
}

export interface PlanetRef {
  readonly star: string;
  readonly planet: number;
}

export interface Colony extends PlanetRef {
  readonly id: string;
  readonly owner: number;
  readonly population: number;
  readonly industry: number;
}

export interface PlayerState {
  readonly id: number;
  readonly name: string;
  readonly entry: Hex;
  readonly explored: readonly string[];
  readonly eliminated: boolean;
}

export interface GameResult {
  readonly scores: readonly number[];
  readonly winners: readonly number[];
}

export interface GameState {
  readonly seed: number;
  readonly rng: number;
  readonly turn: number;
  readonly lastTurn: number;
  readonly map: GalaxyMap;
  readonly decks: DeckState;
  readonly players: readonly PlayerState[];
  readonly fleets: readonly Fleet[];
  readonly colonies: readonly Colony[];
  readonly nextId: number;
  readonly result: GameResult | null;
}

export const PRODUCTION_INTERVAL = 4;
export const DEFAULT_LAST_TURN = 44;
export const BASE_SPEED = 2;
export const SUPPLY_RANGE = 8;
export const HAZARD_SIDES = 8;
export const SCANNER_RANGE: Readonly<Record<ShipType, number>> = { scout: 2, transport: 1, frigate: 1 };
export const COLONY_SCANNER_RANGE = 2;
export const VICTORY_POINTS = { prime: 3, marginal: 1, hostile: 0, barren: 0 } as const;

export const PRICES = { transport: 1, scout: 3, frigate: 6, industry: 4 } as const;
export type BuildItem = keyof typeof PRICES;

export const STARTING_FLEET: Readonly<Record<ShipType, number>> = { scout: 2, frigate: 2, transport: 30 };

export const isWarship = (type: ShipType): boolean => type === 'frigate';

export const isProductionTurn = (turn: number, lastTurn: number): boolean =>
  turn % PRODUCTION_INTERVAL === 0 && turn < lastTurn;

export interface GameOptions {
  readonly players: PlayerCount;
  readonly seed: number;
  readonly lastTurn?: number;
  readonly names?: readonly string[];
  readonly map?: MapOptions;
}

const RNG_SALT = 0x7a11_5eed;

export const createGame = (options: GameOptions): GameState => {
  const lastTurn = options.lastTurn ?? DEFAULT_LAST_TURN;
  if (lastTurn <= 0 || lastTurn % PRODUCTION_INTERVAL !== 0) {
    throw new Error(`The game length must be a positive multiple of ${PRODUCTION_INTERVAL}`);
  }
  const map = generateMap(options.players, options.seed, options.map);
  let nextId = 1;
  const id = (prefix: string) => `${prefix}${nextId++}`;
  const players = map.entries.map((entry, i) => ({
    id: i,
    name: options.names?.[i] ?? `Player ${i + 1}`,
    entry,
    explored: [],
    eliminated: false,
  }));
  const fleets = players.map((p) => ({
    id: id('f'),
    owner: p.id,
    hex: p.entry,
    destination: null,
    route: [],
    ships: (Object.keys(STARTING_FLEET) as ShipType[]).flatMap((type) =>
      Array.from({ length: STARTING_FLEET[type] }, () => ({ id: id('s'), type, loaded: type === 'transport' })),
    ),
  }));
  return {
    seed: options.seed,
    rng: (options.seed ^ RNG_SALT) >>> 0,
    turn: 1,
    lastTurn,
    map,
    decks: createDeckState(options.seed),
    players,
    fleets,
    colonies: [],
    nextId,
    result: null,
  };
};
