import { projectColony } from './economy';
import { distance, hexKey, type Hex } from './hex';
import { inBounds } from './map';
import {
  BASE_SPEED,
  PRICES,
  SUPPLY_RANGE,
  isProductionTurn,
  type BuildItem,
  type Fleet,
  type PlanetRef,
} from './state';
import { starById, type GameView } from './view';

export interface MoveOrder {
  readonly type: 'move';
  readonly fleet: string;
  readonly path: readonly Hex[];
  readonly ships?: readonly string[];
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

export interface BuildOrder {
  readonly type: 'build';
  readonly colony: string;
  readonly items: Partial<Record<BuildItem, number>>;
}

export type Order = MoveOrder | MergeOrder | UnloadOrder | BuildOrder;

const sameHex = (a: Hex, b: Hex) => a.q === b.q && a.r === b.r;

export const nebulaKeys = (view: Pick<GameView, 'map'>): Set<string> =>
  new Set(view.map.nebulae.flat().map(hexKey));

export const supplySources = (view: GameView): Hex[] => {
  const colonies = view.colonies.filter((c) => c.owner === view.player);
  if (colonies.length === 0) return [view.players[view.player]!.entry];
  return colonies.map((c) => starById(view.map, c.star).hex);
};

export const inSupply = (view: GameView, hex: Hex): boolean =>
  supplySources(view).some((s) => distance(s, hex) <= SUPPLY_RANGE);

export const speedOf = (_view: GameView): number => BASE_SPEED;

const validateMove = (view: GameView, fleet: Fleet, order: MoveOrder): string[] => {
  const errors: string[] = [];
  const { path } = order;
  const nebula = nebulaKeys(view);
  if (path.length === 0) errors.push(`${fleet.id}: the path is empty`);
  if (path.length > speedOf(view)) errors.push(`${fleet.id}: the path is longer than speed ${speedOf(view)}`);
  let from = fleet.hex;
  path.forEach((hex, i) => {
    if (distance(from, hex) !== 1) errors.push(`${fleet.id}: step ${i + 1} is not adjacent`);
    if (!inBounds(hex, view.map.cols, view.map.rows)) errors.push(`${fleet.id}: step ${i + 1} is off the map`);
    if (nebula.has(hexKey(hex)) && (i !== 0 || path.length !== 1)) {
      errors.push(`${fleet.id}: a nebula can only be entered as the first step, and entering it ends the move`);
    }
    from = hex;
  });
  const moving = order.ships ? fleet.ships.filter((s) => order.ships!.includes(s.id)) : fleet.ships;
  if (order.ships) {
    if (moving.length !== order.ships.length) errors.push(`${fleet.id}: some ships are not in this fleet`);
    if (moving.length === 0 || moving.length === fleet.ships.length) {
      errors.push(`${fleet.id}: a split must move some but not all of the fleet`);
    }
  }
  if (moving.some((s) => s.type !== 'scout') && path.some((h) => !inSupply(view, h))) {
    errors.push(`${fleet.id}: the path leaves supply range`);
  }
  return errors;
};

export const validateOrders = (view: GameView, orders: readonly Order[]): string[] => {
  const errors: string[] = [];
  const own = new Map(view.fleets.filter((f) => f.owner === view.player).map((f) => [f.id, f]));
  const moves = new Map<string, MoveOrder>();
  const merged = new Set<string>();
  const built = new Set<string>();

  for (const order of orders) {
    if (order.type === 'merge') {
      const fleets = order.fleets.map((id) => own.get(id));
      if (fleets.length < 2 || fleets.some((f) => !f)) {
        errors.push(`merge: needs at least two of your fleets`);
        continue;
      }
      if (fleets.some((f) => !sameHex(f!.hex, fleets[0]!.hex))) errors.push(`merge: fleets are not in the same hex`);
      for (const id of order.fleets) {
        if (merged.has(id)) errors.push(`merge: ${id} is merged twice`);
        merged.add(id);
      }
    }
  }
  const absorbed = new Set(
    orders.flatMap((o) => (o.type === 'merge' ? o.fleets.slice(1) : [])),
  );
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
      if (planet.habitability === 'barren') errors.push(`unload: barren worlds need Barren Settlement`);
      const holder = view.colonies.find((c) => c.star === order.target.star && c.planet === order.target.planet);
      if (holder && holder.owner !== view.player) errors.push(`unload: an enemy colony holds that planet`);
      const end = move ? move.path[move.path.length - 1]! : fleet.hex;
      if (!sameHex(end, starById(view.map, order.target.star).hex)) {
        errors.push(`unload: ${fleet.id} does not end its move at that star`);
      }
    }
  }

  for (const order of orders) {
    if (order.type === 'build') {
      if (!isProductionTurn(view.turn, view.lastTurn)) {
        errors.push(`build: turn ${view.turn} has no Production phase`);
        continue;
      }
      const colony = view.colonies.find((c) => c.id === order.colony && c.owner === view.player);
      if (!colony) {
        errors.push(`build: ${order.colony} is not your colony`);
        continue;
      }
      if (built.has(colony.id)) errors.push(`build: ${colony.id} has more than one build order`);
      built.add(colony.id);
      const planet = view.systems[colony.star]![colony.planet]!;
      const { population, output } = projectColony(colony, planet);
      const counts = order.items;
      if (Object.values(counts).some((n) => !Number.isInteger(n) || n! < 0)) {
        errors.push(`build: ${colony.id} has an invalid count`);
        continue;
      }
      const cost = (Object.keys(counts) as BuildItem[]).reduce((sum, k) => sum + PRICES[k] * counts[k]!, 0);
      if (cost > output) errors.push(`build: ${colony.id} spends ${cost} of ${output} Output`);
      const emigrants = counts.transport ?? 0;
      if (emigrants > population) errors.push(`build: ${colony.id} has only ${population} population to load`);
      if (colony.industry + (counts.industry ?? 0) > population - emigrants) {
        errors.push(`build: ${colony.id} can't have more Industry than population`);
      }
    }
  }

  return errors;
};
