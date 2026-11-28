import type { Order } from '@driftward/rules';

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
