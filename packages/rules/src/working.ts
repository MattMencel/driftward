import type { Order } from './orders';
import type { Rng } from './rng';
import type { Colony, Fleet, GameState, PlayerState } from './state';
import type { GameEvent, OrdersByPlayer } from './turn';

export interface Working {
  fleets: Fleet[];
  colonies: Colony[];
  players: PlayerState[];
  decks: GameState['decks'];
  nextId: number;
  events: GameEvent[];
  rng: Rng;
}

export const id = (w: Working, prefix: string) => `${prefix}${w.nextId++}`;

export const ordersOf = <T extends Order['type']>(orders: OrdersByPlayer, type: T) =>
  Object.entries(orders).flatMap(([player, list]) =>
    list
      .filter((o): o is Extract<Order, { type: T }> => o.type === type)
      .map((o) => ({ player: Number(player), order: o })),
  );
