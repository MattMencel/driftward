import { isBesieged } from './combat';
import { isConquered, projectColony } from './economy';
import { distance, type Hex } from './hex';
import { nebulaSet, planRoute, stepsThisTurn } from './routes';
import {
  BASE_SPEED,
  type BuildItem,
  type Fleet,
  isProductionTurn,
  isWarship,
  type PlanetRef,
  PRICES,
  type Stance,
  SUPPLY_RANGE,
} from './state';
import { type GameView, ownFleets, starAt, starById } from './view';

export interface MoveOrder {
  readonly type: 'move';
  readonly fleet: string;
  readonly destination: string;
  readonly via?: readonly string[];
  readonly ships?: readonly string[];
}

export interface HoldOrder {
  readonly type: 'hold';
  readonly fleet: string;
}

export interface MergeOrder {
  readonly type: 'merge';
  readonly fleets: readonly string[];
}

export interface UnloadOrder {
  readonly type: 'unload';
  readonly fleet: string;
  readonly target: PlanetRef;
  readonly count: number;
}

export interface AttackOrder {
  readonly type: 'attack';
  readonly fleet: string;
  readonly colony: string;
}

export interface StanceOrder {
  readonly type: 'stance';
  readonly fleet: string;
  readonly target?: Stance['target'];
  readonly retreat?: Stance['retreat'];
}

export interface BuildOrder {
  readonly type: 'build';
  readonly colony: string;
  readonly items: Partial<Record<BuildItem, number>>;
}

export type Order =
  | MoveOrder
  | HoldOrder
  | MergeOrder
  | UnloadOrder
  | AttackOrder
  | StanceOrder
  | BuildOrder;

const sameHex = (a: Hex, b: Hex) => a.q === b.q && a.r === b.r;

export const supplySources = (view: GameView): Hex[] => {
  const colonies = view.colonies.filter(
    (c) => c.owner === view.player && c.controller === view.player,
  );
  if (colonies.length === 0) return [view.players[view.player]!.entry];
  return colonies.map((c) => starById(view.map, c.star).hex);
};

export const inSupply = (view: GameView, hex: Hex): boolean =>
  supplySources(view).some((s) => distance(s, hex) <= SUPPLY_RANGE);

export const speedOf = (_view: Pick<GameView, 'player'>): number => BASE_SPEED;

export const canTakeOrders = (view: GameView, fleet: Fleet): boolean =>
  sameHex(fleet.hex, view.players[fleet.owner]!.entry) || starAt(view.map, fleet.hex) !== undefined;

export const movingShips = (fleet: Fleet, order: MoveOrder) =>
  order.ships ? fleet.ships.filter((s) => order.ships!.includes(s.id)) : fleet.ships;

export const routeFor = (view: GameView, fleet: Fleet, order: MoveOrder): Hex[] | null => {
  const stops = [...(order.via ?? []), order.destination].map(
    (id) => view.map.stars.find((s) => s.id === id)?.hex,
  );
  if (stops.some((h) => !h)) return null;
  const supplied = movingShips(fleet, order).some((s) => s.type !== 'scout');
  return planRoute(view.map, fleet.hex, stops as Hex[], {
    speed: speedOf(view),
    ...(supplied ? { allowed: (h: Hex) => inSupply(view, h) } : {}),
  });
};

const validateMove = (view: GameView, fleet: Fleet, order: MoveOrder): string[] => {
  const errors: string[] = [];
  const target = view.map.stars.find((s) => s.id === order.destination);
  if (!target) return [`${fleet.id}: unknown destination ${order.destination}`];
  if (sameHex(target.hex, fleet.hex))
    errors.push(`${fleet.id}: the destination is the star it is leaving`);
  for (const id of order.via ?? []) {
    if (!view.map.stars.some((s) => s.id === id))
      errors.push(`${fleet.id}: unknown waypoint ${id}`);
  }
  const moving = movingShips(fleet, order);
  if (order.ships) {
    if (moving.length !== order.ships.length)
      errors.push(`${fleet.id}: some ships are not in this fleet`);
    if (moving.length === 0 || moving.length === fleet.ships.length) {
      errors.push(`${fleet.id}: a split must move some but not all of the fleet`);
    }
  }
  if (errors.length === 0 && !routeFor(view, fleet, order)) {
    errors.push(`${fleet.id}: no route within supply range reaches the destination`);
  }
  return errors;
};

export const validateOrders = (view: GameView, orders: readonly Order[]): string[] => {
  const errors: string[] = [];
  const own = new Map(ownFleets(view).map((f) => [f.id, f]));
  const moves = new Map<string, MoveOrder>();
  const merged = new Set<string>();
  const built = new Set<string>();

  for (const order of orders) {
    const ids =
      order.type === 'merge'
        ? order.fleets
        : 'fleet' in order && order.type !== 'stance'
          ? [order.fleet]
          : [];
    for (const fid of ids) {
      const fleet = own.get(fid);
      if (fleet && !canTakeOrders(view, fleet))
        errors.push(`${fid}: a fleet in deep space can't take orders`);
    }
    if (order.type === 'hold') {
      const fleet = own.get(order.fleet);
      if (!fleet) errors.push(`hold: ${order.fleet} is not your fleet`);
      else if (fleet.route.length === 0) errors.push(`hold: ${fleet.id} is not travelling`);
    }
  }

  for (const order of orders) {
    if (order.type === 'merge') {
      const fleets = order.fleets.map((id) => own.get(id));
      if (fleets.length < 2 || fleets.some((f) => !f)) {
        errors.push(`merge: needs at least two of your fleets`);
        continue;
      }
      if (fleets.some((f) => !sameHex(f!.hex, fleets[0]!.hex)))
        errors.push(`merge: fleets are not in the same hex`);
      for (const id of order.fleets) {
        if (merged.has(id)) errors.push(`merge: ${id} is merged twice`);
        merged.add(id);
      }
    }
  }
  const absorbed = new Set(orders.flatMap((o) => (o.type === 'merge' ? o.fleets.slice(1) : [])));
  for (const order of orders) {
    if (order.type !== 'merge') continue;
    const [first, ...rest] = order.fleets.map((id) => own.get(id));
    if (!first || rest.some((f) => !f)) continue;
    own.set(first.id, { ...first, ships: [first, ...rest].flatMap((f) => f!.ships) });
  }

  for (const order of orders) {
    if (order.type === 'move') {
      const fleet = own.get(order.fleet);
      if (!fleet) {
        errors.push(`move: ${order.fleet} is not your fleet`);
        continue;
      }
      if (moves.has(fleet.id)) errors.push(`move: ${fleet.id} has more than one move order`);
      if (orders.some((o) => o.type === 'hold' && o.fleet === fleet.id))
        errors.push(`move: ${fleet.id} is also told to hold`);
      if (absorbed.has(fleet.id)) errors.push(`move: ${fleet.id} is merged into another fleet`);
      moves.set(fleet.id, order);
      errors.push(...validateMove(view, fleet, order));
    }
  }

  for (const order of orders) {
    if (order.type === 'unload') {
      const fleet = own.get(order.fleet);
      if (!fleet) {
        errors.push(`unload: ${order.fleet} is not your fleet`);
        continue;
      }
      const move = moves.get(fleet.id);
      if (move?.ships) errors.push(`unload: ${fleet.id} is splitting this turn`);
      if (absorbed.has(fleet.id)) errors.push(`unload: ${fleet.id} is merged into another fleet`);
      const loaded = fleet.ships.filter((s) => s.type === 'transport' && s.loaded).length;
      if (!Number.isInteger(order.count) || order.count < 1 || order.count > loaded) {
        errors.push(`unload: ${fleet.id} has ${loaded} loaded transports`);
      }
      const planets = view.systems[order.target.star];
      const planet = planets?.[order.target.planet];
      if (!planet) {
        errors.push(`unload: that planet is not known to you`);
        continue;
      }
      if (planet.habitability === 'barren')
        errors.push(`unload: barren worlds need Barren Settlement`);
      const holder = view.colonies.find(
        (c) => c.star === order.target.star && c.planet === order.target.planet,
      );
      if (holder && holder.controller !== view.player)
        errors.push(`unload: an enemy colony holds that planet`);
      if (holder && holder.owner !== view.player)
        errors.push(`unload: populations can't be mixed with a conquered colony`);
      const held = orders.some((o) => o.type === 'hold' && o.fleet === fleet.id);
      const route = move ? routeFor(view, fleet, move) : held ? [] : fleet.route;
      const steps = route ? stepsThisTurn(route, speedOf(view), nebulaSet(view.map)) : 0;
      const end = route && steps > 0 ? route[steps - 1]! : fleet.hex;
      if (!sameHex(end, starById(view.map, order.target.star).hex)) {
        errors.push(`unload: ${fleet.id} does not end this turn at that star`);
      }
    }
  }

  for (const order of orders) {
    if (order.type === 'stance') {
      if (!own.has(order.fleet)) errors.push(`stance: ${order.fleet} is not your fleet`);
    }
    if (order.type === 'attack') {
      const fleet = own.get(order.fleet);
      if (!fleet) {
        errors.push(`attack: ${order.fleet} is not your fleet`);
        continue;
      }
      if (!fleet.ships.some((s) => isWarship(s.type)))
        errors.push(`attack: ${fleet.id} has no warships`);
      const colony = view.colonies.find((c) => c.id === order.colony);
      if (!colony || colony.controller === view.player) {
        errors.push(`attack: ${order.colony} is not an enemy colony you can see`);
        continue;
      }
      const move = moves.get(fleet.id);
      const held = orders.some((o) => o.type === 'hold' && o.fleet === fleet.id);
      const route = move ? routeFor(view, fleet, move) : held ? [] : fleet.route;
      const steps = route ? stepsThisTurn(route, speedOf(view), nebulaSet(view.map)) : 0;
      const end = route && steps > 0 ? route[steps - 1]! : fleet.hex;
      if (!sameHex(end, starById(view.map, colony.star).hex)) {
        errors.push(`attack: ${fleet.id} does not end this turn at that colony`);
      }
    }
  }

  for (const order of orders) {
    if (order.type === 'build') {
      if (!isProductionTurn(view.turn, view.lastTurn)) {
        errors.push(`build: turn ${view.turn} has no Production phase`);
        continue;
      }
      const colony = view.colonies.find(
        (c) => c.id === order.colony && c.controller === view.player,
      );
      if (!colony) {
        errors.push(`build: ${order.colony} is not your colony`);
        continue;
      }
      if (built.has(colony.id)) errors.push(`build: ${colony.id} has more than one build order`);
      built.add(colony.id);
      const planet = view.systems[colony.star]![colony.planet]!;
      const core = {
        ...colony,
        population: colony.population ?? 0,
        industry: colony.industry ?? 0,
      };
      const { population, output } = projectColony(core, planet);
      const counts = order.items;
      if (Object.values(counts).some((n) => !Number.isInteger(n) || n! < 0)) {
        errors.push(`build: ${colony.id} has an invalid count`);
        continue;
      }
      const cost = (Object.keys(counts) as BuildItem[]).reduce(
        (sum, k) => sum + PRICES[k] * counts[k]!,
        0,
      );
      if (cost > output) errors.push(`build: ${colony.id} spends ${cost} of ${output} Output`);
      const emigrants = counts.transport ?? 0;
      if (
        isBesieged(colony, view.fleets, view.map) &&
        (emigrants > 0 || (counts.scout ?? 0) > 0 || (counts.frigate ?? 0) > 0)
      ) {
        errors.push(`build: ${colony.id} is besieged and can't build ships`);
      }
      if (isConquered(colony) && emigrants > 0)
        errors.push(`build: ${colony.id} is conquered; its people can't be moved`);
      if (emigrants > population)
        errors.push(`build: ${colony.id} has only ${population} population to load`);
      if (core.industry + (counts.industry ?? 0) > population - emigrants) {
        errors.push(`build: ${colony.id} can't have more Industry than population`);
      }
    }
  }

  return errors;
};
