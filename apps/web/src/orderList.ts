import type { Fleet, MoveOrder, Order, ShipType } from '@driftward/rules';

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
): string[] | undefined => {
  const picked = SHIP_TYPES.flatMap((t) =>
    fleet.ships
      .filter((s) => s.type === t)
      .slice(0, counts[t] ?? Number.POSITIVE_INFINITY)
      .map((s) => s.id),
  );
  return picked.length === fleet.ships.length ? undefined : picked;
};

export const withShips = (move: MoveOrder, ships: readonly string[] | undefined): MoveOrder => ({
  type: 'move',
  fleet: move.fleet,
  destination: move.destination,
  ...(move.via ? { via: move.via } : {}),
  ...(ships ? { ships } : {}),
});
