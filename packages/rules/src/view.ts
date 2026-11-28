import type { Planet } from './cards';
import { systemPlanets } from './decks';
import { distance, type Hex } from './hex';
import type { GalaxyMap, Star } from './map';
import {
  type Batteries,
  COLONY_SCANNER_RANGE,
  type Colony,
  DEFAULT_STANCE,
  type Fleet,
  type GameResult,
  type GameState,
  SCANNER_RANGE,
} from './state';

export interface PublicPlayer {
  readonly id: number;
  readonly name: string;
  readonly entry: Hex;
  readonly eliminated: boolean;
}

export type ColonyView = Omit<Colony, 'batteries'> & { readonly batteries: Batteries | null };

export interface GameView {
  readonly player: number;
  readonly turn: number;
  readonly lastTurn: number;
  readonly map: GalaxyMap;
  readonly players: readonly PublicPlayer[];
  readonly fleets: readonly Fleet[];
  readonly colonies: readonly ColonyView[];
  readonly explored: readonly string[];
  readonly systems: Readonly<Record<string, readonly Planet[]>>;
  readonly result: GameResult | null;
}

export const starAt = (map: GalaxyMap, hex: Hex): Star | undefined =>
  map.stars.find((s) => s.hex.q === hex.q && s.hex.r === hex.r);

export const starById = (map: GalaxyMap, id: string): Star => {
  const star = map.stars.find((s) => s.id === id);
  if (!star) throw new Error(`Unknown star: ${id}`);
  return star;
};

interface Scanner {
  readonly hex: Hex;
  readonly range: number;
}

const scanners = (state: GameState, player: number): Scanner[] => [
  ...state.fleets
    .filter((f) => f.owner === player)
    .map((f) => ({ hex: f.hex, range: Math.max(...f.ships.map((s) => SCANNER_RANGE[s.type])) })),
  ...state.colonies
    .filter((c) => c.controller === player)
    .map((c) => ({ hex: starById(state.map, c.star).hex, range: COLONY_SCANNER_RANGE })),
];

export const viewFor = (state: GameState, player: number): GameView => {
  const me = state.players[player];
  if (!me) throw new Error(`Unknown player: ${player}`);
  const eyes = scanners(state, player);
  const seen = (hex: Hex) => eyes.some((e) => distance(e.hex, hex) <= e.range);
  const systems: Record<string, readonly Planet[]> = {};
  for (const id of me.explored) systems[id] = systemPlanets(state.decks, id) ?? [];
  return {
    player,
    turn: state.turn,
    lastTurn: state.lastTurn,
    map: state.map,
    players: state.players.map(({ id, name, entry, eliminated }) => ({
      id,
      name,
      entry,
      eliminated,
    })),
    fleets: state.fleets
      .filter((f) => f.owner === player || seen(f.hex))
      .map((f) =>
        f.owner === player ? f : { ...f, destination: null, route: [], stance: DEFAULT_STANCE },
      ),
    colonies: state.colonies
      .filter(
        (c) =>
          c.owner === player || c.controller === player || seen(starById(state.map, c.star).hex),
      )
      .map((c) => (c.controller === player ? c : { ...c, batteries: null })),
    explored: me.explored,
    systems,
    result: state.result,
  };
};
