import {
  type Cargo,
  carrying,
  type Fleet,
  type GameView,
  type Hex,
  nebulaSet,
  type Order,
  routeFor,
  type ShipType,
  speedOf,
  starById,
  stepsThisTurn,
  type UnloadOrder,
} from '@driftward/rules';

export const SHIP_TYPES: readonly ShipType[] = [
  'scout',
  'frigate',
  'cruiser',
  'dreadnought',
  'transport',
];

export const fleetOrder = <T extends Order['type']>(orders: Order[], type: T, fleet: string) =>
  orders.find((o) => o.type === type && 'fleet' in o && o.fleet === fleet) as
    | Extract<Order, { type: T }>
    | undefined;

export const without = (orders: Order[], type: Order['type'], key: string) =>
  orders.filter(
    (o) =>
      !(
        o.type === type &&
        (('fleet' in o && o.fleet === key) || ('colony' in o && o.colony === key))
      ),
  );

export const pickShips = (
  fleet: Fleet,
  counts: Partial<Record<ShipType, number>>,
  skip: readonly string[] = [],
): string[] =>
  SHIP_TYPES.flatMap((t) =>
    fleet.ships
      .filter((s) => s.type === t && !skip.includes(s.id))
      .slice(0, counts[t] ?? 0)
      .map((s) => s.id),
  );

export const withoutSplit = (orders: Order[], fleet: string): Order[] => {
  const gone = new Set([fleet]);
  for (const o of orders) if (o.type === 'split' && gone.has(o.fleet)) gone.add(o.as);
  return orders.filter((o) => {
    if (o.type === 'split') return !gone.has(o.as);
    if (o.type === 'merge') return !o.fleets.some((id) => gone.has(id));
    return !('fleet' in o && gone.has(o.fleet));
  });
};

export const unloadsOf = (orders: readonly Order[], fleet: string, cargo: Cargo) =>
  orders.filter(
    (o): o is UnloadOrder =>
      o.type === 'unload' && o.fleet === fleet && (o.cargo ?? 'population') === cargo,
  );

export const unloadingCount = (orders: readonly Order[], fleet: string, cargo: Cargo) =>
  unloadsOf(orders, fleet, cargo).reduce((n, o) => n + o.count, 0);

export const unloadingShips = (fleet: Fleet, orders: readonly Order[]): string[] =>
  (['population', 'industry'] as const).flatMap((cargo) =>
    carrying(fleet.ships, cargo)
      .slice(0, unloadingCount(orders, fleet.id, cargo))
      .map((s) => s.id),
  );

export const staying = (fleet: Fleet, orders: readonly Order[]): Fleet => {
  const leaving = unloadingShips(fleet, orders);
  return { ...fleet, ships: fleet.ships.filter((s) => !leaving.includes(s.id)) };
};

export const setUnload = (
  orders: readonly Order[],
  fleet: string,
  cargo: Cargo,
  target: UnloadOrder['target'],
  count: number,
): Order[] => {
  const rest = orders.filter(
    (o) =>
      !unloadsOf([o], fleet, cargo).some(
        (u) => u.target.star === target.star && u.target.planet === target.planet,
      ),
  );
  if (count <= 0) return rest;
  const order: UnloadOrder = { type: 'unload', fleet, target, count };
  return [...rest, cargo === 'industry' ? { ...order, cargo } : order];
};

export const plannedRoute = (view: GameView, fleet: Fleet, orders: Order[]): readonly Hex[] => {
  const move = fleetOrder(orders, 'move', fleet.id);
  if (move) return routeFor(view, fleet, move) ?? [];
  if (fleetOrder(orders, 'hold', fleet.id)) return [];
  return fleet.route;
};

export const endHex = (view: GameView, fleet: Fleet, orders: Order[]): Hex => {
  const route = plannedRoute(view, fleet, orders);
  const steps = stepsThisTurn(route, speedOf(view, fleet.ships), nebulaSet(view.map));
  return steps > 0 ? route[steps - 1]! : fleet.hex;
};

const sameHex = (a: Hex, b: Hex) => a.q === b.q && a.r === b.r;

export const pruneUnloads = (view: GameView, fleets: readonly Fleet[], orders: Order[]) =>
  orders.filter((o) => {
    if (o.type !== 'unload') return true;
    const fleet = fleets.find((f) => f.id === o.fleet);
    if (!fleet) return true;
    const star = starById(view.map, o.target.star).hex;
    return sameHex(star, fleet.hex) || sameHex(star, endHex(view, fleet, orders));
  });

export const composition = (fleet: Fleet) =>
  SHIP_TYPES.map((t) => [t, fleet.ships.filter((s) => s.type === t).length] as const).filter(
    ([, n]) => n > 0,
  );
