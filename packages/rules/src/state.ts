import { createDeckState, type DeckState } from './decks';
import type { Hex } from './hex';
import { type GalaxyMap, generateMap, type MapOptions, type PlayerCount } from './map';
import { NO_RESEARCH, type Research } from './research';

export type ShipType = 'scout' | 'transport' | 'frigate' | 'cruiser' | 'dreadnought';

export type CombatClass = 'unarmed' | 'light' | 'medium' | 'heavy';

export const SHIP_CLASS: Readonly<Record<ShipType, CombatClass>> = {
  scout: 'unarmed',
  transport: 'unarmed',
  frigate: 'light',
  cruiser: 'medium',
  dreadnought: 'heavy',
};

export type BatteryType = 'defense' | 'heavy' | 'fortress';

export const BATTERY_CLASS: Readonly<Record<BatteryType, CombatClass>> = {
  defense: 'light',
  heavy: 'medium',
  fortress: 'heavy',
};

export type Batteries = Readonly<Record<BatteryType, number>>;

export const NO_BATTERIES: Batteries = { defense: 0, heavy: 0, fortress: 0 };

export interface Stance {
  readonly target: 'warships' | 'unarmed';
  readonly retreat: 'never' | 'losing' | 'immediately';
}

export const DEFAULT_STANCE: Stance = { target: 'warships', retreat: 'never' };

export interface Ship {
  readonly id: string;
  readonly type: ShipType;
  readonly loaded: boolean;
  readonly cargo?: 'industry';
}

export type Cargo = 'population' | 'industry';

export const carrying = <S extends Ship>(ships: readonly S[], cargo: Cargo): S[] =>
  ships.filter((s) => s.type === 'transport' && s.loaded && (s.cargo ?? 'population') === cargo);

export interface Fleet {
  readonly id: string;
  readonly owner: number;
  readonly hex: Hex;
  readonly ships: readonly Ship[];
  readonly destination: string | null;
  readonly route: readonly Hex[];
  readonly stance: Stance;
}

export interface PlanetRef {
  readonly star: string;
  readonly planet: number;
}

export interface Colony extends PlanetRef {
  readonly id: string;
  readonly owner: number;
  readonly controller: number;
  readonly batteries: Batteries;
  readonly shield: boolean;
  readonly population: number;
  readonly industry: number;
}

export type SizeBand = 'small' | 'medium' | 'large';

export const sizeBand = (ships: number): SizeBand =>
  ships <= 3 ? 'small' : ships <= 10 ? 'medium' : 'large';

export interface FleetSighting {
  readonly id: string;
  readonly owner: number;
  readonly hex: Hex;
  readonly size: SizeBand;
  readonly ships: readonly Ship[] | null;
  readonly turn: number;
}

export interface ColonySighting {
  readonly id: string;
  readonly owner: number;
  readonly controller: number;
  readonly star: string;
  readonly planet: number | null;
  readonly population: number | null;
  readonly shield: boolean;
  readonly batteries: Batteries | null;
  readonly turn: number;
}

export interface Intel {
  readonly fleets: readonly FleetSighting[];
  readonly colonies: readonly ColonySighting[];
  readonly sensed: readonly string[];
}

export const EMPTY_INTEL: Intel = { fleets: [], colonies: [], sensed: [] };

export interface PlayerState {
  readonly id: number;
  readonly name: string;
  readonly entry: Hex;
  readonly explored: readonly string[];
  readonly eliminated: boolean;
  readonly intel: Intel;
  readonly research: Research;
}

export interface GameResult {
  readonly scores: readonly number[];
  readonly winners: readonly number[];
  readonly reason: 'turns' | 'elimination' | 'goal';
}

export interface VictoryGoal {
  readonly kind: 'prime' | 'population';
  readonly target: number;
}

export const DEFAULT_GOAL_TARGETS: Readonly<
  Record<VictoryGoal['kind'], Readonly<Record<PlayerCount, number>>>
> = {
  prime: { 2: 8, 3: 7, 4: 6 },
  population: { 2: 250, 3: 220, 4: 200 },
};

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
  readonly goal: VictoryGoal | null;
  readonly result: GameResult | null;
}

export const PRODUCTION_INTERVAL = 4;
export const DEFAULT_LAST_TURN = 44;
export const HAZARD_SIDES = 8;
export const SCANNER_RANGE: Readonly<Record<ShipType, number>> = {
  scout: 2,
  transport: 1,
  frigate: 1,
  cruiser: 1,
  dreadnought: 1,
};
export const COLONY_SCANNER_RANGE = 2;
export const SCOUT_DETAIL_RANGE = 2;
export const SCOUT_SENSING_RANGE = 2;
export const VICTORY_POINTS = { prime: 3, marginal: 1, hostile: 0, barren: 0 } as const;

export const PRICES = {
  transport: 1,
  scout: 3,
  frigate: 6,
  freight: 1,
  cruiser: 12,
  dreadnought: 24,
  industry: 4,
  defense: 4,
  heavy: 8,
  fortress: 16,
  shield: 20,
} as const;
export type BuildItem = keyof typeof PRICES;

export const STARTING_FLEET: Readonly<Partial<Record<ShipType, number>>> = {
  scout: 2,
  frigate: 2,
  transport: 30,
};

export const isWarship = (type: ShipType): boolean => SHIP_CLASS[type] !== 'unarmed';

export const isProductionTurn = (turn: number, lastTurn: number): boolean =>
  turn % PRODUCTION_INTERVAL === 0 && turn < lastTurn;

export interface GameOptions {
  readonly players: PlayerCount;
  readonly seed: number;
  readonly lastTurn?: number;
  readonly names?: readonly string[];
  readonly map?: MapOptions;
  readonly goal?: VictoryGoal;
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
    intel: EMPTY_INTEL,
    research: NO_RESEARCH,
  }));
  const fleets = players.map((p) => ({
    id: id('f'),
    owner: p.id,
    hex: p.entry,
    destination: null,
    route: [],
    stance: DEFAULT_STANCE,
    ships: (Object.keys(STARTING_FLEET) as ShipType[]).flatMap((type) =>
      Array.from({ length: STARTING_FLEET[type] ?? 0 }, () => ({
        id: id('s'),
        type,
        loaded: type === 'transport',
      })),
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
    goal: options.goal ?? null,
    result: null,
  };
};

export const KILL_ON: Readonly<
  Record<Exclude<CombatClass, 'unarmed'>, Readonly<Record<CombatClass, number>>>
> = {
  light: { unarmed: 4, light: 2, medium: 1, heavy: 0 },
  medium: { unarmed: 5, light: 3, medium: 2, heavy: 1 },
  heavy: { unarmed: 6, light: 4, medium: 3, heavy: 2 },
};

export const MAX_BATTLE_ROUNDS = 10;
