import type { Fleet, Order, ShipType } from '@driftward/rules';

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

export const pickShips = (fleet: Fleet, counts: Partial<Record<ShipType, number>>): string[] =>
  SHIP_TYPES.flatMap((t) =>
    fleet.ships
      .filter((s) => s.type === t)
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
