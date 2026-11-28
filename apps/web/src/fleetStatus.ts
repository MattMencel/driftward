import {
  canTakeOrders,
  distance,
  type Fleet,
  type GameView,
  type Order,
  starById,
} from '@driftward/rules';

export const WAKE_RANGE = 3;

export type StatusKind = 'idle' | 'woken' | 'ordered' | 'route' | 'hold' | 'transit' | 'asleep';

export interface FleetStatus {
  readonly kind: StatusKind;
  readonly text: string;
}

export const enemyNear = (view: GameView, fleet: Pick<Fleet, 'hex'>): boolean =>
  view.fleets.some((f) => f.owner !== view.player && distance(f.hex, fleet.hex) <= WAKE_RANGE);

const orderText = (view: GameView, fleet: Fleet, orders: readonly Order[]): string | null => {
  const mine = orders.filter(
    (o) =>
      (o.type === 'merge' && o.fleets.includes(fleet.id)) ||
      (o.type === 'split' && o.fleet === fleet.id) ||
      ((o.type === 'move' || o.type === 'unload' || o.type === 'attack') && o.fleet === fleet.id),
  );
  const parts = mine.map((o) =>
    o.type === 'move'
      ? `→ ${starById(view.map, o.destination).name}`
      : o.type === 'unload'
        ? `unload ${o.count}`
        : o.type,
  );
  return parts.length > 0 ? [...new Set(parts)].join(' · ') : null;
};

export const fleetStatus = (
  view: GameView,
  fleet: Fleet,
  orders: readonly Order[],
  sleep: { readonly asleep: ReadonlySet<string>; readonly woken: ReadonlySet<string> },
): FleetStatus => {
  const ordered = orderText(view, fleet, orders);
  if (ordered) return { kind: 'ordered', text: ordered };
  if (orders.some((o) => o.type === 'hold' && o.fleet === fleet.id))
    return { kind: 'hold', text: 'hold' };
  if (!canTakeOrders(view, fleet)) return { kind: 'transit', text: 'in transit' };
  if (fleet.route.length > 0) return { kind: 'route', text: `route · ${fleet.route.length} left` };
  if (sleep.woken.has(fleet.id)) return { kind: 'woken', text: 'woke · enemy near' };
  if (sleep.asleep.has(fleet.id)) return { kind: 'asleep', text: 'asleep' };
  return { kind: 'idle', text: 'no orders' };
};

const RANK: Readonly<Record<StatusKind, number>> = {
  woken: 0,
  idle: 0,
  ordered: 1,
  route: 1,
  hold: 1,
  transit: 1,
  asleep: 2,
};

export const needsOrders = (s: FleetStatus): boolean => s.kind === 'idle' || s.kind === 'woken';

export const byStatus = <F extends Fleet>(
  fleets: readonly F[],
  status: (f: F) => FleetStatus,
): F[] =>
  fleets
    .map((f, i) => ({ f, i, r: RANK[status(f).kind] }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map(({ f }) => f);
