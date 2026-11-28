import type { Planet } from './cards';
import { type DeckState, revealSystem, systemPlanets } from './decks';
import { distance, type Hex, hexKey } from './hex';
import type { GalaxyMap, Star } from './map';
import type { Research } from './research';
import {
  type Batteries,
  COLONY_SCANNER_RANGE,
  type Colony,
  type ColonySighting,
  DEFAULT_STANCE,
  type Fleet,
  type FleetSighting,
  type GameResult,
  type GameState,
  type Intel,
  SCANNER_RANGE,
  SCOUT_DETAIL_RANGE,
  SCOUT_SENSING_RANGE,
  type Ship,
  type SizeBand,
  sizeBand,
} from './state';

export interface PublicPlayer {
  readonly id: number;
  readonly name: string;
  readonly entry: Hex;
  readonly eliminated: boolean;
}

export type FleetView = Omit<Fleet, 'ships'> & {
  readonly ships: readonly Ship[] | null;
  readonly size: SizeBand;
};

export type ColonyView = Omit<Colony, 'batteries' | 'industry' | 'population'> & {
  readonly population: number | null;
  readonly industry: number | null;
  readonly batteries: Batteries | null;
  readonly lastSeen: number;
};

export interface Presence {
  readonly star: string;
  readonly owner: number;
  readonly lastSeen: number;
}

export interface GameView {
  readonly player: number;
  readonly turn: number;
  readonly lastTurn: number;
  readonly map: GalaxyMap;
  readonly players: readonly PublicPlayer[];
  readonly fleets: readonly FleetView[];
  readonly ghosts: readonly FleetSighting[];
  readonly colonies: readonly ColonyView[];
  readonly presence: readonly Presence[];
  readonly explored: readonly string[];
  readonly systems: Readonly<Record<string, readonly Planet[]>>;
  readonly sensed: Readonly<Record<string, number>>;
  readonly research: Research;
  readonly result: GameResult | null;
}

export const starAt = (map: GalaxyMap, hex: Hex): Star | undefined =>
  map.stars.find((s) => s.hex.q === hex.q && s.hex.r === hex.r);

export const starById = (map: GalaxyMap, id: string): Star => {
  const star = map.stars.find((s) => s.id === id);
  if (!star) throw new Error(`Unknown star: ${id}`);
  return star;
};

type Seeing = Pick<GameState, 'fleets' | 'colonies' | 'map'>;

interface Scanner {
  readonly hex: Hex;
  readonly range: number;
}

const scanners = (state: Seeing, player: number): Scanner[] => [
  ...state.fleets
    .filter((f) => f.owner === player)
    .map((f) => ({ hex: f.hex, range: Math.max(...f.ships.map((s) => SCANNER_RANGE[s.type])) })),
  ...state.colonies
    .filter((c) => c.controller === player)
    .map((c) => ({ hex: starById(state.map, c.star).hex, range: COLONY_SCANNER_RANGE })),
];

export const seesHex = (state: Seeing, player: number): ((hex: Hex) => boolean) => {
  const eyes = scanners(state, player);
  return (hex) => eyes.some((e) => distance(e.hex, hex) <= e.range);
};

const seesDetail = (state: Seeing, player: number, hex: Hex): boolean => {
  const scoutNear = state.fleets.some(
    (f) =>
      f.owner === player &&
      f.ships.some((s) => s.type === 'scout') &&
      distance(f.hex, hex) <= SCOUT_DETAIL_RANGE,
  );
  if (scoutNear) return true;
  const star = starAt(state.map, hex);
  if (!star) return false;
  return (
    state.fleets.some((f) => f.owner === player && hexKey(f.hex) === hexKey(hex)) ||
    state.colonies.some((c) => c.controller === player && c.star === star.id)
  );
};

const sightFleets = (state: Seeing & Pick<GameState, 'turn'>, player: number): FleetSighting[] => {
  const seen = seesHex(state, player);
  return state.fleets
    .filter((f) => f.owner !== player && seen(f.hex))
    .map((f) => ({
      id: f.id,
      owner: f.owner,
      hex: f.hex,
      size: sizeBand(f.ships.length),
      ships: seesDetail(state, player, f.hex) ? f.ships : null,
      turn: state.turn,
    }));
};

const sightColonies = (
  state: Seeing & Pick<GameState, 'turn' | 'players'>,
  player: number,
): ColonySighting[] => {
  const seen = seesHex(state, player);
  const explored = new Set(state.players[player]?.explored ?? []);
  return state.colonies
    .filter(
      (c) => c.controller !== player && c.owner !== player && seen(starById(state.map, c.star).hex),
    )
    .map((c) => ({
      id: c.id,
      owner: c.owner,
      controller: c.controller,
      star: c.star,
      planet: explored.has(c.star) ? c.planet : null,
      population: explored.has(c.star) ? c.population : null,
      shield: c.shield,
      batteries: null,
      turn: state.turn,
    }));
};

export const updateIntel = (
  intel: Intel,
  state: Seeing & Pick<GameState, 'turn' | 'players'>,
  player: number,
): Intel => {
  const seen = seesHex(state, player);
  const fleets = sightFleets(state, player);
  const visible = new Set(fleets.map((f) => f.id));
  const remembered = intel.fleets.filter((f) => !visible.has(f.id) && !seen(f.hex));
  const colonies = sightColonies(state, player).map((c) => ({
    ...c,
    batteries: intel.colonies.find((k) => k.id === c.id)?.batteries ?? null,
  }));
  const seenColonies = new Set(colonies.map((c) => c.id));
  const kept = intel.colonies.filter(
    (c) => !seenColonies.has(c.id) && !seen(starById(state.map, c.star).hex),
  );
  const scouts = state.fleets.filter(
    (f) => f.owner === player && f.ships.some((s) => s.type === 'scout'),
  );
  const sensed = new Set(intel.sensed);
  for (const star of state.map.stars) {
    if (scouts.some((f) => distance(f.hex, star.hex) <= SCOUT_SENSING_RANGE)) sensed.add(star.id);
  }
  return {
    fleets: [...fleets, ...remembered],
    colonies: [...colonies, ...kept],
    sensed: [...sensed],
  };
};

export const senseSystems = (decks: DeckState, state: Seeing, intel: Intel): DeckState =>
  intel.sensed.reduce((d, id) => revealSystem(d, starById(state.map, id)), decks);

export const viewFor = (state: GameState, player: number): GameView => {
  const me = state.players[player];
  if (!me) throw new Error(`Unknown player: ${player}`);
  const systems: Record<string, readonly Planet[]> = {};
  for (const id of me.explored) systems[id] = systemPlanets(state.decks, id) ?? [];
  const sensed: Record<string, number> = {};
  for (const id of me.intel.sensed) {
    if (!systems[id]) sensed[id] = systemPlanets(state.decks, id)?.length ?? 0;
  }
  const current = updateIntel(me.intel, state, player);
  const sightings = new Map(sightFleets(state, player).map((f) => [f.id, f]));
  const fleets: FleetView[] = state.fleets.flatMap((f): FleetView[] => {
    if (f.owner === player) return [{ ...f, size: sizeBand(f.ships.length) }];
    const s = sightings.get(f.id);
    if (!s) return [];
    return [
      { ...f, destination: null, route: [], stance: DEFAULT_STANCE, ships: s.ships, size: s.size },
    ];
  });
  const own: ColonyView[] = state.colonies
    .filter((c) => c.owner === player || c.controller === player)
    .map((c) => ({
      ...c,
      batteries: c.controller === player ? c.batteries : null,
      industry: c.controller === player ? c.industry : null,
      lastSeen: state.turn,
    }));
  const others = current.colonies.filter((c) => c.planet !== null);
  const presence = current.colonies
    .filter((c) => c.planet === null)
    .map((c) => ({ star: c.star, owner: c.controller, lastSeen: c.turn }));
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
    fleets,
    ghosts: current.fleets.filter((f) => !sightings.has(f.id)),
    colonies: [
      ...own,
      ...others.map((c) => ({
        id: c.id,
        owner: c.owner,
        controller: c.controller,
        star: c.star,
        planet: c.planet!,
        population: c.population,
        industry: null,
        batteries: c.batteries,
        shield: c.shield,
        lastSeen: c.turn,
      })),
    ],
    presence,
    explored: me.explored,
    systems,
    sensed,
    research: me.research,
    result: state.result,
  };
};

export const ownFleets = (view: GameView): Fleet[] =>
  view.fleets
    .filter((f) => f.owner === view.player)
    .map(({ size: _size, ...f }) => ({ ...f, ships: f.ships ?? [] }));
