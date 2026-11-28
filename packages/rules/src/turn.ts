import { produce, unload } from './colonies';
import { attackColonies, type CombatEvent, fightBattles, revertColonies } from './combat';
import { revealSystem } from './decks';
import { type Hex, hexKey } from './hex';
import { type Order, routeFor, splitFleets, validateOrders } from './orders';
import { fleetSpeed, type TechId } from './research';
import { createRng } from './rng';
import { nebulaSet, stepsThisTurn } from './routes';
import { gameResult } from './score';
import {
  type BuildItem,
  type Cargo,
  carrying,
  type Fleet,
  type GameResult,
  type GameState,
  HAZARD_SIDES,
  isProductionTurn,
  isWarship,
  type ShipType,
} from './state';
import { seesHex, senseSystems, starAt, starById, updateIntel, viewFor } from './view';
import { id, ordersOf, type Working } from './working';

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
      readonly cargo: Cargo;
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

const applySplits = (w: Working, orders: OrdersByPlayer): OrdersByPlayer =>
  Object.fromEntries(
    Object.entries(orders).map(([player, list]) => {
      const names = new Map<string, string>();
      const real = (fleet: string) => names.get(fleet) ?? fleet;
      for (const order of list) {
        if (order.type !== 'split') continue;
        const name = id(w, 'f');
        w.fleets = splitFleets(w.fleets, [{ ...order, fleet: real(order.fleet), as: name }]);
        names.set(order.as, name);
      }
      const renamed = list.flatMap((o): Order[] => {
        if (o.type === 'split') return [];
        if (o.type === 'merge') return [{ ...o, fleets: o.fleets.map(real) }];
        return 'fleet' in o ? [{ ...o, fleet: real(o.fleet) }] : [o];
      });
      return [player, renamed];
    }),
  );

const leaveUnloaders = (w: Working, state: GameState, orders: OrdersByPlayer): OrdersByPlayer =>
  Object.fromEntries(
    Object.entries(orders).map(([player, list]) => {
      const leaving = (fleet: Fleet) =>
        list.some((o) => o.type === 'move' && o.fleet === fleet.id) ||
        (fleet.route.length > 0 && !list.some((o) => o.type === 'hold' && o.fleet === fleet.id));
      const renamed = list.map((o): Order => {
        if (o.type !== 'unload') return o;
        const fleet = w.fleets.find((f) => f.id === o.fleet);
        const star = starById(state.map, o.target.star);
        if (!fleet || hexKey(fleet.hex) !== hexKey(star.hex) || !leaving(fleet)) return o;
        const ships = carrying(fleet.ships, o.cargo ?? 'population')
          .slice(0, o.count)
          .map((s) => s.id);
        const name = id(w, 'f');
        w.fleets = splitFleets(w.fleets, [{ type: 'split', fleet: fleet.id, ships, as: name }]);
        return { ...o, fleet: name };
      });
      return [player, renamed];
    }),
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

export const resolveTurn = (state: GameState, given: OrdersByPlayer): TurnResult => {
  if (state.result) throw new Error('The game is over');
  for (const player of state.players) {
    const errors = validateOrders(viewFor(state, player.id), given[player.id] ?? []);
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

  const orders = leaveUnloaders(w, state, applySplits(w, given));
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

  const result = gameResult(
    { ...state, colonies: w.colonies, fleets: w.fleets, decks: w.decks },
    w.players,
  );
  if (result) w.events.push({ type: 'gameOver', result });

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
