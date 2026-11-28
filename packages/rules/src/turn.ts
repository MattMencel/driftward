import { attackColonies, type CombatEvent, fightBattles, revertColonies } from './combat';
import { revealSystem, systemPlanets } from './decks';
import { growth, isConquered, projectColony } from './economy';
import { type Hex, hexKey } from './hex';
import { type BuildOrder, type Order, routeFor, type UnloadOrder, validateOrders } from './orders';
import { fleetSpeed, payResearch, populationCap, type TechId } from './research';
import { createRng, type Rng } from './rng';
import { nebulaSet, stepsThisTurn } from './routes';
import {
  type BuildItem,
  type Colony,
  DEFAULT_STANCE,
  type Fleet,
  type GameResult,
  type GameState,
  HAZARD_SIDES,
  isProductionTurn,
  isWarship,
  NO_BATTERIES,
  type PlayerState,
  type Ship,
  type ShipType,
  VICTORY_POINTS,
} from './state';
import { seesHex, senseSystems, starAt, starById, updateIntel, viewFor } from './view';

export type GameEvent =
  | {
      readonly type: 'moved';
      readonly fleet: string;
      readonly owner: number;
      readonly from: Hex;
      readonly to: Hex;
      readonly stoppedEarly: boolean;
      readonly arrived: boolean;
    }
  | {
      readonly type: 'lost';
      readonly owner: number;
      readonly star: string;
      readonly ship: ShipType;
    }
  | { readonly type: 'explored'; readonly owner: number; readonly star: string }
  | {
      readonly type: 'unloaded';
      readonly owner: number;
      readonly colony: string;
      readonly count: number;
      readonly founded: boolean;
    }
  | {
      readonly type: 'unloadFailed';
      readonly owner: number;
      readonly fleet: string;
      readonly reason: string;
    }
  | {
      readonly type: 'produced';
      readonly owner: number;
      readonly colony: string;
      readonly growth: number;
      readonly output: number;
      readonly built: Partial<Record<BuildItem, number>>;
    }
  | { readonly type: 'researched'; readonly owner: number; readonly tech: TechId }
  | CombatEvent
  | { readonly type: 'battleWitnessed'; readonly star: string }
  | { readonly type: 'eliminated'; readonly player: number }
  | { readonly type: 'gameOver'; readonly result: GameResult };

export type OrdersByPlayer = Readonly<Record<number, readonly Order[]>>;

export interface TurnResult {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}

interface Working {
  fleets: Fleet[];
  colonies: Colony[];
  players: PlayerState[];
  decks: GameState['decks'];
  nextId: number;
  events: GameEvent[];
  rng: Rng;
}

const id = (w: Working, prefix: string) => `${prefix}${w.nextId++}`;

const ordersOf = <T extends Order['type']>(orders: OrdersByPlayer, type: T) =>
  Object.entries(orders).flatMap(([player, list]) =>
    list
      .filter((o): o is Extract<Order, { type: T }> => o.type === type)
      .map((o) => ({ player: Number(player), order: o })),
  );

const applyStances = (w: Working, orders: OrdersByPlayer) => {
  for (const { order } of ordersOf(orders, 'stance')) {
    w.fleets = w.fleets.map((f) =>
      f.id === order.fleet
        ? {
            ...f,
            stance: {
              target: order.target ?? f.stance.target,
              retreat: order.retreat ?? f.stance.retreat,
            },
          }
        : f,
    );
  }
};

const applyMerges = (w: Working, orders: OrdersByPlayer) => {
  for (const { order } of ordersOf(orders, 'merge')) {
    const [first, ...rest] = order.fleets;
    const absorbed = w.fleets.filter((f) => rest.includes(f.id));
    w.fleets = w.fleets
      .filter((f) => !rest.includes(f.id))
      .map((f) =>
        f.id === first ? { ...f, ships: [...f.ships, ...absorbed.flatMap((a) => a.ships)] } : f,
      );
  }
};

const assignRoutes = (w: Working, state: GameState, orders: OrdersByPlayer) => {
  for (const { order } of ordersOf(orders, 'hold')) {
    w.fleets = w.fleets.map((f) =>
      f.id === order.fleet ? { ...f, destination: null, route: [] } : f,
    );
  }
  for (const { player, order } of ordersOf(orders, 'move')) {
    const source = w.fleets.find((f) => f.id === order.fleet)!;
    const route = routeFor(viewFor(state, player), source, order)!;
    if (!order.ships) {
      w.fleets = w.fleets.map((f) =>
        f.id === source.id ? { ...f, destination: order.destination, route } : f,
      );
      continue;
    }
    const leaving = source.ships.filter((s) => order.ships!.includes(s.id));
    w.fleets = w.fleets.map((f) =>
      f.id === source.id ? { ...f, ships: f.ships.filter((s) => !leaving.includes(s)) } : f,
    );
    w.fleets.push({
      id: id(w, 'f'),
      owner: source.owner,
      hex: source.hex,
      ships: leaving,
      destination: order.destination,
      route,
      stance: source.stance,
    });
  }
};

const moveFleets = (w: Working, state: GameState) => {
  const nebula = nebulaSet(state.map);
  const start = new Map(w.fleets.map((f) => [f.id, f.hex]));
  const allowance = new Map(
    w.fleets.map((f) => [
      f.id,
      stepsThisTurn(f.route, fleetSpeed(w.players[f.owner]!.research, f.ships), nebula),
    ]),
  );
  const stopped = new Set<string>();
  const longest = Math.max(0, ...allowance.values());
  for (let step = 0; step < longest; step++) {
    const movedNow: string[] = [];
    w.fleets = w.fleets.map((f) => {
      if (stopped.has(f.id) || allowance.get(f.id)! <= step || f.route.length === 0) return f;
      movedNow.push(f.id);
      return { ...f, hex: f.route[0]!, route: f.route.slice(1) };
    });
    for (const fid of movedNow) {
      const fleet = w.fleets.find((f) => f.id === fid)!;
      const enemyHere = w.fleets.some(
        (o) => o.owner !== fleet.owner && hexKey(o.hex) === hexKey(fleet.hex),
      );
      if (starAt(state.map, fleet.hex) && enemyHere) stopped.add(fid);
    }
  }
  w.fleets = w.fleets.map((f) => {
    const from = start.get(f.id);
    if (!from || hexKey(from) === hexKey(f.hex)) return f;
    const arrived = f.route.length === 0;
    w.events.push({
      type: 'moved',
      fleet: f.id,
      owner: f.owner,
      from,
      to: f.hex,
      stoppedEarly: stopped.has(f.id),
      arrived,
    });
    return arrived ? { ...f, destination: null } : f;
  });
};

const explore = (w: Working, state: GameState) => {
  for (const player of w.players) {
    const here = new Map<string, Fleet[]>();
    for (const f of w.fleets.filter((f) => f.owner === player.id)) {
      const star = starAt(state.map, f.hex);
      if (star && !player.explored.includes(star.id))
        here.set(star.id, [...(here.get(star.id) ?? []), f]);
    }
    for (const [starId, fleets] of here) {
      const escorted = fleets.some((f) => f.ships.some((s) => isWarship(s.type)));
      const ids = new Set(fleets.map((f) => f.id));
      if (!escorted) {
        w.fleets = w.fleets.map((f) => {
          if (!ids.has(f.id)) return f;
          const survivors = f.ships.filter((s) => {
            const lost = w.rng.int(HAZARD_SIDES) === 0;
            if (lost) w.events.push({ type: 'lost', owner: player.id, star: starId, ship: s.type });
            return !lost;
          });
          return { ...f, ships: survivors };
        });
      }
      const survived = w.fleets.some((f) => ids.has(f.id) && f.ships.length > 0);
      if (!survived) continue;
      w.decks = revealSystem(w.decks, starById(state.map, starId));
      w.players = w.players.map((p) =>
        p.id === player.id ? { ...p, explored: [...p.explored, starId] } : p,
      );
      w.events.push({ type: 'explored', owner: player.id, star: starId });
    }
  }
  w.fleets = w.fleets.filter((f) => f.ships.length > 0);
};

const unload = (w: Working, state: GameState, orders: { player: number; order: UnloadOrder }[]) => {
  const targetKey = (o: UnloadOrder) => `${o.target.star}/${o.target.planet}`;
  const claimants = new Map<string, Set<number>>();
  for (const { player, order } of orders) {
    const taken = w.colonies.some((c) => `${c.star}/${c.planet}` === targetKey(order));
    if (!taken)
      claimants.set(targetKey(order), (claimants.get(targetKey(order)) ?? new Set()).add(player));
  }
  for (const { player, order } of orders) {
    const fail = (reason: string) =>
      w.events.push({ type: 'unloadFailed', owner: player, fleet: order.fleet, reason });
    const fleet = w.fleets.find((f) => f.id === order.fleet);
    const star = starById(state.map, order.target.star);
    if (!fleet || hexKey(fleet.hex) !== hexKey(star.hex)) {
      fail('the fleet did not reach the star');
      continue;
    }
    if ((claimants.get(targetKey(order))?.size ?? 0) > 1) {
      fail('another player unloaded onto the same planet this turn');
      continue;
    }
    const holder = w.colonies.find(
      (c) => c.star === order.target.star && c.planet === order.target.planet,
    );
    if (holder && (holder.owner !== player || holder.controller !== player)) {
      fail('an enemy colony holds the planet');
      continue;
    }
    const loaded = fleet.ships.filter((s) => s.type === 'transport' && s.loaded);
    const count = Math.min(order.count, loaded.length);
    if (count === 0) {
      fail('no loaded transports remain');
      continue;
    }
    const used = new Set(loaded.slice(0, count));
    w.fleets = w.fleets
      .map((f) => (f.id === fleet.id ? { ...f, ships: f.ships.filter((s) => !used.has(s)) } : f))
      .filter((f) => f.ships.length > 0);
    if (holder) {
      w.colonies = w.colonies.map((c) =>
        c.id === holder.id ? { ...c, population: c.population + count } : c,
      );
      w.events.push({ type: 'unloaded', owner: player, colony: holder.id, count, founded: false });
    } else {
      const colony: Colony = {
        id: id(w, 'c'),
        owner: player,
        controller: player,
        ...order.target,
        population: count,
        industry: 0,
        batteries: NO_BATTERIES,
        shield: false,
      };
      w.colonies.push(colony);
      w.events.push({ type: 'unloaded', owner: player, colony: colony.id, count, founded: true });
    }
  }
};

const research = (w: Working, builds: { player: number; order: BuildOrder }[]) => {
  w.players = w.players.map((p) => {
    const paid = builds.flatMap(({ player, order }) =>
      player === p.id && order.research ? [order.research] : [],
    );
    if (paid.length === 0) return p;
    const { research, completed } = payResearch(p.research, paid);
    for (const tech of completed) w.events.push({ type: 'researched', owner: p.id, tech });
    return { ...p, research };
  });
};

const produce = (w: Working, state: GameState, builds: { player: number; order: BuildOrder }[]) => {
  research(w, builds);
  const byColony = new Map(builds.map(({ order }) => [order.colony, order.items]));
  w.colonies = w.colonies.map((colony) => {
    const planet = systemPlanets(w.decks, colony.star)![colony.planet]!;
    const { population: grown, output } = projectColony(colony, planet);
    const items = byColony.get(colony.id) ?? {};
    const ships: Ship[] = [];
    for (const type of ['scout', 'frigate', 'cruiser', 'dreadnought', 'transport'] as const) {
      for (let i = 0; i < (items[type] ?? 0); i++)
        ships.push({ id: id(w, 's'), type, loaded: type === 'transport' });
    }
    if (ships.length > 0) {
      w.fleets.push({
        id: id(w, 'f'),
        owner: colony.controller,
        hex: starById(state.map, colony.star).hex,
        ships,
        destination: null,
        route: [],
        stance: DEFAULT_STANCE,
      });
    }
    const cap = populationCap(w.players[colony.controller]!.research, planet);
    const population = Math.min(grown - (items.transport ?? 0), cap);
    const grew = isConquered(colony) ? 0 : growth(colony.population, planet);
    w.events.push({
      type: 'produced',
      owner: colony.controller,
      colony: colony.id,
      growth: grew,
      output,
      built: items,
    });
    return {
      ...colony,
      population,
      industry: colony.industry + (items.industry ?? 0),
      batteries: {
        defense: colony.batteries.defense + (items.defense ?? 0),
        heavy: colony.batteries.heavy + (items.heavy ?? 0),
        fortress: colony.batteries.fortress + (items.fortress ?? 0),
      },
      shield: colony.shield || (items.shield ?? 0) > 0,
    };
  });
};

export const controlledPlanets = (
  state: Pick<GameState, 'colonies' | 'fleets' | 'map' | 'decks'>,
  player: number,
) => {
  const held = state.colonies
    .filter((c) => c.controller === player)
    .map((c) => ({ star: c.star, planet: c.planet }));
  for (const star of state.map.stars) {
    const planets = systemPlanets(state.decks, star.id);
    if (!planets) continue;
    const armed = (owner: number) =>
      state.fleets.some(
        (f) =>
          f.owner === owner &&
          hexKey(f.hex) === hexKey(star.hex) &&
          f.ships.some((s) => isWarship(s.type)),
      );
    if (!armed(player)) continue;
    if (
      state.fleets.some(
        (f) => f.owner !== player && armed(f.owner) && hexKey(f.hex) === hexKey(star.hex),
      )
    )
      continue;
    planets.forEach((_, planet) => {
      if (!state.colonies.some((c) => c.star === star.id && c.planet === planet))
        held.push({ star: star.id, planet });
    });
  }
  return held;
};

export const score = (
  state: Pick<GameState, 'colonies' | 'fleets' | 'map' | 'decks'>,
  player: number,
): number =>
  controlledPlanets(state, player).reduce((sum, ref) => {
    const planet = systemPlanets(state.decks, ref.star)![ref.planet]!;
    return sum + VICTORY_POINTS[planet.habitability];
  }, 0);

export const resolveTurn = (state: GameState, orders: OrdersByPlayer): TurnResult => {
  if (state.result) throw new Error('The game is over');
  for (const player of state.players) {
    const errors = validateOrders(viewFor(state, player.id), orders[player.id] ?? []);
    if (errors.length > 0)
      throw new Error(`Invalid orders for player ${player.id}: ${errors.join('; ')}`);
  }
  const w: Working = {
    fleets: [...state.fleets],
    colonies: [...state.colonies],
    players: [...state.players],
    decks: state.decks,
    nextId: state.nextId,
    events: [],
    rng: createRng(state.rng),
  };

  applyStances(w, orders);
  applyMerges(w, orders);
  assignRoutes(w, state, orders);
  moveFleets(w, state);
  explore(w, state);
  fightBattles(w, state.map);
  attackColonies(w, state.map, ordersOf(orders, 'attack'));
  revertColonies(w, state.map);
  const watchers = (hex: Hex, skip: readonly number[]) =>
    w.players
      .filter((p) => !skip.includes(p.id) && seesHex({ ...w, map: state.map }, p.id)(hex))
      .map((p) => p.id);
  w.events = w.events.map((e) =>
    e.type === 'battle'
      ? { ...e, witnesses: watchers(starById(state.map, e.star).hex, e.players) }
      : e,
  );
  unload(w, state, ordersOf(orders, 'unload'));
  if (isProductionTurn(state.turn, state.lastTurn)) produce(w, state, ordersOf(orders, 'build'));

  w.players = w.players.map((p) => {
    if (p.eliminated) return p;
    const alive =
      w.fleets.some((f) => f.owner === p.id) ||
      w.colonies.some((c) => c.controller === p.id || c.owner === p.id);
    if (alive) return p;
    w.events.push({ type: 'eliminated', player: p.id });
    return { ...p, eliminated: true };
  });

  w.players = w.players.map((p) => {
    let intel = updateIntel(
      p.intel,
      {
        fleets: w.fleets,
        colonies: w.colonies,
        map: state.map,
        players: w.players,
        turn: state.turn,
      },
      p.id,
    );
    for (const e of w.events) {
      if (e.type !== 'colonyAttacked' || e.attacker !== p.id) continue;
      const colony = w.colonies.find((c) => c.id === e.colony);
      if (!colony) continue;
      const known = intel.colonies.some((c) => c.id === colony.id);
      const record = {
        id: colony.id,
        owner: colony.owner,
        controller: colony.controller,
        star: colony.star,
        planet: colony.planet,
        population: colony.population,
        shield: colony.shield,
        batteries: colony.batteries,
        turn: state.turn,
      };
      intel = {
        ...intel,
        colonies: known
          ? intel.colonies.map((c) =>
              c.id === colony.id ? { ...c, batteries: colony.batteries } : c,
            )
          : [...intel.colonies, record],
      };
    }
    w.decks = senseSystems(
      w.decks,
      { fleets: w.fleets, colonies: w.colonies, map: state.map },
      intel,
    );
    return { ...p, intel };
  });

  const partial = { colonies: w.colonies, fleets: w.fleets, map: state.map, decks: w.decks };
  const standing = w.players.filter((p) => !p.eliminated);
  let result: GameResult | null = null;
  if (state.turn >= state.lastTurn || standing.length <= 1) {
    const scores = w.players.map((p) => (p.eliminated ? 0 : score(partial, p.id)));
    const best = Math.max(...standing.map((p) => scores[p.id]!), 0);
    const winners =
      standing.length === 1
        ? [standing[0]!.id]
        : standing.filter((p) => scores[p.id] === best).map((p) => p.id);
    result = { scores, winners };
    w.events.push({ type: 'gameOver', result });
  }

  return {
    state: {
      ...state,
      rng: w.rng.state(),
      turn: state.turn + 1,
      decks: w.decks,
      players: w.players,
      fleets: w.fleets,
      colonies: w.colonies,
      nextId: w.nextId,
      result,
    },
    events: w.events,
  };
};

export const eventsFor = (events: readonly GameEvent[], player: number): GameEvent[] =>
  events.flatMap((e): GameEvent[] => {
    if (e.type === 'battle' && !e.players.includes(player)) {
      return e.witnesses.includes(player) ? [{ type: 'battleWitnessed', star: e.star }] : [];
    }
    if ('players' in e) return e.players.includes(player) ? [e] : [];
    if ('attacker' in e && e.attacker === player) return [e];
    if ('owner' in e) return e.owner === player ? [e] : [];
    return [e];
  });
